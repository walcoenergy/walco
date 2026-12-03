export type QuickAttendanceMode = 'agendado' | 'emergencial';

export const SCHEDULED_QUICK_SERVICES = [
  'Instalação de tomada',
  'Conserto de tomada',
  'Troca de resistência de chuveiro',
  'Instalação de bebedouro ou purificador',
  'Troca ou instalação de luminária',
  'Outro serviço elétrico avulso',
] as const;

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
