import { displayValue } from '../../i18n';
import CoverPreview from '../CoverPreview';
import { compactCover } from '../../coverImage';
import { canScan, scanEdition } from '../../native/shelfScanner';
import { categoryLabel } from '../../genres';
import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { libraryApi } from '../../native/libraryApi';
import { getLocalDateKey } from '../../utils';

import { lookupEdition } from '../../bookMetadata';
import { isbn13 } from '../../isbn';

// DIALOG 1: EDIT BOOK DETAILS (With Location Dropdown, Default Current_Status='My Collection')
export default function BookDetailsModal({ authors = [], people = [], isNew, initial, config, skipInitialLookup, onAddReader, onClose, onSuccess }) {
  const { t } = useTranslation();
  const [isbn, setIsbn] = useState(initial.isbn || '');
  const [rating, setRating] = useState(initial.rating || '');
  const [tags, setTags] = useState((initial.tags || []).join(', '));
  const [feedback, setFeedback] = useState('');
  const lookupId = useRef(0);
  useEffect(() => () => { lookupId.current++; }, []);
  const [cover, setCover] = useState({ data: initial.coverData || '', source: initial.coverSource || '', name: initial.coverName || '' });
  const [preview, setPreview] = useState(false);
  const fetchedCover = ['isbn', 'online'].includes(cover.source);
  const [pickingCover, setPickingCover] = useState(!initial.coverData);
  const [pageCount, setPageCount] = useState(initial.pageCount ?? '');
  const [coverBusy, setCoverBusy] = useState(false);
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
        if (result.language) setLanguage(value => value || result.language);
        if (result.category && config.categories?.includes(result.category)) setCategory(value => value || result.category);
        if (result.amount != null) setAmount(value => value === '' ? String(result.amount) : value);
        if (result.pageCount) setPageCount(value => value || result.pageCount);
        if (result.tags?.length) setTags(value => value.trim() || result.tags.join(', '));
        if (result.coverData) setCover(value => value.data ? value : { data: result.coverData, source: 'isbn', name: '' });
        setTitle(value => value.trim() ? value : result.title);
        setAuthor(value => value.trim() ? value : result.author);
      }
      setFeedback(result ? 'found' : 'missing');
    } catch {
      if (lookupId.current === id) setFeedback('offline');
    }
  }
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
    const handleKeyDown = (e) => { if (e.key === 'Escape' && !preview) onClose(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, preview]);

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
      tags: [...new Set(tags.split(',').map(tag => tag.trim()).filter(Boolean))],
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
    <div role="dialog" aria-modal="true" aria-labelledby="book-entry-title" className="fixed inset-0 z-50 overflow-y-auto bg-alabaster">
      <div className="mx-auto min-h-full max-w-xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex justify-between items-center border-b border-sand/40 pb-1.5 mb-2.5">
          <h2 id="book-entry-title" className="text-lg font-black text-forest">
            {isNew ? t('legacy.New Book Entry') : t('legacy.Edit Book Details')}
          </h2>
          {isNew && canScan && <button type="button" disabled={scanBusy} className="ml-auto mr-2 rounded-lg bg-ochre px-3 py-2 text-xs font-bold text-white" onClick={scan}><i className="fa-solid fa-barcode mr-2" />{t('shelf.scan')}</button>}
          <button onClick={onClose} className="text-stone-400 hover:text-stone-700 p-1" title={t('legacy.Close (Esc)')}><i className="fa-solid fa-xmark text-sm"></i></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-sm [&_input:not([type=file])]:text-base [&_input:not([type=file])]:min-h-10 [&_select]:min-h-10 [&_label]:text-xs">
          <div>
            <label className="text-[8px] font-black uppercase text-stone-500">{t('legacy.Book Title')} *</label>
            <input type="text" required={!isbn13(isbn)} autoFocus value={title} onChange={e => setTitle(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2.5 py-1.5 font-bold text-xs" />
          </div>

          <div className="rounded-xl border border-sand/60 bg-white p-3">
            {cover.data && <div className="flex items-center gap-3">
              <button type="button" onClick={() => setPreview(true)} aria-label={t('meta.previewCover')} className="shrink-0">
                <img alt="" className="h-24 w-16 rounded object-contain" src={cover.data} />
              </button>
              <span className="truncate text-xs text-stone-600" title={cover.name}>{fetchedCover ? t(cover.source === 'isbn' ? 'meta.coverSource' : 'meta.onlineCover') : cover.name}</span>
            </div>}
            {!fetchedCover && pickingCover && <div className="flex flex-wrap gap-2">
              {['takePhoto', 'gallery'].map(option => <label key={option} className="cursor-pointer rounded-lg bg-teal-50 px-3 py-2 font-bold text-forest focus-within:ring-2 focus-within:ring-teal-500">
                {t('meta.' + option)}
                <input className="sr-only" type="file" accept={option === 'takePhoto' ? 'image/*' : 'image/jpeg,image/png,image/webp'} capture={option === 'takePhoto' ? 'environment' : undefined} disabled={coverBusy} onChange={async e => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setCoverBusy(true);
                  try {
                    const data = await compactCover(file);
                    setCover({ data, source: 'manual', name: file.name });
                    setPickingCover(false);
                  } catch { setFeedback('coverError'); }
                  finally { setCoverBusy(false); }
                }} />
              </label>)}
            </div>}
          </div>
          {!fetchedCover && cover.data && !pickingCover && <button type="button" className="font-bold text-forest" onClick={() => setPickingCover(true)}>{t('meta.changeCover')}</button>}
          <label className="block font-bold">ISBN <input value={isbn} onChange={e => { lookupId.current++; setFeedback(''); setIsbn(e.target.value); }} className="w-full rounded border bg-alabaster p-1.5" /></label>
          {isbn13(isbn) && <button type="button" disabled={feedback === 'loading'} className="font-bold text-ochre" onClick={() => lookup(isbn)}>{t('meta.lookup')}</button>}
          {feedback && <p role="status">{t((['invalid','camera'].includes(feedback) ? 'shelf.' : 'meta.') + feedback)}</p>}
          <div className="flex gap-2">
            <label>{t('meta.rating')}<select className="block rounded border p-1" value={rating} onChange={e => setRating(e.target.value)}>
              <option value="">—</option>{[1,2,3,4,5].map(n => <option key={n} value={n}>{n} ★</option>)}</select></label>
            <label className="flex-1">{t('meta.tags')}<input className="block w-full rounded border p-1" value={tags} onChange={e => setTags(e.target.value)} /></label>
          </div>
          <label className="block font-bold">{t('meta.pages')}
            <input type="number" min="1" max={Number.MAX_SAFE_INTEGER} step="1" value={pageCount} onChange={e => setPageCount(e.target.value)} className="block w-full rounded border bg-white p-2" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[8px] font-black uppercase text-stone-500">{t('legacy.Author')}</label><datalist id="library-authors">{authors.map(name => <option key={name} value={name} />)}</datalist><input list="library-authors" type="text" value={author} onChange={e => setAuthor(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2 py-1 text-xs" /></div>
            <div><label className="text-[8px] font-black uppercase text-stone-500">{t('legacy.Amount (₹)')}</label><input type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2 py-1 text-xs" /></div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[8px] font-black uppercase text-stone-500">{t('legacy.Category')}</label>
              <select value={category} onChange={e => setCategory(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2 py-1 text-xs">
                <option value="">—</option>
                {((config && config.categories) || []).map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[8px] font-black uppercase text-stone-500">{t('legacy.Language')}</label>
              <select value={language} onChange={e => setLanguage(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2 py-1 text-xs">
                <option value="">—</option><option value="Marathi">{t('legacy.Marathi')}</option><option value="Hindi">{t('legacy.Hindi')}</option><option value="English">{t('legacy.English')}</option><option value="Sanskrit">{t('values.Sanskrit')}</option><option value="Other">{t('values.Other')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[8px] font-black uppercase text-stone-500">{t('legacy.Initial Status')}</label>
              <select value={initialStatus} onChange={e => setInitialStatus(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2 py-1 text-xs">
                {((config && config.initialStatuses) || []).map(s => <option key={s} value={s}>{displayValue(s)}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[8px] font-black uppercase text-stone-500">{t('legacy.Location')}</label>
              <select value={location} disabled={initial.currentStatus === 'RETURNED'} onChange={e => setLocation(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2 py-1 text-xs font-bold text-forest">
                {initial.currentStatus === 'RETURNED' && <option value="">—</option>}
                {location && !config.locations?.includes(location) && <option value={location} disabled>{displayValue(location)}</option>}
                {(config.locations || []).map(l => <option key={l} value={l}>{displayValue(l)}</option>)}
              </select>
            </div>
          </div>

          {borrowedFromFriend && <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="book-lender" className="font-bold">{t('custody.lender')}</label>
              <button type="button" className="py-2 text-xs font-bold text-forest" onClick={onAddReader}>+ {t('legacy.Add Reader')}</button>
            </div>
            <select id="book-lender" required value={lender} onChange={event => setLender(event.target.value)} className="block w-full rounded border bg-white p-2">
              <option value="">{t('values.Select reader')}</option>
              {[...new Set([lender, ...people.map(person => person.name)].filter(Boolean))].map(name => <option key={name}>{name}</option>)}
            </select>
          </div>}
          <div>
            <label className="text-[8px] font-black uppercase text-stone-500">{t('legacy.Book In Date')}</label>
            <input type="date" value={bookInDate} onChange={e => setBookInDate(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2 py-1 text-xs" />
          </div>

          <div>
            <label className="text-[8px] font-black uppercase text-stone-500">{t('legacy.Notes')}</label>
            <input type="text" placeholder={t('legacy.Notes')} value={notes} onChange={e => setNotes(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2.5 py-1 text-xs" />
          </div>

          <div className="pt-2 flex items-center space-x-2">
            <button type="button" onClick={onClose} className="w-1/3 py-2 bg-stone-100 text-stone-700 font-bold rounded text-xs uppercase active:scale-95">{t('legacy.Cancel')}</button>
            <button type="submit" disabled={isSubmitting || coverBusy || scanBusy || feedback === 'loading'} className="w-2/3 py-2 bg-forest text-alabaster font-black rounded text-xs uppercase tracking-wider active:scale-95 shadow">
              {isSubmitting ? t('legacy.Saving...') : t('meta.save')}
            </button>
          </div>
        </form>
        {preview && <CoverPreview src={cover.data} title={title} onClose={() => setPreview(false)} />}
      </div>
    </div>
  );
}
