# Controle de Versões de Layout — `siteWalco`

Histórico de snapshots salvos para comparação e restauração segura.

| Versão | Pasta | Data | Descrição |
| :--- | :--- | :--- | :--- |
| **Versão 1 (V1)** | `backups/v1` | 02/12/2026 | Layout inicial institucional completo aprovado como base: Hero minimalista industrial (1 coluna), 3 pilares, 4 serviços unificados, destaques 16:9, metodologia em 4 etapas, navegação revisada (menu `Sobre` oculto na última posição), nomenclatura `Walco / Walco Serviços de Energia Elétrica` e espaçamentos compactos (~1 cm / `40px`). |
| **Versão 2 (V2)** | `backups/v2` | 02/12/2026 | Evolução com **Painel de Atendimento Rápido** no lado direito do Hero em **vidro azul-marinho mais fechado (`bg-walco-navy-900/80 backdrop-blur-md`)** + **Formulário Pop-up** (`QuickServiceModal.tsx`) separando *Agendamento Comum* e *Emergencial Imediato*. |
| **Versão 3 (V3)** | `backups/v3` | 02/12/2026 | **Painel de Atendimento Rápido com vidro mais transparente (`bg-walco-navy-950/35 backdrop-blur-[10px]`)** e fundo direito do Hero mais iluminado (`to-walco-navy-950/35`), ainda com os 2 botões na coluna esquerda. |
| **Versão 4 (V4 — Atual)** | `backups/v4` | 02/12/2026 | Refinamento da hierarquia visual do Hero: remoção do botão redundante *"Explorar Soluções"*, aplicação do estilo translúcido/vidro discreto ao botão único **"Orçamento de Projetos & Soluções"** (sem competir com o painel à direita) e centralização de todos os textos de serviços avulsos/emergenciais em `src/data/quickServices.ts`. |
