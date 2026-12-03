# Walco Engenharia — Site Institucional (`siteWalco`)

Site institucional oficial da **Walco Engenharia** (**Walco Serviços de Energia Elétrica** — *"Soluções em Energia"*), desenvolvido em **React + TypeScript + Vite + Tailwind CSS**, seguindo rigorosamente as diretrizes oficiais do pacote `Pacote_Migracao_Walco_Aprovados`.

## Estrutura do Projeto

- `public/brand/` — Versões transparentes da logo oficial Walco (`walco-logo-light.png` e `walco-logo-dark.png`)
- `public/images/` — Fotografias industriais 16:9 de catálogo (`hero-engenharia.jpg`, `bess-solar.jpg`, `engenharia-infra.jpg`)
- `src/config/company.ts` — Ponto único para configuração dos dados oficiais de contato (WhatsApp, telefone, e-mail, localização, CNPJ/CREA e redes sociais)
- `src/data/services.ts` — Catálogo das 8 áreas oficiais de atuação (sem nobreaks)
- `src/components/` — Seções modulares do site (`Navbar`, `Hero`, `PillarsBar`, `ServicesSection`, `TechHighlightSection`, `MethodologySection`, `ContactSection`, `Footer`)
- `docs/DIRETRIZES_MARCA_WALCO.md` e `.agent/rules/walco-brand.md` — Governança permanente da marca no workspace

## Como Atualizar os Dados de Contato Reais

Edite `src/config/company.ts` e preencha apenas os campos oficiais confirmados (telefone, WhatsApp, e-mail, cidade/estado, registro e redes sociais). Campos em branco são omitidos automaticamente da interface.

## Desenvolvimento Local e Publicação

> **Nota sobre Google Drive (`H:\`)**: Unidades virtuais em nuvem podem gerar erros `EBADF`/`EPERM` durante `npm install`. Para desenvolver localmente, recomenda-se copiar a pasta para um diretório NTFS local (ex.: `C:\projetos\siteWalco`) e executar:

```bash
npm install
npm run dev     # servidor local de desenvolvimento
npm run build   # gera o pacote estático pronto para publicação em dist/
```

A pasta `dist/` gerada já contém o site estático completo e pode ser publicada diretamente em Vercel, Netlify, Cloudflare Pages ou hospedagem tradicional.
