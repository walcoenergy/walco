/**
 * Configuração oficial de dados institucionais da Walco Serviços de Energia Elétrica.
 *
 * REGRA DE CONTINUIDADE DA MARCA:
 * Nunca inventar telefones, WhatsApp, e-mails, endereços, CNPJ ou redes sociais.
 * Preencha os campos abaixo somente com os dados reais validados pela empresa.
 * Campos deixados vazios são omitidos automaticamente da interface pública.
 */
export const COMPANY_CONFIG = {
  brandName: 'Walco',
  commercialIdentity: 'Walco Serviços de Energia Elétrica',
  slogan: 'Soluções em Energia',
  heroHeadline:
    'Projetos, serviços e tecnologia para um futuro mais eficiente, seguro e sustentável.',
  contact: {
    /** Apenas dígitos com DDI + DDD (ex: '5562900000000'). Deixe vazio se não confirmado. */
    whatsappDigits: '',
    /** Telefone formatado para exibição pública. Deixe vazio se não confirmado. */
    phoneDisplay: '',
    /** E-mail comercial oficial. Deixe vazio se não confirmado. */
    email: '',
    /** Cidade / Estado ou região de atuação oficial. Deixe vazio se não confirmado. */
    location: '',
    /** Horário de atendimento comercial. */
    businessHours: '',
    /** CNPJ ou registro profissional, quando desejado. */
    registration: '',
  },
  social: {
    instagramUrl: '',
    linkedinUrl: '',
  },
} as const;

export function hasDirectContactInfo(): boolean {
  const { phoneDisplay, email, location, whatsappDigits } = COMPANY_CONFIG.contact;
  return Boolean(phoneDisplay || email || location || whatsappDigits);
}
