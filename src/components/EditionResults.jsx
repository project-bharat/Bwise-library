import React, { useEffect, useState } from 'react';
import { sameEdition } from '../recommendations';
import { displayValue } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import BookFilterStrip, { matchesFilters } from './BookFilterStrip';
import EditionDetails from './modals/EditionDetails';

export default function EditionResults({ books, onSelect, selectLabel, onClose, inventory, wishlist, onWishlist }) {
  const {language,t} = useTranslation();
  const l=(en,mr,hi)=>language==='mr'?mr:language==='hi'?hi:en;
  const [details,setDetails]=useState(null);
  const [filters,setFilters]=useState({});
  const [filterOpen,setFilterOpen]=useState(false);
  const groups=[
    ['author',t('legacy.Author'),'user'],['language',t('legacy.Language'),'language',displayValue],
    ['pageCount',t('meta.pages')],['publisher',l('Publisher','प्रकाशक','प्रकाशक')],['year',l('Year','वर्ष','वर्ष')],
    ['category',t('legacy.Category'),'book'],['tags',l('Tags','टॅग','टैग')]
  ].map(([key,label,icon,format])=>({key,label,icon,format}));
  useEffect(()=>{
    if (details || filterOpen || !onClose) return;
    function back(event) { if(event.type==='keydown' && event.key!=='Escape')return; event.preventDefault(); onClose(); }
    window.addEventListener('bwise-edition-back',back); window.addEventListener('keydown',back);
    return ()=>{window.removeEventListener('bwise-edition-back',back);window.removeEventListener('keydown',back);};
  },[onClose,filterOpen,details]);
  const panel='edition-screen fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-alabaster px-4 pb-[calc(1rem+var(--safe-bottom))] pt-[calc(1rem+var(--safe-top))]';
  const items=books.filter(book=>matchesFilters(book,filters));
  const inLibrary=book=>inventory?.some(item=>item.currentStatus!=='WISHLISTED' && sameEdition(item,book));
  const inWishlist=book=>wishlist?.some(item=>sameEdition(item,book));
  const wishLabel=l('+ Add to Wishlist','+ इच्छासूचीत जोडा','+ इच्छासूची में जोड़ें');
  const libraryBadge=<span className="rounded-full bg-teal-100 px-2 py-1">{l('✓ In Library','✓ ग्रंथालयात','✓ लाइब्रेरी में')}</span>;
  const [saving,setSaving]=useState(false);
  async function saveWish(book) {
    setSaving(true);
    try { await onWishlist(book);setDetails(null); }
    catch { /* The parent shows the save error. */ }
    finally {setSaving(false);}
  }
  return <section className={onClose?panel:'space-y-2'}>
    <header className="flex gap-2 py-2">{onClose&&<button type="button" onClick={onClose} aria-label={t('legacy.Close')}>←</button>}
      <h2 className="font-bold">{l('Search results','शोध परिणाम','खोज परिणाम')} ({items.length})</h2></header>
    <BookFilterStrip groups={groups} books={books} selections={filters} onApply={setFilters} open={filterOpen} onOpen={setFilterOpen}/>
    {items.map((b,i)=><article key={b.lookupId||b.id||b.isbn||i} className="mb-2 rounded-xl bg-white p-3">
      <div className="flex items-start gap-3">
        <img alt="" src={b.coverData||'/brand-white.png'} className={'h-24 w-16 shrink-0 rounded object-contain '+(!b.coverData?'bg-teal-700 p-2':'')}/>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2"><h3 className="break-words font-bold">{b.title}</h3><button type="button" className="shrink-0 text-xs font-bold text-teal-800" onClick={()=>setDetails(b)}>{l('View details','तपशील पहा','विवरण देखें')} ›</button></div>
          {b.subtitle && <p className="text-xs">{b.subtitle}</p>}<p className="text-sm">{b.author}</p>
          <p className="text-xs text-stone-600">{[displayValue(b.language),b.publisher,b.publishedDate].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <div className="mt-2 flex justify-end gap-2 text-xs font-bold">
        {onWishlist && <button type="button" disabled={saving||inWishlist(b)} className="rounded-full bg-teal-50 px-2 py-2" onClick={()=>saveWish(b)}>{inWishlist(b)?l('✓ In Wishlist','✓ इच्छासूचीत','✓ इच्छासूची में'):wishLabel}</button>}
        {inLibrary(b)?libraryBadge:<button type="button" className="rounded-full bg-forest px-2 py-2 text-white" onClick={()=>onSelect(b)}>{selectLabel}</button>}
      </div></article>)}
    {details && <EditionDetails edition={details} onClose={()=>setDetails(null)} onAdd={inLibrary(details)?null:b=>{if(onSelect(b)!==false)setDetails(null);}} addLabel={selectLabel}
      extraAction={<>{inLibrary(details)&&libraryBadge}{onWishlist&&!inWishlist(details)&&<button type="button" disabled={saving} className="edition-submit mt-3 w-full" onClick={()=>saveWish(details)}>{wishLabel}</button>}</>}/>}
  </section>;
}
