/** @jest-environment node */
import fs from 'fs';
import path from 'path';
import vm from 'vm';

const script = fs.readFileSync(path.join(__dirname, '../../public/dicom-prefetch.js'), 'utf8');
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

it('reports prefetch as unavailable to older portals without downloading the study', () => {
  const fetch = jest.fn();
  const { enqueue, messages } = harness(fetch);
  enqueue('one');
  expect(fetch).not.toHaveBeenCalled();
  expect(messages).toMatchObject([
    { event: 'ready' },
    { event: 'done', id: 'one', status: 'unavailable', loaded: 0, total: 0 },
  ]);
});
