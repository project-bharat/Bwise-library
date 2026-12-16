import { displayValue } from '../i18n';
import { categoryLabel } from '../genres';
import EditionCover from './EditionCover';
import React, { useEffect, useState } from 'react';
import JourneyCoverPicker from './JourneyCoverPicker';
import CoverPreview from './CoverPreview';
import { lookupEdition } from '../bookMetadata';
import { isbn13 } from '../isbn';
import { mutateLocal } from '../native/localDb';
import { useTranslation } from '../i18n/useTranslation';
import BrandingFooter from './BrandingFooter';
import { displayStatus, formatDisplayDate } from '../utils';

// STREAMLINED BOOK PROFILE & "BOOK JOURNEY" TIMELINE
export default function BookJourneyPage({ copies, onSelectCopy, book, onUpdated, onEditDetails, onEditStatus, onNavigateToPerson, onExportPdf, onCallDeveloper, onCopyTitle, onOpenTag }) {
  const { t, language } = useTranslation();
  const family = copies.filter(b => String(b.copyGroup || b.id) === String(book.copyGroup || book.id));
  const [pickCover, setPickCover] = useState(false);
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    if (book.coverData || !isbn13(book.isbn)) return;
    let active = true;
    async function findCover() {
      const edition = await lookupEdition(book.isbn);
      if (!active || !edition?.coverData) return;
      const updated = await mutateLocal('saveEditionCover', [{
        id: book.id, isbn: book.isbn, coverData: edition.coverData
      }]);
      if (active) onUpdated(updated);
    }
    findCover().catch(() => {}); // The upload control stays available offline.
    return () => { active = false; };
  }, [book.id, book.isbn, book.coverData, onUpdated]);
  const cSt = String(book.currentStatus || 'UNREAD').toUpperCase();
  const loc = String(book.location || 'At Home');
  const isAvailable = ['UNREAD','DONE','READING','FINISHED','COLLECTED','MY COLLECTION'].includes(cSt) && !book.person && loc !== 'To Person';

  const rawJourney = (book.journey && book.journey.length > 0) ? [...book.journey] : [];

  const initialAcqLoc = book.initialLocation || rawJourney[0]?.location || loc;

  const initialMilestone = {
    journeyId: 'init_start',
    changeDate: book.bookInDate || '-',
    statusLabel: book.initialStatus || 'Purchased',
    location: initialAcqLoc,
    person: '',
    lender: book.lender,
    readingStatus: book.initialReadingStatus || (rawJourney.length ? 'UNREAD' : book.readingStatus || 'UNREAD')
  };

  let readingStatus = initialMilestone.readingStatus;
  const subsequentMilestones = rawJourney.map((milestone, index) => {
    readingStatus = milestone.readingStatus || (index === rawJourney.length - 1 && book.readingStatus) || readingStatus;
    return {
      journeyId: milestone.journeyId,
      changeDate: milestone.changeDate,
      statusLabel: milestone.newStatus || milestone.statusLabel || milestone.currentStatus || 'Status Updated',
      location: milestone.location || '',
      person: milestone.person,
      lender: milestone.lender || book.lender,
      readingStatus,
      notes: milestone.newStatus && milestone.notes?.startsWith('Updated status to ') ? '' : milestone.notes,
      promiseReturnDate: milestone.promiseReturnDate || ''
    };
  });

  const timelineItems = [initialMilestone, ...subsequentMilestones];

  const getDaysSincePrev = (currDate, prevDate) => {
    if (!currDate || !prevDate || currDate === '-' || prevDate === '-') return '';
    const d1 = new Date(currDate);
    const d2 = new Date(prevDate);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return '';
    const diff = Math.floor(Math.abs(d1.getTime() - d2.getTime()) / (1000 * 3600 * 24));
    return diff > 0 ? `(+${diff} ${t('legacy.days later')})` : '';
  };

  return (
    <div id="book-journey-report" className="space-y-2.5 pb-4">
      {pickCover && <JourneyCoverPicker book={book} onUpdated={onUpdated} onClose={()=>setPickCover(false)} />}
      {preview && book.coverData && <CoverPreview src={book.coverData} title={book.title} onClose={() => setPreview(false)} />}
      <div>
      <div className="journey-action-row no-print">
        {family.length > 1 && <div className="journey-copy-tabs ml-4">
          {family.map((copy, index) => {
            const active = copy.id === book.id;
            const label = (language === 'mr' ? 'प्रत' : language === 'hi' ? 'प्रति' : 'Copy') + ' ' + (copy.copyNumber || index + 1);
            return <button type="button" key={copy.id} aria-pressed={active}
              onClick={() => onSelectCopy(copy)}>{label}{active && copy.location && ' · ' + displayValue(copy.location)}</button>;
          })}
        </div>}
        <button type="button" onClick={onExportPdf} aria-label={t('legacy.Export Journey PDF')}
          className="mb-1 ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-full bg-forest text-white shadow-sm active:scale-95">
          <i aria-hidden="true" className="fa-solid fa-share-nodes text-xs" />
        </button>
      </div>
      <div
        className="text-white p-3 rounded-2xl shadow-[0_4px_16px_rgba(4,115,114,0.35)] border border-white/15 space-y-2.5"
        style={{ background: 'linear-gradient(to right, #033636 0%, #047372 45%, #0e4e4e 75%, #052626 100%)' }}
      >
        <div className="flex items-start gap-3">
          <button type="button" onClick={() => book.coverData ? setPreview(true) : setPickCover(true)} aria-label={t(book.coverData ? 'meta.previewCover' : 'meta.gallery')} className="grid h-20 w-14 shrink-0 place-items-center overflow-hidden rounded bg-white/10">
            <EditionCover isbn={book.isbn} coverData={book.coverData} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
              <button
                data-pdf-text
                onClick={(e) => onOpenTag && onOpenTag('category', book.category, e)}
                className="text-[9px] font-extrabold uppercase tracking-widest text-sand px-1.5 py-0.5 rounded-lg bg-white/10 border border-white/15 hover:bg-white/20 hover:text-white transition-colors"
                title={`${t('legacy.Filter category:')} ${categoryLabel(book.category)}`}
              >
                {categoryLabel(book.category)}
              </button>
              <span className="text-[9px] font-medium text-sand/80">• {displayValue(book.language)}</span>
              {book.pageCount > 0 && <span className="text-[9px] font-medium text-sand/80">• {book.pageCount} {t('meta.pages').toLocaleLowerCase()}</span>}
              <span className="text-[9px] font-bold text-sand/90">• {book.amount == null || book.amount === '' ? '—' : '₹' + book.amount}</span>
            </div>
            <div className="flex items-center space-x-1.5 mt-1">
              <button
                onClick={(e) => onCopyTitle(book.title, e)}
                className="text-sand/80 hover:text-white p-0.5 active:scale-90 flex-none"
                title={t('legacy.Copy Title')}
              >
                <i className="fa-regular fa-copy text-xs"></i>
              </button>

              <h1 className="min-w-0 text-base font-black leading-tight"><button type="button" className="block max-w-full truncate text-left" onClick={onEditDetails}>{book.title}</button></h1>
            </div>
            <p className="text-[11px] text-sand/90 font-medium">
              {t('legacy.By')} <button
                   data-pdf-text
                   onClick={(e) => onOpenTag && onOpenTag('author', book.author, e)}
                   className="underline hover:text-white font-bold"
                   title={`${t('legacy.Filter author:')} ${book.author}`}
                 >
                   {book.author}
                 </button>
            </p>
          </div>
          {/* High-contrast light status pill with border */}
          <div className="flex shrink-0 flex-col items-end gap-2 text-right">
            <span className="text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full bg-white text-forest border border-sand shadow-xs">
              {displayStatus(book.currentStatus)}
            </span>
            <button type="button" onClick={onEditDetails} aria-label={t('meta.edit')}
              className="no-print grid h-8 w-8 place-items-center rounded-full bg-[#ebf5f2] text-[#122926] shadow-sm active:scale-95">
              <i aria-hidden="true" className="fa-solid fa-pencil text-xs" />
            </button>
          </div>
        </div>

        <div className={`p-1.5 px-2.5 rounded-lg flex items-center justify-between text-[11px] font-bold border backdrop-blur-xs ${
          isAvailable
            ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
            : 'bg-amber-950/40 border-amber-500/40 text-amber-300'
        }`}>
          <div className="flex items-center space-x-1.5">
            <i className={`fa-solid ${isAvailable ? 'fa-circle-check text-emerald-400' : 'fa-handshake text-amber-400'}`}></i>
            <span>{isAvailable ? t('values.Available for Reader') : [displayStatus(book.currentStatus), book.location && displayValue(book.location)].filter(Boolean).join(' · ')}</span>
          </div>
          {book.person && (
            <button
              onClick={() => onNavigateToPerson(book.person)}
              className="underline hover:text-white text-[10px] text-sand cursor-pointer font-extrabold"
              title={t('legacy.View Reader Complete Books History')}
            >
              @{book.person}
            </button>
          )}
        </div>
      </div>

      </div>

      <div className="bg-white rounded-xl border border-sand/50 shadow-sm p-3">
        <div className="flex justify-between items-center mb-3 pb-1.5 border-b border-sand/30">
          <h2 className="text-xs font-black uppercase tracking-wider text-forest flex items-center space-x-1.5">
            <i className="fa-solid fa-timeline text-ochre"></i>
            <span>{t('legacy.Book Journey')}</span>
          </h2>
        </div>

        <div className="relative border-l-2 border-sand/60 ml-3 space-y-3.5 py-0.5">
          {timelineItems.map((item, idx) => {
            const latest = idx === timelineItems.length - 1;
            const elapsed = idx > 0 && getDaysSincePrev(item.changeDate, timelineItems[idx - 1].changeDate);
            const stageIcon = item.readingStatus === 'FINISHED' || item.readingStatus === 'DONE'
              ? 'fa-book-bookmark' : item.readingStatus === 'READING' ? 'fa-book-open-reader' : 'fa-book-open';
            return <div key={item.journeyId || idx} className="relative pl-4" aria-current={latest ? 'step' : undefined}>
              <span className="journey-node" aria-hidden="true" />
              <div className="rounded-xl border border-sand/40 bg-alabaster/70 p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="journey-mint-label">
                      <i aria-hidden="true" className="fa-regular fa-calendar" />{formatDisplayDate(item.changeDate)}
                    </span>
                    {item.location && <span className="journey-mint-label">
                      <i aria-hidden="true" className="fa-solid fa-location-dot" />{displayValue(item.location)}
                    </span>}
                  </div>
                  {latest
                    ? <button type="button" onClick={onEditStatus} title={t('legacy.Update Status & Journey')} className="journey-status">{displayStatus(item.statusLabel)}</button>
                    : <span className="journey-status">{displayStatus(item.statusLabel)}</span>}
                </div>
                {elapsed && <p className="mt-1 text-[9px] font-bold text-amber-800">{elapsed}</p>}
                {item.notes && <p className="mt-1 text-xs text-charcoal">{item.notes}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-medium text-stone-600">
                  <span className="journey-reading-stage">
                    <i aria-hidden="true" className={'fa-solid ' + stageIcon} />{displayValue(item.readingStatus)}
                  </span>
                  {item.lender && <button type="button" className="font-bold underline" onClick={() => onNavigateToPerson(item.lender)}>
                    {t(item.statusLabel === 'RETURNED' ? 'custody.returnedTo' : 'custody.borrowedFrom')} {item.lender}
                  </button>}

                  {item.person && (
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => onNavigateToPerson(item.person)}
                        className="text-forest hover:text-ochre font-extrabold underline cursor-pointer"
                        title={t('legacy.Go to Reader Books History')}
                      >
                        <i className="fa-solid fa-user mr-1"></i>@{item.person}
                      </button>
                      {item.promiseReturnDate && (
                        <span className="text-rose-700 font-bold">{t('legacy.Due:')} {formatDisplayDate(item.promiseReturnDate)}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          })}
        </div>
        <div className="no-print mt-3 flex justify-end">
          <button type="button" onClick={onEditStatus} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-forest px-4 text-sm font-bold text-white active:scale-95">
            <i aria-hidden="true" className="fa-solid fa-arrows-rotate" />{t('legacy.Update Status')}
          </button>
        </div>
      </div>
      <BrandingFooter onCallDeveloper={onCallDeveloper} />
    </div>
  );
}
