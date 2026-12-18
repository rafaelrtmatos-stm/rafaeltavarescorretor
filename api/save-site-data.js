/**
 * Salvar o conteudo do site pelo painel /admin (18/12/2026).
 * POST /api/save-site-data  (Authorization: Bearer <token do painel>)
 * Body: objeto SITE_DATA completo.
 *
 * Grava no Supabase (site_config, chave 'site_data') via RPC
 * salvar_site_config, que valida a senha do admin pelo hash.
 * A home le primeiro do Supabase e cai para /site_data.json se falhar,
 * entao salvar aqui publica na hora, sem token do GitHub no navegador.
 * Se GITHUB_TOKEN existir no ambiente, tambem sincroniza site_data.json
 * no repositorio (bonus; nao e necessario para publicar).
 */
const crypto = require('crypto');
const SB = 'https://uftxcwcryqpkfdfxzlno.supabase.co';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVmdHhjd2NyeXFwa2ZkZnh6bG5vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2NzU2NjcsImV4cCI6MjA5NDI1MTY2N30.Jrxm0Clp5P2KamDKsDSmwB5GLsuP2rbySeWuHEIuqyI';
const PANEL_PASSWORD = process.env.ADMIN_PANEL_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';

function verifyToken(token) {
  if (!SESSION_SECRET || !token || token.indexOf('.') === -1) return false;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!sig || sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8'));
    return p.role === 'panel' && p.exp > Date.now();
  } catch (e) { return false; }
}

async function syncGithub(data) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return false;
  const repo = 'rafaelrtmatos-stm/rafaeltavarescorretor';
  const headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
  const cur = await fetch(`https://api.github.com/repos/${repo}/contents/site_data.json`, { headers });
  if (!cur.ok) return false;
  const curJson = await cur.json();
  const content = Buffer.from(JSON.stringify(data, null, 2)).toString('base64');
  const put = await fetch(`https://api.github.com/repos/${repo}/contents/site_data.json`, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Admin: atualizar site_data.json', content, sha: curJson.sha })
  });
  return put.ok;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'metodo' });
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!verifyToken(token)) return res.status(401).json({ ok: false, error: 'sessao_invalida' });
  if (!PANEL_PASSWORD) return res.status(500).json({ ok: false, error: 'servidor_nao_configurado' });

  let data = req.body;
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { data = null; } }
  if (!data || typeof data !== 'object' || Array.isArray(data) || !data.config || !data.hero) {
    return res.status(400).json({ ok: false, error: 'dados_invalidos' });
  }
  if (JSON.stringify(data).length > 900000) {
    return res.status(413).json({ ok: false, error: 'dados_muito_grandes' });
  }
  data._ts = Date.now();

  const rpc = await fetch(SB + '/rest/v1/rpc/salvar_site_config', {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_senha: PANEL_PASSWORD, p_chave: 'site_data', p_valor: data })
  });
  if (!rpc.ok) {
    const txt = await rpc.text().catch(() => '');
    const senhaErrada = txt.indexOf('senha_invalida') !== -1;
    return res.status(senhaErrada ? 403 : 502).json({
      ok: false,
      error: senhaErrada ? 'senha_do_banco_diferente' : 'falha_ao_gravar'
    });
  }

  let github = false;
  try { github = await syncGithub(data); } catch (e) { github = false; }
  return res.status(200).json({ ok: true, publicado: 'supabase', github });
};
