// Only ciphertext is persistent. The media endpoint releases the matching key
// after checking this request's credentials and the current representation.
const RETENTION = 30 * 24 * 60 * 60 * 1000;
const MAX_BYTES = 16 * 1024 * 1024;
const encoder = new TextEncoder();
type Entry = {
  id: string;
  tag: string;
  mime: string;
  iv: Uint8Array<ArrayBuffer>;
  bytes: Blob;
  expires: number;
};
type Loader = (offer?: string) => Promise<Response>;
let database: Promise<IDBDatabase> | undefined;
let lastSweep = 0;
let budget = 4 * 1024 ** 3;
const TOTAL = 'totalBytes';

function openDatabase() {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('radiology-encrypted-media-v1', 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore('usage');
        open.result.createObjectStore('media', { keyPath: 'id' }).createIndex('expires', 'expires');
      };
      open.onsuccess = () => {
        const db = open.result;
        db.onversionchange = () => {
          db.close();
          database = undefined;
        };
        void globalThis.navigator?.storage
          ?.estimate?.()
          .then(({ quota }) => {
            if (quota) budget = Math.min(budget, Math.floor(quota / 2));
          })
          .catch(() => undefined);
        resolve(db);
      };
      open.onerror = () => reject(open.error);
    }).catch(error => {
      database = undefined;
      throw error;
    });
  }
  return database;
}

// Serialize accounting and eviction with writes, including across viewer tabs.
// IndexedDB keeps the ciphertext as a Blob so eviction only needs its length.
function updateStorage(db: IDBDatabase, entry?: Entry): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['media', 'usage'], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const store = tx.objectStore('media');
    const usage = tx.objectStore('usage');
    const total = usage.get(TOTAL);
    const previous = entry ? store.get(entry.id) : undefined;
    const account = () => {
      let bytes = Number(total.result ?? 0);
      if (entry) {
        bytes += entry.bytes.size - (previous?.result?.bytes.size ?? 0);
        store.put(entry);
      }
      if (entry && bytes <= budget) {
        usage.put(bytes, TOTAL);
        return;
      }
      const now = Date.now();
      const oldest = store.index('expires').openCursor();
      oldest.onsuccess = () => {
        const cursor = oldest.result;
        if (cursor && (bytes > budget || cursor.value.expires <= now)) {
          bytes -= cursor.value.bytes.size;
          cursor.delete();
          cursor.continue();
        } else {
          usage.put(bytes, TOTAL);
        }
      };
    };
    // Requests in an IndexedDB transaction complete in submission order.
    (previous ?? total).onsuccess = account;
  });
}

async function lookup(identity: string) {
  const [db, digest] = await Promise.all([
    openDatabase(),
    crypto.subtle.digest('SHA-256', encoder.encode(identity)),
  ]);
  const id = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
  const entry = await new Promise<Entry | undefined>((resolve, reject) => {
    const get = db.transaction('media').objectStore('media').get(id);
    get.onsuccess = () => resolve(get.result);
    get.onerror = () => reject(get.error);
  });
  if (Date.now() - lastSweep >= 86400000) {
    lastSweep = Date.now();
    void updateStorage(db).catch(() => undefined);
  }
  return {
    db,
    id,
    entry: entry && entry.expires > Date.now() ? entry : undefined,
  };
}

function keyFor(response: Response) {
  const raw = atob(response.headers.get('X-Media-Key') || '');
  return crypto.subtle.importKey(
    'raw',
    Uint8Array.from(raw, c => c.charCodeAt(0)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt']
  );
}

function cipher(id: string, tag: string, mime: string, iv: Uint8Array<ArrayBuffer>) {
  return {
    name: 'AES-GCM',
    iv,
    additionalData: encoder.encode(JSON.stringify([id, tag, mime])),
  };
}

async function save(db: IDBDatabase, id: string, response: Response, tag: string) {
  const data = await response.arrayBuffer();
  if (!data.byteLength || data.byteLength > MAX_BYTES) return;
  const mime = response.headers.get('Content-Type') || 'application/octet-stream';
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    cipher(id, tag, mime, iv),
    await keyFor(response),
    data
  );
  await updateStorage(db, {
    id,
    tag,
    mime,
    iv,
    bytes: new Blob([encrypted]),
    expires: Date.now() + RETENTION,
  });
}

export async function readProtectedMedia(
  identity: string,
  load: Loader,
  keepAlive?: (task: Promise<void>) => void
): Promise<Response> {
  if (!globalThis.crypto?.subtle) return load();
  // A blocked storage process must never hold up the viewer.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cached = await Promise.race([
    lookup(identity).catch(() => undefined),
    new Promise<undefined>(resolve => {
      timer = setTimeout(() => resolve(undefined), 250);
    }),
  ]).finally(() => clearTimeout(timer));
  if (!cached) return load();

  const { db, id, entry } = cached;
  let response = await load(entry?.tag ?? 'store');
  if (response.status === 204) {
    if (entry && entry.expires > Date.now() && response.headers.get('X-Media-Tag') === entry.tag) {
      try {
        const clear = await crypto.subtle.decrypt(
          cipher(id, entry.tag, entry.mime, entry.iv),
          await keyFor(response),
          await entry.bytes.arrayBuffer()
        );
        return new Response(clear, {
          headers: {
            'Content-Type': entry.mime,
            'Content-Length': String(clear.byteLength),
            'Cache-Control': 'private, no-store',
          },
        });
      } catch (_error) {
        /* A damaged entry needs a fresh authenticated copy. */
      }
    }
    response = await load('store');
  }
  const tag = response.headers.get('X-Media-Tag');
  if (
    response.status === 200 &&
    tag &&
    /^[a-f0-9]{64}$/.test(tag) &&
    response.headers.has('X-Media-Key')
  ) {
    const task = save(db, id, response.clone(), tag).catch(() => undefined);
    keepAlive?.(task);
  }
  return response;
}
