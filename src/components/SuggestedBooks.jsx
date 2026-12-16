import { createPortal } from 'react-dom';
import React, { useEffect, useRef, useState } from 'react';
import { buildTasteProfile, recommendationKey, rankSuggestions, sameEdition, suggestionId } from '../recommendations';
import { searchBookMetadataPage } from '../bookMetadata';
import { categoryLabel } from '../genres';
import { displayValue } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import { mutateLocal } from '../native/localDb';
import { prepareSuggestionNotification } from '../native/suggestions';
import EditionDetails from './modals/EditionDetails';

const CACHE = 'bwise-suggested-books-v2';
const WEEK = 7 * 86400000;
function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE)) || {}; } catch { return {}; }
}

export default function SuggestedBooks({ host, onFeed, data, onUpdated, onLibrary, onWishlist }) {
  const { language, t } = useTranslation();
  const l = (en,mr,hi) => language === 'mr' ? mr : language === 'hi' ? hi : en;
  const likes=data.config?.suggestionLikes || [];
  const profile = buildTasteProfile(data.books, data.readingCompletions || [], data.wishlist, language,data.config?.user_preferences,likes);
  const signature = recommendationKey(data, language);
  const [batch,setBatch] = useState([]);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [preview,setPreview] = useState(null);
  const added = useRef(new Set());
  const saving = useRef(false);
  const latest = useRef(data);
  latest.current = data;

  useEffect(() => {
    let active = true;
    const cache = readCache();
    const cached = Array.isArray(cache.books) ? cache.books : [];
    const current = latest.current;
    const exclude = [...current.books,...current.wishlist,...(current.config?.suggestionLikes||[])];
    const dismissed = current.config?.dismissedSuggestionIds || [];
    const available = cached.filter(b => !dismissed.includes(suggestionId(b)) && !exclude.some(x => sameEdition(x,b)));
    setBatch(previous => [...available, ...previous.filter(b=>added.current.has(suggestionId(b)) && !available.some(x=>sameEdition(x,b)))]);
    if (cache.preferenceSignature === signature && Date.now()-cache.lastSuggestedAt < WEEK) {
      setBusy(false); setMessage(''); return;
    }
    async function load() {
      setBusy(true); setMessage('');
      try {
        const { profile } = JSON.parse(signature);
        const query = profile.primaryGenre || profile.topAuthor || 'fiction';
        const queries = [...new Set([query, profile.secondaryGenre].filter(Boolean))];
        const pool = [];
        let picks = [];
        for (const term of queries) {
          const { books, hasMore } = await searchBookMetadataPage(term, 0, profile.preferredLanguage);
          if (!active) return;
          pool.push(...books);
          picks = rankSuggestions(pool, profile, exclude, dismissed);
          if (picks.length < 5 && hasMore) {
            const next = await searchBookMetadataPage(term, 8, profile.preferredLanguage);
            if (!active) return;
            pool.push(...next.books);
            picks = rankSuggestions(pool, profile, exclude, dismissed);
          }
        }
        if (!picks.length && available.length) return;
        const next = {books:picks,lastSuggestedAt:Date.now(),preferenceSignature:signature};
        try { localStorage.setItem(CACHE,JSON.stringify(next)); } catch { /* The current batch still works. */ }
        setBatch(previous => [...previous.filter(b=>added.current.has(suggestionId(b))),...picks].slice(0,5));
      } catch { if (active) setMessage('offline'); }
      finally { if (active) setBusy(false); }
    }
    load();
    return () => { active = false; };
  },[signature]);

  async function add(book) {
    if (saving.current || latest.current.wishlist.some(b=>sameEdition(b,book))) return;
    saving.current = true;
    try {
      added.current.add(suggestionId(book));
      await onWishlist(book);
      setPreview(null);
    } catch { added.current.delete(suggestionId(book));setMessage('saveError'); }
    finally { saving.current = false; }
  }
  const visible = batch.filter(b => !likes.some(x=>sameEdition(x,b)) &&
    !data.config?.dismissedSuggestionIds?.includes(suggestionId(b)) &&
    !data.books.some(x=>sameEdition(x,b)) &&
    (added.current.has(suggestionId(b)) || !data.wishlist.some(x=>sameEdition(x,b))));
  useEffect(()=>{
    const candidates=visible.filter(book=>!likes.some(liked=>sameEdition(book,liked))&&!data.wishlist.some(item=>sameEdition(book,item)));
    onFeed(candidates);
    prepareSuggestionNotification(candidates,language).catch(()=>{});
  },[batch,signature,language]);
  async function like(book) {
    try { onUpdated(await mutateLocal('toggleSuggestionLike',[book])); }
    catch {setMessage('saveError');}
  }
  const label = l('Suggested for you','तुमच्यासाठी सुचवलेली पुस्तके','आपके लिए सुझाव');
  const wishlistText = l('+ Wishlist','+ इच्छासूची','+ इच्छासूची');
  const addedText = l('✓ Added','✓ जोडले','✓ जोड़ा');
  const context = [categoryLabel(profile.primaryGenre,language),displayValue(profile.preferredLanguage)].filter(Boolean).join(' · ');
  return host ? createPortal(<section className="suggested" aria-label={label}>
    <header><i className="fa-solid fa-book-open-reader" /><h2>{label}</h2><small>{context || l('Popular picks','लोकप्रिय पुस्तके','लोकप्रिय किताबें')}</small></header>
    <div className="suggested-track">{visible.map(b=>{
      const id = suggestionId(b), isAdded = added.current.has(id) && data.wishlist.some(x=>sameEdition(x,b));
      return <article key={id}><button className="suggestion-preview" type="button" onClick={()=>setPreview(b)}>
        <img className={b.coverData?'':'placeholder'} src={b.coverData || '/launch-mark.png'} alt="" />
        <span><strong>{b.title}</strong><em>{b.author}</em><small>{[categoryLabel(b.category,language),displayValue(b.language)].filter(Boolean).join(' · ')}</small></span>
      </button><div className="suggestion-actions"><button type="button" aria-pressed={likes.some(book=>sameEdition(b,book))} onClick={()=>like(b)}>{likes.some(book=>sameEdition(b,book))?'♥':'♡'} {l('Like','आवड','पसंद')}</button><button disabled={isAdded} type="button" onClick={()=>add(b)}>{isAdded?addedText:l('+ Add','+ जोडा','+ जोड़ें')}</button></div></article>;
    })}</div>
    <p role="status" className="text-xs text-slate-600">{message==='offline'?t('meta.offline'):message==='saveError'?t('legacy.Error saving wishlist item:'):!visible.length?(busy?l('Finding books…','पुस्तके शोधत आहे…','किताबें खोज रहे हैं…'):l('No suggestions yet.','अद्याप सूचना नाहीत.','अभी कोई सुझाव नहीं।')):''}</p>
    {preview && <EditionDetails edition={preview} onClose={()=>setPreview(null)} onAdd={b=>{setPreview(null);onLibrary(b);}}
      extraAction={<button className="edition-submit mt-3 w-full" disabled={data.wishlist.some(b=>sameEdition(b,preview))} onClick={()=>add(preview)}>{data.wishlist.some(b=>sameEdition(b,preview))?addedText:wishlistText}</button>} />}
  </section>,host) : null;
}
