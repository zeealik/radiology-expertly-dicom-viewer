let accessToken;

export function getPilotViewerToken() {
  return accessToken;
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function authorizePilotViewer(config) {
  if (!new URLSearchParams(window.location.search).has('launch')) return;
  if (window.parent === window) throw new Error('Open this viewer from the signed-in dashboard.');

  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const channel = new MessageChannel();
  const ticket = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      channel.port1.close();
      reject(new Error('The dashboard did not authorize the viewer.'));
    }, 30000);
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timer);
      channel.port1.close();
      if (typeof data?.ticket === 'string') resolve(data.ticket);
      else reject(new Error('Viewer authorization denied.'));
    };
    // Only the public challenge leaves this frame. The verifier stays in memory.
    window.parent.postMessage(
      { type: 'pilot-viewer-ticket', challenge: base64url(new Uint8Array(hash)) },
      '*',
      [channel.port2]
    );
  });
  const root = config.evaluationDicomWebRoot;
  if (!root) throw new Error('The pilot DICOM proxy is not configured.');
  const url = new URL(root);
  url.pathname = url.pathname.replace(/\/dicom-web\/?$/, '/pilot-studies/viewer-tickets/redeem');
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket, verifier }),
    cache: 'no-store',
    credentials: 'omit',
  });
  if (!response.ok) throw new Error('Viewer authorization expired.');
  const payload = await response.json();
  if (typeof payload.data?.token !== 'string') throw new Error('Invalid viewer authorization.');
  accessToken = payload.data.token;
}
