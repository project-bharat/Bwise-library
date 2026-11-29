import { categoryLabel } from '../../genres';
import React, { useState, useEffect, useRef } from 'react';
import { lookupEdition } from '../../bookMetadata';
import { isbn13 } from '../../isbn';
import { useTranslation } from '../../i18n/useTranslation';
import { libraryApi } from '../../native/libraryApi';

// Dedicated Bookstore Wishlist Modal: Displays Initial & {t('legacy.Current Status')} ONLY when user chooses In Possession
export default function WishlistFormModal({ authors = [], isNew, initial, config, onClose, onSuccess }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(initial.title || '');
  const [author, setAuthor] = useState(initial.author || '');
  const [category, setCategory] = useState(initial.category || (config.categories && config.categories[0]) || 'Literature');
  const [language, setLanguage] = useState(initial.language || '');
  const [isbn, setIsbn] = useState(initial.isbn || '');
  const [lookupStatus, setLookupStatus] = useState('');
  const [edition, setEdition] = useState(initial);
  const lookupId = useRef(0);
  useEffect(() => () => { lookupId.current++; }, []);

  async function findEdition() {
    const id = ++lookupId.current;
    setLookupStatus('loading');
    try {
      const result = await lookupEdition(isbn);
      if (id !== lookupId.current) return;
      setLookupStatus(result ? 'found' : 'missing');
      if (!result) return;
      setEdition(result);
      setTitle(value => value.trim() || result.title);
      setAuthor(value => value.trim() || result.author);
      if (result.category && config.categories?.includes(result.category)) setCategory(result.category);
      if (result.language) setLanguage(value => value || result.language);
      if (result.amount != null) setAmount(value => value === '' ? result.amount : value);
    } catch {
      if (id === lookupId.current) setLookupStatus('offline');
    }
  }

  // Cleanly normalize initial status so "not in possession" never triggers possession inputs
  const rawInitStatus = String(initial.status || '').toLowerCase().trim();
  const isAlreadyInPossession = rawInitStatus.includes('in possession') && !rawInitStatus.includes('not in possession');
  const [status, setStatus] = useState(isAlreadyInPossession ? 'in possession' : 'not in possession');

  const [amount, setAmount] = useState(initial.amount || '');
  const [initialStatus, setInitialStatus] = useState('Purchased');
  const [currentStatus, setCurrentStatus] = useState('COLLECTED');
  const [notes, setNotes] = useState(initial.notes || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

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
      pageCount: edition.pageCount,
      tags: edition.tags,
      title: title.trim(),
      author: author.trim() || 'Unknown',
      category,
      language: language || 'English',
      amount: parseFloat(amount) || 0,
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

  // Strict check: only true when user actively selects "in possession"
  const isInPossession = status === 'in possession';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="bg-white w-full max-w-sm rounded-xl p-4 shadow-2xl border border-sand/40 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b pb-2 mb-3">
          <h2 className="text-xs font-black uppercase text-forest tracking-wide">
            {isNew ? t('reports.add') : t('legacy.Edit Wishlist Item')}
          </h2>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-700 p-1"><i className="fa-solid fa-xmark"></i></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
          <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1 font-bold">ISBN<input value={isbn} onChange={event => {
              lookupId.current++;
              setIsbn(event.target.value);
              setEdition({});
              setLookupStatus('');
            }} className="mt-1 block w-full rounded border p-2" /></label>
            <button type="button" disabled={!isbn13(isbn) || lookupStatus === 'loading'} className="rounded bg-teal-100 px-3 py-2 font-bold text-forest disabled:opacity-50" onClick={findEdition}>{t('meta.lookup')}</button>
          </div>
          {lookupStatus && <p role="status">{t('meta.' + lookupStatus)}</p>}
          <div>
            <label className="text-[9px] font-black uppercase text-stone-500">{t('legacy.Book Title')} *</label>
            <input type="text" required autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder={t('legacy.Book title example')} className="w-full bg-alabaster border border-sand/60 rounded px-2.5 py-1.5 font-bold text-xs" />
          </div>
          <div>
            <label className="text-[9px] font-black uppercase text-stone-500">{t('legacy.Author')}</label>
            <datalist id="library-authors">{authors.map(name => <option key={name} value={name} />)}</datalist><input list="library-authors" type="text" value={author} onChange={e => setAuthor(e.target.value)} placeholder={t('legacy.Author name')} className="w-full bg-alabaster border border-sand/60 rounded px-2.5 py-1.5 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[9px] font-black uppercase text-stone-500">{t('legacy.Category')}</label>
              <select value={category} onChange={e => setCategory(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2 py-1.5 text-xs">
                {((config && config.categories) || []).map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[9px] font-black uppercase text-stone-500">{t('legacy.Language')}</label>
              <select value={language} onChange={e => setLanguage(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2 py-1.5 text-xs">
                <option value="">—</option><option value="English">{t('legacy.English')}</option><option value="Marathi">{t('legacy.Marathi')}</option><option value="Hindi">{t('legacy.Hindi')}</option><option value="Sanskrit">{t('values.Sanskrit')}</option><option value="Other">{t('values.Other')}</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[9px] font-black uppercase text-stone-500">{t('legacy.Amount (₹)')}</label>
              <input type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2.5 py-1.5 text-xs font-bold" />
            </div>
            <div>
              <label className="text-[9px] font-black uppercase text-stone-500">{t('values.Acquisition status')}</label>
              <select value={status} onChange={e => setStatus(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2 py-1.5 text-xs font-bold text-forest">
                <option value="not in possession">{t('legacy.Not In Possession')}</option>
                <option value="in possession">{t('legacy.In Possession (Add)')}</option>
              </select>
            </div>
          </div>

          {/* Show {t('legacy.Initial Status')} and Current Status ONLY when user chooses In Possession */}
          {status === 'in possession' && (
            <div className="p-2.5 bg-emerald-50 rounded border border-emerald-300 animate-fade-in">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[8px] font-black uppercase text-emerald-900">{t('legacy.Initial Status')}</label>
                  <select
                    value={initialStatus}
                    onChange={e => setInitialStatus(e.target.value)}
                    className="w-full bg-white border border-emerald-400 rounded px-1.5 py-1 text-[11px] font-bold text-charcoal outline-none"
                  >
                    {((config && config.initialStatuses) || ['Purchased', 'RECEIVED GIFT', 'Borrowed from library', 'Borrowed from friend']).map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[8px] font-black uppercase text-emerald-900">{t('legacy.Current Status')}</label>
                  <select
                    value={currentStatus}
                    onChange={e => setCurrentStatus(e.target.value)}
                    className="w-full bg-white border border-emerald-400 rounded px-1.5 py-1 text-[11px] font-bold text-forest outline-none"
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
            <label className="text-[9px] font-black uppercase text-stone-500">{t('legacy.Notes / Bookstore Target')}</label>
            <input type="text" placeholder={t('legacy.e.g. Check Pune Book Fair')} value={notes} onChange={e => setNotes(e.target.value)} className="w-full bg-alabaster border border-sand/60 rounded px-2.5 py-1.5 text-xs" />
          </div>

          <div className="pt-2 flex items-center space-x-2">
            <button type="button" onClick={onClose} className="w-1/3 py-2 bg-stone-100 text-stone-700 font-bold rounded text-xs uppercase active:scale-95">{t('legacy.Cancel')}</button>
            <button type="submit" disabled={isSubmitting} className="w-2/3 py-2 bg-forest text-alabaster font-black rounded text-xs uppercase tracking-wider active:scale-95 shadow">
              {isSubmitting ? t('legacy.Saving...') : t('legacy.Save Wishlist')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
