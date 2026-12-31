/**
 * Ponte da reserva do site (23/12/2026) — decisão do Rafael:
 * POST /api/reservar-lote { empreendimento_id, empreendimento_nome, nome,
 *                           telefone, lotes: [{ quadra, lote }] }
 *
 * Quando o cliente envia o formulário de reserva (/reserva/), os lotes
 * escolhidos que hoje estão DISPONÍVEIS ficam AMARELOS (status "reservado")
 * automaticamente no cadastro-mãe (Supabase, tabela empreendimentos).
 * A situação é gravada nos DOIS lugares: na bolinha (data.mapaPontos —
 * a fonte que as telas leem, decisão do Rafael de 23/12/2026) e no
 * data.lotesInfo (chave "QUADRA-LOTE"), pra nunca divergirem.
 *
 * Regras (não mudar sem o Rafael):
 * - VERMELHO nunca é automático: lote já "reservado", "vendido",
 *   "indisponivel" ou qualquer outro status NÃO é sobrescrito — vira
 *   conflito registrado em site_leads (painel) e o envio do cliente
 *   segue normal (lead + WhatsApp).
 * - SEM prazo de expiração: o amarelo fica até o escritório mudar no Rumo.
 * - Só o status dos lotes do envio muda — na bolinha e no lotesInfo;
 *   todo o resto do JSON (precosRegras, demais campos, demais lotes)
 *   é preservado. A DISPONIBILIDADE também é lida da bolinha primeiro:
 *   sem bolinha pro lote, vale o status do lotesInfo.
 * - FAIXA DE PREÇO (página-loja do mapa, 23/12/2026): se o empreendimento
 *   usa precosRegras com "script" (ex.: Paes 2ª Etapa), lote DISPONÍVEL
 *   que não está em nenhuma faixa NÃO é marcado — vira conflito
 *   "sem_preco_definido" na resposta, pra página avisar o cliente.
 *   Empreendimento sem script em precosRegras não ganha essa checagem
 *   (comportamento legado). O preço NUNCA vem do cliente: é sempre o
 *   que está no cadastro.
 *
 * - MAPA DE RESERVAS (25/12/2026): ligado no Rumo, quem manda no site é
 *   ele. O lote precisa estar AZUL lá (e não vendido no oficial); aqui ele
 *   passa a 'reservado' nesse mapa numa gravação condicionada à versão —
 *   dois clientes ao mesmo tempo, só o primeiro leva. No oficial continua
 *   como antes: disponível vira reservado; os outros status não mudam.
 *
 * A tabela empreendimentos só tem SELECT público (RLS), então a escrita
 * é só aqui no servidor, com SUPABASE_SERVICE_ROLE_KEY (mesmo padrão de
 * api/admin-rpc.js e api/save-site-data.js). Se a gravação falhar, o
 * cliente NÃO é travado: a falha é registrada em site_leads e a página
 * abre o WhatsApp igual.
 */
const MR = require('../assets/mapa-reservas.js');
const SB = 'https://uftxcwcryqpkfdfxzlno.supabase.co';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVmdHhjd2NyeXFwa2ZkZnh6bG5vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2NzU2NjcsImV4cCI6MjA5NDI1MTY2N30.Jrxm0Clp5P2KamDKsDSmwB5GLsuP2rbySeWuHEIuqyI';

const txt = (v, max) => (v == null ? '' : String(v).slice(0, max || 300));

// Anti-abuso: limite por IP em memória (por instância), igual ao leads.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_CALLS = 10;
const hits = new Map();
const tooMany = (ip) => {
  const now = Date.now();
  const a = hits.get(ip);
  if (!a || a.resetAt <= now) { hits.set(ip, { count: 1, resetAt: now + WINDOW_MS }); return false; }
  a.count += 1;
  return a.count > MAX_CALLS;
};

// Mesma normalização de chave do Rumo (motor.ts > chaveLote):
// número perde o zero à esquerda ("01" -> "1"); texto fica como está.
function chaveLote(quadra, lote) {
  const q = parseInt(String(quadra), 10);
  const l = parseInt(String(lote), 10);
  return (Number.isNaN(q) ? String(quadra).trim() : String(q)) + '-' +
         (Number.isNaN(l) ? String(lote).trim() : String(l));
}

