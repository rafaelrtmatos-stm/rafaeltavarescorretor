/**
 * RPCs do painel /admin via servidor (correcao de seguranca, 18/12/2026).
 * POST /api/admin-rpc  (Authorization: Bearer <token do painel>)
 * Body: { fn, params }
 *
 * Antes, o navegador guardava a senha do painel em texto puro no
 * localStorage e chamava as RPCs do Supabase direto com ela — qualquer
 * script na pagina ou pessoa com o aparelho pegava a senha definitiva.
 * Agora o navegador manda so o token de sessao (assinado, 12h) e quem
 * chama o Supabase com a senha e o servidor (ADMIN_PANEL_PASSWORD).
 * As RPCs permitidas sao uma lista fechada; p_senha vindo do navegador
 * e sempre ignorado/removido.
 */
const crypto = require('crypto');
const SB = 'https://uftxcwcryqpkfdfxzlno.supabase.co';
// Chave de servico (servidor apenas): as RPCs do painel nao sao mais
// chamaveis pelo navegador/anon — so este servidor, com a chave de
// servico, executa. Sem ela, cai para a publica (ambiente antigo).
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVmdHhjd2NyeXFwa2ZkZnh6bG5vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2NzU2NjcsImV4cCI6MjA5NDI1MTY2N30.Jrxm0Clp5P2KamDKsDSmwB5GLsuP2rbySeWuHEIuqyI';
const PANEL_PASSWORD = process.env.ADMIN_PANEL_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';

const ALLOWED = {
  visitas_resumo: ['p_periodo'],
  leads_listar: [],
  leads_atualizar: ['p_id', 'p_status', 'p_observacao'],
  leads_excluir: ['p_id'],
  salvar_site_config: ['p_chave', 'p_valor']
};

// Limite simples por IP (em memoria, por instancia): freia abuso do proxy.
const WINDOW_MS = 60 * 1000;
const MAX_CALLS = 120;
const calls = new Map();
const tooMany = (ip) => {
  const now = Date.now();
  const a = calls.get(ip);
  if (!a || a.resetAt <= now) { calls.set(ip, { count: 1, resetAt: now + WINDOW_MS }); return false; }
  a.count += 1;
  return a.count > MAX_CALLS;
};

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

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'metodo' });
  if (!PANEL_PASSWORD || !SESSION_SECRET) {
    return res.status(500).json({ ok: false, error: 'servidor_nao_configurado' });
  }
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!verifyToken(token)) return res.status(401).json({ ok: false, error: 'sessao_invalida' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (tooMany(ip)) return res.status(429).json({ ok: false, error: 'muitas_chamadas' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== 'object') return res.status(400).json({ ok: false, error: 'dados_invalidos' });

  const fn = String(body.fn || '');
  const allowedParams = ALLOWED[fn];
  if (!allowedParams) return res.status(400).json({ ok: false, error: 'funcao_nao_permitida' });

  const params = (body.params && typeof body.params === 'object') ? body.params : {};
  const rpcBody = { p_senha: PANEL_PASSWORD };
  for (const k of allowedParams) {
    if (Object.prototype.hasOwnProperty.call(params, k)) rpcBody[k] = params[k];
  }
  if (JSON.stringify(rpcBody).length > 900000) {
    return res.status(413).json({ ok: false, error: 'dados_muito_grandes' });
  }

  try {
    const rpc = await fetch(SB + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(rpcBody)
    });
    const txt = await rpc.text();
    if (!rpc.ok) {
      const senhaErrada = txt.indexOf('senha_invalida') !== -1;
      return res.status(senhaErrada ? 403 : 502).json({
        ok: false,
        error: senhaErrada ? 'senha_do_banco_diferente' : 'falha_na_rpc'
      });
    }
    let dados = null;
    try { dados = txt ? JSON.parse(txt) : null; } catch (e) { dados = null; }
    return res.status(200).json(dados);
  } catch (e) {
    return res.status(502).json({ ok: false, error: 'falha_na_rpc' });
  }
};
