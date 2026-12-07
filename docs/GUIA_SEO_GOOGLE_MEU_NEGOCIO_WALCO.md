# Guia Prático: Google Meu Negócio, Google Maps & Google Search Console — Walco

Este guia reúne exatamente as configurações para alinhar 100% o perfil da **Walco Serviços de Energia Elétrica** no **Google Meu Negócio (GBP)**, no **Google Maps** e no **Google Search Console** com o site oficial [`https://walco.com.br/`](https://walco.com.br/).

> **Princípio fundamental de SEO Local:** O Google compara os dados do seu **Google Meu Negócio** com os dados visíveis e estruturados (`JSON-LD`) do seu site. Sempre mantenha **Nome, Telefone, Área de Atendimento, Serviços e Horários** idênticos nos dois lugares.

---

## 1. E-mail Profissional (`contato@walco.com.br`)

O site já exibe **`contato@walco.com.br`** como e-mail institucional público (e no Schema JSON-LD), enquanto os formulários continuam notificando **`ac7wesley@gmail.com`** automaticamente para que você não perca nenhum orçamento.

**O que fazer no provedor onde o domínio `walco.com.br` está registrado / hospedado (ou Cloudflare Email Routing):**
1. Crie um **encaminhamento (alias/forwarding)** gratuito de `contato@walco.com.br` → `ac7wesley@gmail.com` (ou configure uma caixa postal profissional caso utilize Google Workspace / Zoho Mail / hospedagem própria).
2. Envie um e-mail de teste para `contato@walco.com.br` e confirme que ele chega na sua caixa de entrada.
3. No **FormSubmit** (primeiro envio do formulário no site publicado), clique no link de ativação enviado para `ac7wesley@gmail.com`, caso ainda não tenha confirmado após a publicação final.

---

## 2. Cadastro no Google Meu Negócio (Empresa com Área de Atendimento)

Acesse [business.google.com](https://business.google.com/) com a conta Google oficial da empresa e preencha exatamente assim:

### 2.1. Identidade e Tipo de Perfil
- **Nome da empresa:** `Walco Serviços de Energia Elétrica`
  - *Atenção:* Não adicione palavras-chave artificiais no nome (como cidades ou frases extras), pois o Google suspende perfis por *keyword stuffing*.
- **Tipo de local:** Quando perguntar *"Você quer adicionar um local que os clientes possam visitar, como uma loja ou escritório?"*, marque **NÃO** (modelo **Empresa com área de atendimento**, pois a Walco vai até o cliente).
- **Endereço para verificação:** O Google pedirá um endereço real apenas para validar a ficha (cartão/vídeo). Esse endereço **não ficará público** no Google Maps se o atendimento presencial no escritório estiver desativado.

### 2.2. Categorias (Fator nº 1 de ranqueamento no Maps)
- **Categoria principal:** `Eletricista` *(ou `Empresa de serviços elétricos`, conforme disponibilidade no painel em português — `Eletricista` costuma gerar mais volume de buscas diretas em Goiânia)*.
- **Categorias secundárias sugeridas:**
  - `Fornecedor de equipamentos de energia solar` *(para Solar & Sistemas BESS)*
  - `Serviço de manutenção elétrica`
  - `Empresa de engenharia elétrica` *(adicione apenas se o título da categoria estiver disponível e sem conflito com seu registro profissional)*

### 2.3. Área de Cobertura (`areaServed`)
Adicione exatamente as mesmas áreas configuradas no site e no JSON-LD:
- `Goiânia, GO` *(principal)*
- `Aparecida de Goiânia, GO`
- `Senador Canedo, GO`
- `Trindade, GO`
- `Região Metropolitana de Goiânia, GO` *(ou cidades vizinhas prioritárias como Goianira e Abadia de Goiás)*
- `Goiás, Brasil` *(para captação de projetos, execuções industriais, laudos e usinas solares/BESS)*

### 2.4. Contatos
- **Telefone:** `(62) 99617-3322`
- **Site:** `https://walco.com.br`
- **Link de agendamento (opcional):** `https://walco.com.br/#contato` (ou `https://walco.com.br/bio` para campanhas mobile)

### 2.5. Horário de Funcionamento
Configure exatamente igual ao site:
- **Segunda a Sexta:** `08:00 – 18:00`
- **Sábado:** `08:00 – 12:00`
- **Domingo:** `Fechado`

> **Sobre o Plantão Emergencial:** Evite marcar "Aberto 24 horas" no horário principal caso não haja atendimento telefônico garantido em todas as madrugadas — clientes que ligam sem resposta avaliam negativamente e derrubam o perfil. Em vez disso, destaque **"Plantão emergencial sob consulta e disponibilidade"** na descrição e nas postagens semanais (Atualizações do Perfil).

### 2.6. Descrição Oficial da Empresa (pronta para copiar — 688 caracteres de 750)

```text
A Walco Serviços de Energia Elétrica oferece soluções em energia em Goiânia, Região Metropolitana e todo o estado de Goiás, com atendimento diretamente no local do cliente.

Atuamos com rigor técnico e conformidade normativa (ABNT NBR 5410, 14039, 5419, 16690 e NR-10) em:
• Projetos Elétricos de baixa e média tensão;
• Execução de Instalações e Serviços Elétricos industriais, comerciais e residenciais;
• Laudos Técnicos, aterramento e SPDA;
• Energia Solar Fotovoltaica e Armazenamento com Baterias (BESS).

Também realizamos serviços elétricos avulsos com agendamento (tomadas, chuveiros, resistências, luminárias e reparos) e plantão emergencial sob disponibilidade.
```

---

## 3. Catálogo de Serviços no Google Meu Negócio

Cadastre os mesmos serviços que constam no site (em *Editar perfil → Serviços*):

1. **Projetos Elétricos** — Projetos executivos de baixa e média tensão, subestações, quadros gerais (QGBT) e dimensionamento em conformidade com normas ABNT/NBR.
2. **Execução de Instalações e Serviços Elétricos** — Montagem de painéis, adequações, comissionamento, manutenção e execução de instalações industriais, comerciais e corporativas.
3. **Laudos Técnicos** — Inspeções em campo, medições técnicas e emissão de laudos elétricos, de aterramento, SPDA e conformidade NR-10.
4. **Energia Solar Fotovoltaica e Armazenamento com Baterias (BESS)** — Projeto e implantação de usinas fotovoltaicas integradas a bancos de baterias BESS para gestão de ponta e autonomia energética.
5. **Serviços Elétricos Avulsos com Agendamento** — Instalação e reparo de tomadas, instalação e substituição de chuveiros e resistências, troca de luminárias e pequenos reparos programados.
6. **Atendimento Elétrico Emergencial** — Atendimento sob consulta e disponibilidade para falta de energia, disjuntor queimado ou desarmando e curto-circuito em Goiânia e Região Metropolitana.

---

## 4. Checklist de Fotos & Estratégia de Avaliações (Google Reviews)

Perfis com fotos reais e avaliações frequentes recebem significativamente mais cliques e rotas/ligações no Google Maps.

### Fotos recomendadas para subir no perfil:
- **Logotipo:** `public/icon-512.png` (monograma W em fundo `#051C3D`).
- **Capa:** `public/og-image.jpg` ou `/images/hero-engenharia.jpg`.
- **Fotos reais de campo (adicione aos poucos):**
  - Montagem e organização limpa de quadros elétricos / painéis QGBT.
  - Equipe uniformizada com EPIs realizando medições ou inspeções técnicas.
  - Instalações de energia solar fotovoltaica e sistemas BESS executados.
  - Veículo caracterizado ou ferramental técnico organizado (reforça confiança no modelo de atendimento in loco).

### Mensagem pronta para pedir avaliação no Google após cada serviço:
Assim que o perfil estiver verificado, copie o link **"Pedir avaliações"** dentro do painel do Google Meu Negócio e envie pelo WhatsApp ao concluir cada atendimento:

```text
Olá, [Nome]! Aqui é da Walco Serviços de Energia Elétrica.
Esperamos que tudo esteja funcionando perfeitamente após o nosso atendimento!

Se puder nos ajudar com 30 segundos deixando sua avaliação no Google, isso fortalece muito o nosso trabalho em Goiânia e região:
[COLE_AQUI_SEU_LINK_DO_GOOGLE_REVIEWS]

Muito obrigado! Qualquer nova demanda elétrica, conte com a Walco.
```

---

## 5. Google Search Console (Indexação no Google Busca)

1. Acesse [search.google.com/search-console](https://search.google.com/search-console).
2. Clique em **Adicionar propriedade** → escolha **Domínio** (`walco.com.br`) ou **Prefixo do URL** (`https://walco.com.br/`).
   - Se usar **Domínio**, valide adicionando o registro `TXT` no DNS onde o domínio `walco.com.br` está apontado.
   - Se usar **Prefixo do URL**, você pode copiar a `<meta name="google-site-verification" ... />` e colá-la na linha comentada dentro do `<head>` de [`index.html`](../index.html).
3. Após verificar, acesse **Sitemaps** no menu esquerdo, digite:
   ```text
   https://walco.com.br/sitemap.xml
   ```
   e clique em **Enviar**.
4. Use **Inspeção de URL** com `https://walco.com.br/` e clique em **Solicitar indexação**.
5. Como o site já conta com **pré-renderização HTML estática no build**, dados estruturados `JSON-LD` (`WebSite`, `Electrician`, `FAQPage`) e `robots.txt`, o Googlebot lerá todo o conteúdo na primeira varredura.

---

## 6. Como Conectar Depois os Links Sociais, Google Meu Negócio e Google Analytics (GA4)

Quando você publicar o **Google Meu Negócio**, **Instagram**, **LinkedIn** ou criar uma propriedade **Google Analytics 4 (GA4)**:

1. Edite [`src/config/company.ts`](../src/config/company.ts) (ou configure variáveis `VITE_*` no GitHub Actions):
   - `VITE_WALCO_GOOGLE_BUSINESS_URL`: URL pública do seu perfil no Google Maps / Meu Negócio (aparece automaticamente no rodapé do site).
   - `VITE_WALCO_INSTAGRAM_URL`: link do Instagram da Walco (aparece no rodapé e no `/bio`).
   - `VITE_WALCO_LINKEDIN_URL`: link do LinkedIn da Walco (aparece no rodapé e no `/bio`).
   - `VITE_GA_MEASUREMENT_ID`: código `G-XXXXXXXXXX` do GA4 (ativa medição automaticamente sem necessidade de editar HTML).
2. Também adicione os links oficiais dentro do campo `"sameAs": [ ... ]` do objeto `Electrician` em [`index.html`](../index.html) para consolidar a entidade da marca no Google.
