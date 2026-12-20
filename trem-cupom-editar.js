/* trem-cupom-editar.js — janela "Editar cupom" usada pela loja e pelo gestor.
   TremCupomEditar.abrir(cupom, { modo: 'loja' | 'gestor', aoSalvar: fn }) */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var dia = function (s) { return s ? String(s).slice(0, 10) : ''; };
  var reais = function (c) { return ((Number(c) || 0) / 100).toFixed(2); };
  var cent = function (v) { return Math.round((Number(String(v).replace(',', '.')) || 0) * 100); };
  var avisar = function (m) { if (typeof window.toast === 'function') window.toast(m); else alert(m); };

  var css = document.createElement('style');
  css.textContent = '.ce-ov{position:fixed;inset:0;z-index:9700;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:14px}' +
    '.ce-box{width:100%;max-width:460px;max-height:92vh;overflow:auto;background:var(--bg,#fff);color:var(--ink,#111);border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:10px;box-shadow:0 20px 60px rgba(0,0,0,.4)}' +
    '.ce-box label{font-size:12px;font-weight:700;display:block;margin-bottom:4px}.ce-box .row{display:flex;gap:8px}.ce-box .row>*{flex:1;min-width:0}';
  document.head.appendChild(css);

  function abrir(c, opc) {
    opc = opc || {}; var gestor = opc.modo === 'gestor';
    var o = document.createElement('div'); o.className = 'ce-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    var pct = c.tipo === 'percentual';
    o.innerHTML = '<div class="ce-box"><b style="font-size:18px">Editar cupom ' + esc(c.codigo) + '</b>' +
      '<div><label>Nome do cupom</label><input id="ce2-titulo" class="field" maxlength="80" value="' + esc(c.titulo) + '"></div>' +
      '<div><label>Detalhes e regras</label><textarea id="ce2-desc" class="field" maxlength="240">' + esc(c.descricao || '') + '</textarea></div>' +
      '<div class="row"><div><label>Tipo</label><select id="ce2-tipo" class="field"><option value="valor"' + (pct ? '' : ' selected') + '>Desconto em reais</option><option value="percentual"' + (pct ? ' selected' : '') + '>Desconto percentual</option></select></div>' +
      '<div><label>Valor / %</label><input id="ce2-valor" class="field" type="number" min="0" step="0.01" value="' + (pct ? c.valor : reais(c.valor)) + '"></div></div>' +
      '<div class="row"><div><label>Pedido mínimo (R$)</label><input id="ce2-min" class="field" type="number" min="0" step="0.01" value="' + reais(c.pedido_minimo_centavos) + '"></div>' +
      '<div><label>Usos totais (0 = sem limite)</label><input id="ce2-total" class="field" type="number" min="0" step="1" value="' + (Number(c.limite_total) || 0) + '"></div></div>' +
      (gestor ? '<div class="row"><div><label>Teto do desconto (R$)</label><input id="ce2-max" class="field" type="number" min="0" step="0.01" value="' + reais(c.desconto_max_centavos) + '"></div>' +
        '<div><label>Usos por cliente</label><input id="ce2-user" class="field" type="number" min="1" step="1" value="' + (Number(c.limite_por_cliente) || 1) + '"></div></div>' +
        '<div><label>Público</label><select id="ce2-pub" class="field"><option value="todos"' + (c.publico === 'novos' ? '' : ' selected') + '>Todos os clientes</option><option value="novos"' + (c.publico === 'novos' ? ' selected' : '') + '>Primeira compra</option></select></div>' : '') +
      '<div class="row"><div><label>Início</label><input id="ce2-ini" class="field" type="date" value="' + dia(c.inicio) + '"></div><div><label>Fim</label><input id="ce2-fim" class="field" type="date" value="' + dia(c.fim) + '"></div></div>' +
      '<label style="display:flex;gap:8px;align-items:center;margin:2px 0"><input id="ce2-ativo" type="checkbox"' + (c.ativo ? ' checked' : '') + '> Cupom ativo (desmarque para pausar)</label>' +
      '<div class="row"><button type="button" class="btn btn-soft" id="ce2-no">Cancelar</button><button type="button" class="btn btn-primary" id="ce2-ok">Salvar</button></div></div>';
    document.body.appendChild(o);
    var q = function (id) { return o.querySelector('#' + id); };
    o.addEventListener('click', function (e) { if (e.target === o) o.remove(); });
    q('ce2-no').onclick = function () { o.remove(); };
    q('ce2-ok').onclick = async function () {
      var tipo = q('ce2-tipo').value, v = Number(q('ce2-valor').value);
      if (!v || v <= 0) return avisar('Informe o desconto.');
      if (tipo === 'percentual' && v > 100) return avisar('O percentual máximo é 100.');
      var ini = q('ce2-ini').value, fim = q('ce2-fim').value;
      if (ini && fim && fim < ini) return avisar('A validade final deve ser posterior ao início.');
      var corpo = { cupom_id: c.id, titulo: q('ce2-titulo').value, descricao: q('ce2-desc').value, tipo: tipo,
        valor: tipo === 'percentual' ? Math.round(v) : cent(v), pedido_minimo_centavos: cent(q('ce2-min').value),
        limite_total: Math.max(0, Math.round(Number(q('ce2-total').value) || 0)), inicio: ini || null, fim: fim || null, ativo: q('ce2-ativo').checked ? 1 : 0 };
      if (gestor) { corpo.desconto_max_centavos = cent(q('ce2-max').value); corpo.limite_por_cliente = Math.max(1, Math.round(Number(q('ce2-user').value) || 1)); corpo.publico = q('ce2-pub').value; }
      var b = q('ce2-ok'); b.disabled = true;
      try {
        await window.tremIr(gestor ? '/api/gestor/cupons/editar' : '/api/comerciante/cupons/editar', { method: 'POST', body: corpo });
        o.remove(); avisar('Cupom atualizado.'); if (typeof opc.aoSalvar === 'function') opc.aoSalvar();
      } catch (e) { avisar(e.message || 'Não foi possível salvar.'); b.disabled = false; }
    };
  }
  window.TremCupomEditar = { abrir: abrir };
})();
