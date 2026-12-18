export interface SolarCityOption {
  key: string;
  label: string;
  state: string;
  hsp: number;
  lat: number;
  lon: number;
  /**
   * Irradiação média diária mensal (Jan–Dez, kWh/m²/dia) conforme base oficial
   * Atlas Brasileiro de Energia Solar 2ª Ed. (LABREN/INPE & CRESESB).
   */
  monthlyHsp: readonly [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
}

export const CUSTOM_CITY_KEY = 'custom';

export const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export type SolarOrientation =
  | 'norte'
  | 'nordeste_noroeste'
  | 'leste_oeste'
  | 'sudeste_sudoeste'
  | 'sul';

export interface SolarOrientationOption {
  key: SolarOrientation;
  label: string;
  factor: number;
  lossNote: string;
}

export const SOLAR_ORIENTATIONS: SolarOrientationOption[] = [
  { key: 'norte', label: 'Norte (Azimute Ideal — 0°)', factor: 1.0, lossNote: 'Rendimento máximo (100%)' },
  { key: 'nordeste_noroeste', label: 'Nordeste / Noroeste (±45°)', factor: 0.97, lossNote: 'Ajuste direcional -3%' },
  { key: 'leste_oeste', label: 'Leste / Oeste (±90°)', factor: 0.92, lossNote: 'Ajuste direcional -8%' },
  { key: 'sudeste_sudoeste', label: 'Sudeste / Sudoeste (±135°)', factor: 0.86, lossNote: 'Ajuste direcional -14%' },
  { key: 'sul', label: 'Sul (180°)', factor: 0.8, lossNote: 'Ajuste direcional -20%' },
];

/**
 * Índices médios e curvas mensais oficiais (kWh/m²/dia) segundo o
 * Atlas Brasileiro de Energia Solar 2ª Ed. (LABREN/INPE & CRESESB).
 */
export const SOLAR_CITIES: SolarCityOption[] = [
  {
    key: 'goiania-go',
    label: 'Goiânia - GO',
    state: 'GO',
    hsp: 5.4,
    lat: -16.6869,
    lon: -49.2648,
    monthlyHsp: [5.0, 5.1, 5.15, 5.35, 5.4, 5.4, 5.7, 6.1, 5.9, 5.55, 5.1, 5.05],
  },
  {
    key: 'anapolis-go',
    label: 'Anápolis - GO',
    state: 'GO',
    hsp: 5.4,
    lat: -16.3281,
    lon: -48.953,
    monthlyHsp: [5.0, 5.1, 5.15, 5.35, 5.4, 5.4, 5.7, 6.1, 5.9, 5.55, 5.1, 5.05],
  },
  {
    key: 'rio-verde-go',
    label: 'Rio Verde - GO',
    state: 'GO',
    hsp: 5.35,
    lat: -17.7923,
    lon: -50.9192,
    monthlyHsp: [4.95, 5.05, 5.15, 5.3, 5.35, 5.3, 5.65, 6.05, 5.85, 5.5, 5.05, 5.0],
  },
  {
    key: 'brasilia-df',
    label: 'Brasília - DF',
    state: 'DF',
    hsp: 5.45,
    lat: -15.7975,
    lon: -47.8919,
    monthlyHsp: [5.05, 5.15, 5.2, 5.4, 5.45, 5.45, 5.75, 6.15, 5.95, 5.6, 5.15, 5.1],
  },
  {
    key: 'cuiaba-mt',
    label: 'Cuiabá - MT',
    state: 'MT',
    hsp: 5.35,
    lat: -15.6014,
    lon: -56.0979,
    monthlyHsp: [4.9, 5.0, 5.1, 5.3, 5.35, 5.35, 5.7, 6.05, 5.85, 5.5, 5.1, 5.0],
  },
  {
    key: 'campo-grande-ms',
    label: 'Campo Grande - MS',
    state: 'MS',
    hsp: 5.25,
    lat: -20.4697,
    lon: -54.6201,
    monthlyHsp: [5.35, 5.3, 5.25, 5.1, 4.8, 4.6, 4.9, 5.45, 5.6, 5.65, 5.55, 5.45],
  },
  {
    key: 'uberlandia-mg',
    label: 'Uberlândia - MG',
    state: 'MG',
    hsp: 5.4,
    lat: -18.9186,
    lon: -48.2772,
    monthlyHsp: [5.1, 5.2, 5.2, 5.3, 5.25, 5.2, 5.55, 6.0, 5.9, 5.6, 5.3, 5.2],
  },
  {
    key: 'belo-horizonte-mg',
    label: 'Belo Horizonte - MG',
    state: 'MG',
    hsp: 5.3,
    lat: -19.9167,
    lon: -43.9345,
    monthlyHsp: [5.35, 5.5, 5.3, 5.1, 4.85, 4.7, 4.95, 5.5, 5.65, 5.7, 5.5, 5.5],
  },
  {
    key: 'ribeirao-preto-sp',
    label: 'Ribeirão Preto - SP',
    state: 'SP',
    hsp: 5.3,
    lat: -21.1775,
    lon: -47.8103,
    monthlyHsp: [5.15, 5.25, 5.2, 5.2, 5.05, 4.95, 5.3, 5.8, 5.75, 5.55, 5.25, 5.15],
  },
  {
    key: 'campinas-sp',
    label: 'Campinas - SP',
    state: 'SP',
    hsp: 5.15,
    lat: -22.9056,
    lon: -47.0608,
    monthlyHsp: [5.3, 5.35, 5.15, 4.95, 4.6, 4.4, 4.7, 5.3, 5.4, 5.5, 5.6, 5.55],
  },
  {
    key: 'sao-paulo-sp',
    label: 'São Paulo - SP',
    state: 'SP',
    hsp: 4.65,
    lat: -23.5505,
    lon: -46.6333,
    monthlyHsp: [4.9, 4.95, 4.7, 4.4, 4.1, 3.9, 4.15, 4.65, 4.75, 5.0, 5.15, 5.15],
  },
  {
    key: 'palmas-to',
    label: 'Palmas - TO',
    state: 'TO',
    hsp: 5.55,
    lat: -10.2491,
    lon: -48.3243,
    monthlyHsp: [4.95, 5.05, 5.2, 5.5, 5.7, 5.85, 6.1, 6.35, 6.1, 5.6, 5.15, 5.05],
  },
  {
    key: 'salvador-ba',
    label: 'Salvador - BA',
    state: 'BA',
    hsp: 5.45,
    lat: -12.9714,
    lon: -38.5014,
    monthlyHsp: [6.0, 5.95, 5.7, 5.05, 4.65, 4.55, 4.75, 5.2, 5.65, 5.95, 5.95, 6.0],
  },
  {
    key: 'recife-pe',
    label: 'Recife - PE',
    state: 'PE',
    hsp: 5.55,
    lat: -8.0476,
    lon: -34.877,
    monthlyHsp: [5.95, 5.85, 5.6, 5.1, 4.7, 4.6, 4.8, 5.35, 5.9, 6.2, 6.3, 6.25],
  },
  {
    key: 'fortaleza-ce',
    label: 'Fortaleza - CE',
    state: 'CE',
    hsp: 5.75,
    lat: -3.7319,
    lon: -38.5267,
    monthlyHsp: [5.6, 5.45, 5.2, 5.1, 5.35, 5.6, 5.9, 6.2, 6.35, 6.3, 6.1, 5.85],
  },
  {
    key: 'petrolina-pe',
    label: 'Petrolina - PE',
    state: 'PE',
    hsp: 5.9,
    lat: -9.3891,
    lon: -40.5031,
    monthlyHsp: [5.85, 5.9, 5.75, 5.5, 5.3, 5.2, 5.5, 6.0, 6.45, 6.65, 6.5, 6.2],
  },
  {
    key: 'curitiba-pr',
    label: 'Curitiba - PR',
    state: 'PR',
    hsp: 4.45,
    lat: -25.4284,
    lon: -49.2733,
    monthlyHsp: [5.1, 4.9, 4.55, 4.1, 3.65, 3.45, 3.7, 4.3, 4.45, 4.8, 5.15, 5.25],
  },
  {
    key: 'porto-alegre-rs',
    label: 'Porto Alegre - RS',
    state: 'RS',
    hsp: 4.6,
    lat: -30.0346,
    lon: -51.2177,
    monthlyHsp: [5.9, 5.5, 4.9, 4.15, 3.4, 3.0, 3.25, 3.9, 4.45, 5.1, 5.7, 5.95],
  },
];

export interface SeasonalMonthConfig {
  monthIndex: number;
  shortLabel: string;
  fullLabel: string;
  factor: number;
  season: 'seco' | 'chuvoso' | 'transicao';
}

/**
 * Curva sazonal genérica utilizada quando o usuário informa HSP manual personalizado.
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

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findBestMatchingCityKey(cityName?: string | null, state?: string | null): string {
  const normCity = normalizeText(cityName ?? '');
  const normState = (state ?? '').trim().toUpperCase();

  if (normCity) {
    const exactOrSub = SOLAR_CITIES.find((c) => {
      const base = normalizeText(c.label.split(' - ')[0] ?? c.label);
      return base === normCity || normCity.includes(base) || base.includes(normCity);
    });
    if (exactOrSub) return exactOrSub.key;
  }

  if (normState) {
    const byState = SOLAR_CITIES.find((c) => c.state.toUpperCase() === normState);
    if (byState) return byState.key;
  }

  return 'goiania-go';
}
