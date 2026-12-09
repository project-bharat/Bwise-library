import { isbn13 } from './isbn.js';

const fold = value => String(value || '').normalize('NFKC').trim().toLocaleLowerCase();
const byTitle = book => fold(book.title) + '|' + fold(book.author);
export const suggestionId = book => isbn13(book.isbn) || book.lookupId || byTitle(book);
export function sameEdition(a,b) {
  const left=isbn13(a.isbn), right=isbn13(b.isbn);
  if(left && right) return left===right;
  return suggestionId(a)===suggestionId(b) || (byTitle(a)===byTitle(b) && (!a.language || !b.language || a.language===b.language));
}

export function buildTasteProfile(books, history, wishlist, locale, preferences = {}, likes = []) {
  const catalog = [...books, ...wishlist];
  const byId = new Map(books.map(book => [String(book.id), book]));
  const engaged=books.filter(book=>['READING','FINISHED','DONE'].includes(book.readingStatus));
  const records = [...catalog,...engaged, ...history.map(entry => byId.get(String(entry.bookId))).filter(Boolean)];
  const frequent = field => {
    const counts = new Map();
    for (const book of records) {
      const value = book[field]?.trim();
      if (value) counts.set(value, (counts.get(value) || 0) + 1);
    }
    for (const book of likes) {
      const value=book[field];
      if(value) counts.set(value,(counts.get(value)||0)+5);
    }
    const seeds=field==='category'?preferences.genres:field==='language'?preferences.languages:[];
    for(const value of seeds || []) counts.set(value,(counts.get(value)||0)+(catalog.length<3?3:1));
    return [...counts.keys()].sort((a,b) => counts.get(b)-counts.get(a) || a.localeCompare(b));
  };
  const popular = new Set(catalog.map(byTitle)).size < 3;
  const personalized=!popular || likes.length || preferences.genres?.length || preferences.languages?.length;
  const genres = personalized ? frequent('category') : [];
  return { popular:!personalized, primaryGenre: genres[0] || '', secondaryGenre: genres[1] || '',
    topAuthor: personalized ? frequent('author')[0] || '' : '',
    preferredLanguage: (personalized && frequent('language')[0]) || ({mr:'Marathi',hi:'Hindi',en:'English'}[locale]) };
}

export function recommendationKey(data, locale) {
  const { books, wishlist, readingCompletions = [], config = {} } = data;
  const { user_preferences: preferences = {}, suggestionLikes: likes = [], dismissedSuggestionIds: dismissed = [] } = config;
  const metadata = records => records.map(book => JSON.stringify([
    book.id, suggestionId(book), book.title, book.author, book.category,
    book.language, book.subjects, book.readingStatus,
  ])).sort();
  return JSON.stringify({
    profile: buildTasteProfile(books, readingCompletions, wishlist, locale, preferences, likes),
    locale,
    preferences,
    books: metadata(books),
    wishlist: metadata(wishlist),
    likes: metadata(likes),
    history: readingCompletions,
    dismissed: [...dismissed].sort(),
  });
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
