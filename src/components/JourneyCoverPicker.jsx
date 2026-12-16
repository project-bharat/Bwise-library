import React, { useEffect, useRef, useState } from 'react';
import { registerPlugin } from '@capacitor/core';
import { compactCover } from '../coverImage';
import { canScan } from '../native/shelfScanner';
import { mutateLocal } from '../native/localDb';
import { useTranslation } from '../i18n/useTranslation';

export default function JourneyCoverPicker({ book, onUpdated, onClose }) {
  const { t } = useTranslation();
  const dialog = useRef(null);
  const gallery = useRef(null);
  const camera = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => { dialog.current.showModal(); }, []);

  async function save(read) {
    setBusy(true);
    setError(false);
    try {
      const data = await read();
      if (!data) return;
      onUpdated(await mutateLocal('saveEditionCover', [{ id: book.id, isbn: book.isbn, coverData: data, manual: true }]));
      onClose();
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  function fileSelected(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) save(() => compactCover(file));
  }
  return <dialog ref={dialog} data-cover-preview onClose={onClose} aria-label={t('meta.cover')} className="m-auto rounded-2xl p-5 shadow-xl backdrop:bg-black/50">
    <div className="flex items-center justify-between gap-4"><strong>{t('meta.cover')}</strong><button type="button" onClick={onClose} aria-label={t('legacy.Close')}><i className="fa-solid fa-xmark" /></button></div>
    <div className="mt-4 flex gap-2">
      <button disabled={busy} className="search-shortcut" onClick={()=>gallery.current.click()}><i className="fa-regular fa-image" />{t('meta.gallery')}</button>
      <button disabled={busy} className="search-shortcut" onClick={()=>canScan ? save(async ()=>(await registerPlugin('ShelfScanner').takeCoverPhoto()).data) : camera.current.click()}><i className="fa-solid fa-camera" />{t('meta.takePhoto')}</button>
    </div>
    <input type="file" hidden accept="image/*" ref={gallery} onChange={fileSelected} />
    <input type="file" hidden accept="image/*" capture="environment" ref={camera} onChange={fileSelected} />
    {error && <p role="alert">{t('meta.coverError')}</p>}
  </dialog>;
}
