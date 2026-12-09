# Arquitetura de Despacho Simultâneo & Mini ERP / SaaS — Walco

Este documento descreve como ativar o envio simultâneo (**WhatsApp + E-mail**) hoje no projeto estático e como evoluir a base já criada (`src/types/serviceRequest.ts` + `src/services/leadDispatcher.ts`) para o **Mini ERP / SaaS de Ordens de Serviço e Orçamentos da Walco** sem precisar refazer os formulários do site (`/`) ou do Link da Bio (`/bio`).

---

## 1. Como Ativar Hoje (WhatsApp + E-mail Simultâneos no GitHub Pages)

Basta editar `src/config/company.ts` com os dados oficiais confirmados:

```ts
contact: {
  whatsappDigits: '55DD9XXXXXXXX', // Ex.: 55629...
  phoneDisplay: '(DD) 9XXXX-XXXX',
  email: 'contato@walco.com.br',
  // ...
},
integrations: {
  notificationEmail: 'atendimento@walco.com.br', // Recebe os chamados automaticamente por e-mail
  emailEndpointUrl: '',                          // Opcional (Web3Forms / Resend / n8n)
  erpWebhookUrl: '',                             // Opcional (Supabase Edge Function do Mini ERP)
  autoOpenWhatsappOnSubmit: true,                // Abre o WhatsApp já com o protocolo WLC-...
}
```

> **Nota sobre o FormSubmit (modo sem servidor)**: no primeiro envio para `notificationEmail`, o FormSubmit envia um e-mail único de confirmação de titularidade. Basta clicar em *"Activate Form"* uma vez e todos os chamados seguintes chegam automaticamente em tabela formatada com o protocolo `WLC-AAAAMMDD-XXXX`.

---

## 2. Visão de Evolução — Mini ERP / SaaS da Walco

Todos os formulários (Emergencial, Serviço Avulso Agendado e Orçamento de Projetos/Solar/BESS) já geram o contrato único `ServiceRequestPayload`:

```json
{
  "protocol": "WLC-20261204-8K3P",
  "origin": "bio",
  "flowType": "emergencial",
  "status": "solicitado",
  "createdAt": "2026-12-04T22:30:00.000Z",
  "customer": {
    "name": "Nome do Cliente",
    "phone": "(00) 90000-0000",
    "locationRef": "Setor / Bairro"
  },
  "details": {
    "serviceTitle": "Disjuntor queimado ou desarmando",
    "notes": "Relato do cliente"
  }
}
```

### Funil Completo do Atendimento / Ordem de Serviço (OS)

1. **`solicitado`** — Entrada automática vinda do Site (`/`) ou Link da Bio (`/bio`), com disparo imediato de alerta por WhatsApp + E-mail para a equipe Walco.
2. **`em_triagem`** — Avaliação inicial técnica ou contato telefônico/WhatsApp realizado.
3. **`orcamento_enviado`** — Proposta comercial gerada no painel (itens de material + mão de obra + validade + PDF/link de aceite).
4. **`aprovado`** — Cliente aprovou o orçamento; data/turno e técnico responsável alocados.
5. **`em_execucao`** — Equipe em campo executando o serviço, com checklist técnico e fotos de antes/depois.
6. **`concluido`** — Serviço entregue, termo de recebimento/garantia emitido e financeiro baixado.
7. **`cancelado`** — Encerrado sem execução (com motivo registrado para métricas).

---

## 3. Modelagem SQL Inicial Pronta (Supabase / PostgreSQL)

Quando desejar iniciar o painel (`app.walco.com.br` ou rota autenticada), basta executar esta estrutura inicial no **Supabase**:

```sql
-- 1. Clientes
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text,
  phone text,
  email text,
  location_ref text,
  created_at timestamptz not null default now()
);

-- 2. Solicitações / Ordens de Serviço (compatível 1:1 com ServiceRequestPayload)
create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  protocol text unique not null,
  client_id uuid references public.clients(id) on delete set null,
  origin text not null check (origin in ('site', 'bio')),
  flow_type text not null check (flow_type in ('emergencial', 'agendado', 'projeto')),
  status text not null default 'solicitado'
    check (status in ('solicitado','em_triagem','orcamento_enviado','aprovado','em_execucao','concluido','cancelado')),
  service_title text not null,
  preferred_date date,
  preferred_period text,
  notes text,
  assigned_technician text,
  scheduled_for timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. Orçamentos vinculados à Solicitação / OS
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  service_request_id uuid not null references public.service_requests(id) on delete cascade,
  version int not null default 1,
  valid_until date,
  discount_cents int not null default 0,
  total_cents int not null default 0,
  public_token text unique not null, -- Link único para o cliente aprovar no celular
  approved_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

-- 4. Itens do Orçamento (Serviços e Materiais)
create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  item_type text not null check (item_type in ('servico', 'material')),
  description text not null,
  quantity numeric(10,2) not null default 1,
  unit_price_cents int not null,
  subtotal_cents int generated always as (round(quantity * unit_price_cents)::int) stored
);

-- 5. Linha do Tempo / Histórico Auditável do Atendimento
create table public.request_events (
  id uuid primary key default gen_random_uuid(),
  service_request_id uuid not null references public.service_requests(id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  actor text not null default 'sistema',
  created_at timestamptz not null default now()
);
```

---

## 4. Integração Backend em 1 Linha (`erpWebhookUrl`)

Ao publicar uma **Supabase Edge Function** (ex.: `https://<projeto>.supabase.co/functions/v1/intake-lead`), basta colar a URL em `COMPANY_CONFIG.integrations.erpWebhookUrl`. A Edge Function recebe o `ServiceRequestPayload` e executa em transação:
1. Cria/atualiza o cliente e grava a `service_requests` com o protocolo `WLC-...`.
2. Envia e-mail transacional via **Resend** (`atendimento@walco.com.br` + cópia de confirmação ao cliente).
3. Dispara mensagem automática via **WhatsApp Cloud API / Evolution API** diretamente para o plantão da Walco (sem nem depender de o cliente concluir o envio manual no celular).
