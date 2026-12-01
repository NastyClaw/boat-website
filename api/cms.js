import { handleCmsRequest } from '../lib/cms.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '')
    .split(',')[0]
    .trim();

  try {
    const out = await handleCmsRequest({
      method: req.method,
      url: req.url,
      headers: req.headers,
      body,
      ip,
    });
    if (out.cookies?.length) {
      res.setHeader('Set-Cookie', out.cookies);
    }
    return res.status(out.status).json(out.json);
  } catch (err) {
    console.error('[cms]', err);
    return res.status(500).json({ ok: false, message: 'Could not save CMS change right now.' });
  }
}
