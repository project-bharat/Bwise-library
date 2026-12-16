import React from 'react';
import { useTranslation } from '../../i18n/useTranslation';

export function EntryLookup({ value, onChange, onSearch, onScan, readOnly, busy, scanning }) {
  const { t, language } = useTranslation();
  const placeholder = language === 'mr' ? 'ISBN, शीर्षक किंवा उपशीर्षक'
    : language === 'hi' ? 'ISBN, शीर्षक या उपशीर्षक' : 'ISBN, title or subtitle';
  const canSearch = !readOnly && Boolean(value.trim()) && !busy && !scanning;

  return <div className="entry-lookup">
    <div className="entry-lookup-input">
      <input aria-label={readOnly ? 'ISBN' : placeholder} placeholder={readOnly ? undefined : placeholder}
        autoCapitalize="off" autoCorrect="off" enterKeyHint="search" readOnly={readOnly}
        value={value} onChange={onChange} onKeyDown={event => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (canSearch) onSearch();
        }} />
      {!readOnly && <button type="button" onClick={onSearch} disabled={!canSearch} aria-label={t('shelf.search')}>
        <i aria-hidden="true" className="fa-solid fa-magnifying-glass" />
      </button>}
    </div>
    {onScan && <button type="button" onClick={onScan} disabled={scanning} className="entry-lookup-scan">
      <i aria-hidden="true" className="fa-solid fa-barcode" />{t('shelf.scan')}
    </button>}
  </div>;
}

export function EntryCover({ image, showControls, canReplace, onReplace, onPreview, onCamera, onGallery, busy, galleryTypes = 'image/*' }) {
  const { t, language } = useTranslation();
  const changeLabel = language === 'mr' ? 'मुखपृष्ठ बदला' : language === 'hi' ? 'कवर बदलें' : 'Change Cover';
  return <div className="flex w-[88px] shrink-0 flex-col items-start gap-2">
    <span className="edition-field">{language === 'en' ? 'Cover' : 'मुखपृष्ठ'}</span>
    {image ? <button type="button" onClick={onPreview} aria-label={t('meta.previewCover')} className="entry-cover-tile">
      <img alt="" className="h-full w-full object-contain object-top" src={image} />
    </button> : <div className="entry-cover-tile" aria-hidden="true"><i className="fa-solid fa-book" /></div>}
    {canReplace && <button type="button" className="text-xs font-bold text-teal-800" onClick={onReplace}>{changeLabel}</button>}
    {showControls && <div className="flex gap-2">
      <button type="button" disabled={busy} onClick={onCamera} className="entry-media" aria-label={t('meta.takePhoto')}>
        <i aria-hidden="true" className="fa-solid fa-camera" />
      </button>
      <label className="entry-media cursor-pointer focus-within:ring-2 focus-within:ring-teal-500">
        <i aria-hidden="true" className="fa-solid fa-image" />
        <input className="sr-only" type="file" accept={galleryTypes} disabled={busy} onChange={onGallery} aria-label={t('meta.gallery')} />
      </label>
    </div>}
  </div>;
}
