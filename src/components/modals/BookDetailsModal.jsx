import { Capacitor, registerPlugin } from '@capacitor/core';
import EditionDetails from './EditionDetails';
import { displayValue } from '../../i18n';
import CoverPreview from '../CoverPreview';
import { compactCover } from '../../coverImage';
import { canScan, scanEdition } from '../../native/shelfScanner';
import { categoryLabel, canonicalCategory, categoriesForDisplay } from '../../genres';
import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { libraryApi } from '../../native/libraryApi';
import { getLocalDateKey, formatDisplayDate } from '../../utils';

import { editionLanguages, mergeEditionTags } from '../../editionFields';
import { lookupEdition } from '../../bookMetadata';
import { isbn13 } from '../../isbn';

// DIALOG 1: EDIT BOOK DETAILS (With Location Dropdown, Default Current_Status='My Collection')
export default function BookDetailsModal({ authors = [], people = [], isNew, initial, config, skipInitialLookup, onAddReader, onClose, onSuccess }) {
  const { t, language: uiLanguage } = useTranslation();
  const [isbn, setIsbn] = useState(initial.isbn || '');
  const [rating, setRating] = useState(initial.rating || '');
  const [tags, setTags] = useState(initial.tags || []);
  const [tagDraft, setTagDraft] = useState('');
  const edited = useRef(new Set());
  const edit = (field, setter) => event => {
    edited.current.add(field);
    setter(event.target.value);
  };
  const addTags = text => {
    setTags(value => mergeEditionTags(value, text.split(',')));
    setTagDraft('');
  };
  const [feedback, setFeedback] = useState('');
  const lookupId = useRef(0);
  useEffect(() => () => { lookupId.current++; }, []);
  const [cover, setCover] = useState({ data: initial.coverData || '', source: initial.coverSource || '', name: initial.coverName || '' });
  const [preview, setPreview] = useState(false);
  const fetchedCover = ['isbn', 'online'].includes(cover.source);
  const [pageCount, setPageCount] = useState(initial.pageCount ?? '');
  const [coverBusy, setCoverBusy] = useState(false);
  const [changeCover,setChangeCover]=useState(false);
  const lockedIsbn = Boolean(isNew && skipInitialLookup && isbn13(initial.isbn));
  const [cameraOpen, setCameraOpen] = useState(false);
  const cameraVideo = useRef(null);
  const cameraStream = useRef(null);
  const cameraFallback = useRef(null);
  function stopCoverCamera() {
    cameraStream.current?.getTracks().forEach(track => track.stop());
    cameraStream.current = null;
    if (cameraVideo.current) cameraVideo.current.srcObject = null;
    setCameraOpen(false);
  }
  useEffect(() => () => { cameraStream.current?.getTracks().forEach(track => track.stop()); }, []);
  useEffect(() => {
    if (cameraOpen && cameraVideo.current && cameraStream.current) {
      cameraVideo.current.srcObject = cameraStream.current;
      cameraVideo.current.play().catch(() => {});
    }
  }, [cameraOpen]);
  async function openCoverCamera() {
    if (Capacitor.isNativePlatform()) {
      setCoverBusy(true);
      try { const result=await registerPlugin('ShelfScanner').takeCoverPhoto(); if(result.data){setCover({data:result.data,source:'manual',name:'Camera.jpg'});setChangeCover(false);} } catch {setFeedback('coverError');} finally {setCoverBusy(false);} return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraFallback.current?.click();
      return;
    }
    setCoverBusy(true);
    try {
      cameraStream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      setCameraOpen(true);
    } catch {
      cameraFallback.current?.click();
    } finally { setCoverBusy(false); }
  }
  async function captureCoverPhoto() {
    const video = cameraVideo.current;
    if (!video?.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    setCoverBusy(true);
    try {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      if (!blob) throw new Error('captureFailed');
      setCover({ data: await compactCover(blob), source: 'manual', name: 'Camera photo' });
      stopCoverCamera();
    } catch { setFeedback('coverError'); } finally { setCoverBusy(false); }
  }
  const [scanBusy, setScanBusy] = useState(false);
  async function scan() {
    setScanBusy(true);
    try {
      const { isbn: scanned } = await scanEdition(t('shelf.scan'), t('shelf.torch'));
      if (!scanned) return;
      const code = isbn13(scanned);
      if (!code) { setFeedback('invalid'); return; }
      setIsbn(code);
      await lookup(code);
    } catch { setFeedback('camera'); }
    finally { setScanBusy(false); }
  }
  useEffect(() => {
    if (isNew && !skipInitialLookup && isbn13(initial.isbn) && !initial.title) lookup(initial.isbn);
  }, []);
  async function lookup(code) {
    const id = ++lookupId.current;
    setFeedback('loading');
    try {
      const result = await lookupEdition(code);
      if (lookupId.current !== id) return;
      if (result) {
        setRetrievedEdition(result);
        if (editionLanguages.includes(result.language) && !edited.current.has('language')) setLanguage(value => value || result.language);
        if (result.category && !edited.current.has('category')) setCategory(value => value || canonicalCategory(result.category));
        if (result.amount != null && !edited.current.has('amount')) setAmount(value => value === '' ? String(result.amount) : value);
        if (result.pageCount && !edited.current.has('pageCount')) setPageCount(value => value || result.pageCount);
        if (result.tags?.length) setTags(value => mergeEditionTags(value, result.tags));
        if (result.coverData) setCover(value => value.data ? value : { data: result.coverData, source: 'isbn', name: '' });
        if (!edited.current.has('title')) setTitle(value => value.trim() ? value : result.title);
        if (!edited.current.has('author')) setAuthor(value => value.trim() ? value : result.author);
      }
      setFeedback(result ? 'found' : 'missing');
    } catch {
      if (lookupId.current === id) setFeedback('offline');
    }
  }
  const [showEditionDetails, setShowEditionDetails] = useState(false);
  const [retrievedEdition, setRetrievedEdition] = useState(null);
  const [title, setTitle] = useState(initial.title || '');
  const [author, setAuthor] = useState(initial.author || '');
  const [category, setCategory] = useState(initial.category || '');
  const [language, setLanguage] = useState(initial.language || '');
  const [amount, setAmount] = useState(initial.amount ?? '');
  const [initialStatus, setInitialStatus] = useState(initial.initialStatus || 'Purchased');
  const [lender, setLender] = useState(initial.lender || '');
  const borrowedFromFriend = /^borrowed from friend$/i.test(initialStatus);
  const [location, setLocation] = useState(initial.currentStatus === 'RETURNED' ? '' : initial.location || 'At Home');
  const [bookInDate, setBookInDate] = useState(initial.bookInDate || getLocalDateKey());
  const [notes, setNotes] = useState(initial.notes || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => { if (e.key === 'Escape' && !preview && !showEditionDetails) onClose(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, preview, showEditionDetails]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim() && !isbn13(isbn)) return alert(t('legacy.Book title is required'));
    if (isbn.trim() && !isbn13(isbn)) return alert(t('shelf.invalid'));
    setIsSubmitting(true);
    const payload = {
      ...initial,
      coverData: cover.data,
      coverSource: cover.source,
      coverName: cover.name,
      pageCount: pageCount === '' ? null : Number(pageCount),
      isbn: isbn13(isbn),
      rating: rating ? Number(rating) : null,
      tags: mergeEditionTags(tags, tagDraft.split(',')),
      id: isNew ? '' : initial.id,
      bookInDate: bookInDate,
      title: title.trim() || isbn13(isbn),
      metadataStatus: !title.trim() || (initial.metadataStatus === 'pending' && title.trim() === isbn13(isbn))
        ? 'pending' : undefined,
      author: author.trim() || 'Unknown',
      category,
      language,
      amount: amount === '' ? null : Number(amount),
      initialStatus,
      lender: borrowedFromFriend ? lender : '',
      location: location,
      notes: notes.trim(),
      currentStatus: isNew ? 'My Collection' : (initial.currentStatus || 'My Collection'),
      readingStatus: isNew ? 'UNREAD' : (initial.readingStatus || 'UNREAD'),
      person: initial.person || '',
      eventDate: initial.eventDate || bookInDate,
      promiseReturnDate: initial.promiseReturnDate || ''
    };
    libraryApi.saveBook(payload)
      .then(onSuccess)
      .catch((error) => {
        setIsSubmitting(false);
        alert(t('values.Could not save: {{error}}', { error: error.message }));
      });
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="book-entry-title" className="edition-screen fixed inset-0 z-50 flex flex-col bg-[#F4F7F6]">
      <header className="edition-header">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-3 py-2">
          <h2 id="book-entry-title" className="min-w-0 flex-1 text-lg font-black leading-tight">
            {isNew ? t('legacy.New Book Entry') : t('legacy.Edit Book Details')}
          </h2>
          {canScan && !lockedIsbn && <button type="button" disabled={scanBusy} className="edition-scan" onClick={scan}><i className="fa-solid fa-barcode" />{t('shelf.scan')}</button>}
          <button type="button" onClick={onClose} className="h-10 w-9 shrink-0" aria-label={t('legacy.Close')}><i className="fa-solid fa-xmark" /></button>
        </div>
      </header>
      {cameraOpen && <div role="dialog" aria-modal="true" aria-label={t('meta.takePhoto')}
        className="fixed inset-0 z-[100] flex flex-col bg-stone-950 pb-[var(--safe-bottom)] text-white">
        <div className="flex items-center justify-between px-4 py-3">
          <strong>{t('meta.takePhoto')}</strong>
          <button type="button" className="min-h-11 min-w-11" aria-label={t('meta.cancel')} onClick={stopCoverCamera}><i className="fa-solid fa-xmark" /></button>
        </div>
        <video ref={cameraVideo} playsInline autoPlay muted className="min-h-0 w-full flex-1 object-contain" />
        <button type="button" disabled={coverBusy} onClick={captureCoverPhoto}
          className="mx-auto my-5 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-teal-600 text-white">
          <i aria-hidden="true" className="fa-solid fa-camera text-xl" /><span className="sr-only">{t('meta.takePhoto')}</span>
        </button>
      </div>}
      {showEditionDetails && retrievedEdition && <EditionDetails edition={retrievedEdition} onClose={()=>setShowEditionDetails(false)}/>}
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-xl space-y-3 px-3 py-4">
            <section className="edition-card">
              <div className="flex items-end gap-2">
                <label className="edition-field flex-1">ISBN
                  <input readOnly={lockedIsbn} autoCapitalize="off" autoCorrect="off" value={isbn} onChange={e => { lookupId.current++; setFeedback(''); setIsbn(e.target.value); }} />
                </label>
                {!lockedIsbn && <button type="button" disabled={!isbn13(isbn) || feedback === 'loading'} className="edition-submit gap-2 px-3" onClick={() => lookup(isbn)}>
                  <i className="fa-solid fa-magnifying-glass" />{t('meta.lookup')}
                </button>}
              </div>
              {feedback && <p role="status" className={['found','loading'].includes(feedback) ? 'edition-found flex items-center gap-2' : 'text-sm text-slate-700'}>
                {feedback === 'found' && <i className="fa-regular fa-circle-check" />}{feedback === 'loading' && <i aria-hidden="true" className="fa-solid fa-spinner fa-spin" />}
                {feedback === 'loading' ? t('meta.loadingBook') : t((['invalid', 'camera'].includes(feedback) ? 'shelf.' : 'meta.') + feedback)}
              {feedback === 'found' && <button type="button" className="ml-auto shrink-0 rounded-lg border border-teal-300 px-2 py-1 text-xs font-bold" onClick={()=>setShowEditionDetails(true)}>{uiLanguage === 'mr' ? 'तपशील पहा' : uiLanguage === 'hi' ? 'विवरण देखें' : 'See details'}</button>}</p>}
            </section>

            <section className="edition-card">
              <div className="flex items-start gap-3">
              <div className="flex w-24 shrink-0 flex-col items-start gap-2">
                <span className="edition-field">{uiLanguage === 'mr' ? 'मुखपृष्ठ' : uiLanguage === 'hi' ? 'मुखपृष्ठ' : 'Cover'}</span>
                {cover.data ? <button type="button" onClick={() => setPreview(true)} aria-label={t('meta.previewCover')} className="shrink-0">
                  <img alt="" className="h-24 w-16 rounded-lg object-contain" src={cover.data} />
                </button> : <div className="grid h-24 w-16 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700" aria-hidden="true"><i className="fa-solid fa-book" /></div>}
                <div className="min-w-0 space-y-2">
                  {!fetchedCover && cover.data && !changeCover && <button type="button" className="text-xs font-bold text-teal-800" onClick={()=>setChangeCover(true)}>{uiLanguage==='mr'?'मुखपृष्ठ बदला':uiLanguage==='hi'?'कवर बदलें':'Change Cover'}</button>}
                  {!fetchedCover && (!cover.data || changeCover) && <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={coverBusy} onClick={openCoverCamera}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-teal-700 px-2 text-sm font-bold text-teal-800">
                      <i className="fa-solid fa-camera" /><span className="sr-only">{t('meta.takePhoto')}</span>
                    </button>
                    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-teal-700 px-2 text-sm font-bold text-teal-800 focus-within:ring-2 focus-within:ring-teal-500">
                      <i className="fa-regular fa-image" /><span className="sr-only">{t('meta.gallery')}</span>
                      <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={coverBusy} onChange={async e => {
                        const file = e.target.files?.[0]; e.target.value = '';
                        if (!file) return;
                        setCoverBusy(true);
                        try { setCover({ data: await compactCover(file), source: 'manual', name: file.name }); setChangeCover(false); }
                        catch { setFeedback('coverError'); }
                        finally { setCoverBusy(false); }
                      }} />
                    </label>
                    <input ref={cameraFallback} type="file" className="sr-only" tabIndex={-1} aria-hidden="true"
                      accept="image/*" capture="environment" onChange={async e => {
                        const file = e.target.files?.[0]; e.target.value = '';
                        if (!file) return;
                        setCoverBusy(true);
                        try { setCover({ data: await compactCover(file), source: 'manual', name: file.name }); }
                        catch { setFeedback('coverError'); }
                        finally { setCoverBusy(false); }
                      }} />
                  </div>}
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-2">
              <label className="edition-field">{t('legacy.Book Title')} *
                <input type="text" required={!isbn13(isbn)} value={title} onChange={edit('title', setTitle)} />
              </label>
              <label className="edition-field">{t('legacy.Author')}
                <input list="book-entry-authors" value={author} onChange={edit('author', setAuthor)} />
              </label>
              </div></div>
              <datalist id="book-entry-authors">{authors.map(name => <option key={name} value={name} />)}</datalist>
              <div className="grid grid-cols-2 gap-2">
                <label className="edition-field">{t('legacy.Category')}
                  <select value={canonicalCategory(category)} onChange={edit('category', setCategory)}>
                    <option value="">—</option>
                    {category && !categoriesForDisplay(config.categories || [], uiLanguage).includes(canonicalCategory(category)) && <option value={category}>{categoryLabel(category, uiLanguage)}</option>}
                    {categoriesForDisplay(config.categories || [], uiLanguage).map(c => <option key={c} value={c}>{categoryLabel(c, uiLanguage)}</option>)}
                  </select>
                </label>
                <label className="edition-field">{t('legacy.Language')}
                  <select value={language} onChange={edit('language', setLanguage)}>
                    <option value="">—</option>
                    {language && !editionLanguages.includes(language) && <option value={language}>{displayValue(language)}</option>}
                    {editionLanguages.map(value => <option key={value} value={value}>{displayValue(value)}</option>)}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="edition-field">{t('meta.pages')}<input type="number" min="1" max={Number.MAX_SAFE_INTEGER} step="1" value={pageCount} onChange={edit('pageCount', setPageCount)} /></label>
                <label className="edition-field">{t('meta.price')}<input type="number" min="0" step="0.01" value={amount} onChange={edit('amount', setAmount)} /></label>
                <label className="edition-field">{t('meta.rating')}<select value={rating} onChange={e => setRating(e.target.value)}>
                  <option value="">—</option>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} ★</option>)}
                </select></label>
              </div>
              <div>
                <label htmlFor="book-tag-entry" className="edition-field">{t('meta.tags')}</label>
                <div className="edition-tags">
                  {tags.map(tag => <button key={tag} type="button" className="rounded-full bg-teal-100 px-2 py-[3px] text-[11px] text-teal-900" aria-label={t('meta.removeTag', { tag })}
                    onClick={() => setTags(value => value.filter(item => item !== tag))}>{tag} <i aria-hidden="true" className="fa-solid fa-xmark" /></button>)}
                  <input id="book-tag-entry" value={tagDraft} placeholder={tags.length ? '' : t('meta.tagPlaceholder')} onBlur={() => { if (tagDraft.trim()) addTags(tagDraft); }}
                    onChange={e => {
                      const parts = e.target.value.split(',');
                      const draft = parts.pop();
                      if (parts.length) setTags(value => mergeEditionTags(value, parts));
                      setTagDraft(draft);
                    }} onKeyDown={e => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing && tagDraft.trim()) { e.preventDefault(); addTags(tagDraft); }
                    }} />
                </div>
              </div>
            </section>

            <section className="edition-card">
              <div className="grid grid-cols-2 gap-2">
                <label className="edition-field">{t('legacy.Initial Status')}
                  <select value={initialStatus} onChange={e => setInitialStatus(e.target.value)}>
                    {(config.initialStatuses || []).map(status => <option key={status} value={status}>{displayValue(status)}</option>)}
                  </select>
                </label>
                <label className="edition-field">{t('legacy.Location')}
                  <select value={location} disabled={initial.currentStatus === 'RETURNED'} onChange={e => setLocation(e.target.value)}>
                    {initial.currentStatus === 'RETURNED' && <option value="">—</option>}
                    {location && !config.locations?.includes(location) && <option value={location} disabled>{displayValue(location)}</option>}
                    {(config.locations || []).map(value => <option key={value} value={value}>{displayValue(value)}</option>)}
                  </select>
                </label>
              </div>
              {borrowedFromFriend && <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="book-lender" className="edition-field">{t('custody.lender')}</label>
                  <button type="button" className="py-2 text-xs font-bold text-forest" onClick={onAddReader}>+ {t('legacy.Add Reader')}</button>
                </div>
                <select id="book-lender" className="edition-input" required value={lender} onChange={e => setLender(e.target.value)}>
                  <option value="">{t('values.Select reader')}</option>
                  {[...new Set([lender, ...people.map(person => person.name)].filter(Boolean))].map(name => <option key={name}>{name}</option>)}
                </select>
              </div>}
              <div className="grid grid-cols-2 items-end gap-2">
                <label className="edition-field">{t('legacy.Book In Date')}
                  <span className="relative mt-1 flex h-11 items-center rounded-[10px] border border-slate-300 bg-slate-50 px-2">
                    <span className="pointer-events-none truncate text-xs text-slate-800">{formatDisplayDate(bookInDate)}</span>
                    <i aria-hidden="true" className="fa-regular fa-calendar-days ml-auto text-teal-700" />
                    <input type="date" aria-label={t('legacy.Book In Date')} value={bookInDate} onChange={e => setBookInDate(e.target.value)} className="book-date-overlay absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                  </span>
                </label>
                <label className="edition-field">{t('legacy.Notes')}<input type="text" value={notes} onChange={e => setNotes(e.target.value)} /></label>
              </div>
            </section>
          </div>
        </div>
        <footer className="edition-footer">
          <button type="button" onClick={onClose} className="edition-cancel"><i className="fa-solid fa-xmark" />{t('meta.cancel')}</button>
          <button type="submit" disabled={isSubmitting || coverBusy || scanBusy || feedback === 'loading'} className="edition-submit w-28 gap-2">
            <i className="fa-solid fa-check" />{isSubmitting ? t('legacy.Saving...') : t('meta.save')}
          </button>
        </footer>
      </form>
      {preview && <CoverPreview lightNavigation src={cover.data} title={title} onClose={() => setPreview(false)} />}
    </div>
  );
}
