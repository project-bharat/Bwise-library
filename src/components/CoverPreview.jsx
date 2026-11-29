import React, { useEffect, useRef, useState } from 'react';
import { setLightNavigationBackground } from '../native/init';
import { useTranslation } from '../i18n/useTranslation';

export default function CoverPreview({ src, title, onClose, lightNavigation = false }) {
  const { t } = useTranslation();
  const dialog = useRef(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (!lightNavigation) return;
    setLightNavigationBackground(false);
    return () => setLightNavigationBackground(true);
  }, [lightNavigation]);

  return (
    <dialog ref={dialog} data-cover-preview aria-label={t('meta.previewCover')}
      onClose={onClose} onCancel={event => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none bg-stone-950 p-0 text-white">
      <div className="flex h-full flex-col pb-[var(--safe-bottom)]">
        <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-[calc(.75rem+var(--safe-top))]">
          <p className="truncate font-bold">{title}</p>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="−" className="h-11 w-11 rounded-full bg-white/15" disabled={zoom === 1} onClick={() => setZoom(value => value - 1)}>−</button>
            <span aria-live="polite">{zoom}×</span>
            <button type="button" aria-label="+" className="h-11 w-11 rounded-full bg-white/15" disabled={zoom === 3} onClick={() => setZoom(value => value + 1)}>+</button>
            <button type="button" aria-label={t('legacy.Close (Esc)')} className="h-11 w-11 rounded-full bg-white/15" onClick={onClose}>×</button>
          </div>
        </div>
        <div className="relative flex-1 overflow-auto">
          <div className="absolute left-0 top-0 grid place-items-center" style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}>
            <img src={src} alt={title} className="h-full w-full object-contain" />
          </div>
        </div>
      </div>
    </dialog>
  );
}
