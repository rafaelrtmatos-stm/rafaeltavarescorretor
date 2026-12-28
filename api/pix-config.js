/**
 * Pix em FONTE ÚNICA (regra do Rafael, 27/12/2026): a chave e o
 * beneficiário moram NUM LUGAR SÓ — a configuração do Rumo
 * (app_config compartilhada, Configurações → Pix). Esta ponte lê de
 * lá e entrega só o que a página de reserva mostra no cartão
 * (chave, nome e cidade — os mesmos dados impressos no cartão).
 * Trocar a chave no Rumo muda aqui, no cartão do fim do cadastro e
 * nos recibos, tudo ao mesmo tempo. Nada de chave escrita no código.
 */
const SB = 'https://uftxcwcryqpkfdfxzlno.supabase.co';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';

function normalizarChavePix(chave) {
  const c = String(chave || '').trim();
  if (c.includes('@')) return c.toLowerCase();
  const d = c.replace(/\D/g, '');
  if (d.length === 14) return d;
  if (d.length === 11 && !c.includes('(')) return d;
  if (c.startsWith('+')) return '+' + d;
  if (d.length === 10 || d.length === 11) return '+55' + d;
  return c;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ ok: false, erro: 'metodo' });
  if (!KEY) return res.status(503).json({ ok: false, erro: 'sem_chave_servidor' });
  try {
    const r = await fetch(SB + '/rest/v1/app_config?user_id=eq.shared&select=data', {
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY }
    });
    if (!r.ok) throw new Error('app_config_' + r.status);
    const rows = await r.json();
    const cfg = (rows && rows[0] && rows[0].data) || {};
    // Mesmos aliases da normalização do app (canônico → legado).
    const chave = String(cfg.chavePix || cfg.pixChave || '').trim();
    if (!chave) return res.status(404).json({ ok: false, erro: 'pix_nao_configurado' });
    return res.status(200).json({
      ok: true,
      chaveExibicao: chave,
      chavePayload: normalizarChavePix(chave),
      nome: String(cfg.nomeBeneficiario || cfg.pixNome || cfg.razaoSocial || cfg.bancoTitular || '').trim(),
      nomeCartao: String(cfg.nomeFantasia || cfg.bancoNomeFantasia || '').trim(),
      cidade: String(cfg.cidadeBeneficiario || cfg.pixCidade || 'Santarém').trim()
    });
  } catch (e) {
    return res.status(502).json({ ok: false, erro: 'leitura_falhou' });
  }
};