// O cliente levou o lote pelo link: na bolinha fica que já tem cliente, com
// a data (31/12/2026). Sem nome nem telefone: a bolinha é pública.
function reservarPeloSite(ponto) {
  const agora = new Date().toISOString();
  ponto.historico = (Array.isArray(ponto.historico) ? ponto.historico : []).concat({
    tipo: 'alteracao_status', de: ponto.status || 'disponivel', para: 'reservado', usuario: 'Cliente do site', data: agora, origem: 'site'
  });
  ponto.status = 'reservado';
  ponto.reserva = { para: 'cliente', dono: 'Cliente do site', em: agora, por: 'site', origem: 'site' };
  ponto.atualizadoEm = agora;
  delete ponto.reservaVencida;
}

const parteOk = (v) => /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,11}$/.test(v);

// Reserva os lotes no mapa de reservas. Devolve null se ele está desligado,
// ou o Set das chaves que ficaram com este cliente.
async function pegarNoMapaReservas(empId, chaves, headers) {
  const url = SB + '/rest/v1/mapas_reserva?empreendimento_id=eq.' + encodeURIComponent(empId);
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const r = await fetch(url + '&select=ligado,lotes,versao', { headers });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('mapa_reservas_' + r.status);
    const m = (await r.json())[0];
    if (!m || !m.ligado) return null;
    const lotes = Object.assign({}, m.lotes);
    const meus = chaves.filter((k) => lotes[k] === 'livre');
    if (!meus.length) return new Set();
    meus.forEach((k) => { lotes[k] = 'reservado'; });
    const g = await fetch(url + '&versao=eq.' + m.versao, {
      method: 'PATCH',
      headers: Object.assign({}, headers, { Prefer: 'return=representation' }),
      body: JSON.stringify({ lotes, versao: m.versao + 1, atualizado_em: new Date().toISOString(), atualizado_por: 'site' })
    });
    if (!g.ok) throw new Error('mapa_reservas_gravacao_' + g.status);
    if ((await g.json()).length) return new Set(meus);
    // Outra gravação passou na frente: lê de novo e confere.
  }
  throw new Error('mapa_reservas_ocupado');
}

// Linha do mapa de reservas com a configuração (pacote automático,
// 27/12/2026): a ponte lê UMA vez e decide o caminho — Automático
// ligado muda a elegibilidade; Reservar automático dispara o aviso
// pro Rumo no fim. Falha aqui nunca trava o cliente: sem a linha,
// vale o comportamento de sempre.
async function lerLinhaMapaReservas(empId, headers) {
  const url = SB + '/rest/v1/mapas_reserva?empreendimento_id=eq.' + encodeURIComponent(empId) + '&select=ligado,lotes,config';
  const r = await fetch(url, { headers });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('mapa_reservas_' + r.status);
  const m = (await r.json())[0];
  if (!m) return null;
  return { ligado: !!m.ligado, lotes: m.lotes || {}, config: MR.configDe(m) };
}

// RESERVAR AUTOMÁTICO (27/12/2026): avisa o Rumo (fogo-e-esquece) que
// uma reserva foi concluída, pra ele postar a marcação no grupo e
// mandar o cartão Pix pro cliente — SÓ se a opção estiver ligada lá
// (o Rumo confere de novo antes de fazer qualquer coisa). O segredo
// fica guardado na configuração compartilhada e só é lido aqui no
// servidor. Nada disto trava nem atrasa a resposta ao cliente.
let segredoAutoCache = { valor: '', ate: 0 };
async function dispararAutomatico(dados) {
  try {
    if (!segredoAutoCache.valor || segredoAutoCache.ate < Date.now()) {
      const h = { apikey: KEY, Authorization: 'Bearer ' + KEY };
      const r = await fetch(SB + '/rest/v1/app_config?user_id=eq.shared&select=data', { headers: h });
      if (!r.ok) return;
      const rows = await r.json();
      const seg = rows && rows[0] && rows[0].data && rows[0].data.reservaAutomaticaSegredo;
      if (!seg || String(seg).length < 16) return;
      segredoAutoCache = { valor: String(seg), ate: Date.now() + 10 * 60 * 1000 };
    }
    fetch('https://www.rumoaomilhao.imb.br/api/reserva-automatica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-reserva-automatica-segredo': segredoAutoCache.valor },
      body: JSON.stringify(dados)
    }).catch(() => {});
  } catch (e) { /* automático nunca quebra a reserva */ }
}

