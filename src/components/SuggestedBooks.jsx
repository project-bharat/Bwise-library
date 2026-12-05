import React, { useEffect, useRef, useState } from 'react';
import { buildTasteProfile, rankSuggestions, sameEdition, suggestionId } from '../recommendations';
import { searchBookMetadataPage } from '../bookMetadata';
import { categoryLabel } from '../genres';
import { displayValue } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import { libraryApi } from '../native/libraryApi';
import EditionDetails from './modals/EditionDetails';

const CACHE = 'bwise-suggested-books-v1';
const WEEK = 7 * 86400000;
function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE)) || {}; } catch { return {}; }
}

export default function SuggestedBooks({ data, onUpdated, onLibrary }) {
  const { language, t } = useTranslation();
  const l = (en,mr,hi) => language === 'mr' ? mr : language === 'hi' ? hi : en;
  const profile = buildTasteProfile(data.books, data.readingCompletions || [], data.wishlist, language);
  const signature = JSON.stringify(profile);
  const [batch,setBatch] = useState([]);
  const [refresh,setRefresh] = useState(0);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [preview,setPreview] = useState(null);
  const added = useRef(new Set());
  const saving = useRef(false);
  const latest = useRef(data);
  latest.current = data;
  const previousRefresh = useRef(0);

  useEffect(() => {
    let active = true;
    const cache = readCache();
    const manual = previousRefresh.current !== refresh;
    previousRefresh.current = refresh;
    const cached = Array.isArray(cache.books) ? cache.books : [];
    const current = latest.current;
    const exclude = [...current.books,...current.wishlist];
    const dismissed = current.config?.dismissedSuggestionIds || [];
    const available = cached.filter(b => !dismissed.includes(suggestionId(b)) && !exclude.some(x => sameEdition(x,b)));
    setBatch(previous => [...available, ...previous.filter(b=>added.current.has(suggestionId(b)) && !available.some(x=>sameEdition(x,b)))]);
    if (!manual && cache.preferenceSignature === signature && Date.now()-cache.lastSuggestedAt < WEEK) {
      setBusy(false); setMessage(''); return;
    }
    async function load() {
      setBusy(true); setMessage('');
      try {
        const profile = JSON.parse(signature);
        const base = manual && cache.preferenceSignature === signature ? (cache.nextOffset || 0) : 0;
        const query = profile.primaryGenre || profile.topAuthor || 'fiction';
        let offset = base, pool = [], picks = [];
        for (let page = 0; page < 3 && picks.length < 5; page++) {
          const result = await searchBookMetadataPage(query,offset,profile.preferredLanguage);
          if (!active) return;
          pool.push(...result.books);
          picks = rankSuggestions(pool,profile,[...exclude,...(manual ? cached : [])],dismissed);
          offset = result.hasMore ? offset+8 : 0;
          if (!offset) break;
        }
        if (!picks.length && available.length) { setMessage('noMore'); return; }
        const next = {books:picks,lastSuggestedAt:Date.now(),preferenceSignature:signature,nextOffset:offset};
        try { localStorage.setItem(CACHE,JSON.stringify(next)); } catch { /* The current batch still works. */ }
        setBatch(previous => manual ? picks : [...previous.filter(b=>added.current.has(suggestionId(b))),...picks].slice(0,5));
      } catch { if (active) setMessage('offline'); }
      finally { if (active) setBusy(false); }
    }
    load();
    return () => { active = false; };
  },[signature,refresh]);

  async function add(book) {
    if (saving.current || latest.current.wishlist.some(b=>sameEdition(b,book))) return;
    saving.current = true;
    try {
      const payload = await libraryApi.saveWishlistBook({...book,status:'not in possession',readingStatus:'WISHLISTED'});
      added.current.add(suggestionId(book));
      onUpdated(payload);
    } catch { setMessage('saveError'); }
    finally { saving.current = false; }
  }
  const visible = batch.filter(b => !data.books.some(x=>sameEdition(x,b)) &&
    (added.current.has(suggestionId(b)) || !data.wishlist.some(x=>sameEdition(x,b))));
  const label = l('Suggested for you','तुमच्यासाठी सुचवलेली पुस्तके','आपके लिए सुझाव');
  const wishlistText = l('+ Wishlist','+ इच्छासूची','+ इच्छासूची');
  const addedText = l('✓ Added','✓ जोडले','✓ जोड़ा');
  const context = [categoryLabel(profile.primaryGenre,language),displayValue(profile.preferredLanguage)].filter(Boolean).join(' · ');
  return <section className="suggested" aria-label={label}>
    <header><i className="fa-solid fa-book-open-reader" /><h2>{label}</h2><small>{profile.popular ? l('Popular picks','लोकप्रिय पुस्तके','लोकप्रिय किताबें') : l('Based on ','आधार · ','आधार · ')+context}</small>
      <button type="button" aria-label={l('Refresh suggestions','नवीन सूचना','नए सुझाव')} disabled={busy} onClick={()=>setRefresh(v=>v+1)}><i className={'fa-solid fa-rotate '+(busy?'fa-spin':'')} /></button></header>
    <div className="suggested-track">{visible.map(b=>{
      const id = suggestionId(b), isAdded = added.current.has(id) && data.wishlist.some(x=>sameEdition(x,b));
      return <article key={id}><button className="suggestion-preview" type="button" onClick={()=>setPreview(b)}>
        <img className={b.coverData?'':'placeholder'} src={b.coverData || '/launch-mark.png'} alt="" />
        <span><strong>{b.title}</strong><em>{b.author}</em><small>{[categoryLabel(b.category,language),displayValue(b.language)].filter(Boolean).join(' · ')}</small></span>
      </button><button className="suggestion-add" disabled={isAdded} type="button" onClick={()=>add(b)}>{isAdded?addedText:wishlistText}</button></article>;
    })}</div>
    <p role="status" className="text-xs text-slate-600">{message==='offline'?t('meta.offline'):message==='saveError'?t('legacy.Error saving wishlist item:'):message==='noMore'?l('No new suggestions.','नवीन सूचना नाहीत.','कोई नया सुझाव नहीं।'):!visible.length?(busy?l('Finding books…','पुस्तके शोधत आहे…','किताबें खोज रहे हैं…'):l('No suggestions yet.','अद्याप सूचना नाहीत.','अभी कोई सुझाव नहीं।')):''}</p>
    {preview && <EditionDetails edition={preview} onClose={()=>setPreview(null)} onAdd={b=>{setPreview(null);onLibrary(b);}}
      extraAction={<button className="edition-submit mt-3 w-full" disabled={data.wishlist.some(b=>sameEdition(b,preview))} onClick={()=>add(preview)}>{data.wishlist.some(b=>sameEdition(b,preview))?addedText:wishlistText}</button>} />}
  </section>;
}
