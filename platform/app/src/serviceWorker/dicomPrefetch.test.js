/** @jest-environment node */
import fs from 'fs';
import path from 'path';
import vm from 'vm';

const script = fs.readFileSync(path.join(__dirname, '../../public/dicom-prefetch.js'), 'utf8');
const flush = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

function harness(fetch) {
  let handleMessage;
  const messages = [];
  const parent = { postMessage: message => messages.push(message) };
  const window = {
    parent,
    config: { evaluationDicomWebRoot: 'https://dicom.example/dicom-web' },
    location: { hostname: 'localhost' },
    addEventListener: (type, handler) => {
      handleMessage = handler;
    },
  };
  vm.runInNewContext(script, {
    window,
    navigator: {},
    fetch,
    AbortController,
    setTimeout,
    clearTimeout,
  });
  const send = data =>
    handleMessage({
      source: parent,
      origin: 'https://review.example',
      data: { type: 'radiology-expertly:dicom-prefetch', ...data },
    });
  const enqueue = id =>
    send({ command: 'enqueue', job: { id, token: 'test', studyInstanceUID: '1.2.3' } });
  return { messages, send, enqueue };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('aborts stalled metadata and advances to the next study', async () => {
  let firstSignal;
  const fetch = jest
    .fn()
    .mockImplementationOnce((url, { signal }) => {
      firstSignal = signal;
      return new Promise((resolve, reject) =>
        signal.addEventListener('abort', () => reject(new Error('aborted')))
      );
    })
    .mockResolvedValue({ ok: true, json: async () => [] });
  const { enqueue, messages } = harness(fetch);
  enqueue('one');
  enqueue('two');
  await flush();
  jest.advanceTimersByTime(20000);
  await flush();
  expect(firstSignal.aborted).toBe(true);
  expect(messages.filter(message => message.event === 'done')).toMatchObject([
    { id: 'one', status: 'error' },
    { id: 'two', status: 'complete' },
  ]);
});

it('keeps the deadline active while a frame body is stalled', async () => {
  const metadata = [
    { '00280010': { Value: [10] }, '00080018': { Value: ['4'] }, '0020000E': { Value: ['5'] } },
  ];
  const fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => metadata })
    .mockImplementation((url, { signal }) =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () =>
          new Promise((resolve, reject) =>
            signal.addEventListener('abort', () => reject(new Error('aborted')))
          ),
      })
    );
  const { enqueue, messages } = harness(fetch);
  enqueue('one');
  await flush();
  jest.advanceTimersByTime(20000);
  await flush();
  expect(messages.find(message => message.event === 'done')).toMatchObject({
    status: 'partial',
    failed: 1,
    loaded: 0,
    total: 1,
  });
});

it('cancels an active download immediately instead of occupying a worker', async () => {
  let signal;
  const fetch = jest.fn((url, options) => {
    signal = options.signal;
    return new Promise((resolve, reject) =>
      signal.addEventListener('abort', () => reject(new Error('aborted')))
    );
  });
  const { enqueue, send, messages } = harness(fetch);
  enqueue('one');
  await flush();
  send({ command: 'cancel' });
  await flush();
  expect(signal.aborted).toBe(true);
  expect(messages.find(message => message.event === 'done')).toMatchObject({
    id: 'one',
    status: 'error',
  });
  expect(jest.getTimerCount()).toBe(0);
});
