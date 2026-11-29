const languages = { en: 'English', eng: 'English', hi: 'Hindi', hin: 'Hindi', mr: 'Marathi', mar: 'Marathi', sa: 'Sanskrit', san: 'Sanskrit' };
const genres = {
  fiction: 'Novel', poetry: 'Poetry', history: 'Historical', biography: 'Biography',
  'biography & autobiography': 'Biography', religion: 'Religious',
  'self-help': 'Personality Development / Self-Help', science: 'Science & Technology',
  'business & economics': 'Business & Finance'
};

export function editionFields(language, subjects = [], price, pageCount) {
  const names = subjects.map(subject => typeof subject === 'string' ? subject : subject?.name || '');
  const keys = names.flatMap(name => name.toLowerCase().split('/').map(part => part.trim()));
  return {
    language: languages[String(language || '').split('/').pop()] || '',
    category: keys.map(key => genres[key]).find(Boolean) || '',
    tags: [...new Set(names.filter(Boolean))],
    pageCount: Number.isSafeInteger(pageCount) && pageCount > 0 ? pageCount : null,
    amount: price?.currencyCode === 'INR' && Number.isFinite(price.amount) && price.amount >= 0 ? price.amount : null
  };
}
