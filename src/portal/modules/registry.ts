import { lazy } from 'react';
import type { PortalModuleDefinition } from '../types/auth';

const CatalogPricingModule = lazy(() =>
  import('./catalog/CatalogPricingModule').then((m) => ({ default: m.CatalogPricingModule }))
);
const CommercialProposalModule = lazy(() =>
  import('./proposals/CommercialProposalModule').then((m) => ({
    default: m.CommercialProposalModule,
  }))
);
const SolarCalculatorModule = lazy(() =>
  import('./solar-calculator/SolarCalculatorModule').then((m) => ({
    default: m.SolarCalculatorModule,
  }))
);

/**
 * Registro central de módulos do Portal Walco (/app/).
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
    slug: 'calculadora-solar',
    title: 'Calculadora Solar FV',
    shortTitle: 'Calculadora Solar',
    description:
      'Estimativa de geração fotovoltaica, overload CC/CA, perda por clipping, sazonalidade e Lei 14.300.',
    icon: 'sun',
    allowedRoles: ['admin', 'operador', 'cliente'],
    requiresExplicitGrant: true,
    routeHash: '#/modulo/calculadora-solar',
    component: SolarCalculatorModule,
  },
  {
    slug: 'propostas',
    title: 'Propostas Comerciais',
    shortTitle: 'Propostas',
    description:
      'Emissão, histórico e geração de PDF executivo de propostas comerciais e técnicas da Walco.',
    icon: 'file-text',
    allowedRoles: ['admin', 'operador', 'cliente'],
    requiresExplicitGrant: true,
    routeHash: '#/modulo/propostas',
    component: CommercialProposalModule,
  },
  {
    slug: 'catalogo',
    title: 'Catálogo & Preços',
    shortTitle: 'Catálogo',
    description:
      'Insumos elétricos, mão de obra, rateios, BDI e impostos padrão usados na composição de custos das propostas.',
    icon: 'wrench',
    allowedRoles: ['admin', 'operador'],
    requiresExplicitGrant: true,
    routeHash: '#/modulo/catalogo',
    component: CatalogPricingModule,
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
  {
    slug: 'empresas',
    title: 'Empresas Emissoras',
    shortTitle: 'Empresas',
    description: 'Cadastro de empresas, logos e dados usados nas propostas e relatórios.',
    icon: 'building',
    allowedRoles: ['admin'],
    requiresExplicitGrant: true,
    routeHash: '#/empresas',
  },
];
