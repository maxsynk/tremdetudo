/* trem-loja-extras.js — mensalidade, teste de 7 dias, bloqueio, avisos do gestor e mensagens.
   Incluir no loja.html antes de </body>:  <script src="trem-loja-extras.js"></script> */
(function () {
  var PAC = { prof:'Profissional', destaque_serv:'Destaque', vitrine:'Vitrine', cheia:'Loja Cheia', vip:'Shopping VIP' };
  var R = function (c) { return brl((Number(c) || 0) / 100); };
  var D = function (s) { return s ? String(s).slice(0, 10).split('-').reverse().join('/') : '-'; };
  var info = null, bloqueioAberto = false, msgAberta = false;
  window.carregarAvaliacoesLoja=async function(){var el=$('lista-avaliacoes-loja');if(!el)return;el.innerHTML='<p class="small muted">Carregando avaliações...</p>';try{var d=await tremIr('/api/comerciante/avaliacoes');el.innerHTML=(d.avaliacoes||[]).map(function(a){return '<article class="card stack"><div style="color:#f5a623">'+'★'.repeat(Math.max(1,Math.min(5,Number(a.nota)||0)))+'</div>'+(a.comentario?'<p class="small">'+esc(a.comentario)+'</p>':'<p class="xs muted">Sem comentário.</p>')+(a.resposta_loja?'<div class="notice"><b>Sua resposta</b><div>'+esc(a.resposta_loja)+'</div></div>':'<textarea class="field" id="av-resp-'+a.id+'" maxlength="500" placeholder="Responder a esta avaliação"></textarea><button class="btn btn-soft btn-sm" onclick="responderAvaliacaoLoja('+a.id+')">Enviar resposta</button>')+'<div class="xs muted">'+esc(String(a.criado_em||'').slice(0,10))+'</div></article>';}).join('')||'<p class="small muted">Ainda não há avaliações.</p>';}catch(e){el.innerHTML='<p class="small muted">'+esc(e.message||'Não foi possível carregar avaliações.')+'</p>';}};
  window.responderAvaliacaoLoja=async function(id){var el=$('av-resp-'+id),resposta=el&&el.value.trim();if(!resposta)return toast('Escreva sua resposta.');try{await tremIr('/api/comerciante/avaliacoes/responder',{method:'POST',body:{avaliacao_id:id,resposta:resposta}});toast('Resposta publicada.');carregarAvaliacoesLoja();}catch(e){toast(e.message||'Não foi possível responder.');}};

  window.criarCupomLoja = async function () {
    var codigo=($('lc-codigo').value||'').trim(), valor=Number($('lc-valor').value), tipo=$('lc-tipo').value, inicio=$('lc-inicio').value, fim=$('lc-fim').value, limite=Number($('lc-limite').value)||0;
    if(!codigo||!valor)return toast('Informe o código e o desconto.');
    if(!inicio||!fim||fim<inicio)return toast('Informe o início e o fim válidos da promoção.');
    if(limite<1)return toast('Informe quantos cupons serão válidos.');
    try {
      await tremIr('/api/comerciante/cupons',{method:'POST',body:{codigo:codigo,titulo:$('lc-titulo').value,descricao:$('lc-desc').value,tipo:tipo,valor:(tipo==='percentual'?Math.round(valor):Math.round(valor*100)),pedido_minimo_centavos:Math.round((Number($('lc-minimo').value)||0)*100),inicio:inicio,fim:fim,limite_total:limite}});
      toast('Cupom publicado para sua loja.'); $('lc-codigo').value=''; $('lc-titulo').value=''; $('lc-desc').value=''; $('lc-valor').value=''; carregarCuponsLoja();
    } catch(e) { toast(e.message||'Não foi possível publicar o cupom.'); }
  };
  async function carregarCuponsLoja(){var el=$('lc-lista');if(!el)return;try{var d=await tremIr('/api/comerciante/cupons');el.innerHTML=(d.cupons||[]).map(function(c){window.__cupsLoja=window.__cupsLoja||{};window.__cupsLoja[c.id]=c;return '<div class="row between sep"><span><b>'+esc(c.codigo)+'</b><small class="muted"> '+esc(c.titulo)+' · '+(c.tipo==='percentual'?c.valor+'%':R(c.valor))+'</small></span><span class="row" style="gap:6px;flex:none"><span class="tag '+(c.ativo?'ok':'')+'">'+(c.ativo?'Ativo':'Pausado')+'</span><button class="btn btn-soft btn-xs" onclick="editarCupomLoja('+c.id+')"><i class="fa-solid fa-pen"></i> Editar</button></span></div>';}).join('')||'<p class="xs muted">Nenhum cupom criado.</p>';}catch(e){el.innerHTML='<p class="xs muted">'+esc(e.message||'Não foi possível carregar cupons.')+'</p>';}} window.carregarCuponsLoja=carregarCuponsLoja; window.editarCupomLoja=function(id){var c=(window.__cupsLoja||{})[id];if(c&&window.TremCupomEditar)TremCupomEditar.abrir(c,{modo:'loja',aoSalvar:carregarCuponsLoja});}; document.addEventListener('DOMContentLoaded',carregarCuponsLoja,{once:true}); window.addEventListener('load',carregarCuponsLoja,{once:true}); setTimeout(carregarCuponsLoja,1200);

  var css = document.createElement('style');
  css.textContent = '.lx-bar{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:14px;border:1px solid var(--line);background:var(--card);margin:10px 0;animation:lxIn .4s both}' +
    '.lx-bar.warn{border-color:var(--brand);background:var(--brand-soft)}.lx-bar.bad{border-color:var(--bad);background:var(--bad-soft)}' +
    '.lx-ov{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:18px;animation:lxFade .25s both}' +
    '.lx-box{width:100%;max-width:440px;max-height:92vh;overflow:auto;background:var(--bg);border-radius:22px;padding:20px;animation:lxPop .35s cubic-bezier(.2,1.3,.4,1) both}' +
    '.lx-pac{display:flex;justify-content:space-between;align-items:center;gap:10px;border:1px solid var(--line);border-radius:14px;padding:12px;margin-top:8px}' +
    '.lx-chat{max-height:240px;overflow:auto;display:flex;flex-direction:column;gap:6px;margin:10px 0}.lx-b{max-width:84%;padding:8px 12px;border-radius:14px;font-size:14px}.lx-b.g{background:var(--surface);align-self:flex-start}.lx-b.l{background:var(--brand);color:var(--on-brand);align-self:flex-end}' +
    '@keyframes lxIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}@keyframes lxFade{from{opacity:0}to{opacity:1}}@keyframes lxPop{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}' +
    '@media(prefers-reduced-motion:reduce){.lx-bar,.lx-ov,.lx-box{animation:none}}';
  document.head.appendChild(css);

  function overlay(html, fechavel) {
    var o = document.createElement('div'); o.className = 'lx-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<div class="lx-box">' + html + '</div>';
    if (fechavel) o.addEventListener('click', function (e) { if (e.target === o) o.remove(); });
    document.body.appendChild(o); return o;
  }

  /* ---- barra de assinatura ---- */
  function pintarBarra() {
    var a = info.assinatura, bar = document.getElementById('lx-bar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'lx-bar'; var t = document.getElementById('tabs'); if (!t) return; t.parentNode.insertBefore(bar, t); }
    var teste = a.status === 'teste', perto = a.dias <= 3;
    bar.className = 'lx-bar ' + (a.bloqueada ? 'bad' : (teste || perto ? 'warn' : ''));
    bar.innerHTML = '<i class="fa-solid ' + (teste ? 'fa-gift' : 'fa-crown') + '"></i><div class="grow small"><b>' +
      (a.bloqueada ? 'Acesso bloqueado' : teste ? 'Teste grátis: ' + a.dias + ' dia(s) restante(s)' : 'Pacote ' + (PAC[a.pacote] || '') + ' ativo') + '</b><div class="xs muted">' +
      (a.bloqueada ? 'Escolha um pacote para voltar a vender.' : (teste ? 'Termina em ' : 'Vence em ') + D(a.ate) + (perto ? ' · renove para não bloquear' : '')) + '</div></div>' +
      '<button class="btn btn-soft btn-xs" onclick="lxPacotes()">' + (teste || a.bloqueada ? 'Contratar' : 'Renovar') + '</button>' +
      '<button class="btn btn-soft btn-xs" onclick="lxMensagens()" aria-label="Abrir conversas com o gestor"><i class="fa-solid fa-comments"></i> Conversas' + (info.nao_lidas ? ' <b>' + info.nao_lidas + '</b>' : '') + '</button>';
  }

  /* ---- bloqueio / escolha de pacote ---- */
  window.lxPacotes = function (travado) {
    if (!info) return;
    var o = overlay('<h2 class="h2">' + (travado ? 'Seu teste acabou' : 'Escolha seu pacote') + '</h2><p class="small muted">Sem taxa por venda: 100% do valor dos pedidos é seu. Depois de pagar a mensalidade ao gestor, o acesso é liberado.</p>' +
      info.pacotes.map(function (p) { return '<div class="lx-pac"><div><b>' + p.nome + '</b><div class="xs muted">' + R(p.valor_centavos) + ' / mês</div></div><button class="btn btn-primary btn-xs" onclick="lxQuero(\'' + p.id + '\',this)">Quero este</button></div>'; }).join('') +
      (travado ? '<button class="btn btn-soft btn-block" style="margin-top:12px" onclick="lxMensagens()">Falar com o gestor</button>' : ''), !travado);
    if (travado) o.dataset.trava = '1';
  };
  window.lxQuero = function (id, btn) {
    tremIr('/api/comerciante/assinatura/solicitar', { method: 'POST', body: { pacote: id } })
      .then(function () { btn.textContent = 'Pedido enviado ✓'; btn.disabled = true; toast('O gestor recebeu seu pedido e vai te responder.'); })
      .catch(function (e) { toast(e.message); });
  };

  /* ---- mensagens ---- */
  window.lxMensagens = function () {
    if (msgAberta) return; msgAberta = true;
    Promise.all([tremIr('/api/comerciante/mensagens'),tremIr('/api/comerciante/respostas-rapidas')]).then(function (dados) {
      var d=dados[0], respostas=(dados[1].respostas||[]);
      var o = overlay('<h2 class="h2">Mensagens do gestor</h2><div class="lx-chat" id="lx-chat">' + (d.mensagens || []).map(function (m) { return '<div class="lx-b ' + m.de.charAt(0) + '">' + esc(m.texto) + '</div>'; }).join('') + '</div>' +
        (respostas.length?'<div class="row"><select id="lx-quick" class="field grow"><option value="">Resposta rápida…</option>'+respostas.map(function(x){return '<option value="'+x.id+'">'+esc(x.titulo)+'</option>';}).join('')+'</select><button class="btn btn-soft btn-xs" id="lx-usar">Usar</button></div>':'')+
        '<textarea id="lx-txt" class="field" style="height:80px;padding:12px" maxlength="500" placeholder="Escreva para o gestor"></textarea>' +
        '<div class="row" style="margin-top:10px"><button class="btn btn-ghost btn-xs" id="lx-salvar">Salvar resposta</button><button class="btn btn-soft grow" id="lx-fechar">Fechar</button><button class="btn btn-primary grow" id="lx-env">Enviar</button></div>', true);
      var c = document.getElementById('lx-chat'); c.scrollTop = c.scrollHeight;
      var fim = function () { msgAberta = false; o.remove(); atualizar(); };
      o.querySelector('#lx-fechar').onclick = fim;
      if(o.querySelector('#lx-usar'))o.querySelector('#lx-usar').onclick=function(){var r=respostas.find(function(x){return Number(x.id)===Number(o.querySelector('#lx-quick').value)});if(r)o.querySelector('#lx-txt').value=r.texto;};
      o.querySelector('#lx-salvar').onclick=function(){var texto=o.querySelector('#lx-txt').value.trim();if(!texto)return toast('Escreva a resposta antes de salvar.');var titulo=prompt('Nome curto para esta resposta rápida:');if(!titulo)return;tremIr('/api/comerciante/respostas-rapidas',{method:'POST',body:{titulo:titulo,texto:texto}}).then(function(){toast('Resposta rápida salva.');fim();window.lxMensagens();}).catch(function(e){toast(e.message);});};
      o.querySelector('#lx-env').onclick = function () {
        var t = document.getElementById('lx-txt').value.trim(); if (!t) return;
        tremIr('/api/comerciante/mensagens', { method: 'POST', body: { texto: t } }).then(function () { fim(); window.lxMensagens(); }).catch(function (e) { toast(e.message); });
      };
    }).catch(function (e) { msgAberta = false; toast(e.message); });
  };

  /* ---- aviso do gestor em modal (1 vez por aviso) ---- */
  function avisos() {
    tremIr('/api/comerciante/avisos').then(function (d) {
      var vistos = []; try { vistos = JSON.parse(localStorage.getItem('trem-avisos-loja') || '[]'); } catch (_) {}
      var novo = (d.avisos || []).find(function (a) { return vistos.indexOf(a.id) < 0; });
      if (!novo) return;
      var o = overlay((novo.imagem ? '<img src="' + esc(midia(novo.imagem)) + '" alt="" style="width:100%;border-radius:14px;margin-bottom:12px">' : '') +
        (novo.titulo ? '<h2 class="h2">' + esc(novo.titulo) + '</h2>' : '') + (novo.texto ? '<p>' + esc(novo.texto) + '</p>' : '') +
        '<button class="btn btn-primary btn-block" id="lx-ok" style="margin-top:12px">Entendi</button>', false);
      o.querySelector('#lx-ok').onclick = function () { vistos.push(novo.id); try { localStorage.setItem('trem-avisos-loja', JSON.stringify(vistos.slice(-30))); } catch (_) {} o.remove(); };
    }).catch(function () {});
  }

  function atualizar() {
    if (!tremTk()) return;
    tremIr('/api/comerciante/assinatura').then(function (d) {
      info = d; pintarBarra();
      if (d.assinatura.bloqueada && !bloqueioAberto) { bloqueioAberto = true; window.lxPacotes(true); }
      if (!d.assinatura.bloqueada) bloqueioAberto = false;
    }).catch(function () {});
  }

  /* qualquer chamada recusada por assinatura vencida trava a tela */
  var f0 = window.fetch;
  window.fetch = function () {
    return f0.apply(this, arguments).then(function (r) {
      if (r.status === 402) atualizar();
      return r;
    });
  };

  setTimeout(function () { atualizar(); avisos(); }, 1500);
  setInterval(function () { if (!document.hidden) { atualizar(); } }, 60000);
})();
