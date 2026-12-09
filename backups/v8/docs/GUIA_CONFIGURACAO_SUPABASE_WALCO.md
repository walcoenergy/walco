# Guia de Configuração — Área de Acesso & Controle de Usuários (`/app/`) no Supabase

Este guia mostra os passos únicos para conectar a rota **`/app/`** da **Walco Serviços de Energia Elétrica** à sua conta do **Supabase**.

---

## 1. Desativar Cadastro Público Aberto (Autocadastro)

Como o portal utiliza **acesso controlado** (somente o Administrador cria/convida usuários):

1. Acesse o painel do seu projeto em [supabase.com/dashboard](https://supabase.com/dashboard).
2. Vá em **Authentication → Sign In / Providers** (ou **Authentication → Settings**).
3. Desative a opção **"Allow new users to sign up"** (*Desabilitar novo cadastro aberto*).
4. Salve as alterações.

> *Importante:* Mesmo com o cadastro público desativado, contas criadas pelo Administrador (ou pelo painel **Authentication → Users** / Edge Function `admin-users`) continuam funcionando normalmente.

---

## 2. Configurar URLs de Redirecionamento (Auth URL Configuration)

Para que links de convite e redefinição de senha funcionem em produção e localmente:

1. No Supabase, vá em **Authentication → URL Configuration**.
2. Em **Site URL**, informe:
   ```text
   https://walco.com.br/app/
   ```
3. Em **Redirect URLs**, adicione:
   - `https://walco.com.br/app/**`
   - `http://127.0.0.1:4173/app/**`
   - `http://localhost:5173/app/**`
4. Clique em **Save**.

---

## 3. Criar Tabelas, Políticas RLS e Módulos Iniciais

1. No menu esquerdo do Supabase, abra **SQL Editor**.
2. Copie todo o conteúdo do arquivo [`supabase/migrations/001_walco_access_control.sql`](../supabase/migrations/001_walco_access_control.sql) e clique em **Run** (seguido por [`002_walco_harden_functions_and_indexes.sql`](../supabase/migrations/002_walco_harden_functions_and_indexes.sql) caso ainda não aplicado).
3. Em seguida, copie e execute [`supabase/migrations/003_solar_calculator_module.sql`](../supabase/migrations/003_solar_calculator_module.sql) para cadastrar o módulo **Calculadora Solar FV** e criar a tabela `public.solar_simulations` com RLS.
4. Confirme que não houve erros — serão criadas as tabelas:
   - `public.user_profiles`
   - `public.app_modules`
   - `public.user_module_access`
   - `public.access_audit_logs`
   - `public.solar_simulations`

---

## 4. Criar seu Primeiro Usuário Administrador

1. No Supabase, vá em **Authentication → Users → Add user → Create new user**.
2. Informe seu e-mail (ex.: `ac7wesley@gmail.com` ou `contato@walco.com.br`), defina uma senha forte e marque **"Auto Confirm User"**.
3. Volte ao **SQL Editor** e execute (substituindo pelo seu e-mail):

```sql
update public.user_profiles
set role = 'admin', is_active = true
where email = 'SEU_EMAIL_AQUI';
```

Pronto! Ao entrar em `https://walco.com.br/app/`, você já verá o módulo **Usuários & Permissões** liberado.

---

## 5. Publicar a Edge Function `admin-users` (Cadastro pela Tela do Admin)

A criação de novos usuários diretamente pela tela **Novo Usuário** do portal usa a Edge Function [`supabase/functions/admin-users/index.ts`](../supabase/functions/admin-users/index.ts) para manter a chave privilegiada (`service_role`) protegida fora do navegador.

No terminal do projeto (com Supabase CLI instalado):

```bash
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase functions deploy admin-users --no-verify-jwt
```

> *Nota:* A função já valida o token JWT do usuário e confirma `role = 'admin' && is_active = true` diretamente no código com segurança reforçada.

---

## 6. Conectar Chaves no Ambiente Local e no GitHub Actions

No painel do Supabase, acesse **Project Settings → API** e copie:
- **Project URL** → `VITE_SUPABASE_URL`
- **anon / public key** → `VITE_SUPABASE_ANON_KEY` *(nunca use a `service_role` aqui!)*

### Ambiente Local (`.env.local`)
Crie `.env.local` na raiz do projeto (arquivo ignorado pelo Git) com:

```env
VITE_SUPABASE_URL=https://SEU_PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_ANON_PUBLICA
```

### Produção (GitHub Pages)
No repositório `walcoenergy/walco` no GitHub:
1. Acesse **Settings → Secrets and variables → Actions**.
2. Em **Repository secrets**, crie:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. O workflow [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) já injeta essas duas variáveis automaticamente durante o build de produção.
