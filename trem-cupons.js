/* trem-cupons.js — cupons da loja; no gestor: excluir cupons e trocar senhas */
(function () {
  'use strict';
  var gestor = /gestor/.test(location.pathname.toLowerCase());
  var BASE = '/api/' + (gestor ? 'gestor' : 'comerciante') + '/cupons';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var ir = function (rota, corpo) { return window.api.ir(rota, corpo ? { method: 'POST', body: corpo } : undefined); };
  var caixa, lista = [];

  async function carregar() {
    try {
      lista = (await ir(BASE)).cupons || [];
      caixa.innerHTML = lista.map(function (c) {
        var desc = c.tipo === 'percentual' ? c.valor + '%' : 'R$ ' + (c.valor / 100).toFixed(2).replace('.', ',');
        return '<div class="card stack" style="margin-top:8px"><b>' + esc(c.codigo) + ' · ' + desc + (c.ativo ? '' : ' (pausado)') + '</b>' +
          '<div class="small muted">' + esc(c.titulo) + (c.loja_nome ? ' · ' + esc(c.loja_nome) : '') + ' · usos: ' + (c.usados || 0) + (c.fim ? ' · até ' + c.fim.slice(0, 10).split('-').reverse().join('/') : '') + '</div>' +
          '<div class="row" style="gap:8px">' + '<button class="btn btn-soft btn-sm grow" data-a="editar" data-id="' + c.id + '">Editar</button>' +
          '<button class="btn btn-soft btn-sm grow" data-a="pausar" data-id="' + c.id + '">' + (c.ativo ? 'Pausar' : 'Ativar') + '</button>' +
          '<button class="btn btn-perigo btn-sm grow" data-a="excluir" data-id="' + c.id + '">Excluir</button></div></div>';
      }).join('') || '<p class="small muted">Nenhum cupom criado.</p>';
    } catch (e) { caixa.textContent = e.message; }
  }

  async function clicar(ev) {
    var b = ev.target.closest('[data-a]'); if (!b) return;
    var c = lista.find(function (x) { return String(x.id) === b.dataset.id; }), a = b.dataset.a;
    try {
      if (a === 'excluir') {
        if (!confirm('Excluir o cupom ' + c.codigo + '?')) return;
        await ir(BASE + '/excluir', { cupom_id: c.id });
      } else if (a === 'pausar') {
        await ir(BASE + (gestor ? '/ativo' : '/editar'), { cupom_id: c.id, titulo: c.titulo, ativo: c.ativo ? 0 : 1 });
      } else {
        return TremCupomEditar.abrir(c, { modo: gestor ? 'gestor' : 'loja', aoSalvar: carregar });
      }
      await carregar();
    } catch (e) { alert(e.message); }
  }

  function novaCaixa() {
    caixa = document.createElement('div'); caixa.id = 'tc-lista'; caixa.onclick = clicar; return caixa;
  }

  function painelGestor() {
    var o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;z-index:9600;background:var(--bg,#fff);color:var(--ink,#111);overflow:auto;padding:16px';
    o.innerHTML = '<div style="max-width:520px;margin:auto"><button class="btn btn-soft btn-sm" data-x>Fechar</button><h2 class="h2">Trocar senha</h2>' +
      '<select class="field" id="ts-app"><option value="cliente">Cliente</option><option value="entregador">Entregador</option></select>' +
      '<input class="field" id="ts-wa" type="tel" placeholder="WhatsApp com DDD"><input class="field" id="ts-senha" type="text" placeholder="Nova senha (mín. 6)">' +
      '<button class="btn btn-primary btn-block" data-s>Salvar senha</button><h2 class="h2">Cupons</h2></div>';
    document.body.appendChild(o);
    o.firstChild.appendChild(novaCaixa()); carregar();
    o.querySelector('[data-x]').onclick = function () { o.remove(); };
    o.querySelector('[data-s]').onclick = async function () {
      var v = function (i) { return o.querySelector(i).value; };
      try { var d = await ir('/api/senha/gestor', { app: v('#ts-app'), whatsapp: v('#ts-wa'), senha_nova: v('#ts-senha') }); alert('Senha de ' + d.nome + ' alterada.'); }
      catch (e) { alert(e.message); }
    };
  }

  var visivel = false;
  setInterval(function () {
    if (!window.api || !api.temToken()) return;
    if (gestor) {
      if (document.getElementById('tc-abrir')) return;
      var b = document.createElement('button');
      b.id = 'tc-abrir'; b.textContent = '🔑 Senhas e cupons'; b.onclick = painelGestor;
      b.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:900;background:#00A844;color:#fff;border:0;border-radius:20px;padding:12px 16px;font-weight:700';
      document.body.appendChild(b); return;
    }
    var aba = document.getElementById('tab-cupons'); if (!aba) return;
    if (!document.getElementById('tc-lista')) aba.appendChild(novaCaixa());
    if (!aba.dataset.tc) {
      aba.dataset.tc = 1; // atualiza a lista depois de criar um cupom
      aba.addEventListener('click', function (ev) { if (!ev.target.closest('#tc-lista') && ev.target.closest('button')) setTimeout(carregar, 1500); });
    }
    var agora = !aba.classList.contains('hidden');
    if (agora && !visivel) carregar();
    visivel = agora;
  }, 800);
})();
