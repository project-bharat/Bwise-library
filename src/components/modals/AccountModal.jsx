import React, { useState } from 'react';
import { useTranslation } from '../../i18n/useTranslation';

export default function AccountModal({ configured, setupReason, user, onClose, onSignIn, onSignOut }) {
  const { t, language } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleAction = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (actionError) {
      if (/cancel|abort/i.test(String(actionError?.code || '') + ' ' + String(actionError?.message || ''))) return;
      console.warn('[account]', actionError);
      setError(language === 'mr'
        ? 'Google खात्याशी कनेक्ट करता आले नाही. पुन्हा प्रयत्न करा. तुमचे पुस्तक संग्रह या डिव्हाइसवर उपलब्ध आहे.'
        : language === 'hi'
          ? 'Google खाते से कनेक्ट नहीं हो सका। फिर से कोशिश करें। आपकी लाइब्रेरी इस डिवाइस पर उपलब्ध है।'
          : 'Could not connect to your Google account. Try again. Your library is still available on this device.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="bg-white w-full max-w-sm rounded-2xl p-4 shadow-2xl border border-sand/40">
        <div className="modal-teal-header -mx-4 -mt-4 mb-3 rounded-t-2xl">
          <h2 className="text-sm font-black uppercase">{t('legacy.Google Account')}</h2>
          <button onClick={onClose} type="button" title={t('legacy.Close')}>
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        {!configured ? (
          <p className="text-xs text-stone-600">
            {setupReason === 'firebase'
              ? t('legacy.Firebase configuration is missing.')
              : setupReason === 'client'
                ? t('premium.googleSetup')
                : t('legacy.Google sign-in could not be initialized.')}
          </p>
        ) : user ? (
          <div className="space-y-3">
            <p className="text-xs text-stone-600">
              {t('legacy.Signed in as')} <strong className="text-charcoal">{user.email || user.displayName}</strong>
            </p>

            <button
              onClick={() => handleAction(onSignOut)}
              disabled={busy}
              className="w-full rounded-lg bg-forest text-white py-2.5 text-xs font-bold disabled:opacity-50"
            >
              {busy ? t('legacy.Signing out...') : t('legacy.Sign out')}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-stone-600">{t('legacy.Your library remains on this device.')}</p>
            <button
              onClick={() => handleAction(onSignIn)}
              disabled={busy}
              className="w-full rounded-lg bg-forest text-white py-2.5 text-xs font-bold disabled:opacity-50"
            >
              {busy ? t('legacy.Signing in...') : t('legacy.Sign in with Google')}
            </button>
          </div>
        )}

        {error && <p role="alert" className="mt-3 text-xs text-rose-700">{error}</p>}
      </div>
    </div>
  );
}