// Guarda o cadastro da reserva (26/12/2026) para o Rafael continuar a
// venda no Rumo pelo link da mensagem. A tabela só abre com a chave do
// servidor. O código nasce na página do cliente. Nunca trava o envio.
async function guardarReserva(b, empId, lotes) {
  const codigo = String(b.codigo || '');
  const mensagem = txt(b.cadastro, 3000);
  if (!/^[a-z0-9]{24}$/.test(codigo) || !mensagem) return;
  const h = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
  const url = SB + '/rest/v1/reservas_site';
  const nome = txt(b.nome, 160).replace(/[<>]/g, '').trim() || 'Cliente do site';
  try {
    const p = { method: 'PATCH', headers: Object.assign({}, h, { Prefer: 'return=representation' }), body: JSON.stringify(Object.assign({ nome, mensagem }, lotes && lotes.length ? { lotes } : {})) };
    const u = await fetch(url + '?codigo=eq.' + codigo + '&empreendimento_id=eq.' + encodeURIComponent(empId) + '&situacao=eq.aberta&select=codigo', p);
    if (u.ok && (await u.json()).length) return;
    const g = await fetch(url, { method: 'POST', headers: Object.assign({}, h, { Prefer: 'return=minimal' }), body: JSON.stringify({ codigo, empreendimento_id: empId, lotes: lotes || [], nome, mensagem }) });
    if (!g.ok) console.error('[reserva] cadastro nao guardado: ' + g.status);
  } catch (e) { console.error('[reserva] cadastro nao guardado'); }
}

