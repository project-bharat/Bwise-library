import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('book and wishlist values survive promotion, enrichment, edits and backup restore', async t => {
  const server = await createServer({server:{middlewareMode:true, hmr:false, watch:null}, appType:'custom'});
  t.after(() => server.close());
  const files = new Map();
  const localStorage = {
    getItem: key => files.get(key) ?? null,
    setItem: (key, value) => files.set(key, value),
    removeItem: key => files.delete(key)
  };
  const { libraryApi } = await server.ssrLoadModule('/src/native/libraryApi.js');
  const { mutateLocal } = await server.ssrLoadModule('/src/native/localDb.js');
  globalThis.window = {localStorage};
  t.after(() => { delete globalThis.window; });
  const isbn = '9780062641540';
  const title = 'Shared edition title';
  const inventory = await libraryApi.saveBook({title, language:'English', author:'Author A'});
  const original = inventory.books[0];
  const wished = await libraryApi.saveWishlistBook({title, language:'Marathi',author:'लेखक', category:'कविता', amount:0, notes:'माझी प्रत', status:'not in possession'});
  await libraryApi.saveWishlistBook({...wished.wishlist[0], status:'in possession'});
  const loaded = await libraryApi.getPayload();
  assert.equal(loaded.wishlist.length,0);
  assert.equal(loaded.books.length,2);
  const copy = loaded.books.find(book => book.id !== original.id);
  assert.equal(copy.language,'Marathi');
  assert.equal(copy.author,'लेखक');
  assert.equal(copy.amount,0);
  assert.equal(copy.category,'कविता');
  assert.equal(copy.notes,'माझी प्रत');
  await libraryApi.saveBook({id:copy.id, isbn, metadataStatus:'pending', metadataLockedFields:['category'], category:'',person:'Reader',personStatus:'Holding'});
  await mutateLocal('applyEditionLookup',[{id:copy.id,isbn,info:{language:'English',category:'History',amount:600}}]);
  await libraryApi.saveWishlistBook({title:'Unspecified',status:'in possession',language:'',author:'',amount:null});
  for (const format of ['json','csv']) {
    const backup = await libraryApi.exportFullBackup(format);
    const restored = await libraryApi.importFullBackup(backup);
    const saved = restored.books.find(book=>book.id===copy.id);
    assert.equal(saved.language,'Marathi');
    assert.equal(saved.category,'');
    assert.equal(saved.amount,0);
    assert.equal(restored.people.find(person=>person.name==='Reader').records[0].language,'Marathi');
    assert.equal(restored.books.find(book=>book.id===original.id).language,'English');
    const blank = restored.books.find(book=>book.title==='Unspecified');
    assert.equal(blank.language,'');
    assert.equal(blank.author,'');
    assert.equal(blank.amount,null);
  }
});

test('linked copies share reading progress and keep separate loans across restore', async t => {
  const server = await createServer({server:{middlewareMode:true, hmr:false, watch:null}, appType:'custom'});
  t.after(() => server.close());
  const files = new Map();
  const localStorage = {
    getItem: key => files.get(key) ?? null,
    setItem: (key, value) => files.set(key, value),
    removeItem: key => files.delete(key)
  };
  const { libraryApi } = await server.ssrLoadModule('/src/native/libraryApi.js');
  const { mutateLocal } = await server.ssrLoadModule('/src/native/localDb.js');
  globalThis.window = {localStorage};
  t.after(() => { delete globalThis.window; });
  const original=(await libraryApi.saveBook({title:'Ramayan',isbn:'9780062641540',location:'Shelf A',readingStatus:'READING'})).books[0];
  const added=await libraryApi.saveBook({title:original.title,isbn:original.isbn,copyOf:original.id,location:'Shelf B'});
  const copy=added.books[1];
  assert.equal(copy.readingStatus,'READING');
  assert.equal(copy.copyNumber,2);
  await libraryApi.saveBook({id:copy.id,readingStatus:'FINISHED',currentStatus:'LENT',location:'To Person',person:'Reader',personStatus:'Holding'});
  const restored=await libraryApi.importFullBackup(await libraryApi.exportFullBackup('json'));
  assert.equal(restored.books[0].location,'Shelf A');
  assert.equal(restored.books[0].journey.length,1);
  assert.equal(restored.books[0].journey[0].readingStatus,'FINISHED');
  assert.equal(restored.books[0].journey[0].location,'Shelf A');
  assert.equal(restored.books[0].journey[0].person,undefined);
  assert.equal(restored.books[0].readingStatus,'FINISHED');
  assert.equal(restored.books[1].journey[0].person,'Reader');
  assert.equal(restored.books[0].copyGroup,restored.books[1].copyGroup);
  assert.equal(restored.readingCompletions.length,1);
});
