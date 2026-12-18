# Regras Oficiais da Marca — Walco Engenharia

Estas regras são obrigatórias para qualquer código, texto, layout, imagem ou material criado neste workspace (`siteWalco`).

## Identidade Oficial
- **Nome:** Walco Engenharia
- **Identidade comercial:** Walco Serviços de Energia Elétrica
- **Slogan oficial:** Soluções em Energia
- **Estilo visual:** Minimalista premium / engenharia industrial — aparência corporativa, técnica, moderna, precisa e confiável.

## Paleta de Cores Oficial
- **Azul-marinho (institucional principal):** `#03152E`, `#051C3D`, `#0A2A5E`, `#004B9B`
- **Verde-energia (destaque e identificação tecnológica):** `#6EC414`, `#7AC918`, `#3E9A16`
- **Cinza-grafite (apoio e elementos secundários):** `#1F2937`, `#4B5563`
- **Branco / Cinza gelo (fundos e contraste):** `#FFFFFF`, `#F4F7FA`

## Preservação da Logo Oficial
- Utilizar exclusivamente a logo oficial Walco aprovada com a assinatura **"SERVIÇOS DE ENERGIA ELÉTRICA"** (`public/brand/walco-logo-light.png` em fundos claros e `public/brand/walco-logo-dark.png` em fundos escuros).
- **Nunca** redesenhar, distorcer, alterar tipografia, proporções, cores ou o detalhe verde-energia da letra **W** sem autorização expressa.

## Áreas de Atuação Oficiais (Lista Fechada)
1. Projetos elétricos
2. Execução de instalações e serviços elétricos
3. Laudos técnicos
4. Consultoria em engenharia elétrica
5. Energia solar fotovoltaica
6. Sistemas de armazenamento de energia com baterias (BESS)
7. Infraestrutura e cabeamento estruturado
8. Soluções de energia e infraestrutura elétrica

## Proibições Expressas (Regra de Continuidade)
1. **NUNCA incluir nobreaks** em textos, cards, serviços, SEO ou materiais comerciais sem autorização expressa.
2. **NUNCA mencionar ou reutilizar marcas antigas/exploratórias:** MBM, MM Energia, Bento Energia ou M3M Energy.
3. **NUNCA incluir o cartão de Mauro Bento** (o único cartão aprovado no pacote de migração é Wesley Costa — Eletrotécnico).
4. **NUNCA inventar dados comerciais** (telefones, WhatsApp, e-mails, endereços, CNPJ, CREA, redes sociais). Não copiar dados fictícios de mockups (ex.: `(62) 9 9999-9999`). Todos os dados institucionais devem residir em `src/config/company.ts` somente após confirmação do proprietário.
5. **Uniformes e segurança:** nunca apresentar uniformes comuns como substitutos de EPIs ou vestimentas certificadas de proteção elétrica / arco elétrico.
6. **Padrão de imagens:** alta qualidade visual, preferência por imagens realistas de catálogo no formato horizontal 16:9, salvo solicitação diferente.

## Empresas Emissoras (Propostas e Relatórios)
- O portal interno suporta múltiplas empresas emissoras cadastradas pelo administrador em `#/empresas` (tabela `public.issuer_companies` e bucket `issuer-logos` no Supabase).
- Ao selecionar outra empresa emissora em uma proposta comercial ou relatório da Calculadora Solar FV, o nome curto, razão social, slogan, CNPJ, contatos, prefixo de numeração e logos substituem as referências da Walco exclusivamente nos documentos enviados ao cliente (PDF, resumo de WhatsApp, relatório HTML e textos de escopo/modelos).
- **Nunca** inventar dados comerciais ou logos de empresas terceiras no código-fonte: os dados de novas empresas devem ser inseridos exclusivamente pelo administrador na tela do portal. O site institucional público e a interface administrativa do portal continuam com a marca oficial **Walco**.
