import type { ComponentType, ReactNode } from 'react';

export type UserRole = 'admin' | 'operador' | 'cliente';

export const USER_ROLES: UserRole[] = ['admin', 'operador', 'cliente'];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  operador: 'Operador / Técnico',
  cliente: 'Cliente',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'Acesso total ao sistema, gestão de usuários, permissões e auditoria.',
  operador: 'Acesso operacional aos módulos liberados pelo administrador.',
  cliente: 'Acesso restrito aos módulos e informações liberados para sua conta.',
};

export const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  admin: 'bg-walco-navy-900 text-walco-green-400 border border-walco-navy-800',
  operador: 'bg-walco-green-500/15 text-walco-green-700 border border-walco-green-500/35',
  cliente: 'bg-slate-100 text-walco-graphite-900 border border-slate-300',
};

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppModuleRecord {
  slug: string;
  name: string;
  description: string;
  icon: string;
  default_min_role: UserRole;
  is_enabled: boolean;
  sort_order: number;
}

export interface UserModuleAccessRecord {
  user_id: string;
  module_slug: string;
  can_view: boolean;
  can_edit: boolean;
  granted_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ModulePermission {
  canView: boolean;
  canEdit: boolean;
}

export interface ModuleGrantInput {
  moduleSlug: string;
  canView: boolean;
  canEdit: boolean;
}

export interface AccessAuditLogRecord {
  id: string;
  actor_id: string | null;
  target_user_id: string | null;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface PortalModuleDefinition {
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
  icon: 'layout-dashboard' | 'users' | 'building' | 'wrench' | 'file-text' | 'zap' | 'sun';
  allowedRoles: UserRole[];
  /** Se true, Operador/Cliente precisam de permissão explícita na matriz user_module_access. */
  requiresExplicitGrant?: boolean;
  routeHash: string;
  component?: ComponentType;
  render?: () => ReactNode;
}
