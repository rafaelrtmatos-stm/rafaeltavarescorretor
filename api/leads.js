/**
 * Receber leads do formulario/chat do site (18/12/2026).
 * POST /api/leads { nome, telefone, empreendimento, ... } -> 204
 * Grava na tabela site_leads do Supabase (insert anonimo via RLS).
 * A leitura/gestao e feita no painel /admin via RPC com senha
 * (leads_listar / leads_atualizar / leads_excluir); aqui nao ha leitura.
 */
const SB = 'https://uftxcwcryqpkfdfxzlno.supabase.co';
const KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVmdHhjd2NyeXFwa2ZkZnh6bG5vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2NzU2NjcsImV4cCI6MjA5NDI1MTY2N30.Jrxm0Clp5P2KamDKsDSmwB5GLsuP2rbySeWuHEIuqyI';

const txt = (v, max) => (v == null ? null : String(v).slice(0, max || 300));

// Anti-spam (18/12/2026): limite por IP em memoria (por instancia) e
// validacao de telefone. Sem captcha para nao travar o cliente real.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_LEADS = 10;
const hits = new Map();
const tooMany = (ip) => {
  const now = Date.now();
  const a = hits.get(ip);
  if (!a || a.resetAt <= now) { hits.set(ip, { count: 1, resetAt: now + WINDOW_MS }); return false; }
  a.count += 1;
  return a.count > MAX_LEADS;
};
// Telefone BR: 10 ou 11 digitos (com DDD), aceita 55 na frente.
const telefoneValido = (t) => {
  let d = String(t || '').replace(/\D/g, '');
  if (d.startsWith('55') && d.length > 11) d = d.slice(2);
  return d.length === 10 || d.length === 11;
};
// respostas_extras com teto: objeto simples, texto curto por campo.
const extrasOk = (v) => {
  if (v == null) return null;
  if (typeof v !== 'object' || Array.isArray(v)) return null;
  try {
    if (JSON.stringify(v).length > 4000) return null;
  } catch (e) { return null; }
  const out = {};
  for (const k of Object.keys(v).slice(0, 30)) {
    const val = v[k];
    out[String(k).slice(0, 80)] = (val == null || typeof val === 'object') ? '' : String(val).slice(0, 300);
  }
  return out;
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  try {
    let raw = req.body;
    if (typeof raw === 'string' && raw.length > 20000) return res.status(204).end();
    let b = raw;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
    if (!b || typeof b !== 'object') b = {};
    // Campo armadilha: formulario real nao tem este campo; robo preenche.
    if (b.site_extra_check) return res.status(204).end();
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    if (tooMany(ip)) return res.status(204).end();
    const telefone = txt(b.telefone, 40);
    if (!telefone || !telefoneValido(telefone)) return res.status(204).end();
    const lead = {
      nome: txt(b.nome, 160) || 'Cliente Interessado',
      telefone,
      empreendimento: txt(b.empreendimento, 160),
      empreendimento_slug: txt(b.empreendimento_slug, 80),
      origem_url: txt(b.origem_url, 500),
      objetivo: txt(b.objetivo, 300),
      planejamento_compra: txt(b.planejamento_compra, 300),
      forma_pagamento: txt(b.forma_pagamento, 160),
      quer_visitar: !!b.quer_visitar,
      data_visita: txt(b.data_visita, 60),
      periodo_visita: txt(b.periodo_visita, 60),
      horario_visita: txt(b.horario_visita, 60),
      respostas_extras: extrasOk(b.respostas_extras),
      whatsapp_enviado: !!b.whatsapp_enviado,
      status: 'Novo'
    };
    await fetch(SB + '/rest/v1/site_leads', {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(lead)
    });
  } catch (e) { /* lead nunca quebra a pagina do cliente */ }
  return res.status(204).end();
};
