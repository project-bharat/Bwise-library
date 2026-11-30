import React, { useState } from 'react';
import { requestContactsPermission } from '../native/contacts';
import { LocalNotifications } from '@capacitor/local-notifications';
import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import { requestScannerPermission } from '../native/shelfScanner';

export default function FirstRunSetup({ step, onChooseLanguage, onFinish, onQuickStart }) {
  const { t, language } = useTranslation();
  const [slide, setSlide] = useState(0);
  const [quick, setQuick] = useState(false);
  const l = (en,mr,hi) => language === "mr" ? mr : language === "hi" ? hi : en;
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

  if (step === 'tour' || step === 'quick') {
    const slides = [
      ['barcode', l('Catalog your books instantly','पुस्तकांची झटपट नोंद करा','पुस्तकों की तुरंत सूची बनाएं'), l('Scan ISBN barcodes or search editions to fill book details.','ISBN बारकोड स्कॅन करा किंवा आवृत्ती शोधून पुस्तकाची माहिती भरा.','ISBN बारकोड स्कैन करें या संस्करण खोजें।')],
      ['handshake', l('Track lending & borrowing','देवाणघेवाणीची नोंद ठेवा','उधार का हिसाब रखें'), l('Know who has your books, set return dates and reminders.','पुस्तके कोणाकडे आहेत ते पाहा, परताव्याच्या तारखा व स्मरणपत्रे ठेवा.','जानें किताबें किसके पास हैं, वापसी की तारीख और रिमाइंडर तय करें।')],
      ['chart-line', l('Wishlist & reading insights','इच्छासूची आणि वाचनाचा आढावा','इच्छासूची और पठन का विवरण'), l('Save books to buy and track reading goals and history.','घ्यायची पुस्तके जतन करा आणि वाचनाचे उद्दिष्ट व इतिहास पाहा.','खरीदने की किताबें सहेजें और पठन लक्ष्य व इतिहास देखें।')]
    ];
    return <section className="fixed inset-0 z-[90] flex flex-col overflow-y-auto bg-[#F6FAF9] px-6 pt-[calc(1rem+var(--safe-top))] pb-[calc(1rem+var(--safe-bottom))] text-[#183531]">
      <header className="flex h-12 items-center gap-3">{(slide > 0 || quick) && <button type="button" aria-label={l('Back','मागे','वापस')} onClick={()=>quick?setQuick(false):setSlide(slide-1)} className="text-2xl">←</button>}<img src="/horizontal-colored-logo.png" alt="Bwise Library" className="mx-auto h-14 w-auto max-w-full object-contain"/></header>
      {(quick || step === 'quick') ? <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4">
        <h1 className="text-2xl font-black">{l('Get started','सुरुवात करा','शुरू करें')}</h1>
        {[[ 'book',l('Add your first book','पहिले पुस्तक जोडा','पहली किताब जोड़ें')],['restore',l('Import local backup','स्थानिक बॅकअप आयात करा','स्थानीय बैकअप आयात करें')],['drive',l('Restore from Google Drive','Google Drive वरून पुनर्संचयित करा','Google Drive से बहाल करें')],['premium',l('Sign in as Premium user','प्रीमियम वापरकर्ता म्हणून प्रवेश करा','प्रीमियम उपयोगकर्ता के रूप में साइन इन करें')]].map(([action,title])=><button key={action} type="button" onClick={()=>onQuickStart(action)} className="rounded-2xl border border-teal-100 bg-white p-5 text-left font-bold shadow-sm">{title} <span className="float-right">›</span></button>)}
        <button type="button" onClick={()=>onQuickStart('home')} className="p-3 text-sm font-bold">{l('Skip for now','आत्ता वगळा','अभी छोड़ें')}</button>
      </div> : <>
        <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-6 text-center">
          <div className="grid h-44 w-44 place-items-center rounded-full bg-teal-100 text-[#1E7E72]"><i aria-hidden="true" className={'fa-solid fa-'+slides[slide][0]+' text-7xl'}/></div>
          <h1 className="text-2xl font-black">{slides[slide][1]}</h1><p>{slides[slide][2]}</p>
          <div className="flex gap-2">{slides.map((_,i)=><button key={i} type="button" aria-label={String(i+1)} aria-current={i===slide} onClick={()=>setSlide(i)} className={'h-3 w-3 rounded-full '+(i===slide?'bg-teal-700':'bg-teal-200')}/>)}</div>
        </div>
        <footer className="flex items-center justify-between"><button type="button" onClick={()=>setQuick(true)} className="p-3 font-bold">{l('Skip','वगळा','छोड़ें')}</button><button type="button" onClick={()=>slide===2?setQuick(true):setSlide(slide+1)} className="rounded-xl bg-[#1E7E72] px-6 py-3 font-bold text-white">{slide===2?l('Get started','सुरुवात करा','शुरू करें'):l('Next','पुढे','आगे')} ›</button></footer>
      </>}
    </section>;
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
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-[#183531]"><img src="/horizontal-colored-logo.png" alt="B-wise Library" className="w-64 max-w-full object-contain"/></div>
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
