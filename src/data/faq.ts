export interface WalcoFaqItem {
  id: string;
  question: string;
  answer: string;
}

export const WALCO_FAQ_ITEMS: WalcoFaqItem[] = [
  {
    id: 'area-atendimento',
    question: 'Quais cidades e regiões a Walco atende?',
    answer:
      'Nosso foco principal para atendimentos rápidos, serviços elétricos avulsos e chamados emergenciais é Goiânia e Região Metropolitana — incluindo Aparecida de Goiânia, Senador Canedo, Trindade e entorno. Para projetos elétricos, execução de instalações, laudos técnicos e sistemas de energia solar fotovoltaica com baterias (BESS), atendemos também em todo o estado de Goiás. Todo o atendimento é realizado diretamente no local do cliente.',
  },
  {
    id: 'horario-emergencial',
    question: 'Qual é o horário de atendimento e como funciona o chamado emergencial?',
    answer:
      'O atendimento comercial e os serviços com agendamento prévio funcionam de segunda a sexta-feira, das 08h às 18h, e aos sábados, das 08h às 12h. Para situações urgentes como falta de energia no imóvel, disjuntor queimado ou desarmando e curto-circuito, contamos com plantão emergencial sob consulta e disponibilidade via formulário rápido ou WhatsApp (62) 99617-3322.',
  },
  {
    id: 'servicos-avulsos',
    question: 'Quais serviços elétricos avulsos podem ser agendados?',
    answer:
      'Você pode agendar visita técnica em data e turno de preferência para instalação e reparo de tomadas, instalação e substituição de chuveiros e resistências, instalação e troca de luminárias, além de pequenos reparos e ajustes elétricos programados em residências e estabelecimentos comerciais.',
  },
  {
    id: 'projetos-laudos-normas',
    question: 'A Walco elabora projetos elétricos e laudos técnicos conforme as normas ABNT e NR-10?',
    answer:
      'Sim. Desenvolvemos projetos elétricos executivos de baixa e média tensão, subestações, quadros gerais de distribuição (QGBT), dimensionamento de condutores e proteções, além de inspeções em campo e laudos técnicos de instalações elétricas, aterramento e SPDA seguindo as normas ABNT NBR 5410, NBR 14039, NBR 5419, NBR 16690 e a NR-10.',
  },
  {
    id: 'solar-bess',
    question: 'Como funciona a Energia Solar Fotovoltaica com Armazenamento em Baterias (BESS)?',
    answer:
      'Integramos usinas de geração solar fotovoltaica a bancos modernos de baterias estacionárias (BESS — Battery Energy Storage System). Essa arquitetura permite armazenar energia limpa para uso no horário de ponta, reduzir picos de demanda tarifária e ampliar a estabilidade e autonomia elétrica de comércios, indústrias e empreendimentos.',
  },
  {
    id: 'tipos-de-clientes',
    question: 'A Walco atende residências, comércios e indústrias?',
    answer:
      'Sim. Atendemos residências e comércios em serviços rápidos agendados e emergenciais, e atuamos com foco técnico completo em projetos elétricos, execução de obras, laudos, energia solar fotovoltaica e sistemas BESS para imóveis residenciais, corporativos, comerciais e industriais.',
  },
  {
    id: 'como-solicitar-orcamento',
    question: 'Como solicitar um orçamento ou agendar um atendimento técnico?',
    answer:
      'Pelo formulário desta página você descreve sua demanda técnica e gera um protocolo de atendimento automaticamente. Se preferir um serviço avulso ou emergencial, utilize os botões de Atendimento Rápido no topo da página ou fale diretamente pelo telefone e WhatsApp (62) 99617-3322.',
  },
];
