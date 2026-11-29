import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('borrowing, re-lending, and returning preserve distinct reader records and reading history', async () => {
  const entries = new Map();
  const localStorage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key)
  };
  globalThis.window = { localStorage };
  const vite = await createServer({ configFile: false, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom' });
  try {
    const { libraryApi } = await vite.ssrLoadModule('/src/native/libraryApi.js');
    await libraryApi.updatePerson({ name: 'Owner' });
    await libraryApi.updatePerson({ name: 'Reader' });
    const created = await libraryApi.saveBook({
      title: 'संत तुकाराम', language: 'Marathi', initialStatus: 'Borrowed from friend',
      lender: 'Owner', bookInDate: '2026-11-01', pageCount: 252, location: 'At Home',
      currentStatus: 'My Collection', readingStatus: 'UNREAD'
    });
    const initial = created.books[0];
    const lent = await libraryApi.saveBook({
      ...initial, currentStatus: 'LENT', personStatus: 'Holding', person: 'Reader',
      location: 'To Person', readingStatus: 'FINISHED', eventDate: '2026-11-10',
      finishedAt: '2026-11-10', promiseReturnDate: '2026-11-20'
    });
    assert.equal(lent.people.find(person => person.name === 'Owner').records[0].personStatus, 'Borrowed');
    assert.equal(lent.people.find(person => person.name === 'Reader').records[0].personStatus, 'Holding');
    const returned = await libraryApi.saveBook({
      ...lent.books[0], currentStatus: 'RETURNED', personStatus: 'Returned', person: '', prevPerson: 'Reader',
      location: '', promiseReturnDate: '', lenderReturnedAt: '2026-11-21', eventDate: '2026-11-21'
    });
    for (const person of returned.people) {
      assert.ok(person.records.every(record => record.personStatus === 'Returned'));
    }
    const reloaded = await libraryApi.getPayload();
    assert.equal(reloaded.books[0].language, 'Marathi');
    assert.equal(reloaded.books[0].pageCount, 252);
    assert.equal(reloaded.books[0].journey.at(-1).lender, 'Owner');
    assert.deepEqual(reloaded.readingCompletions, [{ bookId: initial.id, completedAt: '2026-11-10' }]);
    const exported = await libraryApi.exportFullBackup('json');
    const restored = await libraryApi.importFullBackup(exported);
    assert.deepEqual(restored.readingCompletions, reloaded.readingCompletions);
    assert.equal(restored.people.find(person => person.name === 'Owner').records[0].loanDirection, 'inbound');
  } finally {
    await vite.close();
    delete globalThis.window;
  }
});
