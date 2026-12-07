import React, { useEffect, useRef } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { categoryLabel } from '../../genres';
import { displayValue } from '../../i18n';
export default function EditionDetails({edition,onClose,onAdd,extraAction,addLabel}) {
 const dialog=useRef(null);
 const close=useRef(onClose);
 close.current=onClose;
 const {language}=useTranslation();
 const l=(en,mr,hi)=>language==='mr'?mr:language==='hi'?hi:en;
 useEffect(() => {
   dialog.current.showModal();
   const back = event => { event.preventDefault(); close.current(); };
   window.addEventListener('bwise-edition-back', back);
   return () => window.removeEventListener('bwise-edition-back', back);
 }, []);
 const rows=[
 [l('Publisher','प्रकाशक','प्रकाशक'),edition.publisher],
 [l('Publication date','प्रकाशन दिनांक','प्रकाशन तिथि'),edition.publishedDate],[l('Language','भाषा','भाषा'),displayValue(edition.language)],
 [l('Pages','पृष्ठे','पृष्ठ'),edition.pageCount],
 [l('List price','सूची किंमत','सूची मूल्य'),edition.listPrice || (edition.amount!=null?'₹'+edition.amount:'')],
 [l('Edition','आवृत्ती','संस्करण'),edition.edition],[l('Data source','माहितीचा स्रोत','जानकारी का स्रोत'),edition.dataSource],[ 'ISBN',edition.isbn]];
 return <dialog ref={dialog} aria-label={l('ISBN Book Details','ISBN पुस्तकाचा तपशील','ISBN पुस्तक विवरण')} className="edition-details-dialog" onCancel={event=>{event.preventDefault();onClose();}}>
 <section className="permissions-sheet max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white px-5 pb-[calc(1.25rem+var(--safe-bottom))]">
 <header className="modal-teal-header -mx-5 mb-4"><h2 className="text-lg font-black">{l('ISBN Book Details','ISBN पुस्तकाचा तपशील','ISBN पुस्तक विवरण')}</h2><button type="button" onClick={onClose}  aria-label={l('Close','बंद करा','बंद करें')}>×</button></header>
 <div className="mb-4 flex items-start gap-4">
   <div className="grid h-28 w-[88px] shrink-0 place-items-center overflow-hidden rounded-xl bg-teal-50 text-teal-700">{edition.coverData ? <img src={edition.coverData} alt="" className="h-full w-full object-contain object-top"/> : <i className="fa-solid fa-book-open" aria-hidden="true"/>}</div>
   <div className="min-w-0 break-words"><h3 className="font-bold text-forest">{edition.title}</h3>{edition.subtitle && <p className="text-sm text-slate-500">{edition.subtitle}</p>}<p className="mt-1 text-sm">{edition.author}</p></div>
 </div>
 <dl className="grid grid-cols-2 gap-x-4 gap-y-3">{rows.map(([label,value])=> <div key={label} className="min-w-0 border-b border-slate-100 pb-2"><dt className="text-[11px] text-slate-500">{label}</dt><dd className="break-words text-sm font-medium text-slate-900">{value ?? '—'}{value === '' && '—'}</dd></div>)}</dl>
 {[[l('Category','श्रेणी','श्रेणी'),categoryLabel(edition.category, language)],[l('Subjects','विषय','विषय'),edition.subjects?.join(', ')],[l('Tags','टॅग','टैग'),edition.tags?.join(', ')],[l('Description','वर्णन','विवरण'),edition.description]].map(([label,value])=>value && <section key={label} className="mt-4"><h3 className="text-xs font-bold text-slate-500">{label}</h3><p className="whitespace-pre-wrap break-words text-sm">{value}</p></section>)}
 {extraAction}
 {onAdd&&<button type="button" className="edition-submit mt-4 w-full" onClick={()=>onAdd(edition)}>{addLabel || l('+ Add to My Library','+ माझ्या ग्रंथालयात जोडा','+ मेरी लाइब्रेरी में जोड़ें')}</button>}
 </section></dialog>;
}
