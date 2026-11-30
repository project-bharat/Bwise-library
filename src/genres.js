import genres from './genres.json';
import { getLanguage } from './i18n';

export const catalogCategories = Object.keys(genres);
const legacy = {
  'Self-Help': ['स्व-विकास', 'स्वयं सहायता'], Finance: ['अर्थकारण', 'वित्त'],
  History: ['इतिहास', 'इतिहास'], Literature: ['साहित्य', 'साहित्य'],
  Technology: ['तंत्रज्ञान', 'प्रौद्योगिकी'], Philosophy: ['तत्त्वज्ञान', 'दर्शन'],
  Science: ['विज्ञान', 'विज्ञान'], Fiction: ['काल्पनिक साहित्य', 'कथा साहित्य']
};
export function categoryLabel(value, language = getLanguage()) {
  value = canonicalCategory(value);
  if (language === 'en') return value;
  return genres[value]?.[language] || legacy[value]?.[language === 'mr' ? 0 : 1] || value;
}

export function canonicalCategory(value) {
  const name = String(value || '').trim();
  if (catalogCategories.includes(name)) return name;
  const knownAlias = { 'अनुवादीत': 'Translated', 'अनुवादित': 'Translated', 'अनमोल': 'Ideological / Thought-Provoking', 'स्व-विकास': 'Personality Development / Self-Help', 'स्वयं सहायता': 'Personality Development / Self-Help', 'साहित्य': 'Literature', 'इतिहास': 'History' };
  return knownAlias[name] || catalogCategories.find(key => ['mr','hi'].some(lang => genres[key]?.[lang] === name)) || name;
}
export function categoriesForDisplay(values = [], language = getLanguage()) {
  return [...new Set(values.map(canonicalCategory).filter(Boolean))]
    .filter(value => language !== 'en' || !/[\u0900-\u097F]/.test(value))
    .sort((a,b) => categoryLabel(a,language).localeCompare(categoryLabel(b,language), language));
}
