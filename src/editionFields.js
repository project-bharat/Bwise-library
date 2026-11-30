export const editionLanguages = ['Marathi', 'Hindi', 'English', 'Sanskrit', 'Other'];

const languageAliases = new Map([
  ['Marathi', ['mr', 'mar', 'marathi']],
  ['Hindi', ['hi', 'hin', 'hindi']],
  ['English', ['en', 'eng', 'english']],
  ['Sanskrit', ['sa', 'san', 'sanskrit']],
  ['Other', ['other']],
].flatMap(([name, codes]) => codes.map(code => [code, name])));

const languageNames = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });

function editionLanguage(value) {
  const code = String(value?.key || value || '').trim().toLowerCase().replace(/^\/?languages\//, '');
  const base = code.split(/[-_]/)[0];
  if (['und', 'mul', 'zxx', 'mis'].includes(base)) return '';
  return languageAliases.get(base) || (/^[a-z]{2,3}$/.test(base) && languageNames.of(base) ? 'Other' : '');
}

const genreKeywords = [
  ['Autobiography', 'autobiograph(?:y|ies)|autobiographical|memoirs?'],
  ['Memoirs / Experiential', 'personal narratives?|experiential'],
  ['Biography', 'biograph(?:y|ies)|biographical'],
  ['Short Stories', 'short stor(?:y|ies)|stories'],
  ['Science Fiction & Fantasy', 'science fiction|sci fi|fantasy'],
  ['Comics & Graphic Novels', 'comics?|graphic novels?|manga'],
  ['Mystery, Thriller & Crime', 'myster(?:y|ies)|thrillers?|crime|detective'],
  ['Folklore & Mythology', 'folklore|mythology|myths?|folk tales?'],
  ["Children's Literature", 'childrens?|juvenile|picture books?'],
  ['Young Adult (YA)', 'young adult|teen fiction|ya'],
  ['Historical', 'history|historical'],
  ['Romance', 'romance|love stories'],
  ['Drama / Plays', 'drama|plays?|theatre|theater'],
  ['Poetry', 'poetry|poems?|ghazals?|verse'],
  ['Essays / Creative Non-Fiction', 'essays?|creative non fiction'],
  ['Travelogue', 'travelogues?|travel writing|travel'],
  ['Translated Works', 'translated works?|translations?'],
  ['Diwali Special Issues', 'diwali|deepavali'],
  ['Ideological / Thought-Provoking', 'ideology|ideological|thought provoking'],
  ['Bahujan / Social Reform Literature', 'bahujan|dalit|social reform'],
  ['Spiritual', 'spiritual(?:ity)?|meditation'],
  ['Religious', 'religio(?:n|ns|us)|hinduism|devotional'],
  ['Philosophy & Psychology', 'philosophy|psychology'],
  ['Personality Development / Self-Help', 'self help|self realization|self improvement|personal growth|personality development|motivation|conduct of life|life skills|personal development'],
  ['Business & Finance', 'business|economics|finance'],
  ['Academic & Competitive Exams', 'education|exams?|academic|textbooks?'],
  ['Health & Wellness', 'health|wellness|medicine|nutrition'],
  ['Reference & Dictionaries', 'reference|dictionar(?:y|ies)|encyclopedi(?:a|as)'],
  ['Humor & Satire', 'humou?r|satire|comedy'],
  ['Politics & Current Affairs', 'politics|current affairs|political science'],
  ['Art, Music & Cinema', 'arts?|music|cinema|film'],
  ['Agriculture & Environment', 'agriculture|environment(?:al)?|ecology|farming'],
  ['Cooking & Culinary Arts', 'cooking|cookbooks?|culinary arts|recipes?'],
  ['Sports & Games', 'sports?|games?'],
  ['Law & Constitution', 'laws?|constitution(?:al)?|legal'],
  ['Science & Technology', 'science|technology|engineering'],
  ['Novel', 'fiction|novels?'],
  ['Others', 'others?'],
].map(([category, keywords]) => [category, new RegExp('\\b(?:' + keywords + ')\\b')]);

function classify(subject) {
  const normalized = subject.toLowerCase().replace(/['’]/g, '').replace(/[-–—]+/g, ' ');
  // Some providers use this as a single umbrella label.
  if (/^biography\s*(?:&|and|\/)\s*autobiography$/.test(normalized)) return 'Biography';
  if (/^memoirs\s*\/\s*experiential$/.test(normalized)) return 'Memoirs / Experiential';
  if (/^non\s*fiction$/.test(normalized)) return '';
  if (/\blove stories\b/.test(normalized)) return 'Romance';
  if (/\bculinary arts\b/.test(normalized)) return 'Cooking & Culinary Arts';
  return genreKeywords.find(([, pattern]) => pattern.test(normalized))?.[0] || '';
}

export function mergeEditionTags(existing = [], incoming = []) {
  const seen = new Set();
  return [...existing, ...incoming].map(tag => tag.trim()).filter(tag => {
    const key = tag.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function editionFields(language, subjects = [], price, pageCount) {
  const names = subjects.map(subject => (typeof subject === 'string' ? subject : subject?.name || '').trim()).filter(Boolean);
  const categories = names.map(classify);
  return {
    language: (Array.isArray(language) ? language : [language]).map(editionLanguage).find(Boolean) || '',
    category: categories.find(category => category && category !== 'Novel' && category !== 'Others') || categories.find(Boolean) || '',
    tags: mergeEditionTags([], names.filter((_, index) => !categories[index])),
    pageCount: Number.isSafeInteger(pageCount) && pageCount > 0 ? pageCount : null,
    amount: price?.currencyCode === 'INR' && Number.isFinite(price.amount) && price.amount >= 0 ? price.amount : null
  };
}
