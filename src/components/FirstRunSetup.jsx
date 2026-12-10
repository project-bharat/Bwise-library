import { categoryLabel } from '../genres';
import React, { useEffect, useRef, useState } from 'react';
import { requestContactsPermission } from '../native/contacts';
import { LocalNotifications } from '@capacitor/local-notifications';
import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import { requestScannerPermission } from '../native/shelfScanner';

export default function FirstRunSetup({ step, onChooseLanguage, onPreferences, onTourBack, onFinish, onQuickStart }) {
  const { t, language } = useTranslation();
  const [slide, setSlide] = useState(0);
  const [genres,setGenres]=useState([]);
  const [languages,setLanguages]=useState([]);
  const [quick, setQuick] = useState(false);
  const l = (en,mr,hi) => language === "mr" ? mr : language === "hi" ? hi : en;
  const [busy, setBusy] = useState(false);
  const gesture = useRef(null);
  const quickStart = quick || step === 'quick';
  useEffect(() => {
    const back = () => {
      if (quickStart) { setQuick(false); onTourBack(); }
      else setSlide(index => Math.max(0, index - 1));
    };
    window.addEventListener('tour-back', back);
    return () => window.removeEventListener('tour-back', back);
  }, [quickStart, onTourBack]);

  function swipe(event) {
    const start = gesture.current;
    gesture.current = null;
    if (!start) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(touch.clientY - start.y)) return;
    if (slide === 2 && dx < 0) setQuick(true);
    else setSlide(index => Math.max(0, Math.min(2, index + (dx < 0 ? 1 : -1))));
  }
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

  if (step === 'preferences') {
    const genreOptions = [
      ['Novel', 'book'],
      ['Folklore & Mythology', 'landmark'],
      ['Philosophy & Psychology', 'brain'],
      ['Biography', 'user'],
      ['Science & Technology', 'flask'],
      ['History', 'clock'],
      ['Poetry', 'feather'],
    ];
    const languageOptions = [['English', 'en'], ['Marathi', 'mr'], ['Hindi', 'hi']];
    const toggle = (value, set) => set(items =>
      items.includes(value) ? items.filter(item => item !== value) : [...items, value]);

    return (
      <section className="reading-preferences edition-screen fixed inset-0 z-[90] flex flex-col bg-white" aria-labelledby="preferences-title">
        <header className="reading-preferences-header">
          <div className="reading-preferences-width">
            <span className="reading-preferences-icon" aria-hidden="true">
              <i className="fa-solid fa-book-open"/><i className="fa-solid fa-star"/>
            </span>
            <h1 id="preferences-title">{l('Your reading preferences', 'तुमच्या वाचनाच्या आवडी', 'आपकी पठन प्राथमिकताएँ')}</h1>
          </div>
        </header>
        <div className="reading-preferences-scroll">
          <div className="reading-preferences-width">
            <h2 id="preferences-genres">{l('Choose genres', 'प्रकार निवडा', 'शैलियाँ चुनें')}</h2>
            <div className="preference-genres" role="group" aria-labelledby="preferences-genres">
              {genreOptions.map(([genre, icon]) => (
                <button type="button" key={genre} aria-pressed={genres.includes(genre)}
                  onClick={() => toggle(genre, setGenres)} className="preference-genre">
                  {genres.includes(genre) && <i aria-hidden="true" className="preference-genre-check fa-solid fa-circle-check"/>}
                  <i aria-hidden="true" className={'preference-genre-icon fa-solid fa-' + icon}/>
                  <span>{categoryLabel(genre, language)}</span>
                </button>
              ))}
            </div>
            <h2 id="preferences-languages">{l('Preferred book languages', 'पुस्तकांच्या आवडीच्या भाषा', 'किताबों की पसंदीदा भाषाएँ')}</h2>
            <div className="preference-languages" role="group" aria-labelledby="preferences-languages">
              {languageOptions.map(([value, code]) => (
                <button type="button" key={value} lang={code} aria-pressed={languages.includes(value)}
                  onClick={() => toggle(value, setLanguages)} className="preference-language">
                  {languages.includes(value) && <i aria-hidden="true" className="fa-solid fa-check"/>}
                  {LANGUAGE_LABELS[code]}
                </button>
              ))}
            </div>
          </div>
        </div>
        <footer className="reading-preferences-footer">
          <div className="reading-preferences-width">
            <button type="button" className="preference-continue" onClick={() => onPreferences({ genres, languages })}>
              {l('Continue', 'पुढे जा', 'आगे बढ़ें')}<i aria-hidden="true" className="fa-solid fa-arrow-right"/>
            </button>
          </div>
        </footer>
      </section>
    );
  }

  if (step === 'tour' || step === 'quick') {
    const slides = [
      ['barcode', l('Catalog your books instantly','पुस्तकांची झटपट नोंद करा','पुस्तकों की तुरंत सूची बनाएं'), l('Scan ISBN barcodes or search editions to fill book details.','ISBN बारकोड स्कॅन करा किंवा आवृत्ती शोधून पुस्तकाची माहिती भरा.','ISBN बारकोड स्कैन करें या संस्करण खोजें।')],
      ['handshake', l('Track lending & borrowing','देवाणघेवाणीची नोंद ठेवा','उधार का हिसाब रखें'), l('Know who has your books, set return dates and reminders.','पुस्तके कोणाकडे आहेत ते पाहा, परताव्याच्या तारखा व स्मरणपत्रे ठेवा.','जानें किताबें किसके पास हैं, वापसी की तारीख और रिमाइंडर तय करें।')],
      ['chart-line', l('Wishlist & reading insights','इच्छासूची आणि वाचनाचा आढावा','इच्छासूची और पठन का विवरण'), l('Save books to buy and track reading goals and history.','घ्यायची पुस्तके जतन करा आणि वाचनाचे उद्दिष्ट व इतिहास पाहा.','खरीदने की किताबें सहेजें और पठन लक्ष्य व इतिहास देखें।')]
    ];
    return <section className={`fixed inset-0 z-[90] ${quickStart?'bg-white':'guide-screen tour-screen'} flex flex-col overflow-hidden px-6 pt-[calc(1rem+var(--safe-top))] pb-[calc(1rem+var(--safe-bottom))] text-[#183531]`}>
      {quickStart ? <div className="mx-auto flex w-full max-w-md min-h-0 flex-1 flex-col overflow-y-auto guide-center gap-4">
        <h1 className="text-center text-2xl font-black">{l('Get started','सुरुवात करा','शुरू करें')}</h1>
        {[[ 'book',l('Add your first book','पहिले पुस्तक जोडा','पहली किताब जोड़ें')],['restore',l('Import local backup','स्थानिक बॅकअप आयात करा','स्थानीय बैकअप आयात करें')],['drive',l('Restore from Google Drive','Google Drive वरून पुनर्संचयित करा','Google Drive से बहाल करें')],['premium',l('Sign in as Premium user','प्रीमियम वापरकर्ता म्हणून प्रवेश करा','प्रीमियम उपयोगकर्ता के रूप में साइन इन करें')]].map(([action,title])=><button key={action} type="button" onClick={()=>onQuickStart(action)} className={'quick-card quick-'+action}>{action==='premium' ? <i aria-hidden="true"><img src="/premium-launcher.png" className="h-10 w-10 rounded-lg object-contain" alt="" /></i> : <i aria-hidden="true" className={'fa-solid fa-'+({book:'book-medical',restore:'file-import',drive:'cloud-arrow-down',}[action])}/>}<span>{title}</span><span aria-hidden="true">›</span></button>)}
        <button type="button" onClick={()=>onQuickStart('home')} className="p-3 text-sm font-bold">{l('Skip for now','आत्ता वगळा','अभी छोड़ें')}</button>
      </div> : <>
        <button type="button" onClick={()=>setQuick(true)} className="self-end px-3 py-2 text-sm font-semibold text-white">{l('Skip','वगळा','छोड़ें')}</button>
        <div onTouchStart={e=>{gesture.current={x:e.touches[0].clientX,y:e.touches[0].clientY};}} onTouchEnd={swipe} onTouchCancel={()=>{gesture.current=null;}} className="mx-auto flex max-w-md min-h-0 flex-1 flex-col overflow-y-auto items-center guide-center gap-6 text-center">
          <img src={'/tour/TourSlide'+(slide+1)+(language === 'en' ? '' : '.'+language)+'.svg'} alt="" className="w-full max-w-[320px] h-auto" />
          <h1 className="text-2xl font-black">{slides[slide][1]}</h1><p>{slides[slide][2]}</p>
        </div>
        <div className="flex justify-center gap-2" aria-label={`${slide+1} / 3`}>{slides.map((_,i)=><span key={i} className={'h-2.5 w-2.5 rounded-full '+(i===slide?'bg-teal-800':'bg-teal-200')}/>)}</div>
      </>}
      <img src="/horizontal-colored-logo.png" alt="Bwise Library" className="mx-auto mt-4 h-10 w-36 shrink-0 object-contain" />
    </section>;
  }

  if (step === 'language' || step === 'language-change') {
    return <section role="dialog" aria-modal="true" aria-labelledby="setup-language" className="edition-screen guide-screen fixed inset-0 z-[90] flex flex-col pb-[calc(1rem+var(--safe-bottom))]">
      <header className="edition-header"><div className="mx-auto max-w-md px-4 py-4">
        <h1 id="setup-language" className="text-xl font-black">{t('setup.language')}</h1>
      </div></header>
      <div className="guide-center mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col gap-3 overflow-y-auto p-4">
        {SUPPORTED_LANGUAGES.map(code => <button type="button" key={code} lang={code} onClick={() => onChooseLanguage(code)}
          style={{'--monument': 'url(/monuments/Monument' + ({en:'English',mr:'Marathi',hi:'Hindi'}[code]) + '.svg)'}}
          className="language-choice flex items-center justify-between rounded-2xl border border-teal-100 bg-white px-4 text-left text-lg font-bold text-forest shadow-sm">
          {LANGUAGE_LABELS[code]} <i aria-hidden="true" className="fa-solid fa-chevron-right text-xs" />
        </button>)}
      </div>
      <img src="/horizontal-colored-logo.png" alt="Bwise Library" className="mx-auto mt-4 h-10 w-36 shrink-0 object-contain" />
    </section>;
  }

  return <div className="fixed inset-0 z-[90] flex flex-col items-center justify-end permissions-backdrop pt-[var(--safe-top)]">
    <div className="flex min-h-0 flex-1 flex-col items-center pt-[clamp(12px,7dvh,64px)]"><img src="/bwise_stacked_mono.png" alt="Bwise Library" className="h-[72px] object-contain"/><p className="mt-2 text-sm font-medium text-[#526A65]">{l("Your Personal Library Companion","तुमच्या वैयक्तिक ग्रंथालयाचा सोबती","आपकी निजी लाइब्रेरी का साथी")}</p></div>
    <section role="dialog" aria-modal="true" aria-labelledby="setup-permissions" className="permissions-sheet max-h-full w-full max-w-md overflow-y-auto rounded-t-3xl bg-white px-5 pt-5 pb-[calc(1.25rem+var(--safe-bottom))]">
      <header className="modal-teal-header -mx-5 -mt-5 mb-3">
        <h2 id="setup-permissions" className="flex items-center gap-2 text-lg font-black">
          <i className="fa-solid fa-shield-halved" aria-hidden="true" />{t('setup.permissions')}
        </h2>
        <button type="button" onClick={onFinish} disabled={busy} aria-label={t('legacy.Close')}>
          <i className="fa-solid fa-xmark text-lg" aria-hidden="true" />
        </button>
      </header>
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
