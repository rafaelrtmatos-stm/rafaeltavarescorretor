/* Vídeo "Como funciona a reserva" na página /reserva/.
   - Veio do mapa (?origem=mapa): abre por cima, já tocando sem som (legendado), 1 vez por aparelho.
   - Entrou direto: só um cartão no topo do formulário.
   O vídeo só é baixado quando abre; não toca em nada do formulário.
   Qualidade: começa sempre no arquivo leve (com o som). Se a internet der conta, a imagem em HD
   (sem som) carrega por trás e entra por cima no mesmo ponto; se ela travar, volta para a leve. */
(function(){
  'use strict';
  var LEVE='/assets/video/reserva-leve-v4.mp4', HD='/assets/video/reserva-hd-v4.mp4', CAPA='/assets/video/reserva-capa-v4.webp', CHAVE='rtVideoReservaVisto4';
  var wrap=document.querySelector('.form-wrap'); if(!wrap) return;
  var css=document.createElement('style');
  css.textContent=
  '.vr-card{display:flex;align-items:center;gap:14px;width:100%;text-align:left;margin:0 0 16px;padding:12px;border:1px solid rgba(201,168,76,.55);border-radius:14px;background:#0e1c33;color:#fff;cursor:pointer;font-family:inherit}'+
  '.vr-card:focus-visible,.vr-ov button:focus-visible{outline:3px solid #e6c65c;outline-offset:2px}'+
  '.vr-thumb{position:relative;flex:0 0 64px;height:84px;border-radius:9px;overflow:hidden;background:#f6f3ea}'+
  '.vr-thumb img{position:absolute;left:-18px;top:-38px;width:100px;height:auto;max-width:none;display:block}'+
  '.vr-play{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(14,28,51,.88)}'+
  '.vr-play:after{content:"";position:absolute;left:13px;top:10px;border-left:11px solid #e6c65c;border-top:7px solid transparent;border-bottom:7px solid transparent}'+
  '.vr-t{font-size:16px;font-weight:700;line-height:1.3}.vr-s{font-size:13.5px;line-height:1.4;color:#d5dbe6;margin-top:3px}'+
  '.vr-ov{position:fixed;inset:0;z-index:99999;background:#0e1c33;display:flex;flex-direction:column;align-items:center;font-family:Inter,sans-serif;color:#fff}'+
  '.vr-box{position:relative;flex:1 1 auto;min-height:0;width:100%;display:flex;justify-content:center}'+
  '.vr-box video{height:100%;width:100%;object-fit:contain;background:#0e1c33;display:block}'+
  '.vr-box .vr-hd{position:absolute;inset:0;opacity:0;pointer-events:none}.vr-box .vr-hd.on{opacity:1}'+
  '.vr-som{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:16px 24px;border:0;border-radius:999px;background:#c9a24b;color:#0e1c33;font:700 17px Inter,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4);cursor:pointer;white-space:nowrap}'+
  '.vr-som.baixo{top:auto;bottom:10px;transform:translateX(-50%);padding:11px 22px;font-size:15px}'+
  '.vr-passos{position:absolute;inset:0;overflow:auto;overscroll-behavior:contain;background:#0e1c33;padding:28px 24px;display:flex;flex-direction:column;justify-content:center}'+
  '.vr-passos p{margin:0 0 14px;font-size:15px;color:#e6c65c}.vr-passos h2{margin:0 0 14px;font-size:22px;line-height:1.3;color:#fff}'+
  '.vr-passos ol{margin:0;padding-left:26px}.vr-passos li{font-size:17px;line-height:1.45;margin-bottom:12px}'+
  '.vr-pe{flex:0 0 auto;width:100%;max-width:480px;padding:12px 16px calc(12px + env(safe-area-inset-bottom))}'+
  '.vr-pular{width:100%;min-height:52px;border-radius:12px;border:1.5px solid #e6c65c;background:transparent;color:#fff;font:700 17px Inter,sans-serif;cursor:pointer}'+
  '.vr-ov [hidden]{display:none!important}';
  document.head.appendChild(css);

  var card=document.createElement('button');
  card.type='button'; card.className='vr-card';
  card.innerHTML='<span class="vr-thumb"><img src="'+CAPA+'" alt="" width="540" height="960" decoding="async"><span class="vr-play"></span></span>'+
    '<span><span class="vr-t" style="display:block">Como funciona a reserva</span><span class="vr-s" style="display:block">Veja em 1 minuto, antes de preencher</span></span>';
  wrap.insertBefore(card,wrap.firstChild);
  card.addEventListener('click',function(){abrir(false);});

  // Trava a página de trás. No iPhone, overflow:hidden no body não segura
  // a rolagem: o body é fixado no ponto em que está e volta pra ele ao fechar.
  function travarPagina(){
    var y=window.pageYOffset||0, h=document.documentElement, b=document.body, c=['position','top','left','right','width','overflow'], antes={}, hOv=h.style.overflow, hSb=h.style.scrollBehavior;
    c.forEach(function(k){ antes[k]=b.style[k]; });
    h.style.overflow='hidden'; b.style.overflow='hidden'; b.style.position='fixed'; b.style.top=-y+'px'; b.style.left='0'; b.style.right='0'; b.style.width='100%';
    return function(){
      c.forEach(function(k){ b.style[k]=antes[k]; }); h.style.overflow=hOv;
      h.style.scrollBehavior='auto'; window.scrollTo(0,y); h.style.scrollBehavior=hSb;
    };
  }
  var aberto=false;
  function abrir(doMapa){
    if(aberto) return; aberto=true;
    var antes=document.activeElement;
    var ov=document.createElement('div');
    ov.className='vr-ov'; ov.setAttribute('role','dialog'); ov.setAttribute('aria-modal','true'); ov.setAttribute('aria-label','Como funciona a reserva');
    ov.innerHTML='<div class="vr-box"><video playsinline webkit-playsinline preload="auto" poster="'+CAPA+'"></video>'+
      '<video class="vr-hd" playsinline webkit-playsinline muted preload="auto" tabindex="-1" aria-hidden="true"></video><div class="vr-passos" hidden><p></p><h2>Como funciona a reserva</h2><ol><li>Escolha o lote na visita ou pelo mapa</li><li>Preencha a lista com os seus dados e envie a foto do documento (CNH, ou identidade e CPF)</li><li>Faça o pagamento no CNPJ da imobiliária</li><li>Envie o comprovante</li></ol></div>'+
      '<button type="button" class="vr-som" hidden></button></div><div class="vr-pe"><button type="button" class="vr-pular">Pular e reservar</button></div>';
    document.body.appendChild(ov); var destravar=travarPagina();
    // Arrastar o dedo sobre o vídeo não mexe em nada; só o passo a passo rola.
    ov.addEventListener('touchmove',function(e){ if(e.touches.length<2&&!(e.target.closest&&e.target.closest('.vr-passos'))&&e.cancelable) e.preventDefault(); },{passive:false});
    var v=ov.querySelector('video'), som=ov.querySelector('.vr-som'), passos=ov.querySelector('.vr-passos'), aviso=passos.querySelector('p'), pular=ov.querySelector('.vr-pular');
    var espera=null, fim=false, hd=ov.querySelector('.vr-hd'), rel=null, hdErro=0, naTela=false;
    function hdSai(){ naTela=false; hd.classList.remove('on'); }
    // De meio em meio segundo decide se a imagem HD pode entrar, acompanhar ou sair.
    function vigia(){
      if(fim||hdErro>2) return;
      var con=navigator.connection||{}; if(con.saveData) return;
      if(!hd.src){
        // o leve já tem folga de sobra: a internet aguenta o HD
        var b=v.buffered, f=b.length?b.end(b.length-1):0;
        if(v.currentTime>.3&&(f-v.currentTime>14||f>=v.duration-.5)){ hd.muted=true; hd.src=HD; hd.currentTime=v.currentTime+1; }
        return;
      }
      if(v.paused||v.readyState<3){ hd.pause(); return; }
      var d=hd.currentTime-v.currentTime;
      if(naTela){ if(Math.abs(d)>.6){ hdSai(); hd.currentTime=v.currentTime+.4; } else hd.playbackRate=d>.06?.94:(d<-.06?1.06:1); if(hd.paused) hd.play().catch(hdSai); return; }
      if(hd.seeking) return;
      if(Math.abs(d)>1.6){ hd.currentTime=v.currentTime+.8; return; }
      var i,folga=0; for(i=0;i<hd.buffered.length;i++) if(hd.buffered.start(i)<=hd.currentTime+.1) folga=hd.buffered.end(i)-hd.currentTime;
      if(hd.readyState>=3&&(folga>5||hd.currentTime+folga>=hd.duration-.3)){
        if(d>.12){ hd.pause(); setTimeout(entra,d*1000); } else entra();
      }
    }
    function entra(){ if(fim||naTela||v.paused) return; naTela=true; var p=hd.play(); if(p&&p.then) p.then(function(){ if(!fim&&naTela) hd.classList.add('on'); },function(){ hdErro=9; hdSai(); }); }
    hd.addEventListener('waiting',function(){ if(naTela){ hdErro++; hdSai(); } }); hd.addEventListener('error',function(){ hdErro=9; hdSai(); });
    rel=setInterval(vigia,500);
    function parou(){ if(fim||espera) return; espera=setTimeout(function(){ espera=null; if(fim) return; aviso.textContent='A internet está lenta. O vídeo continua sozinho assim que carregar.'; passos.hidden=false; som.style.visibility='hidden'; },3500); }
    function tocou(){ clearTimeout(espera); espera=null; passos.hidden=true; som.style.visibility=''; }
    function falhou(){ if(fim) return; clearTimeout(espera); espera=null; aviso.textContent='Não deu para carregar o vídeo, mas o passo a passo é este:'; passos.hidden=false; som.hidden=true; pular.textContent='Continuar minha reserva'; }
    function fechar(){ if(fim) return; fim=true; clearInterval(rel); clearTimeout(espera); hd.pause(); hd.removeAttribute('src'); hd.load(); try{localStorage.setItem(CHAVE,'1');}catch(e){}
      v.pause(); v.removeAttribute('src'); v.load(); document.removeEventListener('keydown',tecla); ov.remove(); destravar(); aberto=false;
      try{(antes&&antes.focus?antes:card).focus({preventScroll:true});}catch(e){} }
    function tecla(e){ if(e.key==='Escape') fechar(); if(e.key==='Tab'){ var b=[].filter.call(ov.querySelectorAll('button'),function(x){return !x.hidden;}); var i=b.indexOf(document.activeElement); e.preventDefault(); b[(i+(e.shiftKey?-1:1)+b.length)%b.length].focus(); } }
    function botao(t,baixo){ som.textContent=t; som.classList.toggle('baixo',!!baixo); som.hidden=false; }
    v.addEventListener('waiting',parou); v.addEventListener('stalled',function(){ if(v.readyState<3) parou(); });
    v.addEventListener('playing',tocou); v.addEventListener('timeupdate',function(){ if(!passos.hidden&&!v.paused) tocou(); });
    v.addEventListener('ended',fechar); v.addEventListener('error',falhou);
    v.addEventListener('click',function(){ if(v.muted&&!v.paused){ comSom(); } else if(v.paused){ comSom(true); } else { v.pause(); hd.pause(); botao('▶ Continuar'); } });
    document.addEventListener('keydown',tecla); pular.addEventListener('click',fechar);
    function comSom(continua){ som.hidden=true; if(v.muted&&!continua){ hdSai(); v.currentTime=0; } v.muted=false; tocar(); }
    function tocar(){ if(v.readyState<3) parou(); var p=v.play(); if(p&&p.catch) p.catch(function(e){ if(fim||(e&&e.name==='AbortError')||v.error) return; clearTimeout(espera); espera=null; botao('▶ Assistir (1 min)'); }); }
    som.addEventListener('click',function(){ comSom(v.paused&&v.currentTime>0); });
    v.src=LEVE;
    if(doMapa){ v.muted=true; botao('Ouvir com som',true); }
    tocar(); pular.focus({preventScroll:true});
  }

  var visto=false; try{visto=localStorage.getItem(CHAVE)==='1';}catch(e){}
  if(/[?&]origem=mapa(&|$)/.test(location.search)&&!visto) abrir(true);
})();
