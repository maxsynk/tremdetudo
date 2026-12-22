/* trem-senha.js — senha temporaria por e-mail (index, loja, gestor, entregador) */
(function () {
  'use strict';
  var pag = location.pathname.toLowerCase().replace(/\/+$/, '').replace(/\.html$/, '').split('/').pop();
  var PAPEL = { loja: 'comerciante', entregador: 'entregador', gestor: 'gestor' }[pag] || 'cliente';
  var TK = 'trem-token-v2:' + PAPEL, TROCA = 'trem-troca:' + PAPEL;
  var $ = function (id) { return document.getElementById(id); };
  var ler = function (k) { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } };
  var gravar = function (k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (_) {} };
  var original = window.fetch.bind(window), aberta = false, semEmail = false, conferido = '';

  async function post(rota, corpo) {
    var h = { 'Content-Type': 'application/json' };
    if (ler(TK)) h.Authorization = 'Bearer ' + ler(TK);
    var r = await original(API_URL + rota, { method: 'POST', headers: h, body: JSON.stringify(corpo) });
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(d.erro || 'Não foi possível concluir.');
    return d;
  }

  function janela(titulo, texto, campos, botao, acao, fixa, aoFechar) {
    var o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;z-index:20000;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:16px';
    o.innerHTML = '<form style="background:#fff;color:#111;border-radius:18px;padding:20px;width:100%;max-width:400px;max-height:90vh;overflow:auto">' +
      '<h2 style="margin:0 0 8px;font-size:19px">' + titulo + '</h2><p style="margin:0 0 12px;font-size:14px">' + texto + '</p>' +
      campos.map(function (c) { return '<input data-c="' + c[0] + '" type="' + c[2] + '" placeholder="' + c[1] + '" required style="display:block;width:100%;box-sizing:border-box;margin:8px 0;padding:13px;border:1px solid #ccc;border-radius:10px;font-size:16px;background:#fff;color:#111">'; }).join('') +
      '<div data-erro style="color:#c62828;font-size:13px;min-height:18px"></div>' +
      '<button type="submit" style="width:100%;padding:14px;border:0;border-radius:10px;background:#00A844;color:#fff;font-weight:700">' + botao + '</button>' +
      (fixa ? '' : '<button type="button" data-x style="width:100%;padding:10px;border:0;background:none;color:#555">Fechar</button>') + '</form>';
    document.body.appendChild(o);
    if (!fixa) o.querySelector('[data-x]').onclick = function () { o.remove(); if (aoFechar) aoFechar(); };
    o.querySelector('form').onsubmit = async function (ev) {
      ev.preventDefault();
      var v = {}, b = o.querySelector('[type=submit]');
      o.querySelectorAll('[data-c]').forEach(function (i) { v[i.getAttribute('data-c')] = i.value; });
      b.disabled = true;
      try { await acao(v, o); } catch (e) { o.querySelector('[data-erro]').textContent = e.message; b.disabled = false; }
    };
  }

  function esqueci() {
    janela('Esqueci minha senha', 'Informe seu WhatsApp. Enviaremos uma senha temporária para o e-mail cadastrado.', [['w', 'WhatsApp com DDD', 'tel']], 'Enviar por e-mail', async function (v, o) {
      await post('/api/senha/enviar', { app: PAPEL, whatsapp: v.w });
      o.remove();
      janela('Confira seu e-mail', 'Se houver conta com e-mail, a senha temporária chega em instantes (veja também o spam). Digite-a no campo <b>Senha</b> em até 15 minutos.', [], 'Entendi', async function (x, j) { j.remove(); });
    });
  }

  function trocar() {
    aberta = true;
    janela('Crie uma nova senha', 'Digite novamente o código recebido por e-mail e a nova senha.', [['c', 'Código do e-mail', 'text'], ['a', 'Nova senha (mín. 6)', 'password'], ['b', 'Repita a nova senha', 'password']], 'Salvar senha', async function (v, o) {
      if (v.a !== v.b) throw new Error('As senhas não são iguais.');
      await post('/api/senha/nova', { codigo: v.c, senha_nova: v.a });
      gravar(TROCA, ''); o.remove(); aberta = false; alert('Senha alterada.');
    }, false, function () { aberta = false; gravar(TROCA, ''); });
  }

  function pedirEmail() {
    aberta = true;
    janela('Cadastre seu e-mail', 'Ele é necessário para recuperar a senha.', [['e', 'Seu e-mail', 'email'], ['s', 'Sua senha atual', 'password']], 'Salvar', async function (v, o) {
      await post('/api/senha/email', { email: v.e, senha_atual: v.s });
      o.remove(); aberta = false; semEmail = false;
    }, false, function () { aberta = false; semEmail = false; });
  }

  window.fetch = async function (url, init) {
    var r = await original(url, init);
    if (r.ok && String(url).indexOf('/api/login') >= 0) {
      var d = await r.clone().json().catch(function () { return {}; });
      gravar(TROCA, d.temporaria ? '1' : '');
    }
    if (r.status !== 428) return r;
    var senha = await new Promise(function (ok) {
      janela('Confirme sua senha', 'Você está alterando o Pix ou o link de pagamento.', [['s', 'Senha', 'password']], 'Confirmar', async function (v, o) { o.remove(); ok(v.s); }, false, function () { ok(''); });
    });
    if (!senha) return r;
    var corpo = JSON.parse(init.body); corpo.senha_atual = senha;
    return original(url, Object.assign({}, init, { body: JSON.stringify(corpo), signal: undefined }));
  };

  async function vigiar() {
    var senha = $('l-senha') || $('a-senha');
    var cadastro = senha && senha.id === 'a-senha' && typeof authModo !== 'undefined' && authModo !== 'login';
    if ($('tr-esqueci') && cadastro) $('tr-esqueci').remove();
    if (senha && !cadastro && !$('tr-esqueci') && !ler(TK)) {
      var b = document.createElement('button');
      b.type = 'button'; b.id = 'tr-esqueci'; b.textContent = 'Esqueci minha senha'; b.onclick = esqueci;
      b.style.cssText = 'display:block;width:100%;background:none;border:0;color:#00A844;font-weight:700;padding:12px';
      var alvo = senha.closest('.pw, .pw-wrap') || senha;
      alvo.parentNode.insertBefore(b, alvo.nextSibling);
    }
    var tk = ler(TK);
    if (tk && tk !== conferido) {
      conferido = tk;
      try {
        var r = await original(API_URL + '/api/eu', { headers: { Authorization: 'Bearer ' + tk } });
        var d = await r.json();
        semEmail = !!(d.usuario && !d.usuario.email);
      } catch (_) {}
    }
    if (tk && !aberta) { if (ler(TROCA)) trocar(); else if (semEmail) pedirEmail(); }
  }
  setInterval(vigiar, 900);
})();
