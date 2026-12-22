require('./senha-backend')(app, db, {
  remetente: 'nao-responda@tremdetudo.com.br',
  smtpHost: 'smtp.gmail.com',
  smtpPort: 587,
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS
});