/* ======================================================================
   trem-senha.js — Fluxo "Esqueci minha senha" no login
   - Injeta o link "Esqueci minha senha" na tela de login (#auth-body)
   - Abre modal com input de e-mail
   - POST /api/auth/forgot-password
   - Link recebido por e-mail abre reset.html?token=...
   ====================================================================== */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(m) {
    if (typeof window.toast === 'function') return window.toast(m);
    var t = document.createElement('div');
    t.textContent = m;
    t.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:#111;color:#fff;padding:10px 16px;border-radius:10px;z-index:99999;font-size:14px';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3200);
  }
  function apiBase() {
    return (typeof API_URL !== 'undefined' ? API_URL : (window.API_URL || '')) || '';
  }

  /* -------- Modal -------- */
  function abrirModalRecuperar() {
    var old = $('t6-rec-modal'); if (old) old.remove();
    var o = document.createElement('div');
    o.id = 't6-rec-modal';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.style.cssText = 'position:fixed;inset:0;z-index:13000;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:16px';
    o.onclick = function (ev) { if (ev.target === o) o.remove(); };
    o.innerHTML =
      '<div style="background:var(--bg,#fff);color:var(--ink,#111);border-radius:22px;padding:22px;width:100%;max-width:420px;box-shadow:0 20px 60px rgba(0,0,0,.4)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">' +
          '<h2 style="margin:0;font-size:20px">Recuperar senha</h2>' +
          '<button type="button" id="t6-rec-x" style="border:0;background:#f3f3f3;border-radius:50%;width:36px;height:36px;font-size:16px;cursor:pointer">✕</button>' +
        '</div>' +
        '<p class="small" style="margin:0 0 14px;color:#666">Digite o e-mail cadastrado. Enviaremos um link para você criar uma nova senha.</p>' +
        '<label class="label" for="t6-rec-email">E-mail</label>' +
        '<input class="field" id="t6-rec-email" type="email" placeholder="voce@email.com" autocomplete="email" style="width:100%;box-sizing:border-box;min-height:48px;border-radius:12px">' +
        '<button type="button" id="t6-rec-send" class="btn btn-primary btn-block" style="margin-top:14px">Enviar link de recuperação</button>' +
        '<p class="small muted" style="margin:12px 0 0;text-align:center;font-size:12px">Você receberá um e-mail em até 5 minutos.</p>' +
      '</div>';
    document.body.appendChild(o);

    o.querySelector('#t6-rec-x').onclick = function () { o.remove(); };
    var btn = o.querySelector('#t6-rec-send');
    var inp = o.querySelector('#t6-rec-email');
    inp.focus();
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') btn.click(); });

    btn.onclick = async function () {
      var email = String(inp.value || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        toast('Digite um e-mail válido.');
        return;
      }
      btn.disabled = true; btn.textContent = 'Enviando...';
      try {
        var r = await fetch(apiBase() + '/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email })
        });
        /* Sucesso é sempre genérico por segurança (não revela se e-mail existe) */
        toast('Se o e-mail estiver cadastrado, você receberá um link em instantes.');
        o.remove();
      } catch (e) {
        toast('Não consegui falar com o servidor. Tente novamente.');
        btn.disabled = false; btn.textContent = 'Enviar link de recuperação';
      }
    };
  }
  window.t6AbrirRecuperarSenha = abrirModalRecuperar;

  /* -------- Injeta link na tela de login (#auth-body) -------- */
  function injetarLink() {
    var body = $('auth-body');
    if (!body) return;
    if (body.querySelector('#t6-rec-link')) return;
    /* Só injeta quando estamos no modo login (não em cadastro) */
    if (typeof window.authModo !== 'undefined' && window.authModo !== 'login') return;
    if (window.authContaMode) return; /* já logado */
    /* Procura o botão de entrar para colocar o link logo acima */
    var alvo = null;
    Array.prototype.forEach.call(body.querySelectorAll('button'), function (b) {
      if (/entrar|acessar/i.test(String(b.textContent || ''))) alvo = b;
    });
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 't6-rec-link';
    b.style.cssText = 'background:none;border:0;color:var(--brand,#00C853);font-weight:600;cursor:pointer;padding:8px 0;font-size:13px;text-align:center;width:100%;display:block';
    b.textContent = 'Esqueci minha senha';
    b.onclick = function (ev) { ev.preventDefault(); abrirModalRecuperar(); };
    if (alvo && alvo.parentNode) alvo.parentNode.insertBefore(b, alvo.nextSibling);
    else body.appendChild(b);
  }

  /* -------- Reage a mudanças no #auth-body -------- */
  var obs = null;
  function observar() {
    var body = $('auth-body');
    if (!body || obs) { injetarLink(); return; }
    obs = new MutationObserver(function () { injetarLink(); });
    obs.observe(body, { childList: true, subtree: true });
    injetarLink();
  }

  /* -------- Wrapper em renderAuth / openAuth -------- */
  function wrapAuth() {
    if (typeof window.renderAuth === 'function' && !window.renderAuth.__t6Senha) {
      var orig = window.renderAuth;
      var wrap = function () {
        var r = orig.apply(this, arguments);
        setTimeout(injetarLink, 30);
        return r;
      };
      wrap.__t6Senha = true;
      window.renderAuth = wrap;
    }
    if (typeof window.openAuth === 'function' && !window.openAuth.__t6Senha) {
      var orig2 = window.openAuth;
      var wrap2 = function () {
        var r = orig2.apply(this, arguments);
        setTimeout(injetarLink, 60);
        setTimeout(injetarLink, 300);
        return r;
      };
      wrap2.__t6Senha = true;
      window.openAuth = wrap2;
    }
  }

  wrapAuth();
  document.addEventListener('DOMContentLoaded', function () { wrapAuth(); observar(); });
  window.addEventListener('load', function () { wrapAuth(); observar(); });
  var ticks = 0;
  var timer = setInterval(function () {
    wrapAuth(); observar();
    if (++ticks > 25) clearInterval(timer);
  }, 300);
})();