import { displayValue, formatLocaleDate, getLanguage } from '../../i18n';
import { categoryLabel } from '../../genres';
import React, { useState, useEffect } from 'react';
import { formatDisplayDate, getLocalDateKey } from '../../utils';
import { useTranslation } from '../../i18n/useTranslation';
import { libraryApi } from '../../native/libraryApi';

function JourneyDate({label, value, onChange}) {
  const date = value && new Date(value + 'T12:00:00');
  const formatted = date && Number.isFinite(date.getTime())
    ? formatLocaleDate(date, { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
  return <label className="min-w-0">
    <span className="text-[10px] font-bold text-stone-600">{label}</span>
    <span className="relative flex min-h-12 items-center justify-between gap-1 rounded-xl border border-sand/60 bg-white px-2 text-sm focus-within:ring-2 focus-within:ring-teal-700">
      <span aria-hidden="true">{getLanguage() === 'en' ? formatted.replace(/ /g, '-') : formatted}</span>
      <i aria-hidden="true" className="fa-regular fa-calendar"/>
      <input type="date" aria-label={label} value={value} onChange={e=>onChange(e.target.value)}
        onClick={e=>{try { e.currentTarget.showPicker?.(); } catch { /* Native input retains its default picker. */ }}}
        className="absolute inset-0 h-full w-full opacity-0"/>
    </span>
  </label>;
}

// DIALOG 2: EDIT STATUS & CUSTODY ONLY (Metadata Locked Read-Only)
import EditionCover from "../EditionCover";

export default function StatusUpdateModal({ book, wishlistId, initialReadingStatus, people, config, onAddReader, onClose, onSuccess }) {
  const { t } = useTranslation();
  const borrowed = /^borrowed from (friend|library)$/i.test(book.initialStatus || '');
  const friendLoan = /^borrowed from friend$/i.test(book.initialStatus || '');
  const [lender, setLender] = useState(book.lender || '');
  const isLentInitially = String(book.location || '') === 'To Person' || Boolean(book.person && book.person.trim() !== '');
  const [location, setLocation] = useState(isLentInitially ? 'To Person' : (book.location || 'At Home'));
  const [person, setPerson] = useState(book.person || '');
  const [readingStatus, setReadingStatus] = useState(initialReadingStatus || book.readingStatus || 'UNREAD');

  const computeCustody = () => {
    if (borrowed && book.currentStatus === 'RETURNED') return 'RETURNED';
    if (location === 'To Person') {
      return book.currentStatus === 'GIFTED OUT' ? 'GIFTED OUT' : 'LENT';
    }
    return ['LOST', 'DAMAGED', 'COLLECTED'].includes(book.currentStatus) ? book.currentStatus : 'COLLECTED';
  };

  const [currentStatus, setCurrentStatus] = useState(computeCustody());
  const [personStatus, setPersonStatus] = useState(book.personStatus || (isLentInitially ? 'Holding' : 'Returned'));
  const [journeyNote, setJourneyNote] = useState('');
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
      id: book.id,
      wishlistId,
      journeyNote: journeyNote.trim(),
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
        <div className="modal-teal-header -mx-5 -mt-5 mb-4 rounded-t-3xl">
          <div className="min-w-0"><h2 className="text-lg font-black">{t('legacy.Update Status & Journey')}</h2></div>
          <button onClick={onClose} type="button" title={`${t('legacy.Close')} (Esc)`}><i className="fa-solid fa-xmark text-sm"></i></button>
        </div>

        {/* Read-Only Book Identity Card (Title, Author, In-Date, Price Not Editable Here) */}
        <div className="bg-forest text-white p-4 rounded-xl mb-4 flex min-h-24 items-center gap-3"><div className="min-w-0 flex-1">
          <p className="text-[10px] text-sand/80 font-bold uppercase tracking-wider">{categoryLabel(book.category)} • {displayValue(book.language)}</p>
          <h3 className="font-extrabold text-xs text-white truncate leading-tight mt-0.5">{book.title}</h3>
          <p className="text-[9.5px] text-sand/90 mt-0.5">{t('legacy.By')} {book.author || t('legacy.Unknown')} • ₹{book.amount || 0} • {formatDisplayDate(book.bookInDate)}</p></div>
          <div className="grid h-20 w-14 shrink-0 place-items-center rounded bg-white/10"><EditionCover isbn={book.isbn} coverData={book.coverData} /></div>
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
              <div className="flex items-center justify-between gap-1 pb-2"><label className="text-[10px] font-bold uppercase text-stone-500">{t('legacy.Borrower Person')}</label><button type="button" onClick={()=>onAddReader(name=>{setPerson(name);setLocation('To Person');setCurrentStatus('LENT');setPersonStatus('Holding');})} className="text-[10px] font-bold text-forest bg-sand/40 rounded px-1.5 py-0.5 whitespace-nowrap"><i className="fa-solid fa-plus mr-1"></i>{t('legacy.Add Reader')}</button></div>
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
          <div className="grid grid-cols-2 gap-4">
          {(isToPerson || person || book.person) && (
            <div className="min-w-0">
              <label className="text-[10px] font-bold uppercase text-forest">{t('legacy.Person Status:')}</label>
              <select
                value={personStatus}
                onChange={e => handlePersonStatusChange(e.target.value)}
                className="w-full min-h-12 rounded-xl border border-sand/60 bg-white px-2 text-sm text-forest"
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
            <>
              <JourneyDate label={t('legacy.Event / Lent Date')} value={eventDate} onChange={setEventDate}/>
              <JourneyDate label={t('legacy.Promise Return')} value={promiseReturnDate} onChange={setPromiseReturnDate}/>
            </>
          )}

            <label className={isToPerson ? 'min-w-0' : 'col-span-2'}><span className="text-[10px] font-bold uppercase text-stone-500">{t('legacy.Notes')}</span>
              <input value={journeyNote} onChange={event => setJourneyNote(event.target.value)} className="w-full min-h-12 rounded-xl border border-sand/60 bg-white px-2 text-sm" />
            </label>
          </div>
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
