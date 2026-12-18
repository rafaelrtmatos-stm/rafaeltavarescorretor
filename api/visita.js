/**
 * Contador de visitas do site (instalado em 18/12/2026).
 * POST /api/visita { pagina, referrer } -> 204
 * Grava na tabela site_visitas do Supabase do Rumo ao Milhao.
 * Nao grava IP puro: visitante_hash e um hash diario anonimo
 * (IP + navegador + data + sal), so para contar visitante unico do dia.
 * A chave abaixo e a publica (anon), a mesma ja usada nas paginas do
 * site para ler os mapas; a tabela so aceita INSERT anonimo, sem leitura.
 */
const crypto = require('crypto');
const SB = 'https://uftxcwcryqpkfdfxzlno.supabase.co';
const KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVmdHhjd2NyeXFwa2ZkZnh6bG5vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2NzU2NjcsImV4cCI6MjA5NDI1MTY2N30.Jrxm0Clp5P2KamDKsDSmwB5GLsuP2rbySeWuHEIuqyI';
const SAL = process.env.SESSION_SECRET || 'site-visitas-rafael';

// Anti-spam (18/12/2026): teto por IP em memoria (por instancia) para
// ninguem inflar a contagem com robo. Cliente real fica muito abaixo.
const WINDOW_MS = 60 * 1000;
const MAX_VISITAS = 90;
const hits = new Map();
const tooMany = (ip) => {
  const now = Date.now();
  const a = hits.get(ip);
  if (!a || a.resetAt <= now) { hits.set(ip, { count: 1, resetAt: now + WINDOW_MS }); return false; }
  a.count += 1;
  return a.count > MAX_VISITAS;
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    if (!body || typeof body !== 'object') body = {};
    const pagina = String(body.pagina || '').slice(0, 200);
    if (!pagina.startsWith('/')) return res.status(204).end();
    const referrer = String(body.referrer || '').slice(0, 300) || null;
    const ua = String(req.headers['user-agent'] || '');
    if (/bot|crawl|spider|preview|facebookexternalhit|whatsapp/i.test(ua)) return res.status(204).end();
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    if (tooMany(ip)) return res.status(204).end();
    const dia = new Date().toISOString().slice(0, 10);
    const visitante_hash = crypto.createHash('sha256').update(ip + '|' + ua + '|' + dia + '|' + SAL).digest('hex').slice(0, 32);
    const dispositivo = /mobile|android|iphone|ipad/i.test(ua) ? 'mobile' : 'desktop';
    await fetch(SB + '/rest/v1/site_visitas', {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ pagina, referrer, dispositivo, visitante_hash })
    });
  } catch (e) { /* contador nunca quebra a pagina */ }
  return res.status(204).end();
};
