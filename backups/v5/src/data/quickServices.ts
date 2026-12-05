export type QuickAttendanceMode = 'agendado' | 'emergencial';

/**
 * Textos exibidos no Painel de Vidro do Hero (lado direito).
 * Edite aqui manualmente sempre que quiser alterar as descrições resumidas do card inicial.
 */
export const QUICK_TRIAGE_CONTENT = {
  panelEyebrow: 'Atendimento Rápido',
  panelTitle: 'Serviços Avulsos & Emergenciais',
  emergencyBadge: 'Emergencial • Atendimento Imediato',
  emergencyDescription:
    'Imóvel sem energia, disjuntor queimado ou desarmando, curto-circuito e falhas urgentes que não podem esperar agendamento.',
  emergencyButtonLabel: 'Acionar Emergência Agora',
  scheduledBadge: 'Serviços Avulsos • Com Agendamento',
  scheduledDescription:
    'Instalação e reparo de tomadas, instalação e substituição de chuveiros e resistências, instalação e troca de luminárias, além de pequenos reparos e serviços elétricos programados.',
  scheduledButtonLabel: 'Agendar Serviço Avulso',
} as const;

/**
 * Lista de opções do menu suspenso no Pop-up (modo Agendamento Comum).
 */
export const SCHEDULED_QUICK_SERVICES = [
  'Instalação de tomada',
  'Conserto de tomada',
  'Troca de resistência de chuveiro',
  'Instalação de chuveiro',
  'Troca ou instalação de luminária',
  'Reparo elétrico programado / Outro',
] as const;

/**
 * Lista de opções do menu suspenso no Pop-up (modo Emergencial).
 */
export const EMERGENCY_SITUATIONS = [
  'Imóvel sem energia elétrica',
  'Disjuntor queimado ou desarmando',
  'Curto-circuito ou cheiro de queimado no quadro',
  'Oscilação grave na rede interna',
  'Outra emergência elétrica imediata',
] as const;

export const SCHEDULE_PERIODS = [
  'Manhã (08h às 12h)',
  'Tarde (13h às 18h)',
  'Horário flexível (comercial)',
] as const;
