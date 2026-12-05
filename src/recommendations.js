import { isbn13 } from './isbn.js';

const fold = value => String(value || '').normalize('NFKC').trim().toLocaleLowerCase();
const byTitle = book => fold(book.title) + '|' + fold(book.author);
export const suggestionId = book => isbn13(book.isbn) || book.lookupId || byTitle(book);
export const sameEdition = (a, b) => suggestionId(a) === suggestionId(b) || byTitle(a) === byTitle(b);

export function buildTasteProfile(books, history, wishlist, locale) {
  const catalog = [...books, ...wishlist];
  const byId = new Map(books.map(book => [String(book.id), book]));
  const records = [...catalog, ...history.map(entry => byId.get(String(entry.bookId))).filter(Boolean)];
  const frequent = field => {
    const counts = new Map();
    for (const book of records) {
      const value = book[field]?.trim();
      if (value) counts.set(value, (counts.get(value) || 0) + 1);
    }
    return [...counts.keys()].sort((a,b) => counts.get(b)-counts.get(a) || a.localeCompare(b));
  };
  const popular = new Set(catalog.map(byTitle)).size < 3;
  const genres = popular ? [] : frequent('category');
  return { popular, primaryGenre: genres[0] || '', secondaryGenre: genres[1] || '',
    topAuthor: popular ? '' : frequent('author')[0] || '',
    preferredLanguage: (!popular && frequent('language')[0]) || ({mr:'Marathi',hi:'Hindi',en:'English'}[locale]) };
}

export function rankSuggestions(candidates, profile, excluded, dismissed = []) {
  const score = book => {
    const subjects = [book.category, ...(book.subjects || [])].map(fold);
    return (fold(book.language) === fold(profile.preferredLanguage) ? 5 : 0)
      + (profile.primaryGenre && subjects.includes(fold(profile.primaryGenre)) ? 4 : 0)
      + (profile.secondaryGenre && subjects.includes(fold(profile.secondaryGenre)) ? 2 : 0)
      + (profile.topAuthor && fold(book.author) === fold(profile.topAuthor) ? 3 : 0);
  };
  const sorted = candidates.filter(b => b.title && !dismissed.includes(suggestionId(b)) && !excluded.some(x=>sameEdition(b,x)))
    .sort((a,b) => score(b)-score(a));
  const selected = [], authors = new Set();
  for (const diverse of [true,false]) {
    for (const book of sorted) {
      if (selected.length === 5) return selected;
      if (selected.some(x=>sameEdition(x,book)) || (diverse && authors.has(fold(book.author)))) continue;
      selected.push(book);
      authors.add(fold(book.author));
    }
  }
  return selected;
}
