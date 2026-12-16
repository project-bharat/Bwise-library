import React, { useEffect, useRef } from 'react';
import { useTranslation } from '../../i18n/useTranslation';

export default function RestoreConfirmation({ backup, onCancel, onRestore }) {
  const { t } = useTranslation();
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="restore-confirmation"
      aria-labelledby="restore-title"
      aria-describedby="restore-warning"
      onCancel={event => { event.preventDefault(); onCancel(); }}
    >
      <header className="modal-teal-header">
        <h2 id="restore-title">{t('legacy.Restore Database')}</h2>
        <button type="button" aria-label={t('legacy.Close')} onClick={onCancel}>×</button>
      </header>
      <div className="space-y-3 p-5">
        <p id="restore-warning" className="break-words text-sm">
          <strong>{backup.fileName}</strong> · {t('values.Restoring this file will replace your library.')}
        </p>
        <p className="rounded-lg bg-teal-50 p-3 text-sm">
          {t('legacy.Backup contents: {{books}} books, {{people}} readers, and {{wishlist}} wishlist items.', backup.counts)}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="edition-cancel" onClick={onCancel} autoFocus>{t('legacy.Cancel')}</button>
          <button type="button" className="edition-submit bg-rose-700 px-4" onClick={onRestore}>{t('legacy.Yes, Restore')}</button>
        </div>
      </div>
    </dialog>
  );
}
