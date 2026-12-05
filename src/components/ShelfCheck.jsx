import { displayValue } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import EditionDetails from './modals/EditionDetails';
import { searchBookMetadataPage } from '../bookMetadata';
import { canScan, scanEdition } from '../native/shelfScanner';
import { useTranslation } from '../i18n/useTranslation';
import { isbn13 } from '../isbn';


const fold = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const button = 'rounded-xl px-4 py-2.5 font-bold disabled:opacity-50';
export default function ShelfCheck({ books, onAdd, onOpen, previousQuery, scanRequest, onScanRequestHandled }) {
  const { t, language } = useTranslation();
  const l=(en,mr,hi)=>language==='mr'?mr:language==='hi'?hi:en;
  const [details,setDetails]=useState(null);
  const [filters,setFilters]=useState({});
  const [offset,setOffset]=useState(0);
  const [hasMore,setHasMore]=useState(false);
  const [moreBusy,setMoreBusy]=useState(false);
  const fields=[['author',l('Author','लेखक','लेखक')],['language',l('Language','भाषा','भाषा')],['pageCount',l('Pages','पृष्ठे','पृष्ठ')],['publisher',l('Publisher','प्रकाशक','प्रकाशक')],['publishedDate',l('Year','वर्ष','वर्ष')]];
  const fieldValue=(book,key)=>key==='publishedDate'?String(book[key]||'').slice(0,4):String(book[key]||'');
  const unique=items=>Array.from(new Map(items.map(b=>[b.isbn || b.lookupId,b])).values());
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
    setOnline({ status: '', books: [] }); setFilters({}); setOffset(0); setHasMore(false); setMoreBusy(false);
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
      const page = await searchBookMetadataPage(term);
      if (id === searchId.current) { setOnline({ status: page.books.length ? '' : 'missing', books:unique(page.books) }); setHasMore(page.hasMore); }
    } catch {
      if (id === searchId.current) setOnline({ status: 'offline', books: [] });
    }
  }
  async function loadMore() {
    const id=searchId.current; setMoreBusy(true);
    try { const page=await searchBookMetadataPage(query,offset+8);
      if(id===searchId.current){setOnline(old=>({...old,status:'',books:unique([...old.books,...page.books])}));setOffset(offset+8);setHasMore(page.hasMore);}
    } catch { if(id===searchId.current)setOnline(old=>({...old,status:'offline'})); }
    finally {if(id===searchId.current)setMoreBusy(false);}
  }
  async function scan(source = 'camera') {
    setScanning(true);
    try {
      const result = await scanEdition(t('shelf.scan'), t('shelf.torch'), language, source);
      if (result.isbn) check(result.isbn, true);
    } catch (error) { setError(error.message === 'invalidIsbn' ? 'invalid' : 'camera'); }
    finally { setScanning(false); }
  }
  const handledScan = useRef(0);
  useEffect(() => {
    if (!scanRequest) { handledScan.current = 0; return; }
    if (handledScan.current === scanRequest) return;
    handledScan.current = scanRequest;
    onScanRequestHandled();
    if (canScan) scan(scanRequest === 'gallery' ? 'gallery' : 'camera');
  }, [scanRequest]);
  function add(book = {}) {
    const { title, author, category, language, amount, tags, pageCount, coverData, coverSource, coverName, isbn } = book;
    onAdd({ title, author, category, language, amount, tags, pageCount, coverData, coverSource, coverName, isbn: isbn13(isbn) }, book.dataSource ? book : null);
  }
  const local=[...exact,...related];
  const visible=online.books.filter(book=>Object.entries(filters).every(([key,value])=>!value||fieldValue(book,key)===value));
  const pill='shrink-0 rounded-full bg-teal-100 px-3 py-2 text-xs font-bold text-teal-900';
  return <section className="space-y-4 text-forest">
    <h1 className="text-xl font-black">{l('Scan Books','पुस्तके स्कॅन करा','किताबें स्कैन करें')}</h1>
    {details&&<EditionDetails edition={details} onClose={()=>setDetails(null)} onAdd={book=>{setDetails(null);add(book);}}/>}
    <form className="space-y-3" onSubmit={e=>{e.preventDefault();check(input);}}>
      {canScan&&<button type="button" disabled={scanning} onClick={()=>scan()} className="edition-scan"><i className="fa-solid fa-barcode mr-2"/>{l('Scan ISBN','ISBN स्कॅन करा','ISBN स्कैन करें')}</button>}
      <div className="grid gap-2"><input aria-label={l('ISBN, title or author','ISBN, शीर्षक किंवा लेखक','ISBN, शीर्षक या लेखक')} placeholder={l('ISBN, title or author','ISBN, शीर्षक किंवा लेखक','ISBN, शीर्षक या लेखक')} className="min-w-0 flex-1 rounded-xl border bg-white p-3" value={input} onChange={e=>{searchId.current++;setInput(e.target.value);setQuery('');setError('');setOnline({status:'',books:[]});setHasMore(false);setMoreBusy(false);setFilters({});}}/>
      <button disabled={!input.trim()} className={button+' justify-self-start bg-forest text-white'}><i className="fa-solid fa-magnifying-glass mr-2"/>{t('shelf.search')}</button></div>
    </form>
    {error&&<p role="alert" className="rounded-xl bg-rose-50 p-3">{t('shelf.'+error)}</p>}
    {query&&<section className="space-y-2"><h2 className="font-black">{l('In your library','तुमच्या ग्रंथालयात','आपकी लाइब्रेरी में')} ({local.length})</h2>
      {!local.length&&<p className="text-sm text-slate-500">{t('shelf.noCopies')}</p>}
      {local.map(book=><article key={book.id} className="flex items-center gap-2 rounded-xl bg-white p-3"><button type="button" className="min-w-0 flex-1 text-left" onClick={()=>onOpen(book,query)}><b>{book.title}</b><p className="text-sm">{book.author}</p><p className="text-xs text-slate-500">{[displayValue(book.location),displayValue(book.currentStatus),book.person].filter(Boolean).join(' · ')}</p></button><button type="button" className={pill} onClick={()=>add(book)}>{t('shelf.copy')}</button></article>)}
    </section>}
    {online.status&&<p role="status" className="rounded-xl bg-teal-50 p-3 text-sm font-bold">{online.status==='loading'?<><i className="fa-solid fa-spinner fa-spin mr-2"/>{l('Searching for book data...','पुस्तकाची माहिती शोधत आहे...','पुस्तक की जानकारी खोज रहे हैं...')}</>:t('meta.'+online.status)}</p>}
    {online.books.length>0&&<section className="space-y-3"><h2 className="font-black">{l('Found online','ऑनलाइन सापडले','ऑनलाइन मिले')} ({visible.length})</h2>
      <div className="flex gap-2 overflow-x-auto pb-1">{fields.map(([key,label])=>{const values=[...new Set(online.books.map(b=>fieldValue(b,key)).filter(Boolean))].sort();return values.length>0&&<select key={key} aria-label={label} value={filters[key]||''} onChange={e=>setFilters(old=>({...old,[key]:e.target.value}))} className="max-w-[46%] shrink-0 rounded-full border border-teal-200 bg-white px-2 py-1 text-xs font-bold"><option value="">{label}</option>{values.map(v=><option key={v} value={v}>{key==='language'?displayValue(v):v}</option>)}</select>})}
      {Object.values(filters).some(Boolean)&&<button type="button" className={pill} onClick={()=>setFilters({})}>{l('Reset','रीसेट','रीसेट')}</button>}</div>
      {visible.map(book=><article key={book.lookupId||book.isbn} className="flex items-start gap-3 rounded-xl bg-white p-3">
        <div className="grid h-28 w-20 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700">{book.coverData?<img src={book.coverData} alt="" className="h-full w-full rounded-lg object-contain object-top"/>:<i className="fa-solid fa-book text-xl"/>}</div>
        <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><h3 className="min-w-0 break-words font-bold">{book.title}</h3><button type="button" onClick={()=>setDetails(book)} className="shrink-0 text-xs font-bold text-teal-700">{l('More details','अधिक तपशील','अधिक विवरण')} ›</button></div><p className="text-sm">{book.author}</p><p className="text-xs text-slate-500">{[displayValue(book.language),book.pageCount,book.publisher,book.publishedDate].filter(Boolean).join(' · ')}</p><div className="mt-2 flex justify-end"><button type="button" className={pill} onClick={()=>add(book)}>{l('+ Add to My Library','+ ग्रंथालयात जोडा','+ लाइब्रेरी में जोड़ें')}</button></div></div>
      </article>)}
      {hasMore&&<button type="button" disabled={moreBusy} onClick={loadMore} className={button+' w-full bg-teal-100'}>{moreBusy?l('Loading...','लोड होत आहे...','लोड हो रहा है...'):l('Load More','आणखी पहा','और देखें')}</button>}
    </section>}
  </section>;
}
