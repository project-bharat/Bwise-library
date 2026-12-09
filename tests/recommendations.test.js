import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTasteProfile, recommendationKey, rankSuggestions } from '../src/recommendations.js';

test('history weights the local profile while a sparse library uses the display language', () => {
  const books = ['One','Two','Three'].map((title,id)=>({id,title,author:title,category:id?'Novel':'Poetry',language:id?'English':'Marathi'}));
  assert.equal(buildTasteProfile(books.slice(0,2),[],[],'mr').preferredLanguage,'Marathi');
  const profile=buildTasteProfile(books,[{bookId:0},{bookId:0}],[],'en');
  assert.deepEqual([profile.primaryGenre,profile.secondaryGenre,profile.topAuthor,profile.preferredLanguage],['Poetry','Novel','One','Marathi']);
});

test('suggestions exclude owned, dismissed and duplicate titles and diversify authors', () => {
  const candidates=Array.from({length:9},(_,i)=>({lookupId:String(i),title:'Title '+i,author:i<3?'A':'Author '+i,language:'English'}));
  const result=rankSuggestions([...candidates,candidates[2]],{preferredLanguage:'English'},[candidates[0]],['3']);
  assert.equal(result.length,5);
  assert.equal(new Set(result.map(b=>b.author)).size,5);
  assert.ok(result.every(b=>!['0','3'].includes(b.lookupId)));
});

test('recommendation cache ignores list order and notices edits even when the top genre is unchanged', () => {
  const books = [
    { id: '1', title: 'History book', category: 'History' },
    { id: '2', title: 'Another book', category: 'History' },
  ];
  const data = { books, wishlist: [], config: { user_preferences: { genres: ['History'] } } };
  const key = recommendationKey(data, 'en');
  assert.equal(recommendationKey({ ...data, books: [...books].reverse() }, 'en'), key);
  assert.notEqual(recommendationKey({ ...data, books: [{ ...books[0], author: 'New author' }, books[1]] }, 'en'), key);
  assert.notEqual(recommendationKey({ ...data, config: { ...data.config, dismissedSuggestionIds: ['known'] } }, 'en'), key);
});
