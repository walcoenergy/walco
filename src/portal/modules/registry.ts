import type { PortalModuleDefinition } from '../types/auth';

/**
 * Registro central de módulos do Portal Walco (/app/).
 *
 * Para acoplar a próxima aplicação após esta base de acesso:
 * 1. Insira o slug do novo módulo em `supabase/migrations/` (tabela `app_modules`).
 * 2. Adicione uma entrada neste array com `slug`, `title`, `allowedRoles`, `requiresExplicitGrant: true`
 *    e `render: () => <SeuNovoModulo />`.
 * O menu lateral, a proteção de rota e a matriz de permissões por usuário passam a reconhecê-lo automaticamente.
 */
export const PORTAL_MODULES: PortalModuleDefinition[] = [
  {
    slug: 'painel',
    title: 'Visão Geral',
    shortTitle: 'Painel',
    description: 'Resumo de acesso, módulos liberados e atalhos rápidos do portal Walco.',
    icon: 'layout-dashboard',
    allowedRoles: ['admin', 'operador', 'cliente'],
    requiresExplicitGrant: false,
    routeHash: '#/painel',
  },
  {
    slug: 'usuarios',
    title: 'Usuários & Permissões',
    shortTitle: 'Usuários',
    description: 'Cadastro controlado de contas, papéis, bloqueio de acesso e liberação de módulos.',
    icon: 'users',
    allowedRoles: ['admin'],
    requiresExplicitGrant: true,
    routeHash: '#/usuarios',
  },
];
