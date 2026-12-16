import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from '../i18n/useTranslation';

export function filterValues(book, key) {
  const value = key === 'year' ? String(book.publishedDate || '').slice(0,4) : book[key];
  return (Array.isArray(value) ? value : [value]).filter(item=>item != null && item !== '').map(String);
}

export function matchesFilters(book, selections, except) {
  return Object.entries(selections).every(([key, values]) =>
    key === except || !values.length || filterValues(book,key).some(value=>values.includes(value)));
}

function toggle(selections,key,value) {
  const current=selections[key] || [];
  return {...selections,[key]:current.includes(value)?current.filter(item=>item!==value):[...current,value]};
}

export default function BookFilterStrip({ groups, books, selections, onApply, open, onOpen }) {
  const {t,language}=useTranslation();
  const l=(en,mr,hi)=>language==='mr'?mr:language==='hi'?hi:en;
  const [draft,setDraft]=useState({});
  const [field,setField]=useState('');
  const dialog=useRef(null);
  const count=Object.values(selections).flat().length;
  const number=value=>new Intl.NumberFormat(language).format(value);
  const active=groups.find(group=>group.key===field) || groups[0];
  const populate=(group,records)=> {
    const counts=new Map();
    for(const book of records) for(const value of new Set(filterValues(book,group.key))) counts.set(value,(counts.get(value)||0)+1);
    return counts;
  };
  const rail=groups.flatMap(group=>[...populate(group,books)].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([value,count])=>({group,value,count})));
  const options=populate(active,books.filter(book=>matchesFilters(book,draft,active.key)));
  const values=[...new Set([...populate(active,books).keys(),...(draft[active.key]||[])])];
  useEffect(()=>{
    if(open && !dialog.current.open) {setDraft(selections);dialog.current.showModal();}
    if(!open && dialog.current.open) dialog.current.close();
  },[open,selections]);
  return <div className="mb-3 flex min-w-0 items-center gap-2">
    <button type="button" className="search-shortcut shrink-0" aria-haspopup="dialog" onClick={()=>onOpen(true)}>
      <i aria-hidden="true" className="fa-solid fa-sliders"/>{t('bookFilters.title')}{count>0&&<b className="rounded bg-forest px-1.5 text-white">{number(count)}</b>}
    </button>
    <div className="book-filter-track hide-scrollbar min-w-0 flex-1 overflow-x-auto"><div className="flex w-max gap-2 py-1">
      {rail.map(({group,value})=><button type="button" key={group.key+':'+value} aria-pressed={selections[group.key]?.includes(value) || false}
        className="search-shortcut whitespace-nowrap aria-pressed:bg-[#d8f3ec]" onClick={()=>onApply(toggle(selections,group.key,value))}><i aria-hidden="true" className={'fa-solid fa-'+(group.icon || 'tag')}/>{group.format?.(value) || value}</button>)}
    </div></div>
    <dialog ref={dialog} className="book-filter-sheet permissions-sheet" aria-label={l('Filter Books','पुस्तके फिल्टर करा','किताबें फ़िल्टर करें')}
      onCancel={()=>onOpen(false)} onClose={()=>onOpen(false)} onClick={event=>{if(event.target===event.currentTarget)onOpen(false);}}>
      <div className="flex h-full min-h-0 flex-col">
        <header className="modal-teal-header"><h2><i className="fa-solid fa-sliders mr-2" aria-hidden="true"/>{l('Filter Books','पुस्तके फिल्टर करा','किताबें फ़िल्टर करें')}</h2><button type="button" aria-label={t('legacy.Close')} onClick={()=>onOpen(false)}>×</button></header>
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(105px,32%)_1fr]">
          <div className="overflow-y-auto bg-[#dceee8]">{groups.map(group=><button type="button" key={group.key} aria-pressed={active.key===group.key} className="block min-h-11 w-full px-3 py-2 text-left text-sm aria-pressed:bg-white aria-pressed:font-black" onClick={()=>setField(group.key)}>{group.label}</button>)}</div>
          <div className="min-w-0 space-y-2 overflow-y-auto bg-[#f5faf8] p-3">{values.map(value=><label key={value} className="flex min-h-11 items-center gap-2 rounded-lg bg-white p-2 text-sm"><input type="checkbox" className="accent-forest" checked={draft[active.key]?.includes(value)||false} onChange={()=>setDraft(toggle(draft,active.key,value))}/><span className="min-w-0 flex-1 break-words">{active.format?.(value)||value}</span><span>{number(options.get(value)||0)}</span></label>)}{!values.length&&<p>{t('bookFilters.empty')}</p>}</div>
        </div>
        <footer className="flex items-center justify-between gap-2 border-t bg-white p-3 pb-[calc(.75rem+var(--safe-bottom))]"><button type="button" className="px-2 py-3 font-bold" onClick={()=>setDraft({})}>{l('Clear All','सर्व साफ करा','सभी हटाएँ')}</button><button type="button" className="min-h-11 rounded-full bg-forest px-4 text-sm font-bold text-white" onClick={()=>{onApply(draft);onOpen(false);}}>{l('Apply Filters','फिल्टर लागू करा','फ़िल्टर लागू करें')} ({number(books.filter(book=>matchesFilters(book,draft)).length)})</button></footer>
      </div>
    </dialog>
  </div>;
}
