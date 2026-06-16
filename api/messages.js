export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,x-api-key,anthropic-version');
    return res.status(200).end();
  }
  if (req.method !== 'POST') return res.status(405).json({ error: { message: 'Méthode non autorisée' } });

  const apiKey = req.headers['x-api-key'] || '';
  const antVer = req.headers['anthropic-version'] || '2023-06-01';

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': antVer,
        'content-type': 'application/json',
      },
      body: JSON.stringify(req.body),
    });
    const data = await r.text();
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'application/json');
    return res.status(r.status).send(data);
  } catch (e) {
    return res.status(502).json({ error: { message: 'Erreur proxy : ' + e.message } });
  }
}
