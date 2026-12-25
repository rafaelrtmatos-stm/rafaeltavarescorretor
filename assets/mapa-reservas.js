/* Mapa de reservas (pedido do Rafael, 25/12/2026).
 * O mapa OFICIAL vem do cadastro do empreendimento. Quando o "Mapa de
 * reservas" está LIGADO no Rumo ao Milhão, o site mostra: azul só nos lotes
 * que ele reservou para vender, amarelo no que um cliente já reservou por
 * aqui, vermelho em todo o resto. Vendido no oficial é sempre vermelho.
 * Se a leitura falhar, NÃO cai para o oficial em silêncio: dá erro e a
 * página mantém o que já mostrava. */
(function (raiz) {
  function parte(v) { return String(v == null ? '' : v).trim().toUpperCase().replace(/^0+(?=\d)/, ''); }
  function chave(q, l) { return parte(q) + '-' + parte(l); }
  function vendido(st) { return st === 'vendido' || st === 'indisponivel'; }
  function situacao(oficial, noMapa) {
    if (vendido(oficial)) return 'vendido';
    if (noMapa === 'livre') return 'disponivel';
    if (noMapa === 'reservado') return 'reservado';
    return 'vendido';
  }
  // d = registro com pontos e/ou info; mapa = linha de mapas_reserva.
  function aplicar(d, mapa) {
    if (!d || !mapa || !mapa.ligado) return d;
    var lotes = mapa.lotes || {}, out = Object.assign({}, d);
    if (d.pontos) out.pontos = d.pontos.map(function (p) {
      return Object.assign({}, p, { status: situacao(p.status, lotes[chave(p.quadra, p.lote)]) });
    });
    if (d.info) {
      out.info = {};
      Object.keys(d.info).forEach(function (k) {
        var i = k.indexOf('-'), c = chave(k.slice(0, i), k.slice(i + 1));
        out.info[k] = Object.assign({}, d.info[k], { status: situacao((d.info[k] || {}).status, lotes[c]) });
      });
    }
    return out;
  }
  function buscar(id, sb, key) {
    return fetch(sb + '/rest/v1/mapas_reserva?empreendimento_id=eq.' + encodeURIComponent(id) + '&select=ligado,lotes', {
      headers: { apikey: key, Authorization: 'Bearer ' + key }, cache: 'no-store'
    }).then(function (r) {
      if (r.status === 404) return null; // tabela ainda não criada = desligado
      if (!r.ok) throw new Error('mapa_reservas_' + r.status);
      return r.json().then(function (x) { return (x && x[0]) || null; });
    });
  }
  // Junta a leitura do oficial com a do mapa de reservas.
  function comReservas(registro, id, sb, key) {
    return Promise.all([registro, buscar(id, sb, key)]).then(function (x) { return aplicar(x[0], x[1]); });
  }
  var api = { aplicar: aplicar, situacao: situacao, chave: chave, vendido: vendido, buscar: buscar, comReservas: comReservas };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.MapaReservas = api;
})(typeof window !== 'undefined' ? window : this);
