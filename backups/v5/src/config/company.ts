/**
 * Variáveis padrão de contato e despacho da Walco Serviços de Energia Elétrica.
 * Podem ser alteradas diretamente abaixo OU sobrescritas via variáveis de ambiente (.env / GitHub Actions)
 * sem tocar em nenhum componente ou formulário do sistema.
 */
const env = import.meta.env;

export const WALCO_WHATSAPP_DIGITS: string =
  env.VITE_WALCO_WHATSAPP_DIGITS ?? '5562996173322';

export const WALCO_PHONE_DISPLAY: string =
  env.VITE_WALCO_PHONE_DISPLAY ?? '(62) 99617-3322';

export const WALCO_CONTACT_EMAIL: string =
  env.VITE_WALCO_CONTACT_EMAIL ?? 'ac7wesley@gmail.com';

export const WALCO_NOTIFICATION_EMAIL: string =
  env.VITE_WALCO_NOTIFICATION_EMAIL ?? WALCO_CONTACT_EMAIL;

export const WALCO_LOCATION: string = env.VITE_WALCO_LOCATION ?? '';

export const WALCO_BUSINESS_HOURS: string = env.VITE_WALCO_BUSINESS_HOURS ?? '';

export const WALCO_REGISTRATION: string = env.VITE_WALCO_REGISTRATION ?? '';

export const WALCO_INSTAGRAM_URL: string = env.VITE_WALCO_INSTAGRAM_URL ?? '';

export const WALCO_LINKEDIN_URL: string = env.VITE_WALCO_LINKEDIN_URL ?? '';

export const WALCO_EMAIL_ENDPOINT_URL: string = env.VITE_WALCO_EMAIL_ENDPOINT_URL ?? '';

export const WALCO_ERP_WEBHOOK_URL: string = env.VITE_WALCO_ERP_WEBHOOK_URL ?? '';

export const COMPANY_CONFIG = {
  brandName: 'Walco',
  commercialIdentity: 'Walco Serviços de Energia Elétrica',
  slogan: 'Soluções em Energia',
  websiteUrl: 'https://www.walco.com.br',
  heroHeadline:
    'Projetos, serviços e tecnologia para um futuro mais eficiente, seguro e sustentável.',
  contact: {
    /** Apenas dígitos com DDI + DDD (ex: '5562996173322'). */
    whatsappDigits: WALCO_WHATSAPP_DIGITS,
    /** Telefone formatado para exibição pública. */
    phoneDisplay: WALCO_PHONE_DISPLAY,
    /** E-mail comercial oficial exibido no site/bio. */
    email: WALCO_CONTACT_EMAIL,
    /** Cidade / Estado ou região de atuação oficial (opcional). */
    location: WALCO_LOCATION,
    /** Horário de atendimento comercial (opcional). */
    businessHours: WALCO_BUSINESS_HOURS,
    /** CNPJ ou registro profissional (opcional). */
    registration: WALCO_REGISTRATION,
  },
  social: {
    instagramUrl: WALCO_INSTAGRAM_URL,
    linkedinUrl: WALCO_LINKEDIN_URL,
  },
  integrations: {
    /** E-mail que recebe automaticamente as solicitações dos formulários. */
    notificationEmail: WALCO_NOTIFICATION_EMAIL,
    /** Endpoint customizado opcional para envio de e-mail (Web3Forms / Resend / n8n). */
    emailEndpointUrl: WALCO_EMAIL_ENDPOINT_URL,
    /** Endpoint opcional do futuro Mini ERP / SaaS (Supabase Edge Function). */
    erpWebhookUrl: WALCO_ERP_WEBHOOK_URL,
    /** Abre automaticamente o WhatsApp já preenchido com o protocolo ao enviar formulário. */
    autoOpenWhatsappOnSubmit: true,
  },
} as const;

export function hasDirectContactInfo(): boolean {
  const { phoneDisplay, email, location, whatsappDigits } = COMPANY_CONFIG.contact;
  return Boolean(phoneDisplay || email || location || whatsappDigits);
}
