import React from 'react';
import { categoryLabel } from '../genres';
import { displayValue } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import { canScan } from '../native/shelfScanner';

export default function LibrarySearch({ query, books, people, onBook, onPerson, onScan, onOnline, onAdd }) {
  const { t, language } = useTranslation();
  const l=(en,mr,hi)=>language==='mr'?mr:language==='hi'?hi:en;
  const term = query.trim().normalize('NFKC').toLocaleLowerCase();
  const matches = values => term && values.some(value =>
    String(value ?? '').normalize('NFKC').toLocaleLowerCase().includes(term));
  const rows = [
    ...books.filter(b => matches([b.title, b.author, b.isbn, b.category, categoryLabel(b.category), b.location, displayValue(b.location), b.person, ...(b.tags || [])]))
      .map(b => ({ key: 'book-'+b.id, title: b.title, detail: [b.author,displayValue(b.location)].filter(Boolean).join(' · '), cover: b.coverData || '/brand-white.png', open: () => onBook(b) })),
    ...people.filter(p => matches([p.name, p.phone]))
      .map(p => ({ key: 'reader-'+(p.id || p.name), title: p.name, detail: p.phone, icon: 'user', open: () => onPerson(p) })),
  ];
  return <section className="library-search">
    {rows.length>0&&<h1 className="mb-3 text-lg font-black">{l('Local search results','स्थानिक शोध परिणाम','स्थानीय खोज परिणाम')}</h1>}
    <div className="space-y-2">
      {rows.map(row => <button key={row.key} type="button" onClick={row.open} className="flex w-full items-center gap-3 rounded-[14px] bg-gradient-to-r from-[#122926] to-[#1e7e72] p-3 text-left text-white">
        {row.cover?<img src={row.cover} alt="" className={'h-[68px] w-12 rounded-md bg-white/15 '+(row.cover.startsWith('/')?'object-contain p-2':'object-cover')}/>:<i aria-hidden="true" className="fa-solid fa-user"/>}
        <span className="min-w-0 flex-1"><strong className="block">{row.title}</strong><small className="text-teal-100">{row.detail}</small></span>
        <i aria-hidden="true" className="fa-solid fa-arrow-up-right-from-square text-xs" />
      </button>)}
      {term && !rows.length && <div className="grid gap-3 py-4"><p>{t('legacy.No matching books or readers')}</p>
        <button type="button" className="rounded-full bg-forest p-3 font-bold text-white" onClick={()=>onOnline(query.trim())}>{l('Search Online','ऑनलाइन शोधा','ऑनलाइन खोजें')}</button>
        <button type="button" className="rounded-full bg-teal-100 p-3 font-bold text-forest" onClick={()=>onAdd(query.trim())}>{l('Add New Book','नवीन पुस्तक जोडा','नई किताब जोड़ें')}</button></div>}
    </div>
    {canScan && <div className="sticky bottom-[var(--safe-bottom)] mt-auto flex justify-center gap-3 bg-alabaster py-3">
      <button type="button" className="search-shortcut" onClick={()=>onScan('gallery')}><i className="fa-regular fa-image" />{language==='mr'?'चित्रावरून शोधा':language==='hi'?'चित्र से खोजें':'Search with image'}</button>
      <button type="button" className="search-shortcut" onClick={()=>onScan('camera')}><i className="fa-solid fa-barcode" />{l('ISBN Search','ISBN शोध','ISBN खोज')}</button>
    </div>}
  </section>;
}
