export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    return res.status(200).end();
  }

  const { immat = '', token = '' } = req.query;
  const url = `https://api.apiplaqueimmatriculation.com/plaque?immatriculation=${encodeURIComponent(immat)}&token=${encodeURIComponent(token)}&pays=FR`;

  try {
    const r = await fetch(url, { method: 'POST' });
    const data = await r.text();
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'application/json');
    return res.status(r.status).send(data);
  } catch (e) {
    return res.status(502).json({ code_erreur: 502, message: 'Erreur proxy : ' + e.message });
  }
}
