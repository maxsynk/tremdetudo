/* ======================================================================
   entregador-backend.js — Rotas para pedidos de entregador
   Adicione no seu server.js:
     const entregadorRoutes = require('./entregador-backend');
     entregadorRoutes(app, db, autenticarEntregador);
   ====================================================================== */

module.exports = function (app, db, autenticarEntregador) {

  /* ---------- GET /api/pedidos-disponiveis ---------- */
  app.get('/api/pedidos-disponiveis', autenticarEntregador, async (req, res) => {
    try {
      const entregadorId = req.usuario.id;
      const status = req.query.status || 'aguardando_entregador';

      /* Busca pedidos abertos para entrega.
         Ajuste os nomes das colunas conforme seu banco. */
      const sql = `
        SELECT p.*, l.nome AS loja_nome, b.nome AS bairro_nome
        FROM pedidos p
        LEFT JOIN lojas l ON l.id = p.loja_id
        LEFT JOIN bairros b ON b.id = p.bairro_id
        WHERE p.status = ?
          AND (p.entregador_id IS NULL OR p.entregador_id = 0)
        ORDER BY p.criado_em ASC
        LIMIT 50
      `;
      const [rows] = await db.query(sql, [status]);
      res.json({ pedidos: rows, total: rows.length });
    } catch (e) {
      console.error('[entregador] /pedidos-disponiveis:', e);
      res.status(500).json({ erro: 'Erro ao buscar pedidos.' });
    }
  });

  /* ---------- POST /api/pedidos/:id/aceitar ---------- */
  app.post('/api/pedidos/:id/aceitar', autenticarEntregador, async (req, res) => {
    try {
      const pedidoId = Number(req.params.id);
      const entregadorId = req.usuario.id;

      /* UPDATE atômico: só aceita se ainda estiver disponível */
      const sql = `
        UPDATE pedidos
        SET entregador_id = ?, status = 'em_entrega', aceito_em = NOW()
        WHERE id = ?
          AND status = 'aguardando_entregador'
          AND (entregador_id IS NULL OR entregador_id = 0)
      `;
      const [result] = await db.query(sql, [entregadorId, pedidoId]);

      if (!result.affectedRows) {
        return res.status(409).json({ erro: 'Pedido já foi aceito por outro entregador ou não está mais disponível.' });
      }

      /* Notifica a loja e o cliente via WebSocket (se implementado) */
      if (app.locals.notificar) {
        try { app.locals.notificar('pedido_aceito', { pedidoId, entregadorId }); } catch (_) {}
      }

      res.json({ ok: true, pedidoId, entregadorId });
    } catch (e) {
      console.error('[entregador] /aceitar:', e);
      res.status(500).json({ erro: 'Erro ao aceitar pedido.' });
    }
  });

  /* ---------- POST /api/pedidos/:id/entregue ---------- */
  app.post('/api/pedidos/:id/entregue', autenticarEntregador, async (req, res) => {
    try {
      const pedidoId = Number(req.params.id);
      const entregadorId = req.usuario.id;
      const [result] = await db.query(
        `UPDATE pedidos SET status = 'entregue', entregue_em = NOW()
         WHERE id = ? AND entregador_id = ? AND status = 'em_entrega'`,
        [pedidoId, entregadorId]
      );
      if (!result.affectedRows) return res.status(404).json({ erro: 'Pedido não encontrado.' });
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ erro: 'Erro ao finalizar pedido.' });
    }
  });
};