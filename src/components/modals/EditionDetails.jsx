import React from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { displayValue } from '../../i18n';
export default function EditionDetails({edition,onClose,onAdd}) {
 const {language}=useTranslation();
 const l=(en,mr,hi)=>language==='mr'?mr:language==='hi'?hi:en;
 const rows=[
 [l('Title','शीर्षक','शीर्षक'),edition.title],[l('Subtitle','उपशीर्षक','उपशीर्षक'),edition.subtitle],
 [l('Author','लेखक','लेखक'),edition.author],[l('Publisher','प्रकाशक','प्रकाशक'),edition.publisher],
 [l('Publication date','प्रकाशन दिनांक','प्रकाशन तिथि'),edition.publishedDate],[l('Language','भाषा','भाषा'),displayValue(edition.language)],
 [l('Pages','पृष्ठे','पृष्ठ'),edition.pageCount],[l('Subjects','विषय','विषय'),edition.subjects?.join(', ') || edition.tags?.join(', ')],
 [l('List price','सूची किंमत','सूची मूल्य'),edition.listPrice || (edition.amount!=null?'₹'+edition.amount:'')],
 [l('Edition','आवृत्ती','संस्करण'),edition.edition],[l('Data source','माहितीचा स्रोत','जानकारी का स्रोत'),edition.dataSource],[ 'ISBN',edition.isbn],
 [l('Description','वर्णन','विवरण'),edition.description]];
 return <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 pt-[var(--safe-top)]" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();onClose();}}}>
 <section className="permissions-sheet max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+var(--safe-bottom))]">
 <header className="mb-4 flex items-center justify-between"><h2 className="text-lg font-black text-forest">{l('ISBN Edition Details','ISBN आवृत्तीचा तपशील','ISBN संस्करण विवरण')}</h2><button type="button" onClick={onClose} className="h-10 w-10 text-xl" aria-label={l('Close','बंद करा','बंद करें')}>×</button></header>
 {edition.coverData&&<img src={edition.coverData} alt="" className="mx-auto mb-4 h-40 rounded-lg object-contain"/>}
 <dl className="divide-y divide-teal-100">{rows.map(([label,value])=> <div key={label} className="py-2"><dt className="text-xs font-bold text-slate-500">{label}</dt><dd className="whitespace-pre-wrap break-words text-sm text-forest">{value || '—'}</dd></div>)}</dl>
 {onAdd&&<button type="button" className="edition-submit mt-4 w-full" onClick={()=>onAdd(edition)}>{l('+ Add to My Library','+ माझ्या ग्रंथालयात जोडा','+ मेरी लाइब्रेरी में जोड़ें')}</button>}
 </section></div>;
}
