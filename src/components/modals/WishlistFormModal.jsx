import { EntryCover, EntryLookup } from './EntryBookFields';
import EditionResults from '../EditionResults';
import EditionTags from '../EditionTags';
import { Capacitor, registerPlugin } from '@capacitor/core';
import CoverPreview from '../CoverPreview';
import { compactCover } from '../../coverImage';
import EditionDetails from './EditionDetails';
import { displayValue } from '../../i18n';
import { editionLanguages, mergeEditionTags } from '../../editionFields';
import { canScan, scanEdition } from '../../native/shelfScanner';
import { categoryLabel, canonicalCategory, categoriesForDisplay } from '../../genres';
import React, { useState, useEffect, useRef } from 'react';
import { lookupEdition, searchBookMetadataPage } from '../../bookMetadata';
import { isbn13 } from '../../isbn';
import { useTranslation } from '../../i18n/useTranslation';
import { libraryApi } from '../../native/libraryApi';

const looksLikeIsbn = value => /^[0-9Xx\s-]{10,}$/.test(value.trim());
export default function WishlistFormModal({ authors = [], isNew, initial, config, onClose, onSuccess }) {
  const { t, language: uiLanguage } = useTranslation();
  const [showEditionDetails, setShowEditionDetails] = useState(false);
  const [title, setTitle] = useState(initial.title || '');
  const [author, setAuthor] = useState(initial.author || '');
  const [category, setCategory] = useState(initial.category || '');
  const [language, setLanguage] = useState(initial.language || '');
  const l = (en, mr, hi) => uiLanguage === 'mr' ? mr : uiLanguage === 'hi' ? hi : en;
  const [query, setQuery] = useState(initial.isbn || '');
  const [results, setResults] = useState([]);
  const [resultsOpen, setResultsOpen] = useState(false);
  const cameraInput = useRef(null);
  const [isbn, setIsbn] = useState(initial.isbn || '');
  const [lookupStatus, setLookupStatus] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [edition, setEdition] = useState(initial);
  const [coverBusy,setCoverBusy]=useState(false);
  const [preview,setPreview]=useState(false);
  const [changeCover,setChangeCover]=useState(false);
  const fetchedCover=['isbn','online'].includes(edition.coverSource);
  const nativePhoto=async()=>{setCoverBusy(true);try{const result=await registerPlugin('ShelfScanner').takeCoverPhoto();if(result.data){setEdition(old=>({...old,coverData:result.data,coverSource:'manual',coverName:'Camera.jpg'}));setChangeCover(false);}}catch{setLookupStatus('coverError');}finally{setCoverBusy(false);}};
  const coverInput=async e=>{const file=e.target.files?.[0];if(!file)return;setCoverBusy(true);try{const data=await compactCover(file);setEdition(old=>({...old,coverData:data,coverSource:'manual',coverName:file.name}));setChangeCover(false);}catch{setLookupStatus('coverError');}finally{setCoverBusy(false);e.target.value='';}};
  const lookupId = useRef(0);
  useEffect(() => () => { lookupId.current++; }, []);

  const [scanning, setScanning] = useState(false);
  const edited = useRef(new Set(initial.metadataLockedFields || []));
  const edit = (field, setter) => event => {
    edited.current.add(field);
    setter(event.target.value);
  };

  async function scan() {
    setScanning(true);
    try {
      const { isbn: value } = await scanEdition(t('shelf.scan'), t('shelf.torch'));
      if (!value) return;
      const code = isbn13(value);
      if (!code) { setLookupStatus('invalid'); return; }
      setQuery(code);
      setIsbn(code);
      if (code !== isbn13(isbn)) setEdition(old=>({tags:old.tags,...(old.coverSource==='manual'?{coverData:old.coverData,coverSource:'manual',coverName:old.coverName}:{})}));
      await findEdition(code);
    } catch {
      setLookupStatus('camera');
    } finally {
      setScanning(false);
    }
  }

  async function findEdition(code) {
    const id = ++lookupId.current;
    setLookupStatus('loading');
    try {
      const result = await lookupEdition(code);
      if (id !== lookupId.current) return;
      setLookupStatus(result ? 'found' : 'missing');
      if (!result) return;
      fillEdition(result);
    } catch {
      if (id === lookupId.current) setLookupStatus('offline');
    }
  }

  function fillEdition(result) {
    setEdition(value => ({ ...value, ...result, ...(value.coverSource==='manual'?{coverData:value.coverData,coverSource:'manual'}:{}), tags: edited.current.has('tags') ? value.tags : mergeEditionTags(value.tags, result.tags) }));
    if (!edited.current.has('title')) setTitle(value => value.trim() || result.title);
    if (!edited.current.has('author')) setAuthor(value => value.trim() || result.author);
    if (result.category && !edited.current.has('category')) setCategory(value => value || canonicalCategory(result.category));
    if (editionLanguages.includes(result.language) && !edited.current.has('language')) setLanguage(value => value || result.language);
    if (result.amount != null && !edited.current.has('amount')) setAmount(value => value === '' ? result.amount : value);
  }

  async function search() {
    const term = query.trim();
    const code = isbn13(term);
    if (code) {
      setIsbn(code);
      setQuery(code);
      return findEdition(code);
    }
    if (looksLikeIsbn(term)) {
      setLookupStatus('invalid');
      return;
    }
    const id = ++lookupId.current;
    setLookupStatus('loading');
    try {
      const { books } = await searchBookMetadataPage(term);
      if (id !== lookupId.current) return;
      setResults(books);
      setLookupStatus(books.length ? 'matches' : 'missing');
    } catch {
      if (id === lookupId.current) setLookupStatus('offline');
    }
  }

  function selectEdition(result) {
    const code = isbn13(result.isbn);
    setIsbn(code);
    setQuery(code);
    fillEdition(result);
    setLookupStatus('found');
    setResultsOpen(false);
  }

  const rawInitStatus = String(initial.status || '').toLowerCase().trim();
  const isAlreadyInPossession = rawInitStatus.includes('in possession') && !rawInitStatus.includes('not in possession');
  const [status, setStatus] = useState(isAlreadyInPossession ? 'in possession' : 'not in possession');

  const [amount, setAmount] = useState(initial.amount ?? '');
  const [initialStatus, setInitialStatus] = useState(initial.initialStatus || 'Purchased');
  const [currentStatus, setCurrentStatus] = useState(initial.currentStatus || 'COLLECTED');
  const [notes, setNotes] = useState(initial.notes || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => { if (e.key === 'Escape' && !showEditionDetails && !preview && !resultsOpen) onClose(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, showEditionDetails, preview, resultsOpen]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return alert(t('legacy.Book title is required'));
    if (isbn.trim() && !isbn13(isbn)) return alert(t('shelf.invalid'));
    setIsSubmitting(true);
    const payload = {
      id: isNew ? '' : initial.id,
      isbn: isbn13(isbn),
      coverData: edition.coverData,
      coverSource: edition.coverSource,
      coverName: edition.coverName,
      pageCount: edition.pageCount,
      metadataLockedFields: [...edited.current],
      tags: mergeEditionTags(edition.tags, tagDraft.split(',')),
      title: title.trim(),
      author: author.trim(),
      category,
      language,
      amount: amount === '' ? null : Number(amount),
      status: status,
      initialStatus: initialStatus,
      currentStatus: currentStatus,
      readingStatus: 'WISHLISTED',
      notes: notes.trim()
    };
    libraryApi.saveWishlistBook(payload)
      .then(onSuccess)
      .catch((error) => {
        setIsSubmitting(false);
        alert(t('legacy.Error saving wishlist item:') + ' ' + error.message);
      });
  };

  return (
    <div className="safe-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="wishlist-form-title" className="flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-2xl bg-[#F4F7F6] shadow-2xl">
        <header className="entry-dialog-header flex shrink-0 items-center gap-2 px-3 py-2 text-white">
          <h2 id="wishlist-form-title" className="min-w-0 flex-1 text-lg font-black leading-tight">
            {isNew ? t('legacy.Add Book to Wishlist') : t('legacy.Edit Wishlist Item')}
          </h2>
          <button type="button" onClick={onClose} className="modal-close shrink-0" aria-label={t('legacy.Close')}><i className="fa-solid fa-xmark" /></button>
        </header>
        {resultsOpen && <EditionResults books={results} onSelect={selectEdition} onClose={() => setResultsOpen(false)}
          selectLabel={l('Use this edition', 'ही आवृत्ती निवडा', 'यह संस्करण चुनें')} />}
        {showEditionDetails && edition && <EditionDetails edition={edition} onClose={()=>setShowEditionDetails(false)}/>}
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
          <div className="min-h-0 space-y-2.5 overflow-y-auto px-3 pt-2 pb-6">
            <section className="edition-card">
              <EntryLookup value={query} onSearch={search} onScan={canScan ? scan : undefined}
                busy={lookupStatus === 'loading'} scanning={scanning} onChange={event => {
                  const value = event.target.value;
                  lookupId.current++;
                  setQuery(value);
                  setIsbn(looksLikeIsbn(value) ? value : '');
                  setEdition(old => ({tags:old.tags, ...(old.coverSource === 'manual' ? {coverData:old.coverData,coverSource:old.coverSource,coverName:old.coverName} : {})}));
                  setLookupStatus('');
                }} />
              {lookupStatus && <p role="status" className={['found','loading'].includes(lookupStatus) ? 'edition-found flex items-center gap-2' : 'text-sm text-slate-700'}>
                {lookupStatus === 'found' && <i aria-hidden="true" className="fa-regular fa-circle-check" />}
                {lookupStatus === 'loading' && <i aria-hidden="true" className="fa-solid fa-spinner fa-spin" />}
                {lookupStatus === 'matches' ? l(results.length+' matching books found', results.length+' जुळणारी पुस्तके', results.length+' मिलती-जुलती किताबें')
                  : lookupStatus === 'loading' ? t('meta.loadingBook') : t((['camera','invalid'].includes(lookupStatus) ? 'shelf.' : 'meta.') + lookupStatus)}
                {lookupStatus === 'matches' && <button type="button" className="ml-2 rounded-lg bg-teal-100 px-2 py-1 font-bold" onClick={() => setResultsOpen(true)}>{l('View results','निकाल पहा','परिणाम देखें')}</button>}
                {lookupStatus === 'found' && <button type="button" className="ml-auto shrink-0 rounded-lg border border-teal-300 px-2 py-1 text-xs font-bold" onClick={() => setShowEditionDetails(true)}>{l('See details','तपशील पहा','विवरण देखें')}</button>}
              </p>}
            </section>
            <section className="edition-card wishlist-edition">
            <div className="flex items-start gap-3">
              <EntryCover image={edition.coverData} onPreview={() => setPreview(true)}
                onCamera={Capacitor.isNativePlatform() ? nativePhoto : () => cameraInput.current?.click()}
                onGallery={coverInput} busy={coverBusy} showControls={!fetchedCover && (!edition.coverData || changeCover)}
                canReplace={!fetchedCover && edition.coverData && !changeCover} onReplace={() => setChangeCover(true)} />
              <div className="min-w-0 flex-1 space-y-2">
            <div>
              <label htmlFor="wish-title">{t('legacy.Book Title')} *</label>
              <input type="text" required id="wish-title" value={title} onChange={edit('title', setTitle)} placeholder={t('legacy.Book title example')} />
            </div>
            <div>
              <label htmlFor="wish-author">{t('legacy.Author')}</label>
              <datalist id="wishlist-authors">{authors.map(name => <option key={name} value={name} />)}</datalist><input list="wishlist-authors" type="text" id="wish-author" value={author} onChange={edit('author', setAuthor)} placeholder={t('legacy.Author name')} />
            </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="wish-category">{t('legacy.Category')}</label>
                <select id="wish-category" value={canonicalCategory(category)} onChange={edit('category', setCategory)}>
                  <option value="">—</option>
                  {category && !categoriesForDisplay(config.categories || [], uiLanguage).includes(canonicalCategory(category)) && <option value={category}>{categoryLabel(category, uiLanguage)}</option>}
                  {categoriesForDisplay(config.categories || [], uiLanguage).map(c => <option key={c} value={c}>{categoryLabel(c, uiLanguage)}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="wish-language">{t('legacy.Language')}</label>
                <select id="wish-language" value={language} onChange={edit('language', setLanguage)}>
                  <option value="">—</option>
                  {language && !editionLanguages.includes(language) && <option value={language}>{displayValue(language)}</option>}
                  {editionLanguages.map(value => <option key={value} value={value}>{displayValue(value)}</option>)}
                </select>
              </div>
            </div>
            <EditionTags tags={edition.tags || []} setTags={update=>{edited.current.add('tags'); setEdition(old=>({...old,tags:update(old.tags || [])}));}} tagDraft={tagDraft} setTagDraft={setTagDraft}/>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="wish-amount">{t('legacy.Amount (₹)')}</label>
                <input type="number" min="0" step="0.01" id="wish-amount" value={amount} onChange={edit('amount', setAmount)} />
              </div>
              <div>
                <label htmlFor="wish-acquisition">{t('values.Acquisition status')}</label>
                <select id="wish-acquisition" value={status} onChange={e => setStatus(e.target.value)}>
                  <option value="not in possession">{t('legacy.Not In Possession')}</option>
                  <option value="in possession">{t('legacy.In Possession (Add)')}</option>
                </select>
              </div>
            </div>

            {status === 'in possession' && (
              <div className="p-2.5 bg-emerald-50 rounded border border-emerald-300 animate-fade-in">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="wish-initial-status">{t('legacy.Initial Status')}</label>
                    <select id="wish-initial-status"
                      value={initialStatus}
                      onChange={e => setInitialStatus(e.target.value)}
                    >
                      {((config && config.initialStatuses) || ['Purchased', 'RECEIVED GIFT', 'Borrowed from library', 'Borrowed from friend']).map(s => (
                        <option key={s} value={s}>{displayValue(s)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="wish-current-status">{t('legacy.Current Status')}</label>
                    <select id="wish-current-status"
                      value={currentStatus}
                      onChange={e => setCurrentStatus(e.target.value)}
                    >
                      <option value="COLLECTED">{t('legacy.COLLECTED')}</option>
                      <option value="LENT">{t('legacy.LENT')}</option>
                      <option value="LOST">{t('legacy.LOST')}</option>
                      <option value="DAMAGED">{t('legacy.DAMAGED')}</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="wish-notes">{t('legacy.Notes / Bookstore Target')}</label>
              <input type="text" placeholder={t('legacy.e.g. Check Pune Book Fair')} id="wish-notes" value={notes} onChange={e => setNotes(e.target.value)} />
            </div>

            </section>
          </div>
          <footer className="edition-footer wishlist-footer">
            <button type="button" onClick={onClose} className="edition-cancel"><i className="fa-solid fa-xmark" />{t('meta.cancel')}</button>
            <button type="submit" disabled={isSubmitting || scanning || lookupStatus === 'loading'} className="edition-submit w-28 gap-2">
              <i className="fa-solid fa-check" />{isSubmitting ? t('legacy.Saving...') : t('meta.save')}
            </button>
          </footer>
          <input ref={cameraInput} type="file" className="sr-only" aria-hidden="true" tabIndex={-1}
            accept="image/*" capture="environment" onChange={coverInput} />
        </form>
        {preview && <CoverPreview src={edition.coverData} title={title} onClose={() => setPreview(false)} />}
      </div>
    </div>
  );
}
