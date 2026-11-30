import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupEdition } from '../src/bookMetadata.js';

test('ISBN lookup merges partial providers and preserves authoritative fields', async t => {
  const isbn = '9780140328721';
  const seen = [];
  t.mock.method(globalThis, 'fetch', async url => {
    seen.push(url);
    if (url.includes('googleapis')) return Response.json({ items: [{ volumeInfo: {
      title: 'Google title', authors: ['Google author'], categories: [],
      industryIdentifiers: [{ identifier: '0140328726' }],
    }, saleInfo: { listPrice: { currencyCode: 'INR', amount: 100 } } }] });
    if (url.includes('/api/books')) return Response.json({ ['ISBN:' + isbn]: {
      title: 'Open Library title', authors: [{ name: 'Open Library author' }],
      subjects: [{ name: 'Historical fiction' }, { name: 'Unmapped subject' }],
    } });
    if (url.includes('/isbn/')) return Response.json({ languages: [{ key: '/languages/mar' }], number_of_pages: 240 });
    throw new Error('Unexpected URL');
  });

  const result = await lookupEdition('0140328726');
  assert.equal(seen.length, 3);
  assert.deepEqual(result, {
    isbn, title: 'Google title', author: 'Google author', category: 'Historical',
    language: 'Marathi', pageCount: 240, amount: 100, tags: ['Unmapped subject'],
    dataSource: 'Google Books / Open Library', listPrice: '100 INR', subjects: [],
    subtitle: undefined, publisher: undefined, publishedDate: undefined, description: undefined,
  });
});

test('a complete Google ISBN match does not call Open Library', async t => {
  const isbn = '9780439708180';
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ items: [{ volumeInfo: {
    title: 'Title', authors: ['Author'], categories: ['Juvenile fiction'],
    industryIdentifiers: [{ identifier: isbn }], language: 'en', pageCount: 320,
  } }] }));

  const result = await lookupEdition(isbn);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(result.category, "Children's Literature");
  assert.equal(result.language, 'English');
  assert.equal(result.pageCount, 320);
});
