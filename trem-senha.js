/* trem-senha.js — codigo de recuperacao (index, loja, gestor, entregador) */
(function () {
  'use strict';
  var pag = location.pathname.toLowerCase().replace(/\/+$/, '').replace(/\.html$/, '').split('/').pop();
  var PAPEL = { loja: 'comerciante', entregador: 'entregador', gestor: 'gestor' }[pag] || 'cliente';
  var TK = 'trem-token-v2:' + PAPEL, TICKET = 'trem-troca:' + PAPEL;
  var $ = function (id) { return document.getElementById(id); };
  var ler = function (k) { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } };
  var gravar = function (k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (_) {} };
  var fetchOriginal = window.fetch.bind(window);

  async function post(rota, corpo) {
    var h = { 'Content-Type': 'application/json' };
    if (ler(TK)) h.Authorization = 'Bearer ' + ler(TK);
    var r = await fetchOriginal(API_URL + rota, { method: 'POST', headers: h, body: JSON.stringify(corpo) });
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(d.erro || 'Não foi possível concluir.');
    return d;
  }

  /* janela simples: campos = [[id, rotulo, tipo]] */
  function janela(titulo, texto, campos, botao, acao, fixa, aoFechar) {
    var o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;z-index:20000;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:16px';
    o.innerHTML = '<form style="background:#fff;color:#111;border-radius:18px;padding:20px;width:100%;max-width:400px;max-height:90vh;overflow:auto">' +
      '<h2 style="margin:0 0 8px;font-size:19px">' + titulo + '</h2><p style="margin:0 0 12px;font-size:14px;line-height:1.5">' + texto + '</p>' +
      campos.map(function (c) { return '<input data-c="' + c[0] + '" type="' + c[2] + '" placeholder="' + c[1] + '" style="display:block;width:100%;box-sizing:border-box;margin:8px 0;padding:13px;border:1px solid #ccc;border-radius:10px;font-size:16px;background:#fff;color:#111">'; }).join('') +
      '<div data-erro style="color:#c62828;font-size:13px;min-height:18px"></div>' +
      '<button type="submit" style="width:100%;padding:14px;border:0;border-radius:10px;background:#00A844;color:#fff;font-weight:700;font-size:15px">' + botao + '</button>' +
      (fixa ? '' : '<button type="button" data-x style="width:100%;padding:10px;border:0;background:none;color:#555;margin-top:6px">Fechar</button>') + '</form>';
    document.body.appendChild(o);
    function fechar() { o.remove(); if (aoFechar) aoFechar(); }
    if (!fixa) o.querySelector('[data-x]').onclick = fechar;
    o.querySelector('form').onsubmit = async function (ev) {
      ev.preventDefault();
      var v = {}, b = o.querySelector('[type=submit]');
      o.querySelectorAll('[data-c]').forEach(function (i) { v[i.getAttribute('data-c')] = i.value; });
      b.disabled = true;
      try { await acao(v, o); } catch (e) { o.querySelector('[data-erro]').textContent = e.message; b.disabled = false; }
    };
  }

  function mostrarCodigo(codigo, depois) {
    janela('Guarde seu código', 'Anote ou tire um print. Ele vale <b>uma vez</b> e substitui o anterior. Não envie a ninguém, nem a quem disser ser do Trem de Tudo.<br><br><b style="display:block;text-align:center;font-size:22px;letter-spacing:2px">' + codigo + '</b>', [], 'Já guardei', async function (v, o) { o.remove(); if (depois) depois(); }, true);
  }

  function recuperar() {
    janela('Esqueci minha senha', 'Informe seu WhatsApp e o código de recuperação.', [['whatsapp', 'WhatsApp com DDD', 'tel'], ['codigo', 'Código de recuperação', 'text']], 'Entrar', async function (v) {
      var d = await post('/api/senha/recuperar', { app: PAPEL, whatsapp: v.whatsapp, codigo: v.codigo });
      gravar(TK, d.token); gravar(TICKET, d.ticket); location.reload();
    });
  }

  function trocar() {
    janela('Crie uma nova senha', 'Você entrou com o código. Defina a nova senha para continuar.', [['a', 'Nova senha (mín. 6)', 'password'], ['b', 'Repita a senha', 'password']], 'Salvar senha', async function (v, o) {
      if (v.a !== v.b) throw new Error('As senhas não são iguais.');
      var d = await post('/api/senha/nova', { ticket: ler(TICKET), senha_nova: v.a });
      gravar(TICKET, ''); o.remove(); mostrarCodigo(d.codigo);
    }, true);
  }

  function gerar() {
    janela('Código de recuperação', 'Digite sua senha atual para gerar um código novo.', [['s', 'Senha atual', 'password']], 'Gerar código', async function (v, o) {
      var d = await post('/api/senha/codigo', { senha_atual: v.s });
      o.remove(); mostrarCodigo(d.codigo);
    });
  }

  /* alteracao de Pix/link: o Worker responde 428 pedindo a senha */
  window.fetch = async function (url, init) {
    var r = await fetchOriginal(url, init);
    if (r.status !== 428) return r;
    var senha = await new Promise(function (ok) {
      janela('Confirme sua senha', 'Você está alterando o Pix ou o link de pagamento.', [['s', 'Senha', 'password']], 'Confirmar', async function (v, o) { o.remove(); ok(v.s); }, false, function () { ok(''); });
    });
    if (!senha) return r;
    var corpo = JSON.parse(init.body); corpo.senha_atual = senha;
    return fetchOriginal(url, Object.assign({}, init, { body: JSON.stringify(corpo), signal: undefined }));
  };

  function botao(id, rotulo, acao) {
    var b = document.createElement('button');
    b.type = 'button'; b.id = id; b.textContent = rotulo; b.onclick = acao;
    b.style.cssText = 'display:block;width:100%;background:none;border:0;color:#00A844;font-weight:700;padding:12px;cursor:pointer;font-size:14px';
    return b;
  }

  function injetar() {
    var senha = $('l-senha') || $('a-senha');
    var cadastro = senha && senha.id === 'a-senha' && typeof authModo !== 'undefined' && authModo !== 'login';
    if (senha && !cadastro && !$('tr-esqueci') && !ler(TK)) {
      var alvo = senha.closest('.pw, .pw-wrap') || senha;
      alvo.parentNode.insertBefore(botao('tr-esqueci', 'Esqueci minha senha', recuperar), alvo.nextSibling);
    }
    if (!ler(TK) || $('tr-gerar')) return;
    var caixa = PAPEL === 'comerciante' ? $('tab-ajustes') : PAPEL === 'entregador' ? $('tab-perfil') : null;
    if (PAPEL === 'cliente' && typeof authContaMode !== 'undefined' && authContaMode) caixa = $('auth-body');
    if (PAPEL === 'gestor') {
      caixa = document.body;
      var g = botao('tr-gerar', '🔑 Código de recuperação', gerar);
      g.style.cssText += ';position:fixed;left:12px;bottom:12px;width:auto;z-index:900;background:#fff;border-radius:20px;box-shadow:0 4px 14px rgba(0,0,0,.25)';
      caixa.appendChild(g); return;
    }
    if (caixa) caixa.appendChild(botao('tr-gerar', '🔑 Código de recuperação', gerar));
  }

  function iniciar() {
    if (ler(TICKET) && ler(TK)) trocar(); else gravar(TICKET, '');
    setInterval(injetar, 700);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
