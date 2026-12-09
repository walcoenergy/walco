/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WALCO_WHATSAPP_DIGITS?: string;
  readonly VITE_WALCO_PHONE_DISPLAY?: string;
  readonly VITE_WALCO_CONTACT_EMAIL?: string;
  readonly VITE_WALCO_NOTIFICATION_EMAIL?: string;
  readonly VITE_WALCO_LOCATION?: string;
  readonly VITE_WALCO_BUSINESS_HOURS?: string;
  readonly VITE_WALCO_REGISTRATION?: string;
  readonly VITE_WALCO_GOOGLE_BUSINESS_URL?: string;
  readonly VITE_WALCO_INSTAGRAM_URL?: string;
  readonly VITE_WALCO_LINKEDIN_URL?: string;
  readonly VITE_GA_MEASUREMENT_ID?: string;
  readonly VITE_WALCO_EMAIL_ENDPOINT_URL?: string;
  readonly VITE_WALCO_ERP_WEBHOOK_URL?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
