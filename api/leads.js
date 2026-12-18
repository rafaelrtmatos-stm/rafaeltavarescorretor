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

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  try {
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
    if (!b || typeof b !== 'object') b = {};
    const telefone = txt(b.telefone, 40);
    if (!telefone) return res.status(204).end();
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
      respostas_extras: (b.respostas_extras && typeof b.respostas_extras === 'object') ? b.respostas_extras : null,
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
