import { displayValue } from '../../i18n';
import { categoryLabel } from '../../genres';
import React, { useState, useEffect } from 'react';
import { formatDisplayDate, getLocalDateKey } from '../../utils';
import { useTranslation } from '../../i18n/useTranslation';
import { libraryApi } from '../../native/libraryApi';

// DIALOG 2: EDIT STATUS & CUSTODY ONLY (Metadata Locked Read-Only)
export default function StatusUpdateModal({ book, people, config, onAddReader, onClose, onSuccess }) {
  const { t } = useTranslation();
  const borrowed = /^borrowed from (friend|library)$/i.test(book.initialStatus || '');
  const friendLoan = /^borrowed from friend$/i.test(book.initialStatus || '');
  const [lender, setLender] = useState(book.lender || '');
  const isLentInitially = String(book.location || '') === 'To Person' || Boolean(book.person && book.person.trim() !== '');
  const [location, setLocation] = useState(isLentInitially ? 'To Person' : (book.location || 'At Home'));
  const [person, setPerson] = useState(book.person || '');
  const [readingStatus, setReadingStatus] = useState(book.readingStatus || 'UNREAD');

  const computeCustody = () => {
    if (borrowed && book.currentStatus === 'RETURNED') return 'RETURNED';
    if (location === 'To Person') {
      return book.currentStatus === 'GIFTED OUT' ? 'GIFTED OUT' : 'LENT';
    }
    return ['LOST', 'DAMAGED', 'COLLECTED'].includes(book.currentStatus) ? book.currentStatus : 'COLLECTED';
  };

  const [currentStatus, setCurrentStatus] = useState(computeCustody());
  const [personStatus, setPersonStatus] = useState(book.personStatus || (isLentInitially ? 'Holding' : 'Returned'));
  const [eventDate, setEventDate] = useState(getLocalDateKey);
  const [promiseReturnDate, setPromiseReturnDate] = useState(book.promiseReturnDate || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleLocationChange = (newLoc) => {
    setLocation(newLoc);
    if (newLoc === 'To Person') {
      setCurrentStatus('LENT');
      setPersonStatus('Holding');
    } else {
      setCurrentStatus('COLLECTED');
      setPersonStatus('Returned');
      setPerson('');
    }
  };

  const handlePersonStatusChange = (newPStatus) => {
    setPersonStatus(newPStatus);
    if (newPStatus === 'Returned') {
      const targetLoc = (config?.locations || []).find(item => item !== 'To Person') || 'At Home';
      setLocation(targetLoc);
      setCurrentStatus('COLLECTED');
    } else if (newPStatus === 'Holding' || newPStatus === 'Gifted') {
      setLocation('To Person');
      setCurrentStatus(newPStatus === 'Gifted' ? 'GIFTED OUT' : 'LENT');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const returning = borrowed && currentStatus === 'RETURNED';
    if (!returning && location === 'To Person' && !person && personStatus === 'Holding') {
      return alert(t('legacy.Please select a borrower.'));
    }

    setIsSubmitting(true);
    const payload = {
      ...book,
      readingStatus,
      currentStatus,
      lender,
      personStatus: returning ? 'Returned' : personStatus,
      location: returning ? '' : location,
      person: (!returning && location === 'To Person' && personStatus !== 'Returned') ? person : '',
      prevPerson: book.person || person || book.prevPerson || '',
      lenderReturnedAt: returning ? (book.lenderReturnedAt || eventDate) : '',
      eventDate,
      promiseReturnDate: (currentStatus === 'LENT' && personStatus === 'Holding') ? promiseReturnDate : ''
    };

    libraryApi.saveBook(payload)
      .then(onSuccess)
      .catch((error) => {
        setIsSubmitting(false);
        alert(t('values.Could not save: {{error}}', { error: error.message }));
      });
  };

  const isToPerson = location === 'To Person';
  const availableLocations = Array.from(new Set([
    ...(config?.locations || []),
    'At Home',
    'At Office',
    'To Person',
    location
  ].filter(Boolean)));

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end justify-center pt-[var(--safe-top)]">
      <div className="permissions-sheet bg-white w-full max-w-lg rounded-t-3xl px-5 pt-5 pb-[calc(1.25rem+var(--safe-bottom))] shadow-2xl max-h-[94dvh] overflow-y-auto">
        <div className="flex justify-between items-start gap-3 mb-4">
          <div className="min-w-0"><h2 className="text-lg font-black text-forest">{t('legacy.Update Status & Journey')}</h2><p className="mt-1 text-xs text-stone-500">{book.title} • {book.author}</p></div>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-700 p-1" title={`${t('legacy.Close')} (Esc)`}><i className="fa-solid fa-xmark text-sm"></i></button>
        </div>

        {/* Read-Only Book Identity Card (Title, Author, In-Date, Price Not Editable Here) */}
        <div className="bg-forest text-white p-4 rounded-xl mb-4">
          <p className="text-[10px] text-sand/80 font-bold uppercase tracking-wider">{categoryLabel(book.category)} • {displayValue(book.language)}</p>
          <h3 className="font-extrabold text-xs text-white truncate leading-tight mt-0.5">{book.title}</h3>
          <p className="text-[9.5px] text-sand/90 mt-0.5">{t('legacy.By')} {book.author || t('legacy.Unknown')} • ₹{book.amount || 0} • {formatDisplayDate(book.bookInDate)}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {/* READING STAGE & CURRENT CUSTODY */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-bold uppercase text-stone-500">{t('legacy.Reading Stage')}</label>
              <select
                value={readingStatus}
                onChange={e => setReadingStatus(e.target.value)}
                className="w-full min-h-12 bg-alabaster border border-sand/60 rounded-xl px-3 py-2 font-bold text-sm text-forest"
              >
                <option value="WISHLISTED">{t('legacy.WISHLISTED (Want to Read)')}</option>
                <option value="UNREAD">{t('legacy.UNREAD')}</option>
                <option value="READING">{t('legacy.READING')}</option>
                <option value="FINISHED">{t('legacy.FINISHED')}</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-stone-500">{t('legacy.Current Status')}</label>
              <select
                value={currentStatus}
                onChange={e => setCurrentStatus(e.target.value)}
                className="w-full min-h-12 bg-alabaster border border-sand/60 rounded-xl px-3 py-2 font-bold text-sm text-forest"
              >
                {isToPerson ? (
                  <>
                    <option value="LENT">{t('legacy.LENT (Out)')}</option>
                    {!borrowed && <option value="GIFTED OUT">{t('legacy.GIFTED OUT')}</option>}
                  </>
                ) : (
                  <>
                    <option value="My Collection">{t('legacy.My Collection')}</option>
                    <option value="COLLECTED">{t('legacy.COLLECTED (In Library)')}</option>
                    <option value="LOST">{t('legacy.LOST')}</option>
                    <option value="DAMAGED">{t('legacy.DAMAGED')}</option>
                    {borrowed && <option value="RETURNED">{displayValue('Returned')}</option>}
                  </>
                )}
              </select>
            </div>
          </div>

          {friendLoan && <label className="block font-bold">{t('custody.lender')}
            <select required value={lender} onChange={event => setLender(event.target.value)} className="block w-full rounded border p-2">
              <option value="">{t('values.Select reader')}</option>
              {[...new Set([lender, ...(people || []).map(reader => reader.name)].filter(Boolean))].map(name => <option key={name}>{name}</option>)}
            </select>
          </label>}
          {/* LOCATION & BORROWER */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-bold uppercase text-stone-500">{t('legacy.Location')}</label>
              <select
                value={location}
                onChange={e => handleLocationChange(e.target.value)}
                disabled={currentStatus === 'RETURNED'}
                className="w-full min-h-12 bg-alabaster border border-sand/60 rounded-xl px-3 py-2 font-bold text-sm text-forest"
              >
                {availableLocations.map(item => (
                  <option key={item} value={item}>
                    {item === 'At Home' ? t('legacy.At Home') : item === 'At Office' ? t('legacy.At Office') : item === 'To Person' ? t('legacy.To Person') : item}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between gap-1"><label className="text-[10px] font-bold uppercase text-stone-500">{t('legacy.Borrower Person')}</label><button type="button" onClick={onAddReader} className="text-[10px] font-bold text-forest bg-sand/40 rounded px-1.5 py-0.5 whitespace-nowrap"><i className="fa-solid fa-plus mr-1"></i>{t('legacy.Add Reader')}</button></div>
              <select
                value={person}
                disabled={currentStatus === 'RETURNED'}
                onChange={e => {
                  setPerson(e.target.value);
                  if (e.target.value) {
                    setLocation('To Person');
                    setCurrentStatus('LENT');
                    setPersonStatus('Holding');
                  }
                }}
                className="w-full min-h-12 bg-alabaster border border-sand/60 rounded-xl px-3 py-2 font-bold text-sm text-forest"
              >
                <option value="">{t('values.Select reader')}</option>
                {(people || []).filter(reader => !borrowed || reader.name !== lender).map(p => <option key={p.name} value={p.name}>{p.name}</option>)}
              </select>
            </div>
          </div>

          {/* PERSON STATUS: Allows marking a holding book as RETURNED */}
          {(isToPerson || person || book.person) && (
            <div className="p-1.5 bg-sand/20 rounded border border-sand/40 flex items-center justify-between">
              <label className="text-[10px] font-bold uppercase text-forest">{t('legacy.Person Status:')}</label>
              <select
                value={personStatus}
                onChange={e => handlePersonStatusChange(e.target.value)}
                className="bg-white border border-sand/60 rounded px-2 py-0.5 text-xs font-black text-forest"
              >
                <option value="Holding">{t('legacy.Holding')}</option>
                <option value="Returned">{t('legacy.Returned (Return to Shelf)')}</option>
                {!borrowed && <option value="Gifted">{t('legacy.Gifted')}</option>}
                <option value="Lost">{t('legacy.Lost')}</option>
              </select>
            </div>
          )}

          {/* DATES */}
          {isToPerson && (
            <div className="grid grid-cols-2 gap-4 p-1.5 bg-ochre/10 rounded border border-ochre/30">
              <div>
                <label className="text-[8px] font-bold text-stone-600">{t('legacy.Event / Lent Date')}</label>
                <input type="date" value={eventDate} onChange={e => setEventDate(e.target.value)} className="w-full min-h-12 bg-white border border-sand/60 rounded-xl px-2 text-sm" />
              </div>
              <div>
                <label className="text-[8px] font-bold text-stone-600">{t('legacy.Promise Return')}</label>
                <input type="date" value={promiseReturnDate} onChange={e => setPromiseReturnDate(e.target.value)} className="w-full min-h-12 bg-white border border-sand/60 rounded-xl px-2 text-sm" />
              </div>
            </div>
          )}

          <div className="pt-4 flex items-center gap-3">
            <button type="button" onClick={onClose} className="flex-1 min-h-12 bg-rose-50 text-rose-700 font-bold rounded-xl text-sm active:scale-95"><i className="fa-solid fa-xmark mr-2" aria-hidden="true" />{t('legacy.Cancel')}</button>
            <button type="submit" disabled={isSubmitting} className="flex-1 min-h-12 bg-forest text-white font-bold rounded-xl text-sm active:scale-95 shadow">
              <i className="fa-solid fa-check mr-2" aria-hidden="true" />{isSubmitting ? t('legacy.Saving...') : t('meta.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
