/* ======================================================================
   trem-cadastro.js v1 — cadastro completo compartilhado pelas 4 telas.
   Máscaras, CPF, CEP (ViaCEP), endereço, formulário completo de entregador
   e atalhos de mapa (Google Maps / Waze).
   Incluir DEPOIS do trem-core.js:  <script src="trem-cadastro.js"></script>
   ====================================================================== */
(function () {
  'use strict';

  var UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
  var g = function (id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; };
  var el = function (id) { return document.getElementById(id); };
  var dig = function (v) { return String(v || '').replace(/\D/g, ''); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[c]; }); };

  /* ---------- validações ---------- */
  function cpfValido(c) {
    c = dig(c);
    if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    for (var t = 9; t < 11; t++) {
      var soma = 0;
      for (var i = 0; i < t; i++) soma += Number(c[i]) * (t + 1 - i);
      if (((soma * 10) % 11) % 10 !== Number(c[t])) return false;
    }
    return true;
  }
  function idade(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return 0;
    var n = new Date(iso + 'T00:00:00'), h = new Date(), i = h.getFullYear() - n.getFullYear();
    if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) i--;
    return i;
  }
  function placaValida(p) { return /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, '')); }
  function emailValido(e) { return !e || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); }

  /* ---------- máscaras ---------- */
  function mCPF(v) { var d = dig(v).slice(0, 11); return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'); }
  function mCEP(v) { var d = dig(v).slice(0, 8); return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; }
  function mTel(v) { return dig(v).slice(0, 11); }
  function mPlaca(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7); }
  function ligarMascara(id, fn) {
    var e = el(id); if (!e || e.dataset.mask) return;
    e.dataset.mask = '1';
    e.addEventListener('input', function () { var n = fn(e.value); if (n !== e.value) e.value = n; });
  }

  /* ---------- campos ---------- */
  function campo(id, rotulo, extra, opc) {
    return '<div><label class="label" for="' + id + '">' + rotulo + (opc ? ' <span class="muted xs">(opcional)</span>' : '') + '</label>' +
      '<input id="' + id + '" class="field" ' + (extra || '') + '></div>';
  }
  function enderecoHTML(p, o) {
    o = o || {};
    return '<div class="row" style="align-items:flex-end">' +
        '<div class="grow">' + campo(p + '-cep', 'CEP', 'inputmode="numeric" maxlength="9" placeholder="00000-000" autocomplete="postal-code"') + '</div>' +
        '<div style="width:92px"><label class="label" for="' + p + '-uf">UF</label><select id="' + p + '-uf" class="field">' +
          '<option value="">UF</option>' + UFS.map(function (u) { return '<option' + (u === (o.uf || 'MG') ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></div>' +
      '</div>' +
      campo(p + '-rua', 'Rua / Avenida', 'placeholder="Nome da rua" autocomplete="address-line1"') +
      '<div class="row">' +
        '<div class="grow">' + campo(p + '-numero', 'Número', 'placeholder="Ex.: 142 ou S/N" maxlength="10"') + '</div>' +
        '<div class="grow">' + campo(p + '-compl', 'Complemento', 'placeholder="Apto, bloco, casa 2" maxlength="60"', true) + '</div>' +
      '</div>' +
      campo(p + '-bairro', 'Bairro', 'placeholder="Seu bairro" autocomplete="address-level3"') +
      campo(p + '-cidade', 'Cidade', 'placeholder="Cidade" autocomplete="address-level2"') +
      (o.semReferencia ? '' : campo(p + '-ref', 'Ponto de referência', 'maxlength="120" placeholder="Ex.: ao lado da padaria, portão azul, casa amarela"', true));
  }
  function lerEndereco(p) {
    return {
      cep: dig(g(p + '-cep')), rua: g(p + '-rua'), numero: g(p + '-numero'), complemento: g(p + '-compl'),
      bairro_nome: g(p + '-bairro'), cidade: g(p + '-cidade'), uf: g(p + '-uf').toUpperCase(), referencia: g(p + '-ref')
    };
  }
  function validarEndereco(e) {
    if (e.cep.length !== 8) return 'CEP inválido (8 números).';
    if (e.rua.length < 3) return 'Informe a rua.';
    if (!e.numero) return 'Informe o número (ou S/N).';
    if (e.bairro_nome.length < 2) return 'Informe o bairro.';
    if (e.cidade.length < 2) return 'Informe a cidade.';
    if (UFS.indexOf(e.uf) < 0) return 'Escolha o estado (UF).';
    return '';
  }
  function setEndereco(p, e) {
    e = e || {};
    var m = { cep: mCEP(e.cep), rua: e.rua, numero: e.numero, compl: e.complemento, bairro: e.bairro_nome, cidade: e.cidade, uf: e.uf, ref: e.referencia };
    Object.keys(m).forEach(function (k) { var x = el(p + '-' + k); if (x && m[k] != null && m[k] !== '') x.value = m[k]; });
  }
  function textoEndereco(e) {
    if (!e || !e.rua) return '';
    return e.rua + ', ' + (e.numero || 'S/N') + (e.complemento ? ' - ' + e.complemento : '') + ' - ' + (e.bairro_nome || '') + ', ' + (e.cidade || '') + '/' + (e.uf || '');
  }
  function ligarEndereco(p) {
    ligarMascara(p + '-cep', mCEP);
    var c = el(p + '-cep'); if (!c || c.dataset.via) return;
    c.dataset.via = '1';
    c.addEventListener('input', function () {
      var d = dig(c.value); if (d.length !== 8) return;
      var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 6000);
      fetch('https://viacep.com.br/ws/' + d + '/json/', { signal: ctl.signal }).then(function (r) { return r.json(); }).then(function (j) {
        clearTimeout(t); if (!j || j.erro) return;
        var put = function (k, v) { var x = el(p + '-' + k); if (x && v && !x.value) x.value = v; };
        put('rua', j.logradouro); put('bairro', j.bairro); put('cidade', j.localidade);
        var u = el(p + '-uf'); if (u && j.uf) u.value = j.uf;
        var n = el(p + '-numero'); if (n && !n.value) n.focus();
      }).catch(function () { clearTimeout(t); });
    });
  }

  /* ---------- mapas ---------- */
  function mapas(texto) {
    var q = encodeURIComponent(String(texto || '').trim());
    return {
      google: 'https://www.google.com/maps/dir/?api=1&destination=' + q + '&travelmode=driving',
      waze: 'https://waze.com/ul?q=' + q + '&navigate=yes',
      ver: 'https://www.google.com/maps/search/?api=1&query=' + q
    };
  }
  function botoesMapa(texto, rotulo) {
    if (!texto) return '';
    var m = mapas(texto);
    return '<div class="row" style="gap:8px;margin-top:8px">' +
      '<a class="btn btn-soft btn-sm grow" target="_blank" rel="noopener" href="' + m.google + '"><i class="fa-solid fa-location-arrow"></i> Google Maps' + (rotulo ? ' · ' + esc(rotulo) : '') + '</a>' +
      '<a class="btn btn-soft btn-sm grow" target="_blank" rel="noopener" href="' + m.waze + '"><i class="fa-brands fa-waze"></i> Waze</a></div>';
  }

  /* ---------- formulário completo de entregador (gestor e loja) ---------- */
  var VEIC = {};
  function setVeic(p, v) {
    VEIC[p] = v;
    var a = el(p + '-vm'), b = el(p + '-vb');
    if (a) a.classList.toggle('on', v === 'moto');
    if (b) b.classList.toggle('on', v === 'bicicleta');
    var m = el(p + '-blocomoto'), k = el(p + '-blocobike');
    if (m) m.classList.toggle('hidden', v !== 'moto');
    if (k) k.classList.toggle('hidden', v === 'moto');
  }
  function entregadorHTML(p) {
    var h =
      '<div class="notice"><i class="fa-solid fa-id-card"></i><div>Cadastro completo do entregador. Todos os dados abaixo são obrigatórios, exceto os marcados como opcionais.</div></div>' +
      campo(p + '-nome', 'Nome completo', 'placeholder="Como está no documento" autocomplete="off"') +
      '<div class="row">' + '<div class="grow">' + campo(p + '-cpf', 'CPF', 'inputmode="numeric" maxlength="14" placeholder="000.000.000-00"') + '</div>' +
        '<div class="grow">' + campo(p + '-rg', 'RG', 'maxlength="20" placeholder="Número do RG"') + '</div></div>' +
      '<div class="row">' + '<div class="grow">' + campo(p + '-nasc', 'Nascimento', 'type="date"') + '</div>' +
        '<div class="grow">' + campo(p + '-wa', 'WhatsApp / telefone', 'inputmode="numeric" maxlength="11" placeholder="DDD + número"') + '</div></div>' +
      campo(p + '-email', 'E-mail', 'type="email" placeholder="voce@email.com"', true) +
      campo(p + '-senha', 'Senha de acesso', 'type="password" placeholder="Mínimo 6 caracteres" autocomplete="new-password"') +
      '<div class="bold small" style="margin-top:6px">Endereço onde mora</div>' + enderecoHTML(p, { semReferencia: false }) +
      '<div class="bold small" style="margin-top:6px">Veículo</div>' +
      '<div class="choices"><button type="button" class="choice on" id="' + p + '-vm" onclick="TremCad.setVeic(\'' + p + '\',\'moto\')">Moto</button>' +
        '<button type="button" class="choice" id="' + p + '-vb" onclick="TremCad.setVeic(\'' + p + '\',\'bicicleta\')">Bicicleta</button></div>' +
      '<div class="stack" id="' + p + '-blocomoto">' +
        '<div class="row"><div class="grow">' + campo(p + '-placa', 'Placa', 'maxlength="8" placeholder="ABC1D23" autocapitalize="characters"') + '</div>' +
          '<div class="grow">' + campo(p + '-modelo', 'Modelo e cor', 'placeholder="Ex.: CG 160 preta"') + '</div></div>' +
        '<div class="row"><div class="grow">' + campo(p + '-cnhnum', 'Nº da CNH', 'inputmode="numeric" maxlength="11" placeholder="11 dígitos"') + '</div>' +
          '<div class="grow"><label class="label" for="' + p + '-cnh">Categoria CNH</label><select id="' + p + '-cnh" class="field"><option value="">Selecione</option><option value="A">A</option><option value="AB">AB</option><option value="outra">Outra / em andamento</option></select></div></div>' +
        '<div><label class="label" for="' + p + '-ear">Atividade remunerada (EAR)</label><select id="' + p + '-ear" class="field"><option value="">Não sei</option><option value="sim">Tem EAR</option><option value="nao">Não tem</option></select></div>' +
      '</div>' +
      '<div class="stack hidden" id="' + p + '-blocobike">' +
        '<div class="row"><div class="grow"><label class="label" for="' + p + '-biketipo">Tipo de bicicleta</label><select id="' + p + '-biketipo" class="field"><option value="comum">Comum</option><option value="eletrica">Elétrica</option></select></div>' +
          '<div class="grow"><label class="label" for="' + p + '-bag">Mochila / bag</label><select id="' + p + '-bag" class="field"><option value="sim">Tem</option><option value="nao">Ainda não</option></select></div></div>' +
      '</div>' +
      '<div class="bold small" style="margin-top:6px">Recebimento e emergência</div>' +
      '<div class="row"><div style="width:110px"><label class="label" for="' + p + '-pixtipo">Tipo Pix</label><select id="' + p + '-pixtipo" class="field"><option value="cpf">CPF</option><option value="telefone">Celular</option><option value="email">E-mail</option><option value="aleatoria">Aleatória</option></select></div>' +
        '<div class="grow">' + campo(p + '-pix', 'Chave Pix', 'placeholder="Chave no nome do entregador"', true) + '</div></div>' +
      '<div class="row"><div class="grow">' + campo(p + '-emnome', 'Contato de emergência', 'placeholder="Nome"') + '</div>' +
        '<div class="grow">' + campo(p + '-emtel', 'Telefone', 'inputmode="numeric" maxlength="11" placeholder="DDD + número"') + '</div></div>';
    return h;
  }
  function ligarEntregador(p) {
    ligarMascara(p + '-cpf', mCPF); ligarMascara(p + '-wa', mTel); ligarMascara(p + '-emtel', mTel);
    ligarMascara(p + '-placa', mPlaca); ligarMascara(p + '-cnhnum', function (v) { return dig(v).slice(0, 11); });
    ligarEndereco(p); setVeic(p, VEIC[p] || 'moto');
    var n = el(p + '-nasc'); if (n) n.max = new Date().toISOString().slice(0, 10);
  }
  function lerEntregador(p) {
    var v = VEIC[p] || 'moto', moto = v === 'moto';
    var d = {
      nome: g(p + '-nome'), cpf: dig(g(p + '-cpf')), rg: g(p + '-rg'), nascimento: g(p + '-nasc'), whatsapp: dig(g(p + '-wa')),
      email: g(p + '-email') || null, senha: (el(p + '-senha') || {}).value || '', veiculo: v,
      emergencia_nome: g(p + '-emnome'), emergencia_tel: dig(g(p + '-emtel')),
      pix_tipo: g(p + '-pix') ? g(p + '-pixtipo') : null, pix_chave: g(p + '-pix') || null
    };
    var end = lerEndereco(p); Object.keys(end).forEach(function (k) { d[k] = end[k]; });
    if (moto) {
      d.placa = mPlaca(g(p + '-placa')); d.modelo_veiculo = g(p + '-modelo'); d.cnh_numero = dig(g(p + '-cnhnum'));
      d.cnh_categoria = g(p + '-cnh'); d.cnh_ear = g(p + '-ear') || null;
    } else { d.bike_tipo = g(p + '-biketipo'); d.bike_bag = g(p + '-bag'); }
    var erro = validarEntregador(d);
    return erro ? { erro: erro } : { dados: d };
  }
  function validarEntregador(d) {
    if (d.nome.split(/\s+/).filter(Boolean).length < 2) return 'Informe nome e sobrenome.';
    if (!cpfValido(d.cpf)) return 'CPF inválido.';
    if (d.rg.length < 5) return 'Informe o RG.';
    var i = idade(d.nascimento); if (i < 18 || i > 100) return 'O entregador precisa ter 18 anos ou mais.';
    if (d.whatsapp.length < 10) return 'WhatsApp inválido. Use DDD + número.';
    if (!emailValido(d.email || '')) return 'E-mail inválido.';
    if (String(d.senha || '').length < 6) return 'A senha precisa ter 6 caracteres ou mais.';
    var e = validarEndereco(d); if (e) return e;
    if (d.veiculo === 'moto') {
      if (!placaValida(d.placa)) return 'Placa inválida.';
      if (d.modelo_veiculo.length < 2) return 'Informe o modelo e a cor da moto.';
      if (d.cnh_numero.length !== 11) return 'CNH: informe os 11 números.';
      if (!d.cnh_categoria) return 'Escolha a categoria da CNH.';
    }
    if (d.emergencia_nome.length < 2 || d.emergencia_tel.length < 10) return 'Informe nome e telefone do contato de emergência.';
    return '';
  }

  window.TremCad = {
    UFS: UFS, dig: dig, cpfValido: cpfValido, idade: idade, placaValida: placaValida, emailValido: emailValido,
    mCPF: mCPF, mCEP: mCEP, mTel: mTel, mPlaca: mPlaca, ligarMascara: ligarMascara,
    campo: campo, enderecoHTML: enderecoHTML, lerEndereco: lerEndereco, validarEndereco: validarEndereco,
    setEndereco: setEndereco, textoEndereco: textoEndereco, ligarEndereco: ligarEndereco,
    mapas: mapas, botoesMapa: botoesMapa,
    entregadorHTML: entregadorHTML, ligarEntregador: ligarEntregador, lerEntregador: lerEntregador, validarEntregador: validarEntregador, setVeic: setVeic
  };
})();
