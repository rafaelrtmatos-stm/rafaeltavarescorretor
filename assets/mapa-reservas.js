/* Mapa de reservas (pedido do Rafael, 25/12/2026).
 * O mapa OFICIAL vem do cadastro do empreendimento. Quando o "Mapa de
 * reservas" está LIGADO no Rumo ao Milhão, o site mostra: azul só nos lotes
 * que ele reservou para vender, amarelo no que um cliente já reservou por
 * aqui, vermelho em todo o resto. Vendido no oficial é sempre vermelho.
 * Se a leitura falhar, NÃO cai para o oficial em silêncio: dá erro e a
 * página mantém o que já mostrava.
 *
 * AUTOMÁTICO (pacote do Rafael, 27/12/2026): com a opção ligada no Rumo,
 * o mapa do cliente se deriva do mapa oficial, sem lista escolhida:
 *   livre (ninguém reservou, ou a reserva VENCEU) → azul, clicável;
 *   vendido → vermelho;
 *   reserva ativa de OUTRO corretor (ou sem autor) → vermelho;
 *   reserva DELE (Rafael) para vender → AZUL quando "Vender meus
 *   reservados" está ligado, senão PRETO (protegida);
 *   reserva DELE que já tem cliente → vermelho, sempre (31/12/2026).
 * A classificação é a MESMA conta do servidor (Rumo,
 * server/mapaReservas.ts > classificarPontoCliente) — os dois lados
 * decidem igual. Com o Automático desligado, nada disto muda. */
