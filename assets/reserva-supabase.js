// ── DADOS AO VIVO DE EMPREENDIMENTOS/LOTES (Supabase) ──────────────
// Lê a tabela "empreendimentos" do gerenciador (mesmo banco usado pelo
// sistema de vendas/contratos) e adapta para o formato que a página de
// reserva já espera: { cidades: [{ id, nome, empreendimentos: [...] }] }
(function () {
  var SUPABASE_URL = 'https://uftxcwcryqpkfdfxzlno.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_8Nj_F2sAuA871CEwIam75Q_2J1wuNuH';

  function normalizarNome(n) {
    return (n || '')
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  // Cidade vem do campo "cidade" do cadastro no Rumo ao Milhão.
  // Sem cidade preenchida, cai no palpite antigo pelo nome (padrão: Santarém).
  function inferirCidade(nomeNorm, cidadeCadastro) {
    var c = normalizarNome(cidadeCadastro).replace(/\s*[-\/,]?\s*(PA|PARA)$/, '').trim();
    if (c) {
      if (c.indexOf('ALENQUER') !== -1) return { id: 'alenquer', nome: 'Alenquer' };
      if (c.indexOf('MONTE ALEGRE') !== -1) return { id: 'monte-alegre', nome: 'Monte Alegre' };
      if (c.indexOf('SANTAREM') !== -1) return { id: 'santarem', nome: 'Santarém' };
      var nomeBonito = (cidadeCadastro || '').trim().toLowerCase().replace(/(^|\s)\S/g, function (l) { return l.toUpperCase(); });
      return { id: c.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), nome: nomeBonito };
    }
    if (nomeNorm.indexOf('ALENQUER') !== -1) return { id: 'alenquer', nome: 'Alenquer' };
    if (nomeNorm.indexOf('JUSSARAMIA') !== -1) return { id: 'monte-alegre', nome: 'Monte Alegre' };
    return { id: 'santarem', nome: 'Santarém' };
  }

  async function buscarEmpreendimentosAoVivo() {
    var url = SUPABASE_URL + '/rest/v1/empreendimentos?select=id,data,created_at';
    var res = await fetch(url, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + SUPABASE_KEY
      }
    });
    if (!res.ok) throw new Error('Erro ao buscar empreendimentos no Supabase: ' + res.status);
    var rows = await res.json();

    // Dedup por nome normalizado — mantém o registro mais recente de cada
    var porNome = new Map();
    rows.forEach(function (r) {
      var d = r.data || {};
      var nomeNorm = normalizarNome(d.nome);
      if (!nomeNorm) return;
      var atual = porNome.get(nomeNorm);
      if (!atual || new Date(r.created_at) > new Date(atual.created_at)) {
        porNome.set(nomeNorm, { created_at: r.created_at, data: d, id: r.id });
      }
    });

    var cidadesMap = new Map();

    porNome.forEach(function (item) {
      var d = item.data;
      var nomeNorm = normalizarNome(d.nome);
      var cidadeInfo = inferirCidade(nomeNorm, d.cidade);

      if (!cidadesMap.has(cidadeInfo.id)) {
        cidadesMap.set(cidadeInfo.id, { id: cidadeInfo.id, nome: cidadeInfo.nome, empreendimentos: [] });
      }

      // Deriva quadras e maior número de lote a partir de lotesInfo (fonte real)
      var lotesInfo = d.lotesInfo || {};
      var quadrasSet = new Set();
      var maiorLote = 0;
      Object.keys(lotesInfo).forEach(function (chave) {
        var partes = chave.split('-');
        if (partes.length >= 2) {
          quadrasSet.add(partes[0]);
          var n = parseInt(partes[1], 10);
          if (!isNaN(n) && n > maiorLote) maiorLote = n;
        }
      });

      var quadras = Array.from(quadrasSet).sort(function (a, b) {
        var na = parseInt(a, 10), nb = parseInt(b, 10);
        if (!isNaN(na) && !isNaN(nb)) return na - nb;
        return a.localeCompare(b);
      });

      if (quadras.length === 0) {
        // Fallback: usa a contagem de quadras salva, se não houver lotesInfo
        var qtd = parseInt(d.quadras, 10);
        quadras = !isNaN(qtd) && qtd > 0
          ? Array.from({ length: qtd }, function (_, i) { return String(i + 1); })
          : ['1'];
      }
      if (maiorLote === 0) maiorLote = 80; // fallback padrão

      // Disponibilidade REAL pelas bolinhas (mapaPontos = fonte única):
      // só entra no mapa quem está com a bolinha 'disponivel'. O
      // formulário de reserva usa isto pra NÃO mostrar lote
      // reservado/vendido/indisponível na escolha (redesign 02/01/2027).
      var pontos = Array.isArray(d.mapaPontos) ? d.mapaPontos : [];
      var dispMapa = {};
      pontos.forEach(function (pt) {
        if (!pt) return;
        if ((pt.status || 'disponivel') !== 'disponivel') return;
        var q = parseInt(pt.quadra, 10), l = parseInt(pt.lote, 10);
        var chave = (isNaN(q) ? String(pt.quadra).trim() : String(q)) + '-' + (isNaN(l) ? String(pt.lote).trim() : String(l));
        dispMapa[chave] = true;
      });

      cidadesMap.get(cidadeInfo.id).empreendimentos.push({
        id: item.id,
        nome: d.nome,
        quadras: quadras,
        lotes_padrao: maiorLote,
        temMapa: pontos.length > 0,
        dispMapa: dispMapa,
        valor_total_padrao: '',
        entrada_padrao: '',
        parcelas_padrao: '',
        valor_parcela_padrao: ''
      });
    });

    var cidades = Array.from(cidadesMap.values());
    cidades.forEach(function (c) {
      c.empreendimentos.sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
    });

    var ordem = ['santarem', 'alenquer', 'monte-alegre'];
    cidades.sort(function (a, b) {
      var ia = ordem.indexOf(a.id), ib = ordem.indexOf(b.id);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    return { cidades: cidades };
  }

  window.buscarEmpreendimentosAoVivo = buscarEmpreendimentosAoVivo;
})();
