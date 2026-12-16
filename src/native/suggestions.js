import { Capacitor, registerPlugin } from '@capacitor/core';
import { displayValue } from '../i18n';
import { categoryLabel } from '../genres';

const suggestions = registerPlugin('BookSuggestions');

export async function prepareSuggestionNotification(books, language) {
  if (Capacitor.getPlatform() !== 'android') return;
  const action = language === 'mr' ? '+ इच्छासूचीत जोडा' : language === 'hi' ? '+ इच्छासूची में जोड़ें' : '+ Add to Wishlist';
  await suggestions.prepare({
    books: JSON.stringify(books.slice(0,5).map(book=>({...book,notificationMetadata:[book.author,categoryLabel(book.category,language),displayValue(book.language)].filter(Boolean).join(' · ')}))),
    heading: language === 'mr' ? 'सुचवलेले पुस्तक' : language === 'hi' ? 'सुझाई गई किताब' : 'Suggested book',
    action,
  });
}