(function (raiz) {
  function parte(v) { return String(v == null ? '' : v).trim().toUpperCase().replace(/^0+(?=\d)/, ''); }
  function chave(q, l) { return parte(q) + '-' + parte(l); }
  function vendido(st) { return st === 'vendido' || st === 'indisponivel'; }

  // ── Classificação (espelho de server/mapaReservas.ts) ───────
  function normNome(v) {
    return String(v == null ? '' : v).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  }
  function ehDoRafael(nome) { return /^(rafael tavares|rafaelrtmatos@)/.test(normNome(nome)); }
  function ms(v) { return Date.parse(String(v == null ? '' : v)); }
  // Última reserva de verdade do registro (bolinha: historico com
  // "para"; ficha: historicoStatus com "novoStatus"). O carimbo do
  // vencimento (motivo prazo_vencido) não conta como reserva nova, nem o
  // post no grupo de uma reserva que já era do painel (fundidaComCadastro).
  function ultimaReserva(reg) {
    var hist = (reg && (reg.historico || reg.historicoStatus)) || [], fundida = null;
    for (var i = hist.length - 1; i >= 0; i--) {
      var h = hist[i];
      if (!h || h.motivo === 'prazo_vencido') continue;
      var para = String((h.para != null ? h.para : h.novoStatus) || '').trim().toLowerCase();
      if (para === 'reservado') {
        var r = { usuario: h.usuario || h.corretor || null, data: h.data || null, origem: h.origem || null };
        if (!h.fundidaComCadastro) return r;
        fundida = fundida || r;
      } else if (para && fundida) return fundida;
    }
    return fundida;
  }
  // A escolha do painel (31/12/2026): de quem é a reserva e para quê
  // ('cliente' = já tem cliente; 'vender' = para oferecer). Só vale se for
  // a da reserva atual.
  function reservaDoPainel(reg) {
    var r = reg && reg.reserva;
    if (!r || (r.para !== 'cliente' && r.para !== 'vender') || !isFinite(ms(r.em))) return null;
    if (String(reg.status || '').trim().toLowerCase() !== 'reservado') return null;
    var ult = ultimaReserva(reg), t = ms(ult && ult.data);
    return isFinite(t) && t > ms(r.em) + 2000 ? null : r;
  }
  function ehDele(r) { return r.origem === 'site' || ehDoRafael(r.dono); }
  // As dele não vencem; as dos outros corretores valem 24 horas.
  function reservaVencida(reg, agoraMs) {
    var dia = 24 * 3600 * 1000, painel = reservaDoPainel(reg);
    if (painel) return !ehDele(painel) && agoraMs - ms(painel.em) > dia;
    var rv = reg && reg.reservaVencida, ult = ultimaReserva(reg);
    if (rv && (!ult || !ult.data || !rv.marcadaEm || ms(ult.data) <= ms(rv.marcadaEm))) return true;
    if (ult && ult.data && ult.origem === 'monitoramento' && !ehDoRafael(ult.usuario)) {
      var t = ms(ult.data);
      if (isFinite(t) && agoraMs - t > dia) return true;
    }
    return false;
  }
  // 'livre' | 'dele' (para vender) | 'cliente' (dele, já tem cliente) |
  // 'outro' | 'vendido'
  function classificar(reg, agoraMs) {
    var agora = agoraMs || Date.now();
    var st = String((reg && reg.status) || 'disponivel').trim().toLowerCase();
    if (vendido(st) || st === 'bloqueado') return 'vendido';
    if (st !== 'reservado') return 'livre';
    if (reservaVencida(reg, agora)) return 'livre';
    var painel = reservaDoPainel(reg);
    if (painel) return ehDele(painel) ? (painel.para === 'vender' ? 'dele' : 'cliente') : 'outro';
    var ult = ultimaReserva(reg);
    var dono = (ult && ult.usuario) || (reg.reservaVencida && reg.reservaVencida.corretor) || null;
    if (!ehDoRafael(dono)) return 'outro';
    // Anunciou no grupo como vendido: já tem cliente.
    return ult && ult.origem === 'monitoramento' ? 'cliente' : 'dele';
  }
  function configDe(mapa) {
    var c = (mapa && mapa.config) || {};
    return {
      automatico: c.automatico === true,
      venderMeusReservados: c.venderMeusReservados === true,
      reservarAutomatico: c.reservarAutomatico === true
    };
  }
  // Situação que a página enxerga no modo Automático.
  function situacaoAutomatica(reg, cfg, agoraMs) {
    var classe = classificar(reg, agoraMs);
    if (classe === 'livre') return 'disponivel';
    if (classe === 'dele') return cfg.venderMeusReservados ? 'disponivel' : 'dele';
    return 'vendido';
  }

  function situacao(oficial, noMapa) {
    if (vendido(oficial)) return 'vendido';
    if (noMapa === 'livre') return 'disponivel';
    if (noMapa === 'reservado') return 'reservado';
    return 'vendido';
  }
  // d = registro com pontos e/ou info; mapa = linha de mapas_reserva.
  function aplicar(d, mapa) {
    if (!d || !mapa || !mapa.ligado) return d;
    var cfg = configDe(mapa), agoraMs = Date.now();
    var lotes = mapa.lotes || {}, out = Object.assign({}, d);
    if (d.pontos) out.pontos = d.pontos.map(function (p) {
      var status = cfg.automatico ? situacaoAutomatica(p, cfg, agoraMs) : situacao(p.status, lotes[chave(p.quadra, p.lote)]);
      return Object.assign({}, p, { status: status });
    });
    if (d.info) {
      out.info = {};
      Object.keys(d.info).forEach(function (k) {
        var i = k.indexOf('-'), c = chave(k.slice(0, i), k.slice(i + 1));
        var reg = d.info[k] || {};
        var status = cfg.automatico ? situacaoAutomatica(reg, cfg, agoraMs) : situacao(reg.status, lotes[c]);
        out.info[k] = Object.assign({}, reg, { status: status });
      });
    }
    return out;
  }
  function buscar(id, sb, key) {
    function ler(select) {
      return fetch(sb + '/rest/v1/mapas_reserva?empreendimento_id=eq.' + encodeURIComponent(id) + '&select=' + select, {
        headers: { apikey: key, Authorization: 'Bearer ' + key }, cache: 'no-store'
      }).then(function (r) {
        if (r.status === 404) return null; // tabela ainda não criada = desligado
        if (!r.ok) throw new Error('mapa_reservas_' + r.status);
        return r.json().then(function (x) { return (x && x[0]) || null; });
      });
    }
    // Com a coluna config (pacote automático); se o banco ainda não a
    // tiver, lê do jeito antigo em vez de quebrar o mapa.
    return ler('ligado,lotes,config').catch(function () { return ler('ligado,lotes'); });
  }
  // Junta a leitura do oficial com a do mapa de reservas.
  function comReservas(registro, id, sb, key) {
    return Promise.all([registro, buscar(id, sb, key)]).then(function (x) { return aplicar(x[0], x[1]); });
  }
  var api = {
    aplicar: aplicar, situacao: situacao, chave: chave, vendido: vendido, buscar: buscar, comReservas: comReservas,
    classificar: classificar, situacaoAutomatica: situacaoAutomatica, configDe: configDe,
    ultimaReserva: ultimaReserva, reservaDoPainel: reservaDoPainel, reservaVencida: reservaVencida, ehDoRafael: ehDoRafael
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.MapaReservas = api;
})(typeof window !== 'undefined' ? window : this);
