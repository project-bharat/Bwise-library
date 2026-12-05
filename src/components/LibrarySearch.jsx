import React from 'react';
import { categoryLabel } from '../genres';
import { displayValue } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import { canScan } from '../native/shelfScanner';

export default function LibrarySearch({ query, books, people, onBook, onPerson, onScan }) {
  const { t, language } = useTranslation();
  const term = query.trim().normalize('NFKC').toLocaleLowerCase();
  const matches = values => term && values.some(value =>
    String(value ?? '').normalize('NFKC').toLocaleLowerCase().includes(term));
  const rows = [
    ...books.filter(b => matches([b.title, b.author, b.isbn, b.category, categoryLabel(b.category), b.location, displayValue(b.location), b.person, ...(b.tags || [])]))
      .map(b => ({ key: 'book-'+b.id, title: b.title, detail: [b.author,displayValue(b.location)].filter(Boolean).join(' · '), icon: 'book', open: () => onBook(b) })),
    ...people.filter(p => matches([p.name, p.phone]))
      .map(p => ({ key: 'reader-'+(p.id || p.name), title: p.name, detail: p.phone, icon: 'user', open: () => onPerson(p) })),
  ];
  return <section className="library-search">
    <h1 className="text-lg font-black">{t('shelf.search')}</h1>
    <div className="divide-y divide-teal-100">
      {rows.map(row => <button key={row.key} type="button" onClick={row.open} className="flex w-full items-center gap-3 py-3 text-left">
        <i aria-hidden="true" className={'w-5 text-center text-teal-700 fa-solid fa-'+row.icon} />
        <span className="min-w-0 flex-1"><strong className="block">{row.title}</strong><small>{row.detail}</small></span>
        <i aria-hidden="true" className="fa-solid fa-arrow-up-right-from-square text-xs" />
      </button>)}
      {term && !rows.length && <p className="py-4">{t('legacy.No matching books or readers')}</p>}
    </div>
    {canScan && <div className="sticky bottom-[var(--safe-bottom)] mt-auto flex justify-center gap-3 bg-alabaster py-3">
      <button type="button" className="search-shortcut" onClick={()=>onScan('gallery')}><i className="fa-regular fa-image" />{language==='mr'?'चित्रावरून शोधा':language==='hi'?'चित्र से खोजें':'Search with image'}</button>
      <button type="button" className="search-shortcut" onClick={()=>onScan('camera')}><i className="fa-solid fa-camera" />{t('meta.takePhoto')}</button>
    </div>}
  </section>;
}
