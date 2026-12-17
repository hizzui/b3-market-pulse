import translations from './data/translations.json';

export type Lang = 'pt' | 'en';

export type B3PageId =
  | 'overview'
  | 'assets'
  | 'returns'
  | 'risk'
  | 'alerts'
  | 'reports';

export const B3_TRANSLATIONS = translations;

export function getSectorLabel(sector: string, lang: Lang): string {
  if (lang === 'pt') return sector;
  const map: Record<string, string> = {
    'Energia & Óleo': 'Oil & Energy',
    'Mineração': 'Mining & Metals',
    'Financeiro': 'Banking & Finance',
    'Bens Industriais': 'Industrial Goods',
    'Fundo Imobiliário': 'Real Estate (REIT)',
  };
  return map[sector] ?? sector;
}
