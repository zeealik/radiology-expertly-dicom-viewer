/** @jest-environment node */
import { fetchDicom, isDicomRequest } from './dicomPixelCache';

it.each(['/orthanc/wado', '/dicom-web/studies', '/dicom-web/studies/1/series/2/instances/3/frames/1'])(
  'routes protected image and metadata reads through the network: %s',
  path => {
    const request = new Request(new URL(path, 'https://viewer.example'));
    expect(isDicomRequest({ request, url: new URL(request.url) })).toBe(true);
  }
);

it('preserves request credentials and bypasses browser storage for every read', async () => {
  const request = new Request('https://viewer.example/dicom-web/studies');
  const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(new Response());
  try {
    await fetchDicom({ request });
    expect(fetchSpy).toHaveBeenCalledWith(request, { cache: 'no-store' });
  } finally {
    fetchSpy.mockRestore();
  }
});
