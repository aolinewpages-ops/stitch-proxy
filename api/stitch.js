import { stitch } from '@google/stitch-sdk';

// Tell Vercel this function can run up to 60 seconds (Hobby plan max)
export const maxDuration = 60;

const VALID_DEVICES = ['DESKTOP', 'MOBILE', 'TABLET', 'AGNOSTIC'];

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST required' });
  }

  // Optional: protect the function with a shared secret
  const secret = process.env.FUNCTION_SECRET;
  if (secret && req.headers['x-function-secret'] !== secret) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { prompt, deviceType = 'DESKTOP' } = req.body || {};

  if (!prompt) {
    return res.status(400).json({ error: 'prompt is required' });
  }

  const device = VALID_DEVICES.includes((deviceType || '').toUpperCase())
    ? deviceType.toUpperCase()
    : 'DESKTOP';

  try {
    // STITCH_API_KEY is read automatically from process.env by the SDK
    const rawProject = await stitch.callTool('create_project', { title: 'AI Website Design' });
    const project    = stitch.project(rawProject.name);

    const screen  = await project.generate(prompt, device);
    const htmlUrl = await screen.getHtml();
    const imgUrl  = await screen.getImage();

    // Download content while signed URLs are fresh
    const [htmlRes, imgRes] = await Promise.allSettled([
      htmlUrl ? fetch(htmlUrl) : Promise.resolve(null),
      imgUrl  ? fetch(imgUrl)  : Promise.resolve(null),
    ]);

    const html = (htmlRes.status === 'fulfilled' && htmlRes.value)
      ? await htmlRes.value.text()
      : null;

    const imgBuf = (imgRes.status === 'fulfilled' && imgRes.value)
      ? await imgRes.value.arrayBuffer()
      : null;

    const imageB64 = imgBuf ? Buffer.from(imgBuf).toString('base64') : null;

    return res.status(200).json({
      html,
      imageB64,
      screenId:  screen.id,
      projectId: project.id,
    });
  } catch (e) {
    return res.status(500).json({ error: (e && e.message) ? e.message : String(e) });
  }
}
