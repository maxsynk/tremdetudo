/* ======================================================================
   senha-backend.js — Recuperação de senha (todos os tipos de usuário)
   Instale: npm install nodemailer bcrypt (ou bcryptjs)
   Adicione no server.js:
     const senhaRoutes = require('./senha-backend');
     senhaRoutes(app, db, { remetente: 'nao-responda@tremdetudo.com.br' });
   ====================================================================== */

const crypto = require('crypto');
const nodemailer = require('nodemailer');
const bcrypt = require('bcrypt'); /* ou bcryptjs */

module.exports = function (app, db, config) {
  config = config || {};
  const REMETENTE = config.remetente || 'nao-responda@tremdetudo.com.br';
  const BASE_URL = config.baseUrl || 'https://tremdetudo.com.br';
  const EXPIRA_MIN = 30;

  /* Transporte de e-mail — ajuste SMTP conforme seu provedor */
  const transporter = nodemailer.createTransport({
    host: config.smtpHost || process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(config.smtpPort || process.env.SMTP_PORT || 587),
    secure: false,
    auth: {
      user: config.smtpUser || process.env.SMTP_USER,
      pass: config.smtpPass || process.env.SMTP_PASS
    }
  });

  /* ---------- POST /api/auth/forgot-password ---------- */
  app.post('/api/auth/forgot-password', async (req, res) => {
    try {
      const email = String((req.body || {}).email || '').trim().toLowerCase();
      /* Sempre responde 200 para não revelar se o e-mail existe */
      const respostaPadrao = { ok: true, mensagem: 'Se o e-mail estiver cadastrado, você receberá um link.' };

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.json(respostaPadrao);
      }

      /* Busca em TODAS as tabelas de usuário.
         Ajuste os nomes conforme o seu schema. */
      const tabelas = ['usuarios', 'lojistas', 'entregadores', 'gestores', 'clientes'];
      let achado = null;
      for (const tab of tabelas) {
        try {
          const [rows] = await db.query(`SELECT id, email, nome FROM ${tab} WHERE LOWER(email) = ? LIMIT 1`, [email]);
          if (rows && rows.length) { achado = { ...rows[0], tabela: tab }; break; }
        } catch (_) { /* tabela pode não existir — ignora */ }
      }
      if (!achado) return res.json(respostaPadrao);

      /* Gera token aleatório e guarda HASH no banco */
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const expiraEm = new Date(Date.now() + EXPIRA_MIN * 60 * 1000);

      /* Cria tabela se não existir (roda uma vez, seguro) */
      try {
        await db.query(`CREATE TABLE IF NOT EXISTS reset_tokens (
          id INT AUTO_INCREMENT PRIMARY KEY,
          usuario_id INT NOT NULL,
          usuario_tabela VARCHAR(50) NOT NULL,
          token_hash VARCHAR(64) NOT NULL UNIQUE,
          expira_em DATETIME NOT NULL,
          usado_em DATETIME NULL,
          criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_token (token_hash)
        )`);
      } catch (_) {}

      await db.query(
        `INSERT INTO reset_tokens (usuario_id, usuario_tabela, token_hash, expira_em) VALUES (?, ?, ?, ?)`,
        [achado.id, achado.tabela, tokenHash, expiraEm]
      );

      const link = `${BASE_URL}/reset.html?token=${token}`;
      /* Envia e-mail (silencioso — se falhar, ainda responde ok) */
      transporter.sendMail({
        from: REMETENTE,
        to: email,
        subject: 'Redefinir sua senha — Trem de Tudo',
        html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:20px">
            <h2 style="color:#111">Olá, ${escapeHtml(achado.nome || 'tudo bem')}!</h2>
            <p style="color:#444;line-height:1.6">Recebemos um pedido para redefinir a senha da sua conta no <b>Trem de Tudo</b>.</p>
            <p style="color:#444;line-height:1.6">Clique no botão abaixo para criar uma nova senha:</p>
            <p style="text-align:center;margin:28px 0">
              <a href="${link}" style="background:#00C853;color:#fff;text-decoration:none;padding:14px 28px;border-radius:10px;font-weight:700;display:inline-block">Criar nova senha</a>
            </p>
            <p style="color:#666;font-size:13px;line-height:1.6">Este link expira em ${EXPIRA_MIN} minutos. Se você não pediu, ignore este e-mail.</p>
            <p style="color:#999;font-size:11px;word-break:break-all">Ou copie e cole: ${link}</p>
          </div>
        `
      }).catch(e => console.error('[senha] erro ao enviar email:', e));

      return res.json(respostaPadrao);
    } catch (e) {
      console.error('[senha] /forgot-password:', e);
      return res.json({ ok: true, mensagem: 'Se o e-mail estiver cadastrado, você receberá um link.' });
    }
  });

  /* ---------- POST /api/auth/validar-token ---------- */
  app.post('/api/auth/validar-token', async (req, res) => {
    try {
      const token = String((req.body || {}).token || '');
      if (!token) return res.json({ valido: false });
      const hash = crypto.createHash('sha256').update(token).digest('hex');
      const [rows] = await db.query(
        `SELECT id, expira_em, usado_em FROM reset_tokens WHERE token_hash = ? LIMIT 1`,
        [hash]
      );
      if (!rows.length) return res.json({ valido: false });
      const r = rows[0];
      if (r.usado_em) return res.json({ valido: false, motivo: 'usado' });
      if (new Date(r.expira_em) < new Date()) return res.json({ valido: false, motivo: 'expirado' });
      return res.json({ valido: true });
    } catch (e) {
      console.error('[senha] /validar-token:', e);
      return res.json({ valido: false });
    }
  });

  /* ---------- POST /api/auth/reset-password ---------- */
  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const token = String((req.body || {}).token || '');
      const novaSenha = String((req.body || {}).nova_senha || '');
      if (!token) return res.status(400).json({ erro: 'Token ausente.' });
      if (novaSenha.length < 6) return res.status(400).json({ erro: 'Senha muito curta (mínimo 6).' });

      const hash = crypto.createHash('sha256').update(token).digest('hex');
      const [rows] = await db.query(
        `SELECT id, usuario_id, usuario_tabela, expira_em, usado_em FROM reset_tokens WHERE token_hash = ? LIMIT 1`,
        [hash]
      );
      if (!rows.length) return res.status(400).json({ erro: 'Token inválido.' });
      const r = rows[0];
      if (r.usado_em) return res.status(400).json({ erro: 'Este link já foi usado.' });
      if (new Date(r.expira_em) < new Date()) return res.status(400).json({ erro: 'Link expirado. Solicite outro.' });

      /* Hash da nova senha */
      const senhaHash = await bcrypt.hash(novaSenha, 10);

      /* Atualiza a senha na tabela correta */
      const tab = r.usuario_tabela;
      /* Ajuste o nome da coluna conforme seu banco: senha_hash / password_hash / senha */
      try {
        await db.query(`UPDATE ${tab} SET senha_hash = ? WHERE id = ?`, [senhaHash, r.usuario_id]);
      } catch (_) {
        await db.query(`UPDATE ${tab} SET senha = ? WHERE id = ?`, [senhaHash, r.usuario_id]);
      }

      /* Marca o token como usado */
      await db.query(`UPDATE reset_tokens SET usado_em = NOW() WHERE id = ?`, [r.id]);

      /* Invalida outros tokens do mesmo usuário (opcional) */
      await db.query(
        `UPDATE reset_tokens SET usado_em = NOW() WHERE usuario_id = ? AND usuario_tabela = ? AND usado_em IS NULL`,
        [r.usuario_id, tab]
      );

      return res.json({ ok: true, mensagem: 'Senha redefinida com sucesso.' });
    } catch (e) {
      console.error('[senha] /reset-password:', e);
      return res.status(500).json({ erro: 'Erro ao redefinir senha.' });
    }
  });

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
};