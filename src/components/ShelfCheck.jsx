import { displayValue } from '../i18n';
import React, { useRef, useState } from 'react';
import { searchBookMetadata } from '../bookMetadata';
import { canScan, scanEdition } from '../native/shelfScanner';
import { useTranslation } from '../i18n/useTranslation';
import { isbn13 } from '../isbn';


const fold = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const button = 'rounded-xl px-4 py-2.5 font-bold disabled:opacity-50';
export default function ShelfCheck({ books, onAdd, onOpen, previousQuery }) {
  const { t } = useTranslation();
  const [input, setInput] = useState(previousQuery || '');
  const [query, setQuery] = useState(previousQuery || '');
  const [error, setError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [online, setOnline] = useState({ status: '', books: [] });
  const searchId = useRef(0);
  const edition = isbn13(query);
  const inventory = books.filter(book => book && book.currentStatus !== 'WISHLISTED');
  const exact = edition ? inventory.filter(book => isbn13(book.isbn) === edition) : [];
  const reference = exact[0];
  const related = query ? inventory.filter(book => reference
    ? isbn13(book.isbn) !== edition && fold(book.title) === fold(reference.title) && fold(book.author) === fold(reference.author)
    : !edition && [book.title, book.author].some(text => fold(text).includes(fold(query)))) : [];
  async function check(value, barcode = false) {
    const id = ++searchId.current;
    setOnline({ status: '', books: [] });
    setInput(value);
    const looksLikeIsbn = /^(?:\d{9}[\dXx]|\d{13})$/.test(value.replace(/[\s-]/g, ''));
    if ((barcode || looksLikeIsbn) && !isbn13(value)) {
      setError('invalid'); setQuery(''); return;
    }
    const term = value.trim();
    setError('');
    setQuery(term);
    if (!term) return;
    setOnline({ status: 'loading', books: [] });
    try {
      const books = await searchBookMetadata(term);
      if (id === searchId.current) setOnline({ status: books.length ? '' : 'missing', books });
    } catch {
      if (id === searchId.current) setOnline({ status: 'offline', books: [] });
    }
  }
  async function scan() {
    setScanning(true);
    try {
      const result = await scanEdition(t('shelf.scan'), t('shelf.torch'));
      if (result.isbn) check(result.isbn, true);
    } catch { setError('camera'); }
    finally { setScanning(false); }
  }
  function add(book = {}) {
    const { title, author, category, language, amount, tags, pageCount, coverData, coverSource, coverName, isbn } = book;
    onAdd({ title, author, category, language, amount, tags, pageCount, coverData, coverSource, coverName, isbn: isbn13(isbn) || edition });
  }
  function results(label, items) {
    return items.length > 0 && <section className="space-y-2"><h2 className="font-bold text-emerald-800"><i className="fa-solid fa-bookmark mr-2" />{t('shelf.' + label)}</h2>{items.map(book =>
      <article key={book.id} className="rounded-xl bg-white p-3"><button className="block w-full text-left" onClick={() => onOpen(book, query)}><b>{book.title}</b><p>{book.author}</p><p>{[displayValue(book.location), displayValue(book.currentStatus), book.person].filter(Boolean).join(' · ')}</p></button>
        <button className="mt-2 font-bold text-ochre" onClick={() => add(book)}>{t('shelf.copy')}</button></article>)}</section>;
  }
  return <section className="space-y-4 text-forest"><h1 className="flex items-center gap-3 text-xl font-black"><i className="fa-solid fa-book-open text-ochre" />{t('shelf.title')}</h1>
    <form className="space-y-3 rounded-2xl border border-sand/40 bg-white p-4 shadow-sm" onSubmit={e => { e.preventDefault(); check(input); }}>
      <label htmlFor="shelf-query" className="block text-xs font-bold text-stone-600">{t('shelf.lookup')}</label>
      <input id="shelf-query" className="w-full rounded-lg border p-2" value={input} onChange={e => { searchId.current++; setInput(e.target.value); setQuery(''); setError(''); setOnline({ status: '', books: [] }); }} />
      <div className="flex gap-2"><button className={button + " bg-forest text-white"} disabled={!input.trim()} ><i className="fa-solid fa-magnifying-glass mr-2" />{t('shelf.search')}</button>
      {canScan && <button type="button" disabled={scanning} className={button + " bg-teal-100 text-teal-900"} onClick={scan}><i className="fa-solid fa-barcode mr-2" />{t('shelf.scan')}</button>}</div>
    </form>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-rose-800"><i aria-hidden="true" className="fa-solid fa-circle-exclamation mr-2" />{t('shelf.' + error)}</p>}
    {results('exact',exact)}{results('possible',related)}
    {query && !exact.length && !related.length && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4">{t('shelf.noCopies')}</p>}
    {query && <div className="flex flex-wrap gap-2">
      <button className={button + " bg-ochre text-white"} onClick={() => add()}><i className="fa-solid fa-plus mr-2" />{t('legacy.New Book Entry')}</button>
      {!exact.length && !related.length && <button className={button + " bg-teal-100"} disabled={online.status === 'loading'} onClick={() => check(query)}>{t('shelf.online')}</button>}
    </div>}
    {online.status && <p role="status" className="rounded-xl bg-teal-50 p-4 font-bold">
      {online.status === 'loading' && <i aria-hidden="true" className="fa-solid fa-spinner fa-spin mr-2" />}{t('meta.' + online.status)}
    </p>}
    {online.books.map(book => <article key={book.lookupId || book.isbn} className="flex gap-3 rounded-xl bg-white p-3">
      {book.coverData && <img src={book.coverData} alt="" className="h-24 w-16 rounded object-contain" />}
      <div className="min-w-0">
        <h2 className="font-bold">{book.title}</h2>
        <p>{book.author}</p>
        <button className="mt-2 font-bold text-forest" onClick={() => add(book)}><i className="fa-solid fa-plus mr-2" />{t('shelf.add')}</button>
      </div>
    </article>)}
  </section>;
}
