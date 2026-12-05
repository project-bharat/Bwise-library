import React, { useEffect, useState } from 'react';
import { displayValue } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import EditionDetails from './modals/EditionDetails';

export default function EditionResults({ books, onSelect, selectLabel, onClose }) {
  const {language,t} = useTranslation();
  const l=(en,mr,hi)=>language==='mr'?mr:language==='hi'?hi:en;
  const [details,setDetails]=useState(null);
  const [filters,setFilters]=useState({});
  const [draft,setDraft]=useState(null);
  const [field,setField]=useState('language');
  const fields={author:t('legacy.Author'),language:t('legacy.Language'),pageCount:t('meta.pages'),publisher:l('Publisher','प्रकाशक','प्रकाशक'),year:l('Year','वर्ष','वर्ष')};
  const value=(book,key)=>key==='year'?String(book.publishedDate||'').slice(0,4):String(book[key]||'');
  const filtered=selections=>books.filter(book=>Object.entries(selections).every(([key,values])=>!values.length||values.includes(value(book,key))));
  useEffect(()=>{
    if (details || (!draft && !onClose)) return;
    function back(event) { if(event.type==='keydown' && event.key!=='Escape')return; event.preventDefault(); draft?setDraft(null):onClose(); }
    window.addEventListener('bwise-edition-back',back); window.addEventListener('keydown',back);
    return ()=>{window.removeEventListener('bwise-edition-back',back);window.removeEventListener('keydown',back);};
  },[onClose,draft,details]);
  const panel='edition-screen fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-alabaster px-4 pb-[calc(1rem+var(--safe-bottom))] pt-[calc(1rem+var(--safe-top))]';
  const filterLabel=l('Filters','फिल्टर','फ़िल्टर');
  const items=filtered(filters);
  return <section className={onClose?panel:'space-y-2'}>
    <header className="flex items-center justify-between gap-2 py-2">{onClose&&<button type="button" onClick={onClose} aria-label={t('legacy.Close')}>←</button>}
      <h2 className="flex-1 font-bold">{l('Search results','शोध परिणाम','खोज परिणाम')} ({items.length})</h2>
      <button type="button" className="search-shortcut" onClick={()=>setDraft(filters)}><i className="fa-solid fa-sliders"/>{filterLabel}</button></header>
    {items.map((b,i)=><article key={b.lookupId||b.id||b.isbn||i} className="mb-2 flex items-start gap-3 rounded-xl bg-white p-3">
      {b.coverData?<img alt="" src={b.coverData} className="h-24 w-16 shrink-0 rounded object-contain object-top"/>:<span className="grid h-24 w-16 shrink-0 place-items-center rounded bg-teal-50"><i className="fa-solid fa-book"/></span>}
      <div className="min-w-0 flex-1"><button type="button" className="text-left font-bold" onClick={()=>setDetails(b)}>{b.title} ›</button>
      {b.subtitle && <p className="text-xs">{b.subtitle}</p>}<p className="text-sm">{b.author}</p><p className="text-xs text-stone-600">{[displayValue(b.language),b.publisher,b.publishedDate].filter(Boolean).join(' · ')}</p>
      <button type="button" className="mt-2 rounded-full bg-teal-100 px-3 py-1 text-sm font-bold text-forest" onClick={()=>onSelect(b)}>{selectLabel}</button></div></article>)}
    {draft && <section role="dialog" aria-label={filterLabel} className={panel}>
      <header className="flex justify-between"><button type="button" onClick={()=>setDraft(null)} aria-label={t('legacy.Close')}>←</button><strong>{filterLabel}</strong><button type="button" onClick={()=>setDraft({})}>{t('year.clear')}</button></header>
      <div className="my-4 flex flex-1 items-start gap-3"><div className="grid gap-2">{Object.entries(fields).map(([key,label])=><button type="button" aria-pressed={field===key} className={field===key?'rounded-lg bg-white p-2 font-bold':'p-2'} key={key} onClick={()=>setField(key)}>{label}</button>)}</div>
      <div className="grid flex-1 gap-2 rounded-xl bg-white p-3">{[...new Set(books.map(b=>value(b,field)).filter(Boolean))].sort().map(v=>{
        const selected=draft[field]||[];return <label key={v} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(v)} onChange={()=>setDraft({...draft,[field]:selected.includes(v)?selected.filter(x=>x!==v):[...selected,v]})}/>{field==='language'?displayValue(v):v}<small className="ml-auto">{books.filter(b=>value(b,field)===v).length}</small></label>;
      })}</div></div>
      <button type="button" className="edition-submit" onClick={()=>{setFilters(draft);setDraft(null);}}>{l('Apply filters','फिल्टर लागू करा','फ़िल्टर लागू करें')} ({filtered(draft).length})</button></section>}
    {details && <EditionDetails edition={details} onClose={()=>setDetails(null)} onAdd={onSelect} addLabel={selectLabel}/>}
  </section>;
}
