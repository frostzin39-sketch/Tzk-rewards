# TZK REWARDS
Node.js ≥ 22.13, **zero dependências** (`node:http`, `node:sqlite`, `node:crypto`). Front em HTML/CSS/JS puro (CSP estrita).

## Instalação
1. `cp .env.example .env` e preencha (nunca versione `.env`).
2. `npm start` → http://localhost:3000 · `npm test` roda os testes.
3. O admin é criado no 1º start com `ADMIN_EMAIL`/`ADMIN_PASSWORD` (≥12 caracteres). Entre e use **Painel Administrativo**: link TikTok, preços VIP/PREMIUM, oportunidades, atualizações e conteúdos.

## Banco
SQLite (`DB_FILE`), criado automaticamente. Todas as consultas usam parâmetros. Faça backup do arquivo.

## Mercado Pago
1. Painel de desenvolvedor → crie aplicação → copie o **Access Token** (use o de TESTE no sandbox) para `MP_ACCESS_TOKEN`.
2. Webhooks → URL `https://SEU_DOMINIO/api/webhook`, evento **Pagamentos** → copie a **chave secreta** para `MP_WEBHOOK_SECRET`.
3. Teste com contas/cartões de teste do MP antes de produção. O acesso só é liberado após o servidor consultar o pagamento no MP e conferir valor e referência.

## Hospedagem
Requer processo Node persistente + disco (VPS, Render, Railway, Fly com volume), atrás de HTTPS; defina `BASE_URL` com https. (Vercel serverless não serve para SQLite em arquivo.)

## Testes (executados: 7/7 ok, `npm test`)
Cabeçalhos/CSP e path traversal, cadastro/validação/LGPD, CSRF, rotas protegidas e admin, SQLi no login, XSS/URLs `javascript:` rejeitadas, publicação admin, webhook (assinatura inválida, valor divergente, idempotência, reembolso) contra MP simulado, rate limit.

## Concluído
Identidade roxa + logo SVG, home, TikTok Lite (link via `TIKTOK_INVITE_URL`/painel), oportunidades, central de atualizações (vazio mostra aviso), cadastro/login/logout, área VIP por plano, checkout Mercado Pago, webhook validado, histórico de pagamentos, painel admin (usuários, planos, pagamentos, conteúdos, estatísticas), segurança (scrypt, sessão HttpOnly, CSRF, rate limit, CSP).

## Pendente (não implementado / não testado)
- Next.js/TypeScript/Supabase/Framer Motion (substituídos por stack sem dependências).
- Recuperação de senha (exige provedor de e-mail), notificações e alertas de vencimento, preferências.
- Suporte/denúncias, edição de textos fixos do site, tarefas agendadas/APIs de atualização automática.
- Cancelamento: planos são avulsos de 30 dias (sem recorrência).
- Testes de interface/responsividade em navegador, sandbox real do Mercado Pago, auditoria de desempenho/SEO.
