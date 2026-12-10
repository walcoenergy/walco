export interface SolarCityOption {
  key: string;
  label: string;
  state: string;
  hsp: number;
}

export const CUSTOM_CITY_KEY = 'custom';

/**
 * Índice médio diário de Horas de Sol Pleno (HSP em kWh/m²/dia) para cidades brasileiras
 * (ajustado com margem conservadora de -0,25 HSP).
 */
export const SOLAR_CITIES: SolarCityOption[] = [
  { key: 'goiania-go', label: 'Goiânia - GO', state: 'GO', hsp: 5.15 },
  { key: 'brasilia-df', label: 'Brasília - DF', state: 'DF', hsp: 5.2 },
  { key: 'cuiaba-mt', label: 'Cuiabá - MT', state: 'MT', hsp: 5.1 },
  { key: 'campo-grande-ms', label: 'Campo Grande - MS', state: 'MS', hsp: 5.0 },
  { key: 'campinas-sp', label: 'Campinas - SP', state: 'SP', hsp: 4.9 },
  { key: 'sao-paulo-sp', label: 'São Paulo - SP', state: 'SP', hsp: 4.4 },
  { key: 'belo-horizonte-mg', label: 'Belo Horizonte - MG', state: 'MG', hsp: 5.05 },
  { key: 'palmas-to', label: 'Palmas - TO', state: 'TO', hsp: 5.3 },
  { key: 'fortaleza-ce', label: 'Fortaleza - CE', state: 'CE', hsp: 5.5 },
  { key: 'petrolina-pe', label: 'Petrolina - PE', state: 'PE', hsp: 5.65 },
  { key: 'curitiba-pr', label: 'Curitiba - PR', state: 'PR', hsp: 4.2 },
  { key: 'porto-alegre-rs', label: 'Porto Alegre - RS', state: 'RS', hsp: 4.35 },
];

export interface SeasonalMonthConfig {
  monthIndex: number;
  shortLabel: string;
  fullLabel: string;
  factor: number;
  season: 'seco' | 'chuvoso' | 'transicao';
}

/**
 * Fatores sazonais típicos sobre a geração média mensal (soma exata = 12,00, média = 1,00).
 * Meses secos (Jul–Out): +10% a +14% acima da média; meses chuvosos (Dez–Mar): -10% a -12% abaixo da média.
 */
export const SEASONAL_MONTHS: SeasonalMonthConfig[] = [
  { monthIndex: 1, shortLabel: 'Jan', fullLabel: 'Janeiro', factor: 0.88, season: 'chuvoso' },
  { monthIndex: 2, shortLabel: 'Fev', fullLabel: 'Fevereiro', factor: 0.89, season: 'chuvoso' },
  { monthIndex: 3, shortLabel: 'Mar', fullLabel: 'Março', factor: 0.9, season: 'chuvoso' },
  { monthIndex: 4, shortLabel: 'Abr', fullLabel: 'Abril', factor: 0.97, season: 'transicao' },
  { monthIndex: 5, shortLabel: 'Mai', fullLabel: 'Maio', factor: 1.02, season: 'transicao' },
  { monthIndex: 6, shortLabel: 'Jun', fullLabel: 'Junho', factor: 1.06, season: 'transicao' },
  { monthIndex: 7, shortLabel: 'Jul', fullLabel: 'Julho', factor: 1.1, season: 'seco' },
  { monthIndex: 8, shortLabel: 'Ago', fullLabel: 'Agosto', factor: 1.14, season: 'seco' },
  { monthIndex: 9, shortLabel: 'Set', fullLabel: 'Setembro', factor: 1.13, season: 'seco' },
  { monthIndex: 10, shortLabel: 'Out', fullLabel: 'Outubro', factor: 1.1, season: 'seco' },
  { monthIndex: 11, shortLabel: 'Nov', fullLabel: 'Novembro', factor: 0.93, season: 'transicao' },
  { monthIndex: 12, shortLabel: 'Dez', fullLabel: 'Dezembro', factor: 0.88, season: 'chuvoso' },
];