async function registrarAviso(lead, texto) {
  try {
    await fetch(SB + '/rest/v1/site_leads', {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        nome: lead.nome || 'Cliente Reserva',
        telefone: lead.telefone || null,
        empreendimento: lead.empreendimento_nome || null,
        origem_url: 'https://www.rafaeltavarescorretor.com.br/reserva/',
        objetivo: txt('Reserva de Lote — ' + texto, 300),
        respostas_extras: { ponte_reserva: txt(texto, 300) },
        status: 'Novo'
      })
    });
  } catch (e) { /* aviso nunca quebra o envio */ }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, erro: 'metodo' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  if (!b || typeof b !== 'object') b = {};

  // Campo armadilha (igual ao leads): formulário real não tem este campo.
  if (b.site_extra_check) return res.status(204).end();

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (tooMany(ip)) return res.status(429).json({ ok: false, erro: 'muitas_tentativas' });

  const empId = txt(b.empreendimento_id, 60).trim();
  const lead = {
    nome: txt(b.nome, 160),
    telefone: txt(b.telefone, 40),
    empreendimento_nome: txt(b.empreendimento_nome, 160)
  };
  const lotesIn = Array.isArray(b.lotes) ? b.lotes.slice(0, 10) : [];

  if (!/^[A-Za-z0-9-]{1,60}$/.test(empId) || lotesIn.length === 0) {
    return res.status(400).json({ ok: false, erro: 'dados_invalidos' });
  }
  const pedidos = [];
  for (const l of lotesIn) {
    const q = txt(l && l.quadra, 12).trim();
    const n = txt(l && l.lote, 12).trim();
    if (!parteOk(q) || !parteOk(n)) return res.status(400).json({ ok: false, erro: 'lote_invalido' });
    pedidos.push({ quadra: q, lote: n, chave: chaveLote(q, n), chaveCrua: q + '-' + n });
  }

  const headers = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };

  // O cliente tirou os lotes que já estavam reservados e seguiu: os outros
  // já estão marcados, só o cadastro muda.
  if (b.so_cadastro === true) {
    await guardarReserva(b, empId, null);
    return res.status(200).json({ ok: true });
  }

  try {
    let marcados = [];
    let conflitos = [];
    let soNoMapa = [];
    let levados = [];
    let doMapa; // o mapa de reservas é consultado uma vez só
    // Pacote automático (27/12/2026): a linha do mapa de reservas diz
    // o caminho. Automático ligado (com o mapa ligado) troca a
    // elegibilidade pela classificação do oficial; desligado, TUDO
    // segue exatamente como sempre foi.
    const cfgMapa = await lerLinhaMapaReservas(empId, headers).catch(() => null);
    const autoOn = !!(cfgMapa && cfgMapa.ligado && cfgMapa.config.automatico);
    if (autoOn) doMapa = null; // no Automático não há tomada na lista manual
    const classes = new Map(); // chave do pedido → classe (livre/dele/outro/vendido) antes de marcar
    const entradaPorFaixa = new Map(); // chave → entrada da faixa (preenchido na tentativa que grava)
    // Trava de versão (igual ao Rumo): grava só se o cadastro ainda for o
    // que foi lido. Se outra gravação passou na frente, lê e decide de novo.
    for (let tentativa = 0; ; tentativa++) {
    if (tentativa >= 5) throw new Error('cadastro_ocupado');
    // 1) Lê o registro atual (mesma fonte ao vivo da página de reserva).
    const rGet = await fetch(SB + '/rest/v1/empreendimentos?id=eq.' + encodeURIComponent(empId) + '&select=id,data', { headers });
    if (!rGet.ok) throw new Error('leitura_' + rGet.status);
    const rows = await rGet.json();
    if (!rows || !rows.length || !rows[0].data) {
      await registrarAviso(lead, 'PONTE RESERVA: empreendimento não encontrado (' + empId + ')');
      return res.status(404).json({ ok: false, erro: 'empreendimento_nao_encontrado' });
    }
    const data = rows[0].data;
    const lotesInfo = (data.lotesInfo && typeof data.lotesInfo === 'object') ? data.lotesInfo : {};
    const pontos = Array.isArray(data.mapaPontos) ? data.mapaPontos : [];

    // Faixas de preço pelo "script" de precosRegras — mesma derivação da
    // folha do mapa (/mapa-paes-2-etapa/): "Q8:1.2.3. Q9:..." vira o
    // conjunto de chaves "8-1", "8-2"... Sem script, sem checagem.
    const faixaSet = new Set();
    const faixaEntrada = new Map(); // chave → valor da entrada da faixa
    const regras = Array.isArray(data.precosRegras) ? data.precosRegras : [];
    for (const r of regras) {
      const script = String((r && r.script) || '');
      const reFaixa = /Q\s*(\d+)\s*:\s*([0-9][0-9.]*)/g;
      let mf;
      while ((mf = reFaixa.exec(script)) !== null) {
        const qf = String(parseInt(mf[1], 10));
        for (const lf of mf[2].split('.')) {
          if (lf) {
            const fk = qf + '-' + String(parseInt(lf, 10));
            faixaSet.add(fk);
            const ent = Number(r && r.entrada);
            if (Number.isFinite(ent) && ent > 0 && !faixaEntrada.has(fk)) { faixaEntrada.set(fk, ent); entradaPorFaixa.set(fk, ent); }
          }
        }
      }
    }
    const usaFaixas = faixaSet.size > 0;

    // 2) Decide lote a lote: só amarela o que hoje está disponível.
    // A disponibilidade é lida da BOLINHA (mapaPontos) primeiro — é ela
    // que as telas mostram; sem bolinha pro lote, vale o lotesInfo.
    marcados = [];
    const marcadosPontos = []; // chaves das bolinhas marcadas (conferência)
    conflitos = [];
    const semPreco = (p) => usaFaixas && !faixaSet.has(p.chave) && !faixaSet.has(p.chaveCrua);
    const oficialDe = (p) => {
      const pt = pontos.find((x) => MR.chave(x && x.quadra, x && x.lote) === MR.chave(p.quadra, p.lote));
      return pt ? (pt.status || 'disponivel') : ((lotesInfo[p.chave] || lotesInfo[p.chaveCrua] || {}).status || null);
    };
    // Só tenta no mapa de reservas o que não está vendido e tem preço.
    const candidatos = pedidos.filter((p) => oficialDe(p) && !MR.vendido(oficialDe(p)) && !semPreco(p));
    if (doMapa === undefined) doMapa = await pegarNoMapaReservas(empId, candidatos.map((p) => MR.chave(p.quadra, p.lote)), headers);
    soNoMapa = []; // já reservados no oficial: lá não muda nada
    levados = []; // reservas dele à venda que este cliente levou
    const chaveDoPonto = (pt) => (pt && pt.key) || ((pt && pt.quadra) + '-' + (pt && pt.lote));
    for (const p of pedidos) {
      // Acha a chave real no cadastro (normalizada ou crua).
      let chave = null;
      if (Object.prototype.hasOwnProperty.call(lotesInfo, p.chave)) chave = p.chave;
      else if (p.chaveCrua !== p.chave && Object.prototype.hasOwnProperty.call(lotesInfo, p.chaveCrua)) chave = p.chaveCrua;

      const ponto = pontos.find((pt) => {
        const k = chaveDoPonto(pt);
        return k === p.chave || k === p.chaveCrua;
      });

      let statusAtual = null;
      if (ponto) {
        statusAtual = ponto.status || 'disponivel';
        if (!chave) chave = p.chave;
      } else if (chave) {
        statusAtual = (lotesInfo[chave] && lotesInfo[chave].status) || null;
      }
      if (statusAtual == null) {
        conflitos.push({ lote: p.chave, motivo: 'lote_nao_encontrado' });
        continue;
      }
      // Classe do lote ANTES de qualquer marcação (o Rumo usa pra
      // separar o que era livre do que era reserva dele).
      const classePedido = MR.classificar(ponto || (chave ? lotesInfo[chave] : null) || {}, Date.now());
      classes.set(p.chave, classePedido);
      if (autoOn) {
        // AUTOMÁTICO: quem manda é a classificação do oficial.
        if (classePedido === 'vendido') {
          conflitos.push({ lote: p.chave, motivo: 'ja_' + String(statusAtual).replace(/[^a-z-]/gi, '') });
          continue;
        }
        // Reserva de outro corretor, ou dele que já tem cliente: não passa.
        if (classePedido === 'outro' || classePedido === 'cliente') {
          conflitos.push({ lote: p.chave, motivo: 'ja_reservado' });
          continue;
        }
        if (classePedido === 'dele') {
          // Reserva ativa dele: só passa com "Vender meus reservados"
          // — e aí o lote passa a ter cliente (vermelho no link): antes
          // ele seguia azul e outro cliente podia reservar o mesmo lote.
          if (cfgMapa.config.venderMeusReservados && ponto) { reservarPeloSite(ponto); levados.push(chave); }
          else if (cfgMapa.config.venderMeusReservados) soNoMapa.push(chave);
          else conflitos.push({ lote: p.chave, motivo: 'reservado_corretor' });
          continue;
        }
        if (semPreco(p)) {
          conflitos.push({ lote: p.chave, motivo: 'sem_preco_definido' });
          continue;
        }
        // livre: cai pra marcação normal logo abaixo (doMapa é null
        // no Automático e o status é 'disponivel').
      }
      if (doMapa) {
        if (semPreco(p) && !MR.vendido(statusAtual)) {
          conflitos.push({ lote: p.chave, motivo: 'sem_preco_definido' });
          continue;
        }
        if (!doMapa.has(MR.chave(p.quadra, p.lote))) {
          conflitos.push({ lote: p.chave, motivo: 'fora_do_mapa_de_reservas' });
          continue;
        }
        if (statusAtual !== 'disponivel') { soNoMapa.push(chave); continue; }
      }
      // No Automático, lote livre com reserva VENCIDA ainda está
      // 'reservado' no papel — a classificação manda e ele é marcado
      // de novo pro cliente (a reserva velha já era).
      const autoLivre = autoOn && classePedido === 'livre';
      if (statusAtual !== 'disponivel' && !autoLivre) {
        conflitos.push({ lote: p.chave, motivo: 'ja_' + String(statusAtual).replace(/[^a-z-]/gi, '') });
        continue;
      }
      if (usaFaixas && !faixaSet.has(p.chave) && !faixaSet.has(p.chaveCrua)) {
        // Disponível mas sem preço definido no cadastro: não vende pela
        // página — a página avisa o cliente e o lote fica como está.
        conflitos.push({ lote: p.chave, motivo: 'sem_preco_definido' });
        continue;
      }
      // Marca nos DOIS lugares: na bolinha (fonte) e no lotesInfo
      // (espelho), preservando os demais campos de cada um.
      if (ponto) { reservarPeloSite(ponto); marcadosPontos.push(chaveDoPonto(ponto)); }
      const anterior = (chave && lotesInfo[chave]) ? lotesInfo[chave] : {};
      lotesInfo[chave] = Object.assign({}, anterior, { status: 'reservado' });
      marcados.push(chave);
    }

    // 3) Grava só se algo mudou — preservando todo o resto do JSON.
    if (marcados.length + levados.length > 0) {
      data.lotesInfo = lotesInfo;
      const lida = data._versao;
      data._versao = (Number.isInteger(lida) ? lida : 0) + 1;
      const seForAMesma = '&data-%3E%3E_versao=' + (Number.isInteger(lida) ? 'eq.' + lida : 'is.null');
      const rPatch = await fetch(SB + '/rest/v1/empreendimentos?id=eq.' + encodeURIComponent(empId) + seForAMesma, {
        method: 'PATCH',
        headers: Object.assign({}, headers, { Prefer: 'return=representation' }),
        body: JSON.stringify({ data })
      });
      if (!rPatch.ok) throw new Error('gravacao_' + rPatch.status);
      const gravados = await rPatch.json();
      if (!gravados || !gravados.length) continue; // outra gravação passou na frente

      // Confere a gravação relendo o status dos lotes marcados —
      // no lotesInfo E nas bolinhas.
      const conf = (gravados[0].data && gravados[0].data.lotesInfo) || {};
      const confPontos = (gravados[0].data && Array.isArray(gravados[0].data.mapaPontos)) ? gravados[0].data.mapaPontos : [];
      const naoConfirmados = marcados.filter((k) => !conf[k] || conf[k].status !== 'reservado');
      const pontosNaoConfirmados = marcadosPontos.filter((k) => {
        const pt = confPontos.find((x) => chaveDoPonto(x) === k);
        return !pt || pt.status !== 'reservado';
      });
      if (naoConfirmados.length || pontosNaoConfirmados.length) throw new Error('gravacao_nao_confirmada');
    }

    break;
    }

    await guardarReserva(b, empId, marcados.concat(soNoMapa, levados).map((k) => { const i = k.indexOf('-'); return chaveLote(k.slice(0, i), k.slice(i + 1)); }));

    // RESERVAR AUTOMÁTICO (27/12/2026): avisa o Rumo dos lotes que
    // este cliente levou — livres (marcados agora) separados das
    // reservas dele (soNoMapa com classe 'dele'). O Rumo confere a
    // opção de novo antes de postar no grupo ou mandar o Pix.
    if (cfgMapa && cfgMapa.config.reservarAutomatico && /^[a-z0-9]{24}$/.test(String(b.codigo || ''))) {
      const normK = (k) => { const i = k.indexOf('-'); return chaveLote(k.slice(0, i), k.slice(i + 1)); };
      const dele = soNoMapa.concat(levados).map(normK).filter((k) => classes.get(k) === 'dele');
      const livres = marcados.map(normK);
      if (livres.length || dele.length) {
        let entrada = 0;
        for (const k of livres.concat(dele)) entrada += entradaPorFaixa.get(k) || 0;
        dispararAutomatico({
          codigo: String(b.codigo),
          empreendimento_id: empId,
          telefone: lead.telefone,
          nome: lead.nome,
          livres,
          dele,
          entrada: entrada > 0 ? entrada : null
        });
      }
    }

    // 4) Conflitos ficam registrados pro escritório (o cliente segue o fluxo).
    if (conflitos.length > 0) {
      const lista = conflitos.map((c) => 'Q' + c.lote.replace('-', ' L') + ' (' + c.motivo + ')').join('; ');
      await registrarAviso(lead, 'CONFLITO na reserva pelo site: ' + lista);
    }

    return res.status(200).json({ ok: true, marcados: marcados.concat(soNoMapa, levados), conflitos });
  } catch (e) {
    // Falha de gravação NÃO trava o cliente: registra e responde o erro.
    await guardarReserva(b, empId, null);
    await registrarAviso(lead, 'FALHA na ponte da reserva (' + String(e && e.message || 'erro') + ') — lotes pedidos: ' + pedidos.map((p) => p.chave).join(', '));
    return res.status(502).json({ ok: false, erro: 'gravacao_falhou', detalhe: String(e && e.message || '') });
  }
};
