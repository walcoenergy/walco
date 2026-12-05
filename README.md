# Walco — Serviços de Energia Elétrica (`siteWalco`)

Site institucional oficial (`https://www.walco.com.br/`) e página mobile-first **Link da Bio** (`https://www.walco.com.br/bio`) da **Walco Serviços de Energia Elétrica** (*"Soluções em Energia"*), desenvolvidos em **React + TypeScript + Vite + Tailwind CSS**.

## Páginas e Entradas (Multi-Page Build)

- `/` (`index.html` → `src/main.tsx`) — Site institucional completo (Hero com painel de triagem em vidro, 3 Pilares, 4 Serviços principais, Destaques Solar & BESS / Padrão Industrial, Metodologia, Contato e Rodapé).
- `/bio` (`bio/index.html` → `src/bio.tsx`) — **Link da Bio** otimizado para dispositivos móveis (Instagram, WhatsApp, QR Code) com abertura direta dos 3 formulários em pop-up (*Emergencial Imediato*, *Serviço Avulso Agendado* e *Orçamento de Projetos & Soluções*).
  - **Comportamento em PC/Desktop**: acessos a `/bio` vindos de computadores redirecionam automaticamente para `/` (use `/bio?force=bio` para inspecionar a Bio em um PC).

## Configuração de Contatos e Disparo Simultâneo (WhatsApp + E-mail)

Edite `src/config/company.ts` para preencher:
- `contact.whatsappDigits`, `contact.phoneDisplay`, `contact.email`, `contact.location`
- `integrations.notificationEmail` (disparo automático de e-mail em segundo plano)
- `integrations.erpWebhookUrl` (integração futura com o Mini ERP / SaaS descrito em `docs/ARQUITETURA_MINI_ERP_WALCO.md`)

## Publicação

O repositório conta com deploy automático configurado para **GitHub Pages** em `.github/workflows/deploy.yml` com domínio personalizado `www.walco.com.br` (`public/CNAME`).
