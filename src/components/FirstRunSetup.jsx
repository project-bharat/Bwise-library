import React, { useState } from 'react';
import { requestContactsPermission } from '../native/contacts';
import { LocalNotifications } from '@capacitor/local-notifications';
import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import { requestScannerPermission } from '../native/shelfScanner';

export default function FirstRunSetup({ step, onChooseLanguage, onFinish }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const permissions = [
    ['notifications', 'bell', () => LocalNotifications.requestPermissions()],
    ['alarms', 'clock', async () => {
      if (typeof LocalNotifications.checkExactNotificationSetting !== 'function') return;
      const permission = await LocalNotifications.checkExactNotificationSetting();
      if (permission.exact_alarm !== 'granted' && typeof LocalNotifications.changeExactNotificationSetting === 'function') await LocalNotifications.changeExactNotificationSetting();
    }],
    ['contacts', 'address-book', requestContactsPermission],
    ['camera', 'camera', requestScannerPermission],
  ];

  async function requestPermissions() {
    setBusy(true);
    for (const [, , request] of permissions) {
      try {
        await request();
      } catch {
        // Android can deny an optional permission. Its feature can still ask later.
      }
    }
    onFinish();
  }

  if (step === 'language' || step === 'language-change') {
    return <section role="dialog" aria-modal="true" aria-labelledby="setup-language" className="edition-screen fixed inset-0 z-[90] overflow-y-auto bg-[#F4F7F6] pb-[var(--safe-bottom)]">
      <header className="edition-header"><div className="mx-auto max-w-md px-4 py-4">
        <h1 id="setup-language" className="text-xl font-black">{t('setup.language')}</h1>
      </div></header>
      <div className="mx-auto grid max-w-md gap-3 p-4">
        {SUPPORTED_LANGUAGES.map(code => <button type="button" key={code} lang={code} onClick={() => onChooseLanguage(code)}
          className="flex min-h-12 items-center justify-between rounded-2xl border border-teal-100 bg-white px-4 text-left text-lg font-bold text-forest shadow-sm">
          {LANGUAGE_LABELS[code]} <i aria-hidden="true" className="fa-solid fa-chevron-right text-xs" />
        </button>)}
      </div>
    </section>;
  }

  return <div className="fixed inset-0 z-[90] flex flex-col items-center justify-end bg-[#F6FAF9] pt-[var(--safe-top)]">
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-[#183531]"><i aria-hidden="true" className="fa-solid fa-book-open text-5xl" /><strong className="text-xl">Bwise Library</strong></div>
    <section role="dialog" aria-modal="true" aria-labelledby="setup-permissions" className="permissions-sheet max-h-full w-full max-w-md overflow-y-auto rounded-t-3xl bg-white px-5 pt-5 pb-[calc(1.25rem+var(--safe-bottom))]">
      <h2 id="setup-permissions" className="text-xl font-black text-forest">{t('setup.permissions')}</h2>
      <p className="mt-1 text-sm text-slate-600">{t('setup.explanation')}</p>
      <ul className="my-3 divide-y divide-slate-200">
        {permissions.map(([key, icon]) => <li key={key} className="flex gap-3 py-3">
          <i aria-hidden="true" className={`fa-solid fa-${icon} mt-1 w-5 text-center text-teal-700`} />
          <div><p className="font-bold text-forest">{t('setup.' + key)}</p><p className="text-sm text-slate-600">{t('setup.' + key + 'Detail')}</p></div>
        </li>)}
      </ul>
      <button type="button" className="edition-submit w-full" onClick={requestPermissions} disabled={busy}>{t('setup.continue')}</button>
      <button type="button" className="mt-1 min-h-11 w-full font-bold text-forest disabled:opacity-50" onClick={onFinish} disabled={busy}>{t('setup.skip')}</button>
    </section>
  </div>;
}
