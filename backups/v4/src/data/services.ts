export interface WalcoService {
  id: string;
  number: string;
  title: string;
  shortTitle: string;
  description: string;
  highlights: string[];
  icon: 'zap' | 'wrench' | 'file-check' | 'sun-battery';
}

/**
 * Serviços oficiais da Walco Serviços de Energia Elétrica.
 * Conforme diretrizes aprovadas: não incluir nobreaks.
 */
export const WALCO_SERVICES: WalcoService[] = [
  {
    id: 'projetos-eletricos',
    number: '01',
    title: 'Projetos Elétricos',
    shortTitle: 'Projetos Elétricos',
    description:
      'Elaboração de projetos elétricos executivos de baixa e média tensão com precisão de cálculo, segurança normativa e documentação completa.',
    highlights: ['Dimensionamento e diagramas', 'Conformidade ABNT / NBR'],
    icon: 'zap',
  },
  {
    id: 'execucao-instalacoes',
    number: '02',
    title: 'Execução de Instalações e Serviços Elétricos',
    shortTitle: 'Execução de Instalações',
    description:
      'Implantação, adequação, montagem de quadros e execução de serviços elétricos industriais e corporativos com acabamento técnico rigoroso.',
    highlights: ['Montagem e comissionamento', 'Manutenção especializada'],
    icon: 'wrench',
  },
  {
    id: 'laudos-tecnicos',
    number: '03',
    title: 'Laudos Técnicos',
    shortTitle: 'Laudos Técnicos',
    description:
      'Inspeções técnicas detalhadas, medições em campo e emissão de laudos para conformidade elétrica, aterramento, SPDA e segurança operacional.',
    highlights: ['Inspeção e medições', 'Documentação técnica'],
    icon: 'file-check',
  },
  {
    id: 'solar-bess',
    number: '04',
    title: 'Energia Solar Fotovoltaica e Armazenamento com Baterias (BESS)',
    shortTitle: 'Energia Solar & BESS',
    description:
      'Projetos e implantação de usinas fotovoltaicas e sistemas de armazenamento de energia com baterias (BESS) para previsibilidade de custos, gestão de demanda de ponta e autonomia energética.',
    highlights: ['Geração solar fotovoltaica', 'Gestão inteligente de carga (BESS)'],
    icon: 'sun-battery',
  },
];

export const INSTITUTIONAL_PILLARS = [
  {
    title: 'Qualidade e Segurança',
    description:
      'Rigor técnico em cada projeto e execução, seguindo normas aplicáveis e boas práticas em serviços de energia elétrica.',
    icon: 'shield' as const,
  },
  {
    title: 'Compromisso com o Cliente',
    description:
      'Atendimento consultivo, clareza de escopo, transparência nos prazos e suporte técnico do diagnóstico à entrega.',
    icon: 'handshake' as const,
  },
  {
    title: 'Inovação em Energia',
    description:
      'Aplicação de tecnologias atuais em energia solar fotovoltaica, armazenamento com baterias (BESS) e instalações elétricas eficientes.',
    icon: 'lightbulb' as const,
  },
];

export const METHODOLOGY_STEPS = [
  {
    step: '01',
    title: 'Diagnóstico Técnico',
    description:
      'Levantamento criterioso das cargas, instalações existentes, requisitos normativos e objetivos energéticos do empreendimento.',
  },
  {
    step: '02',
    title: 'Projeto & Planejamento',
    description:
      'Desenvolvimento de solução dimensionada com precisão, memoriais, especificações técnicas e planejamento claro de execução.',
  },
  {
    step: '03',
    title: 'Execução Especializada',
    description:
      'Implantação conduzida por equipe técnica qualificada, com foco em segurança, organização de obra e padrão industrial.',
  },
  {
    step: '04',
    title: 'Testes, Laudo & Entrega',
    description:
      'Comissionamento, medições finais, documentação técnica completa e entrega pronta para operação segura e eficiente.',
  },
];
