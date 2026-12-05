import { readBackupFile } from './native/readBackupFile';
import { displayValue } from './i18n';
import { categoryLabel } from './genres';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import html2pdf from 'html2pdf.js';
import { App as CapApp } from '@capacitor/app';
import brandIcon from './assets/brand-icon.png?inline';
import { libraryPremium } from './native/premium';
import PremiumFlow from './components/PremiumFlow';
import { isNative } from './native/storage';
import FirstRunSetup from './components/FirstRunSetup';
import { hideNativeSplash, setLightNavigationBackground } from './native/init';
import { scheduleDueDateNotifications, scheduleMorningReminder } from './native/dueNotifications';
import { saveAndShareBlob, isShareCancel } from './native/files';
import { getLocalDateKey, formatDisplayDate, getStatusBadgeStyle, displayStatus, EMPTY_INITIAL_DATA } from './utils';
import { formatLocaleDate, formatLocaleNumber, setLanguage as persistLanguage } from './i18n';
import { useTranslation } from './i18n/useTranslation';

import BrandingFooter from './components/BrandingFooter';
import { getLocalPayload, mutateLocal } from './native/localDb';
import { lookupEdition } from './bookMetadata';
import ReportsPage from './components/ReportsPage';
import ShelfCheck from './components/ShelfCheck';
import ReadingYear from './components/ReadingYear';
import BookFilterStrip from './components/BookFilterStrip';
import SideDrawer from './components/SideDrawer';
import SummaryTableCard from './components/SummaryTableCard';
import IndividualPersonPage from './components/IndividualPersonPage';
import BookJourneyPage from './components/BookJourneyPage';
import BookDetailsModal from './components/modals/BookDetailsModal';
import StatusUpdateModal from './components/modals/StatusUpdateModal';
import PersonFormModal from './components/modals/PersonFormModal';
import AdminConfigModal from './components/modals/AdminConfigModal';
import WishlistFormModal from './components/modals/WishlistFormModal';
import AccountModal from './components/modals/AccountModal';
import { libraryApi } from './native/libraryApi';
import { initializeAccountAuth, observeAccount, signInWithGoogle, signOutAccount } from './native/accountAuth';

export default function App() {
  const { t, language } = useTranslation();
  const formatKpiNumber = value => formatLocaleNumber(value || 0, {
    numberingSystem: language === 'en' ? 'latn' : 'deva',
  }, language);
  const [appData, setAppData] = useState(EMPTY_INITIAL_DATA);
  const shelfReturn = useRef('');
  const authorNames = useMemo(() => [...new Set([...(appData.books || []), ...(appData.wishlist || [])]
    .map(item => item.author?.trim()).filter(name => name && name !== 'Unknown'))].sort(), [appData.books, appData.wishlist]);
  const bookReturn = useRef('');
  function leaveBookDetails() {
    setActiveTab(shelfReturn.current ? 'shelfCheck' : bookReturn.current || 'books');
    bookReturn.current = '';
  }
  const pendingEditions = (appData.books || []).filter(book => book.metadataStatus === 'pending').length;
  useEffect(() => {
    if (!pendingEditions) return;
    let stopped = false;
    let running = false;
    async function fillPending() {
      if (running || !navigator.onLine) return;
      running = true;
      try {
        const snapshot = await getLocalPayload();
        for (const book of snapshot.books.filter(item => item.metadataStatus === 'pending')) {
          if (stopped || !navigator.onLine) break;
          const info = await lookupEdition(book.isbn);
          if (stopped) break;
          const updated = await mutateLocal('applyEditionLookup', [{ id: book.id, isbn: book.isbn, info }]);
          if (!stopped) setAppData(updated);
          await new Promise(resolve => setTimeout(resolve, 1200));
        }
      } catch { /* Pending entries retry on reconnect or a later visit. */ }
      finally { running = false; }
    }
    const timer = setTimeout(fillPending, 1200);
    window.addEventListener('online', fillPending);
    return () => { stopped = true; clearTimeout(timer); window.removeEventListener('online', fillPending); };
  }, [pendingEditions]);
  const [bootSplash, setBootSplash] = useState(true);
  const [setup, setSetup] = useState('');
  const finishSetup = () => {
    if (!(appData.books || []).length) { setSetup('tour'); return; }
    localStorage.setItem('bwise-first-run-complete', '1');
    setSetup('');
  };
  const handleLanguageChange = (lang) => { persistLanguage(lang); };
  const openLanguageSetup = () => { setDrawerOpen(false); setSetup('language-change'); };
  const [splashMinElapsed, setSplashMinElapsed] = useState(false);
  const [morningReminder, setMorningReminder] = useState(() => localStorage.getItem('bwise-morning-reminder') !== 'off');
  const [pendingShortcut, setPendingShortcut] = useState(null);
  const shortcutSession = useRef(false);
  const [scanRequest, setScanRequest] = useState(0);
  useEffect(() => {
    if (isNative()) libraryPremium.setShortcutLanguage({language}).catch(error => console.warn('[shortcuts]', error));
  }, [language]);
  useEffect(() => {
    if (bootSplash || setup) return;
    let current = true;
    const refresh = () => {
      if (current && document.visibilityState === 'visible') scheduleMorningReminder(morningReminder).catch(error => console.warn('[morning reminder]', error));
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => { current = false; document.removeEventListener('visibilitychange', refresh); };
  }, [morningReminder, language, bootSplash, setup]);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [loadingState, setLoadingState] = useState({ text: 'Loading data...', visible: true, isSuccess: false });
  const [activeTab, setActiveTab] = useState('home');
  useEffect(() => {
    if (activeTab !== 'bookDetail') bookReturn.current = '';
    if (activeTab !== 'shelfCheck' && activeTab !== 'bookDetail') shelfReturn.current = '';
  }, [activeTab]);
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [selectedBook, setSelectedBook] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [premiumScreen, setPremiumScreen] = useState(null);
  const [premiumState, setPremiumState] = useState({ pro: false });
  useEffect(() => {
    if (!isNative() || bootSplash || !splashMinElapsed) return;
    let active = true;
    const refresh = async () => {
      try {
        const state = await libraryPremium.status();
        if (!active) return;
        setPremiumState(state);
        const lastPrompt = Number(localStorage.getItem('bwise-premium-prompt') || 0);
        if (!state.pro && (!lastPrompt || Date.now() - lastPrompt >= 7 * 86400000)) {
          const offers = await libraryPremium.products();
          if (active && !shortcutSession.current && Object.keys(offers).length) {
            localStorage.setItem('bwise-premium-prompt', String(Date.now()));
            setPremiumScreen(current => current || 'prompt');
          }
        }
      } catch {
        // Play can be unavailable when offline or when installed outside Google Play.
      }
    };
    refresh();
    const subscription = CapApp.addListener('resume', refresh);
    return () => { active = false; subscription.then(handle => handle.remove()).catch(() => {}); };
  }, [bootSplash, splashMinElapsed]);


  // Filters for Books Table
  const [bookFilters, setBookFilters] = useState({});
  const [openBookFilter, setOpenBookFilter] = useState(null);

  // Status capsule filter for Persons page
  const [personStatusFilter, setPersonStatusFilter] = useState('ALL');
  // Capsule filter for Wishlist page: ALL | NOT_IN_POSSESSION
  const [wishlistFilter, setWishlistFilter] = useState('ALL');

  // Cross-Platform PDF Exporter (native: Android share sheet)
  const downloadPdfBlob = (pdfWorker, fileName) => {
    pdfWorker.output('blob').then((blob) => {
      return saveAndShareBlob(blob, fileName, t('export.sharePdf')).then(() => {
        triggerStatus(t('legacy.PDF Exported'), true);
      });
    }).catch((err) => {
      if (isShareCancel(err)) { triggerStatus(t('legacy.PDF Exported'), true); return; }
      triggerStatus(t('export.failed', { error: err?.message }), false);
    });
  };

  // Tag View State for Author & Category Filtering
  const [selectedTag, setSelectedTag] = useState(null); // { type: 'author' | 'category', value: string }

  // Copy Book Title to Clipboard
  const handleCopyTitle = (titleText, e) => {
    if (e) e.stopPropagation();
    if (!titleText) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(titleText)
        .then(() => triggerStatus(t('legacy.Copied'), true))
        .catch(() => triggerStatus(t('legacy.Copied') + ' ' + titleText, true));
    } else {
      const ta = document.createElement('textarea');
      ta.value = titleText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      triggerStatus(t('legacy.Copied'), true);
    }
  };

  // Open Dedicated Author / Category View
  const handleOpenTagView = (type, value, e) => {
    if (e) e.stopPropagation();
    if (!value || value === 'Unknown' || value === 'General') return;
    setSelectedTag({ type, value });
    setActiveTab('tagView');
  };

  // Modals: Dedicated modals for Edit Details (bookModal) and Edit Status (statusModal)
  const [bookModal, setBookModal] = useState(null);
  const [statusModal, setStatusModal] = useState(null);
  const [personModal, setPersonModal] = useState(null);
  const [adminConfigModal, setAdminConfigModal] = useState(null);
  const [wishlistModal, setWishlistModal] = useState(null);
  const [accountModal, setAccountModal] = useState(false);
  const [accountConfigured, setAccountConfigured] = useState(false);
  const [accountSetupReason, setAccountSetupReason] = useState('');
  const [accountUser, setAccountUser] = useState(null);
  const [restoreConfirmFile, setRestoreConfirmFile] = useState(null);
  const backupFileInputRef = useRef(null);

  // Bottom Message Toast: Stays permanently visible while loading; auto-dismisses only on completion or error
  const statusTimerRef = useRef(null);
  const triggerStatus = (text, isSuccess = false, pending = false) => {
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    setLoadingState({ text: displayValue(text), visible: true, isSuccess });

    // If loading (not success and no error keyword), KEEP SHOWING INDEFINITELY until finished
    if (pending) return;

    // Only dismiss when operation finishes (success: 1200ms, error: 3000ms)
    statusTimerRef.current = setTimeout(() => {
      setLoadingState(prev => ({ ...prev, visible: false }));
    }, isSuccess ? 1200 : 3000);
  };

  const fetchData = async () => {
    triggerStatus(t('legacy.Loading data...'), false, true);
    try {
      const payload = await libraryApi.getPayload();
      setAppData(payload);
      if (isNative() && !localStorage.getItem('bwise-first-run-complete')) {
        const hasLibrary = ['books', 'people', 'wishlist', 'readingCompletions'].some(key => payload[key]?.length);
        if (hasLibrary) localStorage.setItem('bwise-first-run-complete', '1');
        else setSetup(localStorage.getItem('bwise-display-language') ? 'permissions' : 'language');
      }
      setBootSplash(false);
      triggerStatus(payload.recoveryNotice ? t(`legacy.${payload.recoveryNotice}`) : 'Local data ready', true);
    } catch (error) {
      setBootSplash(false);
      triggerStatus(t('values.Storage error') + ' · ' + error.message, false);
    }
  };

  useEffect(() => {
    hideNativeSplash().catch(error => console.warn('[splash] native splash hide failed', error));
    const splashTimer = setTimeout(() => setSplashMinElapsed(true), 2200);
    return () => clearTimeout(splashTimer);
  }, []);

  useEffect(() => {
    // Local-first startup: load the phone database without requiring a Google account or server.
    fetchData();
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe = null;
    initializeAccountAuth()
      .then(({ configured, auth, reason }) => {
        if (!active) return;
        setAccountConfigured(configured);
        setAccountSetupReason(reason);
        if (auth) unsubscribe = observeAccount(setAccountUser);
      })
      .catch((error) => {
        if (!active) return;
        setAccountSetupReason('initialization');
        console.error('[auth] initialization failed', error);
      });
    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (bootSplash || setup) return;
    // Keep due-date reminders aligned with the local library after startup and every data update.
    scheduleDueDateNotifications(appData).catch(error => console.warn('[notifications] scheduling failed', error));
  }, [appData.books, appData.people, bootSplash, setup]);

  const toggleBookFilter = (key, value) => {
    setBookFilters(previous => {
      const values = previous[key] || [];
      const next = values.includes(value) ? values.filter(item => item !== value) : [...values, value];
      return { ...previous, [key]: next };
    });
  };

  const handleDeletePerson = async (name) => {
    if (!window.confirm(t('reader.deleteConfirm', { name }))) return;
    try {
      const payload = await libraryApi.deletePerson(name);
      setAppData(payload);
      triggerStatus(t('reader.deleted'), true);
    } catch (error) {
      triggerStatus(t('reader.deleteFailed', {error: error.message}), false);
    }
  };

  const [premiumQuickStart, setPremiumQuickStart] = useState(false);
  useEffect(() => {
    if (!premiumQuickStart || !accountUser) return;
    let active = true;
    (async () => {
      try {
        const next = isNative() ? await libraryPremium.status() : {pro:false};
        if (!active) return;
        setPremiumState(next);
        setAccountModal(false);
        localStorage.setItem('bwise-first-run-complete', '1');
        setSetup('');
        setActiveTab('home');
        setPremiumScreen(premiumQuickStart === 'drive' ? 'cloud' : next.pro ? null : 'prompt');
      } catch {
        if (active) { setAccountModal(false); setSetup('quick'); }
      } finally { if (active) setPremiumQuickStart(false); }
    })();
    return () => { active = false; };
  }, [premiumQuickStart, accountUser]);
  const handleGoogleSignIn = () => signInWithGoogle();
  const handleGoogleSignOut = () => signOutAccount();

  // Contextual KPIs Tailored for Each Screen
  const currentKpis = useMemo(() => {
    const booksList = appData.books || [];
    const wishlistRecords = appData.wishlist || [];

    // WISHLIST TAB: Total wishlist, In possession on-shelf, Lent out, To get, Total value
    if (activeTab === 'wishlist') {
      const wishFromBooks = booksList.filter(b =>
        String(b.readingStatus || '').toUpperCase() === 'WISHLISTED' ||
        String(b.currentStatus || '').toUpperCase() === 'WISHLISTED'
      );
      const totalWishCount = wishFromBooks.length + wishlistRecords.length;
      const totalWishWorth = wishFromBooks.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

      let lentCount = 0;
      let withMeCount = 0;
      wishFromBooks.forEach(b => {
        const cSt = String(b.currentStatus || '').toUpperCase();
        const loc = String(b.location || '').toUpperCase();
        if (cSt === 'LENT' || cSt === 'OUT' || loc === 'TO PERSON' || b.person) {
          lentCount++;
        } else {
          withMeCount++;
        }
      });

      return {
        all: totalWishCount,
        withMe: withMeCount,
        lent: lentCount,
        wishlisted: wishlistRecords.length,
        totalWorth: totalWishWorth
      };
    }

    // PERSONS TAB: All Books involved, Returned books, Holding books, Wishlisted, Holding Value
    if (activeTab === 'persons') {
      let totalAllBooks = 0;
      let returnedCount = 0;
      let holdingCount = 0;
      let giftedCount = 0;
      let activeHoldingValue = 0;

      const booksMap = {};
      booksList.forEach(b => { booksMap[String(b.id)] = b; });

      (appData.people || []).forEach(p => {
        (p.records || []).forEach(r => {
          totalAllBooks++;
          const pSt = String(r.personStatus || '').trim().toUpperCase();
          if (pSt === 'HOLDING') {
            holdingCount++;
            activeHoldingValue += (Number(r.amount) || 0);
          } else if (pSt === 'RETURNED') {
            returnedCount++;
          } else if (pSt === 'GIFTED') {
            giftedCount++;
          }
        });
      });

      return {
        all: totalAllBooks,
        withMe: returnedCount,
        lent: holdingCount,
        wishlisted: giftedCount,
        totalWorth: activeHoldingValue
      };
    }

    // TAG VIEW: Author or Category specific aggregates
    if (activeTab === 'tagView' && selectedTag) {
      const tagBooks = booksList.filter(b =>
        String(b[selectedTag.type] || '').trim().toLowerCase() === String(selectedTag.value).trim().toLowerCase()
      );
      let allC = tagBooks.length;
      let withMeC = 0, lentC = 0, wishC = 0, worthS = 0;
      tagBooks.forEach(b => {
        const amt = Number(b.amount) || 0;
        const cSt = String(b.currentStatus || '').toUpperCase();
        const rSt = String(b.readingStatus || '').toUpperCase();
        const loc = String(b.location || '').toUpperCase();
        worthS += amt;
        if (rSt === 'WISHLISTED') wishC++;
        if (cSt === 'LENT' || cSt === 'OUT' || loc === 'TO PERSON' || b.person) {
          lentC++;
        } else if (cSt !== 'RETURNED') {
          withMeC++;
        }
      });
      return { all: allC, withMe: withMeC, lent: lentC, wishlisted: wishC, totalWorth: worthS };
    }

    // HOME & BOOKS TABS: Real-time inventory overview
    let allCount = booksList.length;
    let withMeCount = 0, lentCount = 0, worthSum = 0;
    let wishCount = wishlistRecords.length; // Includes books to buy in store

    booksList.forEach(b => {
      const cSt = String(b.currentStatus || '').trim().toUpperCase();
      const rSt = String(b.readingStatus || '').trim().toUpperCase();
      const loc = String(b.location || '').trim().toUpperCase();
      const amt = Number(b.amount) || 0;

      worthSum += amt;
      if (rSt === 'WISHLISTED') {
        wishCount++;
      }

      if (cSt === 'LENT' || cSt === 'OUT' || loc === 'TO PERSON' || b.person) {
        lentCount++;
      } else if (!['LOST', 'DAMAGED', 'RETURNED'].includes(cSt)) {
        withMeCount++;
      }
    });

    return { all: allCount, withMe: withMeCount, lent: lentCount, wishlisted: wishCount, totalWorth: worthSum };
  }, [appData, activeTab, selectedTag]);

  const handleDirectDial = (phone) => {
    if (!phone) return alert(t('values.No phone'));
    window.location.href = `tel:0${String(phone).replace(/\D/g, '').slice(-10)}`;
  };

  function loanReminder(reader, book) {
    const date = dueDateKey(book.promiseReturnDate);
    const key = !date ? 'values.Borrowed reminder' : date < localTodayKey ? 'legacy.WhatsApp overdue reminder'
      : date === localTodayKey ? 'legacy.WhatsApp due reminder' : 'values.Due reminder';
    return t(key, {reader, title: book.title, dueDate: formatDisplayDate(date)});
  }
  const handleSendWhatsAppReminder = (borrowerName, book) => {
    if (!book) return;
    const borrower = (appData.people || []).find(p => String(p.name || '').toLowerCase() === String(borrowerName || '').toLowerCase());
    const phone = borrower ? String(borrower.phone || '').replace(/\D/g, '') : '';
    const msg = loanReminder(borrowerName, book);
    const waUrl = phone ? `https://wa.me/91${phone.slice(-10)}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.location.href = waUrl; // Follow the WhatsApp universal link so Android can open the installed app.
  };

  const handleSendAllHoldingWhatsAppReminder = (personObj) => {
    if (!personObj) return;
    const phone = personObj.phone ? String(personObj.phone).replace(/\D/g, '') : '';
    const holdingBooks = (personObj.records || []).filter(r => (r.personStatus || '').toUpperCase() === 'HOLDING');
    if (!holdingBooks.length) return alert(t('values.No loans'));
    const msg = holdingBooks.map(book => loanReminder(personObj.name, book)).join('\n');

    const waUrl = phone
      ? `https://wa.me/91${phone.slice(-10)}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.location.href = waUrl; // Follow the WhatsApp universal link so Android can open the installed app.
  };

  const handleExportPdf = async (elementId, fileName, titleText) => {
    const sourceEl = document.getElementById(elementId);
    if (!sourceEl) return;
    triggerStatus(t('export.formatting'), false, true);

    const clone = sourceEl.cloneNode(true);
    clone.querySelectorAll('table').forEach(table => {
      const actionColumns = table.tHead?.rows[0]?.querySelectorAll('th.no-print').length ?? 0;
      if (!actionColumns) return;
      for (const row of table.rows) {
        for (const cell of row.cells) {
          if (cell.colSpan > 1) cell.colSpan = Math.max(1, cell.colSpan - actionColumns);
        }
      }
    });
    clone.querySelectorAll('.no-print, footer').forEach(node => node.remove());
    clone.querySelectorAll('button[data-pdf-text]').forEach(button => {
      const text = document.createElement('span');
      text.className = button.className;
      text.textContent = button.textContent;
      button.replaceWith(text);
    });
    clone.querySelectorAll('button, input, select').forEach(node => node.remove());

    const container = document.createElement('div');
    container.style.cssText = 'padding:0 8px;background:#fff;color:#111827;box-sizing:border-box;';
    container.style.fontFamily = '"Noto Sans Devanagari", sans-serif';

    const header = document.createElement('header');
    header.style.cssText = 'border-bottom:2px solid #1E3535;padding-bottom:8px;margin-bottom:12px;';
    const title = document.createElement('h2');
    title.style.cssText = 'font-size:15px;font-weight:800;color:#1E3535;margin:0;';
    title.textContent = titleText || t('export.library');
    const date = document.createElement('p');
    date.style.cssText = 'font-size:10px;color:#6B7280;margin:3px 0 0;';
    date.textContent = t('export.statementDate', {
      date: formatLocaleDate(new Date(), { dateStyle: 'medium', numberingSystem: language === 'en' ? 'latn' : 'deva' }, language),
    });
    header.append(title, date);

    const makePrintable = node => {
      node.style.minWidth = '0';
      node.style.whiteSpace = 'normal';
      node.style.overflow = 'visible';
      node.style.textOverflow = 'clip';
      node.style.overflowWrap = 'anywhere';
    };
    makePrintable(clone);
    clone.style.margin = '0';
    clone.querySelectorAll('.truncate, .overflow-hidden, .overflow-x-auto, .whitespace-nowrap')
      .forEach(makePrintable);
    clone.querySelectorAll('table').forEach(table => {
      table.style.width = '100%';
      table.style.minWidth = '0';
    });
    clone.querySelectorAll('th, td, td .truncate').forEach(makePrintable);
    clone.querySelectorAll('th, td').forEach(cell => {
      cell.style.padding = '7px 8px';
      cell.style.verticalAlign = 'middle';
      cell.style.lineHeight = '1.5';
    });
    clone.querySelectorAll('td .rounded-full').forEach(badge => {
      badge.style.display = 'inline-block';
      badge.style.lineHeight = '1.5';
      badge.style.padding = '2px 6px';
      badge.style.verticalAlign = 'middle';
    });

    const footer = document.createElement('footer');
    footer.style.cssText = 'margin-top:16px;padding:14px 10px 8px;border-top:1px solid #E5E7EB;text-align:center;box-sizing:border-box;width:100%;';
    footer.innerHTML = `
      <img src="/horizontal-colored-logo.png" alt="B-wise Library" style="display:block;width:150px;max-width:80%;height:auto;max-height:48px;object-fit:contain;margin:0 auto 10px;" />
      <p style="font-size:9px;font-weight:800;color:#6B7280;letter-spacing:.3px;margin:0 0 12px;">B-wise Library Developed by - Bharat Rasve © 2026</p>
      <div style="display:flex;justify-content:center;align-items:center;gap:10px;flex-wrap:wrap;">
        <a href="tel:+917218838122" aria-label="${t('legacy.Call')}" title="${t('legacy.Call')}" style="width:26px;height:22px;display:flex;align-items:center;justify-content:center;color:#4C7774;text-decoration:none;"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6.6 2.8c-.6-.6-1.5-.6-2.1 0L3 4.3c-.8.8-.9 2-.4 3.1 2.7 5.8 7.2 10.3 13 13 1.1.5 2.3.4 3.1-.4l1.5-1.5c.6-.6.6-1.5 0-2.1l-3-3c-.5-.5-1.3-.6-1.9-.2l-1.6 1c-2.3-1.1-4.1-2.9-5.2-5.2l1-1.6c.4-.6.3-1.4-.2-1.9z"/></svg></a>
        <a href="https://wa.me/917218838122" aria-label="WhatsApp" title="WhatsApp" style="width:26px;height:22px;display:flex;align-items:center;justify-content:center;color:#4C7774;text-decoration:none;"><svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M20.5 3.5A11.5 11.5 0 0 0 2.3 17.2L1 23l5.9-1.2A11.5 11.5 0 0 0 20.5 3.5ZM12 20a8 8 0 0 1-4.1-1.1l-.3-.2-3.5.7.8-3.4-.2-.3A8.5 8.5 0 1 1 12 20Zm4.6-6.3c-.3-.2-1.5-.7-1.8-.8s-.4-.1-.6.2-.7.8-.8 1-.3.2-.5.1a7.1 7.1 0 0 1-2.1-1.3 8 8 0 0 1-1.5-1.8c-.2-.3 0-.4.1-.6l.4-.5c.1-.2.2-.3.3-.5s0-.3 0-.5-.6-1.4-.8-1.9-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.4-.3.3-1 1-1 2.4s1 2.7 1.1 2.9a10.8 10.8 0 0 0 4.2 4.1c.5.2 1 .4 1.4.5.6.2 1.1.2 1.5.1.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.2-.2-.5-.3z"/></svg></a>
        <a href="https://www.linkedin.com/in/bharatrasve" aria-label="LinkedIn" title="LinkedIn" style="width:26px;height:22px;display:flex;align-items:center;justify-content:center;color:#4C7774;text-decoration:none;"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6 8H2v14h4V8ZM4 2a2.3 2.3 0 1 0 0 4.6A2.3 2.3 0 0 0 4 2Zm18 11c0-3.6-1.8-5.4-4.6-5.4-1.8 0-3 .9-3.7 2V8H10v14h4v-7c0-1.9.8-3.2 2.3-3.2s2.1 1.1 2.1 3V22H22Z"/></svg></a>
        <a href="https://github.com/bharombhar" aria-label="GitHub" title="GitHub" style="width:26px;height:22px;display:flex;align-items:center;justify-content:center;color:#4C7774;text-decoration:none;"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 .9a11.1 11.1 0 0 0-3.5 21.6c.6.1.8-.3.8-.6v-2.1c-3.3.7-4-1.4-4-1.4-.5-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.9.1-.7.4-1.1.7-1.4-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.6.1-3.3 0 0 1-.3 3.4 1.2a11.8 11.8 0 0 1 6.2 0c2.4-1.6 3.4-1.2 3.4-1.2.6 1.7.2 3 .1 3.3.8.9 1.2 1.9 1.2 3.2 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1 .8 2v3c0 .3.2.7.8.6A11.1 11.1 0 0 0 12 .9z"/></svg></a>
      </div>
    `;

    container.appendChild(header);
    container.appendChild(clone);
    container.appendChild(footer);

    const opt = {
      margin: 0.4,
      filename: fileName || 'Library_Report.pdf',
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, windowWidth: 840, scrollX: 0, scrollY: 0 },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['thead', 'tr', 'footer'] },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
    };

    // Load the PDF font before html2canvas measures its line boxes.
    try {
      await document.fonts?.load('400 12px "Noto Sans Devanagari"', 'Aa दे');
      await document.fonts?.load('700 12px "Noto Sans Devanagari"', 'Aa दे');
    } catch {
      // The renderer can still use its fallback fonts.
    }
    const worker = html2pdf().set(opt).from(container);
    downloadPdfBlob(worker, fileName || 'Library_Report.pdf');
  };

  const handleExportFullBackup = async (shareTitle = t('export.backup')) => {
    setDrawerOpen(false);
    triggerStatus(t('export.backupPreparing'), false, true);
    try {
      const json = await libraryApi.exportFullBackup('json');
      await saveAndShareBlob(new Blob([json], { type: 'application/json' }), `Library_Backup_${getLocalDateKey()}.json`, shareTitle);
      triggerStatus(t('export.backupDone'), true);
    } catch (error) {
      if (!isShareCancel(error)) triggerStatus(t('export.backupFailed', { error: error.message }), false);
    }
  };

  const handleImportBackupFile = async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    setDrawerOpen(false);
    try {
      const text = await readBackupFile(file);
      const counts = libraryApi.previewFullBackup(text);
      setRestoreConfirmFile({ fileName: file.name, text, counts });
    } catch (error) {
      triggerStatus(t('values.Could not restore: {{error}}', {error: error.message}), false);
      if (backupFileInputRef.current) backupFileInputRef.current.value = '';
    }
  };

  const executeRestore = () => {
    if (!restoreConfirmFile) return;
    const backupText = restoreConfirmFile.text;
    setRestoreConfirmFile(null);
    triggerStatus(t('values.Restoring backup...'), false, true);

    libraryApi.importFullBackup(backupText)
      .then(payload => {
        setAppData(payload);
        triggerStatus('Restored successfully!', true);
        if (setup) { localStorage.setItem('bwise-first-run-complete','1'); setSetup(''); }
      })
      .catch(error => triggerStatus(t('values.Could not restore: {{error}}', {error: error.message}), false))
      .finally(() => {
        if (backupFileInputRef.current) backupFileInputRef.current.value = '';
      });
  };

  const handleSaveReadingGoal = async (goal) => {
    const payload = await libraryApi.saveReadingGoal(goal);
    setAppData(payload);
    return payload;
  };

  const filteredBooks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return (appData.books || []).filter(b => {
      if (!b) return false;
      const searchHaystack = [
        b.title, b.author, categoryLabel(b.category), b.category, b.language,
        b.currentStatus, b.location, displayValue(b.location), b.person, b.lender, b.notes, b.isbn, ...(b.tags || [])
      ].map(val => val || '').join(' ').toLowerCase();

      if (q && !searchHaystack.includes(q)) return false;
      if (!Object.entries(bookFilters).every(([field, values]) => !values.length || values.includes(b[field]))) {
        return false;
      }

      if (activeTab === 'wishlist') return b.currentStatus === 'WISHLISTED';
      if (activeTab === 'books') return b.currentStatus !== 'WISHLISTED';
      return true;
    }).sort((a,b) => (Date.parse(b.updatedAt || b.createdAt || 0) || 0) - (Date.parse(a.updatedAt || a.createdAt || 0) || 0));
  }, [appData.books, searchQuery, bookFilters, activeTab, language]);

  const bookFilterGroups = useMemo(() => {
    const books = appData.books || [];
    const config = appData.config || {};
    const options = (field, defaults = []) => [...new Set([
      ...defaults,
      ...books.map(book => book?.[field]),
    ].filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return [
      { key: 'currentStatus', label: 'Status', options: options('currentStatus', config.currentStatuses) },
      { key: 'readingStatus', label: 'Reading Stage', options: options('readingStatus', ['UNREAD','READING','FINISHED']) },
      { key: 'category', label: 'Category', options: options('category', config.categories) },
      { key: 'location', label: 'Location', options: options('location', config.locations) },
      { key: 'language', label: 'Language', options: options('language') },
      { key: 'author', label: 'Author', options: options('author') },
      { key: 'person', label: 'Reader', options: options('person', (appData.people || []).map(person => person.name)) },
    ];
  }, [appData.books, appData.config, appData.people]);

  const localTodayKey = getLocalDateKey();
  const dueDateKey = (value) => {
    const raw = String(value || '').trim();
    const iso = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (iso) return iso[1];
    const named = raw.match(/^(\d{1,2})[-\s/]([A-Za-z]{3})[-\s/](\d{4})$/);
    if (named) {
      const month = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(named[2].toLowerCase());
      if (month >= 0) return named[3] + '-' + String(month + 1).padStart(2, '0') + '-' + String(named[1]).padStart(2, '0');
    }
    return '';
  };
  const dueAlertBooks = (appData.books || [])
    .filter(book => {
      const dueDate = dueDateKey(book.promiseReturnDate);
      return dueDate && dueDate <= localTodayKey &&
        String(book.currentStatus || '').toUpperCase() === 'LENT' &&
        String(book.personStatus || 'HOLDING').toUpperCase() === 'HOLDING' && Boolean(book.person);
    })
    .sort((left, right) => dueDateKey(left.promiseReturnDate).localeCompare(dueDateKey(right.promiseReturnDate)));
  const wishlistAlertCount = (appData.wishlist || []).filter(item => {
    const status = String(item.status || '').toUpperCase();
    return status.includes('NOT IN POSSESSION') || !status.includes('IN POSSESSION');
  }).length;

  useEffect(() => {
    setLightNavigationBackground(
      !bootSplash && splashMinElapsed &&
      Boolean(setup || (premiumScreen && premiumScreen !== 'prompt') || bookModal || openBookFilter)
    );
  }, [setup, premiumScreen, bookModal, openBookFilter, bootSplash, splashMinElapsed]);

  // ---- Android hardware back button: close overlays -> go up one screen -> home -> exit ----
  const backRef = useRef(null);
  backRef.current = () => {
    if (setup) {
      if (restoreConfirmFile) { setRestoreConfirmFile(null); return true; }
      if (accountModal) { setAccountModal(false); setPremiumQuickStart(false); return true; }
      if (setup === 'language-change') { setSetup(''); return true; }
      if (setup === 'tour' || setup === 'quick') window.dispatchEvent(new Event('tour-back'));
      return true;
    }
    const coverPreview = document.querySelector('dialog[data-cover-preview][open]');
    if (coverPreview) { coverPreview.close(); return true; }
    if (!window.dispatchEvent(new Event('bwise-edition-back', {cancelable:true}))) return true;
    if (premiumScreen) { setPremiumScreen(null); return true; }
    if (openBookFilter) { setOpenBookFilter(null); return true; }
    if (restoreConfirmFile) { setRestoreConfirmFile(null); return true; }
    if (accountModal) { setAccountModal(false); return true; }
    if (wishlistModal) { setWishlistModal(null); return true; }
    if (adminConfigModal) { setAdminConfigModal(null); return true; }
    if (personModal) { setPersonModal(null); return true; }
    if (statusModal) { setStatusModal(null); return true; }
    if (bookModal) { setBookModal(null); return true; }
    if (drawerOpen) { setDrawerOpen(false); return true; }
    if (searchQuery) { setSearchQuery(''); return true; }
    if (activeTab === 'bookDetail') { leaveBookDetails(); return true; }
    if (activeTab === 'personDetail') { setActiveTab('persons'); return true; }
    if (activeTab === 'tagView') { setActiveTab('books'); setSelectedTag(null); return true; }
    if (activeTab !== 'home') { setActiveTab('home'); return true; }
    return false;
  };
  useEffect(() => {
    if (!isNative()) return undefined;
    let handle = null;
    CapApp.addListener('backButton', () => {
      if (!(backRef.current && backRef.current())) CapApp.exitApp();
    }).then((h) => { handle = h; });
    return () => { if (handle) handle.remove(); };
  }, []);

  useEffect(() => {
    if (!isNative()) return undefined;
    let listener = null;
    let active = true;
    // BridgeActivity delivers ACTION_VIEW through appUrlOpen on cold and warm launches.
    // Consume that retained event once, after the library and the WebView are ready.
    const openShortcut = ({url}) => {
      if (!active || !['bwise://new-book','bwise://wishlist-book','bwise://scan-isbn'].includes(url)) return;
      shortcutSession.current = true;
      setPendingShortcut({url});
    };
    const openReading = () => {
      if (!sessionStorage.getItem('bwise-open-reading')) return;
      sessionStorage.removeItem('bwise-open-reading');
      shortcutSession.current = true;
      setPendingShortcut({url:'bwise://currently-reading'});
    };
    window.addEventListener('bwise-open-reading', openReading);
    openReading();
    CapApp.addListener('appUrlOpen', openShortcut).then(handle => { if (active) listener = handle; else handle.remove(); });
    return () => { window.removeEventListener('bwise-open-reading', openReading); active = false; if (listener) listener.remove(); };
  }, []);

  useEffect(() => {
    if (!pendingShortcut || bootSplash || !splashMinElapsed) return;
    // An explicit launcher action takes precedence for this session. An unfinished
    // first-run flow remains available on the next ordinary launch.
    setSetup('');
    setPremiumQuickStart(false);
    setPendingShortcut(null);
    setDrawerOpen(false);
    setAlertsOpen(false);
    setOpenBookFilter(null);
    setStatusModal(null);
    setPersonModal(null);
    setAdminConfigModal(null);
    setAccountModal(false);
    setRestoreConfirmFile(null);
    setPremiumScreen(null);
    setSearchQuery('');
    setBookModal(null);
    setWishlistModal(null);
    if (pendingShortcut.url === 'bwise://currently-reading') {
      setBookFilters({readingStatus:['READING']});
      setActiveTab('books');
    } else if (pendingShortcut.url === 'bwise://scan-isbn') {
      setActiveTab('shelfCheck');
      setScanRequest(value => value + 1);
    } else if (pendingShortcut.url === 'bwise://wishlist-book') {
      setActiveTab('wishlist');
      setWishlistModal({isNew:true, item:{}, shortcutKey:performance.now()});
    } else {
      setActiveTab('books');
      setBookModal({isNew:true, book:{}, shortcutKey:performance.now()});
    }
  }, [pendingShortcut, bootSplash, splashMinElapsed]);

  if (!bootSplash && splashMinElapsed && setup) return <>
    <input type="file" accept="*/*,.json,.csv,.zip,application/zip,application/json,text/csv,text/plain,application/octet-stream" ref={backupFileInputRef} onChange={handleImportBackupFile} aria-label={t('year.import')} style={{ position: "fixed", left: "-10000px", top: 0, width: "1px", height: "1px", opacity: 0 }} />
    {accountModal && <div className="fixed inset-0 z-[120]"><AccountModal configured={accountConfigured} setupReason={accountSetupReason} user={accountUser} onClose={()=>{setAccountModal(false);setPremiumQuickStart(false);setSetup('quick');}} onSignIn={handleGoogleSignIn} onSignOut={handleGoogleSignOut}/></div>}
    {restoreConfirmFile && (
        <div className="fixed inset-0 z-[125] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-fade-in">
          <div className="bg-white w-full max-w-sm rounded-xl p-5 shadow-2xl border border-sand/40 space-y-3">
            <div className="flex items-center space-x-2.5 text-rose-700">
              <i className="fa-solid fa-triangle-exclamation text-xl"></i>
              <h3 className="text-sm font-black uppercase tracking-wide">{t('legacy.Restore Database')}</h3>
            </div>
            <p className="text-xs text-charcoal font-medium">
              <b>{restoreConfirmFile.fileName}</b> · {t('values.Restoring this file will replace your library.')}
            </p>
            <p className="rounded-lg bg-sand/20 p-2 text-xs font-bold text-forest">
              {t('legacy.Backup contents: {{books}} books, {{people}} readers, and {{wishlist}} wishlist items.', {
                books: restoreConfirmFile.counts.books,
                people: restoreConfirmFile.counts.people,
                wishlist: restoreConfirmFile.counts.wishlist
              })}
            </p>
            <p className="text-[11px] text-stone-500 italic">
              {t('legacy.Are you sure you want to proceed with this restore operation?')}
            </p>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                onClick={() => { setRestoreConfirmFile(null); if (backupFileInputRef.current) backupFileInputRef.current.value = ''; }}
                className="px-3 py-1.5 bg-stone-100 text-stone-700 text-xs font-bold rounded-lg hover:bg-stone-200 active:scale-95"
              >
                {t('legacy.Cancel')}
              </button>
              <button
                onClick={executeRestore}
                className="px-4 py-1.5 bg-rose-700 text-white text-xs font-black rounded-lg hover:bg-rose-800 active:scale-95 shadow-sm"
              >
                {t('legacy.Yes, Restore')}
              </button>
            </div>
          </div>
        </div>
      )}
    <FirstRunSetup step={setup} onTourBack={() => setSetup('tour')} onFinish={finishSetup} onQuickStart={action => {
        if (action === "restore") { backupFileInputRef.current.value = ""; backupFileInputRef.current.click(); return; }
        if (action === "premium" || action === "drive") { setPremiumQuickStart(action); setAccountModal(true); return; }
        localStorage.setItem("bwise-first-run-complete", "1"); setSetup("");
        if (action === "book") { setActiveTab("books"); setBookModal({isNew:true,book:{}}); }
      }} onChooseLanguage={code => {
        handleLanguageChange(code);
        setSetup(setup === 'language-change' ? '' : 'permissions');
      }} />
  </>;

  return (
    <div className="min-h-screen max-w-xl mx-auto flex flex-col justify-between relative shadow-2xl bg-alabaster m-0 p-0 border-0 overflow-x-hidden">
      {(bootSplash || !splashMinElapsed) && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center px-8" style={{ background: 'linear-gradient(145deg, #123D3B 0%, #047372 52%, #0A5550 100%)' }}>
          <img src="/horizontal-logo.png" alt={t('legacy.B-wise Library')} className="w-full max-w-[300px] max-h-[120px] object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          <p className="mt-5 text-white/85 text-xs font-semibold tracking-[0.22em] uppercase">{t('legacy.Your library. Always with you.')}</p>
          <div className="absolute bottom-[calc(2.5rem+var(--safe-bottom))] text-white/65 text-[10px] tracking-widest uppercase">{t('legacy.B-wise Library')}</div>
        </div>
      )}

      {/* Status Toast: Bottom Notification Pill with High Contrast Badging */}
      {loadingState.visible && (
        <div className="fixed bottom-[calc(5rem+var(--safe-bottom))] left-0 right-0 z-50 flex justify-center pointer-events-none transition-all animate-bounce-short">
          <span className={`px-4 py-1.5 rounded-full text-xs font-bold tracking-wide shadow-2xl border flex items-center ${
            loadingState.isSuccess
              ? 'bg-emerald-800 text-emerald-100 border-emerald-500'
              : (loadingState.text.toLowerCase().includes('error') || loadingState.text.toLowerCase().includes('failed')
                  ? 'bg-rose-900 text-rose-100 border-rose-600'
                  : 'bg-forest text-sand border-sand/40')
          }`}>
            {loadingState.isSuccess ? (
              <i className="fa-solid fa-circle-check mr-1.5 text-emerald-300"></i>
            ) : (loadingState.text.toLowerCase().includes('error') || loadingState.text.toLowerCase().includes('failed')) ? (
              <i className="fa-solid fa-triangle-exclamation mr-1.5 text-rose-300"></i>
            ) : (
              <i className="fa-solid fa-circle-notch animate-spin mr-1.5 text-sand"></i>
            )}
            {loadingState.text}
          </span>
        </div>
      )}

      {/* SIDE DRAWER (Right-Sliding Menu) */}
      <SideDrawer
        isOpen={drawerOpen}
        displayLanguage={language}
        onLanguageChange={openLanguageSetup}
        onClose={() => setDrawerOpen(false)}
        onOpenPersonManage={() => { setDrawerOpen(false); setActiveTab('persons'); }}
        onAddPerson={() => { setDrawerOpen(false); setPersonModal({ isNew: true, person: {} }); }}
        onAddCategory={() => { setDrawerOpen(false); setAdminConfigModal({ type: 'Category' }); }}
        onAddLocation={() => { setDrawerOpen(false); setAdminConfigModal({ type: 'Location' }); }}
        onAddStatus={() => { setDrawerOpen(false); setAdminConfigModal({ type: 'Current_Status' }); }}
        isPro={premiumState.pro}
        onPremium={() => { setDrawerOpen(false); setPremiumScreen(premiumState.pro ? 'cloud' : 'plans'); }}
        onCloudBackup={() => { setDrawerOpen(false); setPremiumScreen('cloud'); }}
        profile={{...premiumState, name: accountUser?.displayName || premiumState.name, photo: accountUser?.photoURL || premiumState.photo}}
        onShelfCheck={() => { setDrawerOpen(false); setActiveTab('shelfCheck'); }}
        onReports={() => { setDrawerOpen(false); setActiveTab('reports'); }}
        onExportBackup={() => handleExportFullBackup(t('export.backup'))}
        onRestoreClick={() => { if (backupFileInputRef.current) { backupFileInputRef.current.value = ''; backupFileInputRef.current.click(); } }}
        onAccount={() => { setDrawerOpen(false); setAccountModal(true); }}
        onCallDeveloper={() => handleDirectDial('917218838122')}
      />
      <PremiumFlow key={premiumScreen ? 'open' : 'closed'} screen={premiumScreen} onScreen={setPremiumScreen}
        state={premiumState} onState={setPremiumState} onRestored={setAppData} />
      <input type="file" accept="*/*,.json,.csv,.zip,application/zip,application/json,text/csv,text/plain,application/octet-stream" ref={backupFileInputRef} onChange={handleImportBackupFile} aria-label={t('year.import')} style={{ position: "fixed", left: "-10000px", top: 0, width: "1px", height: "1px", opacity: 0 }} />

      {accountModal && (
        <AccountModal
          configured={accountConfigured}
          setupReason={accountSetupReason}
          user={accountUser}
          onClose={() => { setAccountModal(false); setPremiumQuickStart(false); }}
          onSignIn={handleGoogleSignIn}
          onSignOut={handleGoogleSignOut}
        />
      )}

      <div className="app-content flex flex-1 flex-col">

        {/* HEADER: Fixed Top Strip Fully Flush with Top Edge (Zero Gap) */}
        <header
          id="appHeader"
          className="fixed inset-x-0 top-0 z-40 flex items-center justify-between space-x-3 text-white shadow-[0_4px_20px_rgba(0,0,0,0.25)]"
        >
          {activeTab !== 'readingYear' && <div className="flex-1 relative">
            <div className="relative rounded-full transition-all duration-200 p-[1px] group focus-within:p-[1.5px]"
                 style={{
                   background: searchQuery.trim().length > 0
                     ? 'linear-gradient(135deg, #047372 0%, rgba(212, 193, 163, 0.95) 100%)'
                     : 'transparent'
                 }}
                 onFocus={(e) => e.currentTarget.style.background = 'linear-gradient(135deg, #047372 0%, rgba(212, 193, 163, 0.95) 100%)'}
                 onBlur={(e) => {
                   if (!searchQuery.trim()) e.currentTarget.style.background = 'transparent';
                 }}
            >
              <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-charcoal/50 text-xs pointer-events-none z-10 group-hover:text-charcoal/70 transition-colors"></i>
              <input
                type="text"
                placeholder={t('legacy.Search title, author, reader, genre, location...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#F7F5EE]/90 hover:bg-white focus:bg-white text-charcoal placeholder-stone-500/80 border-0 py-2 pl-9 pr-8 text-xs rounded-full focus:outline-none transition-all duration-200 shadow-sm focus:shadow-md relative z-0"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-charcoal/50 hover:text-charcoal px-1 z-10 active:scale-90 transition-transform">
                  <i className="fa-solid fa-xmark text-xs"></i>
                </button>
              )}
            </div>

            {/* Attached Live Suggestion Dropdown */}
            {searchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white text-charcoal rounded-b-xl shadow-2xl border border-sand/60 overflow-hidden z-50 divide-y divide-sand/30">
                {(() => {
                  const q = searchQuery.toLowerCase().trim();
                  const matchBooks = (appData.books || []).filter(b =>
                    (b.title || '').toLowerCase().includes(q) ||
                    (b.author || '').toLowerCase().includes(q) ||
                    (categoryLabel(b.category) || '').toLowerCase().includes(q) ||
                    (b.location || '').toLowerCase().includes(q)
                  ).slice(0, 4);

                  const matchPersons = (appData.people || []).filter(p =>
                    (p.name || '').toLowerCase().includes(q) ||
                    (p.phone || '').includes(q)
                  ).slice(0, 2);

                  if (matchBooks.length === 0 && matchPersons.length === 0) {
                    return <div className="p-2.5 text-center text-[10px] text-stone-400">{t('legacy.No matching books or readers')}</div>;
                  }

                  return (
                    <>
                      {matchBooks.map(b => (
                        <div
                          key={b.id}
                          onClick={() => {
                            setSelectedBook(b);
                            setActiveTab('bookDetail');
                            setSearchQuery('');
                          }}
                          className="p-2 hover:bg-sand/20 cursor-pointer flex items-center justify-between text-left"
                        >
                          <div className="max-w-[70%]">
                            <p className="text-[11px] font-black truncate text-forest leading-tight">{b.title}</p>
                            <p className="text-[9px] text-stone-500 truncate">{b.author} • {categoryLabel(b.category)}</p>
                          </div>
                          <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-sand/30 text-stone-700">{displayValue(b.location)}</span>
                        </div>
                      ))}

                      {matchPersons.map(p => {
                        const holdingCount = (p.records || []).filter(r => (r.personStatus || '').toUpperCase() === 'HOLDING').length;
                        return (
                          <div
                            key={p.name}
                            onClick={() => {
                              setSelectedPerson(p);
                              setActiveTab('personDetail');
                              setSearchQuery('');
                            }}
                            className="p-2 bg-amber-50/50 hover:bg-amber-100/60 cursor-pointer flex items-center justify-between text-left"
                          >
                            <div>
                              <p className="text-[11px] font-black text-charcoal leading-tight flex items-center space-x-1">
                                <i className="fa-solid fa-user text-forest text-[9px] mr-1"></i>
                                <span>{p.name}</span>
                              </p>
                              <p className="text-[9px] text-stone-500">{p.phone || 'Reader'}</p>
                            </div>
                            <span className={`text-[8.5px] font-black px-1.5 py-0.5 rounded ${holdingCount > 0 ? 'bg-amber-200 text-amber-900' : 'bg-stone-200 text-stone-700'}`}>
                              {formatKpiNumber(holdingCount)} {t('legacy.Holding')}
                            </span>
                          </div>
                        );
                      })}
                    </>
                  );
                })()}
              </div>
            )}
          </div>}
          <div className="!ml-auto flex items-center space-x-1 flex-none">
            <button onClick={() => setPremiumScreen('cloud')} className="relative p-2 text-white hover:opacity-80 active:scale-95 transition-all text-sm" aria-label={t('premium.cloud')} title={t('premium.cloud')}>
              <i className="fa-solid fa-cloud-arrow-up"></i>
            </button>
            <button onClick={() => setAlertsOpen(value => !value)} className="relative p-2 text-white hover:opacity-80 active:scale-95 transition-all text-sm" title={t('legacy.Notifications and reminders')} aria-label={t('legacy.Notifications')}>
              <i className="fa-regular fa-bell"></i>
              {(dueAlertBooks.length + wishlistAlertCount > 0) && <span className="absolute right-0 top-0 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">{Math.min(99, dueAlertBooks.length + wishlistAlertCount)}</span>}
            </button>
            <button onClick={() => setDrawerOpen(true)} className="p-2 text-white hover:opacity-80 active:scale-95 transition-all text-base" title={t('legacy.Open Menu')}>
              <i className="fa-solid fa-bars"></i>
            </button>
          </div>
        </header>

        {alertsOpen && (
          <div className="fixed top-[calc(60px+var(--safe-top))] right-[max(8px,var(--safe-right))] z-[60] w-[min(340px,calc(100vw-16px))] rounded-xl border border-sand/60 bg-white text-charcoal shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 bg-forest text-white">
              <h3 className="text-xs font-black uppercase tracking-wide">{t('legacy.Notifications')}</h3>
              <button onClick={() => setAlertsOpen(false)} aria-label={t('legacy.Close notifications')}><i className="fa-solid fa-xmark"></i></button>
            </div>
            {isNative() && <label className="flex items-center justify-between gap-3 border-b px-3 py-2 text-xs font-bold">{t('setup.morningToggle')}<input type="checkbox" checked={morningReminder} onChange={e => {
              const enabled = e.target.checked;
              localStorage.setItem('bwise-morning-reminder', enabled ? 'on' : 'off');
              setMorningReminder(enabled);
            }}/></label>}
            {dueAlertBooks.length > 0 && <div className="p-3 border-b border-sand/40 space-y-2">
              <p className="text-[10px] font-black uppercase text-rose-700">{t('counts.dueLoans', { count: formatKpiNumber(dueAlertBooks.length) })}</p>
              {dueAlertBooks.slice(0, 5).map(book => {
                const reader = (appData.people || []).find(p => String(p.name || '').toLowerCase() === String(book.person || '').toLowerCase());
                const phone = String(reader?.phone || '').replace(/\D/g, '');
                const dueDate = dueDateKey(book.promiseReturnDate);
                const isOverdue = dueDate < localTodayKey;
                const message = t(isOverdue ? 'legacy.WhatsApp overdue reminder' : 'legacy.WhatsApp due reminder', {
                  reader: book.person,
                  title: book.title,
                  dueDate
                });
                const waUrl = phone ? `https://wa.me/${phone.length === 10 ? '91' : ''}${phone}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`;
                return <div key={book.id} className="flex items-center justify-between gap-2">
                  <button className="min-w-0 flex-1 text-left" onClick={() => { setSelectedBook(book); setActiveTab('bookDetail'); setAlertsOpen(false); }}>
                    <span className="block text-[11px] font-bold truncate">{book.title}</span>
                    <span className="block text-[10px] text-stone-500 truncate">{t('legacy.Held by')} {book.person}</span>
                    <span className={`block text-[10px] font-bold ${isOverdue ? 'text-rose-700' : 'text-amber-700'}`}>
                      {isOverdue ? t('legacy.Overdue · {{date}}', { date: dueDate }) : t('legacy.Due today')}
                    </span>
                  </button>
                  <button onClick={() => { window.open(waUrl, '_blank'); setAlertsOpen(false); }} className="shrink-0 rounded-full bg-emerald-600 text-white px-2.5 py-1.5 text-[10px] font-bold"><i className="fa-brands fa-whatsapp mr-1"></i>{t('legacy.Remind')}</button>
                </div>;
              })}
            </div>}
            <button onClick={() => { setActiveTab('wishlist'); setAlertsOpen(false); }} className="w-full p-3 text-left flex items-center justify-between hover:bg-sand/20">
              <span><span className="block text-[11px] font-bold">{t('legacy.Wishlist')}</span><span className="block text-[10px] text-stone-500">{t('legacy.You have {{count}} items to get.', { count: wishlistAlertCount })}</span></span>
              <i className="fa-solid fa-chevron-right text-stone-400"></i>
            </button>
            {dueAlertBooks.length === 0 && wishlistAlertCount === 0 && <p className="p-4 text-center text-xs text-stone-500">{t('legacy.You’re all caught up.')}</p>}
          </div>
        )}

        {/* DARK GRADIENT TOP KPI CARD (Dynamic Titles per Active Screen) */}
        {activeTab !== 'reports' && activeTab !== 'shelfCheck' && activeTab !== 'readingYear' && activeTab !== 'personDetail' && activeTab !== 'bookDetail' && (
          <div
            className="mt-3 mx-3.5 shadow-[0_4px_16px_rgba(4,115,114,0.35)] border border-white/15 rounded-2xl grid grid-cols-5 divide-x divide-white/10 text-center py-3 text-white flex-none"
            style={{ background: 'linear-gradient(to right, #033636 0%, #047372 45%, #0e4e4e 75%, #052626 100%)' }}
          >
            <div className="px-1">
              <p className="text-[9px] uppercase font-bold leading-tight [overflow-wrap:anywhere] text-white/80">
                {t(activeTab === 'persons' ? 'kpi.allBooks' : 'kpi.books')}
              </p>
              <p className="text-base font-black text-sand mt-0.5">{formatKpiNumber(currentKpis.all)}</p>
            </div>
            <div className="px-1">
              <p className="text-[9px] uppercase font-bold leading-tight [overflow-wrap:anywhere] text-white/80">
                {t(activeTab === 'persons' ? 'kpi.returned' : 'kpi.withMe')}
              </p>
              <p className="text-base font-black text-sand mt-0.5">{formatKpiNumber(currentKpis.withMe)}</p>
            </div>
            <div className="px-1">
              <p className="text-[9px] uppercase font-bold leading-tight [overflow-wrap:anywhere] text-white/80">
                {t(activeTab === 'persons' ? 'kpi.holding' : 'kpi.out')}
              </p>
              <p className="text-base font-black text-sand mt-0.5">{formatKpiNumber(currentKpis.lent)}</p>
            </div>
            <div className="px-1">
              <p className="text-[9px] uppercase font-bold leading-tight [overflow-wrap:anywhere] text-white/80">
                {t(activeTab === 'wishlist' ? 'kpi.toGet' : activeTab === 'persons' ? 'kpi.gifted' : 'kpi.wishlist')}
              </p>
              <p className="text-base font-black text-sand mt-0.5">{formatKpiNumber(currentKpis.wishlisted)}</p>
            </div>
            <div className="px-1">
              <p className="text-[9px] uppercase font-bold leading-tight [overflow-wrap:anywhere] text-white/80">{t('kpi.worth')}</p>
              <p className="text-sm font-black text-sand mt-0.5 truncate">₹{formatKpiNumber(currentKpis.totalWorth)}</p>
            </div>
          </div>
        )}

        <div className="flex-1 px-3.5 pt-4">

          {(activeTab === 'home' || activeTab === 'books') && (
            <BookFilterStrip
              groups={bookFilterGroups.map(group => ({ ...group, label: t(`legacy.${group.label}`) }))}
              selections={bookFilters}
              onChange={toggleBookFilter}
              onReset={() => { setBookFilters({}); setSearchQuery(''); }}
              openGroup={openBookFilter}
              onOpenGroup={setOpenBookFilter}
            />
          )}

          {activeTab === 'shelfCheck' && <ShelfCheck scanRequest={scanRequest} onScanRequestHandled={()=>setScanRequest(0)} previousQuery={shelfReturn.current} onOpen={(book, query) => {
            shelfReturn.current = query; setSelectedBook(book); setActiveTab('bookDetail');
          }} books={appData.books || []} onAdd={(book, edition) => setBookModal({isNew: true, book, edition, skipInitialLookup: true})} />}
          {activeTab === 'reports' && <ReportsPage books={appData.books || []} people={appData.people || []} wishlist={appData.wishlist || []}
            onExport={(report, title) => handleExportPdf('library-report', 'B-wise-' + report + '.pdf', title)} />}
          {activeTab === 'readingYear' && <><ReadingYear books={appData.books || []} completions={appData.readingCompletions || []} readingGoal={appData.config.readingGoal}
            monthlyReadingGoals={appData.config.monthlyReadingGoals} onSaveGoal={handleSaveReadingGoal}
            onOpenBook={book => { bookReturn.current = 'readingYear'; setSelectedBook(book); setActiveTab('bookDetail'); }}
            onOpenBooks={(field, value) => { setSearchQuery(''); setBookFilters({ [field]: [value] }); setActiveTab('books'); }}
            onOpenWishlist={() => { setSearchQuery(''); setWishlistFilter('ALL'); setActiveTab('wishlist'); }} /><BrandingFooter onCallDeveloper={() => handleDirectDial('917218838122')} /></>}

          {/* TAB 1: HOME (CONNECTS FILTERS & SEARCH DIRECTLY TO SUMMARY TABLES) */}
          {activeTab === 'home' && (
            <div id="home-summaries" className="space-y-4">
              <SummaryTableCard
                id="st-1"
                title={t('legacy.Status-Wise Summary')}
                badge={t('legacy.Status')}
                rows={filteredBooks.filter(b => b.currentStatus !== 'WISHLISTED')}
                onRowClick={b => { setSelectedBook(b); setActiveTab('bookDetail'); }}
                onShare={() => handleExportPdf('st-1', 'Status_Summary.pdf', t('export.status'))}
                onCopyTitle={handleCopyTitle}
                onOpenTag={handleOpenTagView}
              />

              <SummaryTableCard
                id="st-2"
                title={t('legacy.Active Lent / Borrowed')}
                badge={t('legacy.Person')}
                rows={filteredBooks.filter(b => b.person && (b.currentStatus === 'LENT' || (b.location || '').toUpperCase() === 'TO PERSON'))}
                onRowClick={b => { setSelectedBook(b); setActiveTab('bookDetail'); }}
                onShare={() => handleExportPdf('st-2', 'Lent_Summary.pdf', t('export.lent'))}
                onCopyTitle={handleCopyTitle}
                onOpenTag={handleOpenTagView}
              />

              <SummaryTableCard
                id="st-3"
                title={t('legacy.Location Distribution')}
                badge={t('legacy.Location')}
                rows={filteredBooks.filter(b => b.location)}
                onRowClick={b => { setSelectedBook(b); setActiveTab('bookDetail'); }}
                onShare={() => handleExportPdf('st-3', 'Location_Summary.pdf', t('export.location'))}
                onCopyTitle={handleCopyTitle}
                onOpenTag={handleOpenTagView}
              />
              <BrandingFooter onCallDeveloper={() => handleDirectDial('917218838122')} />
            </div>
          )}

          {/* TAB 2: BOOKS COLLECTIONS DIRECTORY (NON-HORIZONTALLY SCROLLABLE) */}
          {activeTab === 'books' && (
            <div className="space-y-4">
              <div id="books-table-export" className="bg-white rounded-xl border border-sand/50 shadow-sm overflow-hidden mb-4">
                <div className="flex justify-between items-center px-3 py-2 bg-stone-100 border-b border-sand/40">
                  <span className="text-[10px] font-black uppercase tracking-wider text-forest">{t('legacy.Books Collections')}</span>
                  <div className="flex items-center space-x-3 text-stone-500">
                    <span className="text-[9px] font-bold">{t(filteredBooks.length === 1 ? 'counts.book' : 'counts.books', { count: formatKpiNumber(filteredBooks.length) })}</span>
                    <button onClick={() => handleExportPdf('books-table-export', 'Books_Collections.pdf', t('export.collection'))} className="hover:text-forest" title={t('legacy.Export Table as PDF')}>
                      <i className="fa-solid fa-share-nodes text-xs"></i>
                    </button>
                  </div>
                </div>
                <div className="overflow-hidden">
                  <table className="w-full text-left text-[11px] table-fixed">
                    <thead className="bg-moss text-white uppercase font-bold text-[9px] tracking-wider">
                      <tr>
                        <th className="px-2.5 py-2 w-[44%]">{t('legacy.Title & Author')}</th>
                        <th className="px-1.5 py-2 w-[19%]">{t('legacy.Initial Status')}</th>
                        <th className="px-1.5 py-2 w-[19%]">{t('legacy.Cur. status')}</th>
                        <th className="px-2 py-2 w-[18%]">{t('legacy.Location')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sand/30 font-medium text-charcoal">
                      {filteredBooks.length === 0 ? (
                        <tr><td colSpan="4" className="text-center py-8 text-stone-400 text-xs">{t('legacy.No matching records')}</td></tr>
                      ) : (
                        filteredBooks.map((b) => (
                          <tr
                            key={b.id}
                            className="hover:bg-sand/15 transition-colors cursor-pointer active:bg-sand/25"
                            onClick={() => { setSelectedBook(b); setActiveTab('bookDetail'); }}
                            title={t('legacy.Click to view Book Journey')}
                          >
                            <td className="px-2.5 py-2">
                              <div className="flex items-center space-x-1 truncate">
                                <button
                                  onClick={(e) => handleCopyTitle(b.title, e)}
                                  className="text-stone-400 hover:text-forest active:scale-90 p-0.5 flex-none"
                                  title={t('legacy.Copy Title')}
                                >
                                  <i className="fa-regular fa-copy text-[9px]"></i>
                                </button>
                                <span className="font-extrabold text-[11px] truncate text-charcoal">{b.title}</span>
                              </div>
                              <p className="text-[9px] text-stone-500 truncate flex items-center space-x-1">
                                <button
                                  data-pdf-text
                                  onClick={(e) => handleOpenTagView('author', b.author, e)}
                                  className="hover:underline hover:text-forest truncate text-left"
                                  title={`${t('legacy.Filter author:')} ${b.author}`}
                                >
                                  {b.author || t('legacy.Unknown')}
                                </button>
                                <span>•</span>
                                <button
                                  data-pdf-text
                                  onClick={(e) => handleOpenTagView('category', b.category, e)}
                                  className="text-forest font-bold hover:underline hover:text-ochre"
                                  title={`${t('legacy.Filter category:')} ${categoryLabel(b.category)}`}
                                >
                                  {categoryLabel(b.category) || t('legacy.General')}
                                </button>
                              </p>
                            </td>
                            <td className="px-1.5 py-2 text-[10px]" onClick={(e) => { e.stopPropagation(); setBookModal({ isNew: false, book: b }); }} title={t('legacy.Edit Book Details')}>
                              <p className="font-semibold text-stone-700 whitespace-normal break-words hover:text-ochre">{displayValue(b.initialStatus) || '-'}</p>
                              <p className="text-[8.5px] text-stone-500 font-medium">{formatDisplayDate(b.bookInDate)}</p>
                            </td>
                            <td className="px-1.5 py-2" onClick={(e) => { e.stopPropagation(); setStatusModal({ book: b }); }} title={t('legacy.Edit Status / Lending')}>
                              <span className={`text-[8.5px] uppercase tracking-wide leading-tight hover:underline ${getStatusBadgeStyle(b.currentStatus)}`}>
                                {displayStatus(b.currentStatus)}
                              </span>
                              <p className="text-[8.5px] text-stone-500 font-medium">{formatDisplayDate(b.eventDate)}</p>
                              {b.currentStatus === 'LENT' && b.promiseReturnDate && (
                                <p className="text-[8px] text-rose-700 font-bold mt-0.5 truncate">{t('legacy.Due:')} {formatDisplayDate(b.promiseReturnDate)}</p>
                              )}
                            </td>
                            <td className="px-2 py-2 text-[10px]">
                              <span className="font-bold text-stone-700 truncate block">{displayValue(b.location)}</span>
                              {b.person && <p className="text-[8px] text-forest truncate">@{b.person}</p>}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <BrandingFooter onCallDeveloper={() => handleDirectDial('917218838122')} />
            </div>
          )}

          {/* TAB 4: COMPLETE WISHLIST TABLE WITH TWO-WAY STATUS SYNC */}
          {activeTab === 'wishlist' && (
            <div className="space-y-3">
              {(() => {
                // Collect inventory books flagged as wishlisted
                const wishlistInventoryIds = new Set();
                const wishlistFromBooks = (appData.books || [])
                  .filter(b =>
                    String(b.readingStatus || '').toUpperCase() === 'WISHLISTED' ||
                    String(b.currentStatus || '').toUpperCase() === 'WISHLISTED'
                  )
                  .map(b => {
                    wishlistInventoryIds.add(String(b.id));
                    return {
                      id: b.id,
                      title: b.title,
                      author: b.author,
                      category: b.category,
                      language: b.language,
                      status: 'IN POSSESSION',
                      isInventory: true,
                      raw: b
                    };
                  });

                // Collect wishlist records; normalize and deduplicate if already in inventory
                const wishlistFromRecords = [];
                (appData.wishlist || []).forEach(w => {
                  const rawSt = String(w.status || '').toLowerCase().trim();
                  const isInPoss = rawSt.includes('in possession') && !rawSt.includes('not in possession');

                  // If it's already represented via BOOK_RECORD, don't duplicate the row
                  if (w.id != null && wishlistInventoryIds.has(String(w.id))) return;

                  wishlistFromRecords.push({
                    id: w.id,
                    title: w.title,
                    author: w.author,
                    category: w.category,
                    language: w.language,
                    status: isInPoss ? 'IN POSSESSION' : 'NOT IN POSSESSION',
                    isInventory: false,
                    raw: w
                  });
                });

                const allCombinedWishlist = [...wishlistFromBooks, ...wishlistFromRecords];
                const notInPossessionCount = allCombinedWishlist.filter(i => i.status === 'NOT IN POSSESSION').length;
                const inPossessionCount = allCombinedWishlist.filter(i => i.status === 'IN POSSESSION').length;

                const filteredWishlist = allCombinedWishlist.filter(item => {
                  if (wishlistFilter === 'NOT_IN_POSSESSION') return item.status === 'NOT IN POSSESSION';
                  if (wishlistFilter === 'IN_POSSESSION') return item.status === 'IN POSSESSION';
                  return true;
                });

                return (
                  <>
                    <div className="flex items-center justify-end gap-2 py-2">
                      <span className="text-xs font-bold text-forest">{language === 'mr' ? 'ताबा स्थिती' : language === 'hi' ? 'कब्जे की स्थिति' : 'Possession Status'}</span>
                      <div role="group" aria-label={t('ui.possession')} className="relative flex w-28 rounded-full bg-teal-100 p-1">
                        <span aria-hidden="true" className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full transition-transform duration-200 ${wishlistFilter === 'ALL' ? 'opacity-0' : wishlistFilter === 'IN_POSSESSION' ? 'translate-x-full bg-teal-600' : 'bg-forest'}`} />
                        {['NOT_IN_POSSESSION','IN_POSSESSION'].map((value,i) => <button key={value} type="button" aria-pressed={wishlistFilter === value} onClick={() => setWishlistFilter(wishlistFilter === value ? 'ALL' : value)} className={`relative z-10 flex-1 rounded-full py-1.5 text-xs font-bold ${wishlistFilter === value ? 'text-white' : 'text-forest'}`}>{t(i ? 'ui.yes' : 'ui.no')}</button>)}
                      </div>
                      <span className="min-w-7 rounded-full bg-forest px-2 py-1 text-center text-xs font-bold text-white">{formatKpiNumber(filteredWishlist.length)}</span>
                    </div>
                    <div id="wishlist-table-export" className="bg-white rounded-xl border border-sand/50 shadow-sm overflow-hidden">
                      <div className="flex justify-between items-center px-3 py-2.5 bg-stone-100 border-b border-sand/40">
                        <div>
                          <h2 className="text-xs font-black uppercase tracking-wider text-forest">{t('legacy.My Books Wishlist')}</h2>
                        </div>
                        <div className="flex items-center space-x-2 text-stone-500">
                          <button
                            onClick={() => setWishlistModal({ isNew: true, item: {} })}
                            className="no-print px-2.5 py-1 bg-forest text-white text-[10px] font-black rounded-lg flex items-center space-x-1 active:scale-95 shadow-xs"
                            title={t('legacy.Add Book to Wishlist')}
                          >
                            <i className="fa-solid fa-plus text-[9px]"></i><span>{t('legacy.Add Wishlist')}</span>
                          </button>
                          <button onClick={() => handleExportPdf('wishlist-table-export', 'My_Books_Wishlist.pdf', t('export.wishlist'))} className="hover:text-forest p-1" title={t('legacy.Export Wishlist PDF')}>
                            <i className="fa-solid fa-share-nodes text-xs"></i>
                          </button>
                        </div>
                      </div>

                      <div className="overflow-hidden">
                        <table className="w-full text-left text-[11px] table-fixed">
                          <thead className="bg-moss text-white uppercase font-bold text-[9px] tracking-wider">
                            <tr>
                              <th className="px-3 py-2 w-[52%]">{t('legacy.Book Title & Author')}</th>
                              <th className="px-2 py-2 text-center w-[30%]">{t('legacy.Genre & Lang')}</th>
                              <th className="px-2 py-2 text-center w-[18%]">{t('legacy.Available')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-sand/30 font-medium text-charcoal">
                            {filteredWishlist.length === 0 ? (
                              <tr><td colSpan="3" className="text-center py-8 text-stone-400 text-xs">{t('legacy.No books in this view.')}</td></tr>
                            ) : (
                              filteredWishlist.map((w) => {
                                const isAvailable = !String(w.status).toUpperCase().includes('NOT IN POSSESSION');
                                return (
                                  <tr
                                    key={w.id}
                                    className="hover:bg-sand/15 transition-colors cursor-pointer"
                                    onClick={() => {
                                      if (w.isInventory) {
                                        // Open Update Status & Journey modal for books in collection
                                        setStatusModal({ book: w.raw });
                                      } else {
                                        // Open Wishlist edit modal for books to get
                                        setWishlistModal({ isNew: false, item: w.raw });
                                      }
                                    }}
                                    title={w.isInventory ? "Click to update status & journey" : "Click to edit bookstore wishlist item"}
                                  >
                                    <td className="px-3 py-2">
                                      <div className="flex items-center space-x-1 truncate">
                                        <button
                                          onClick={(e) => handleCopyTitle(w.title, e)}
                                          className="text-stone-400 hover:text-forest active:scale-90 p-0.5 flex-none"
                                          title={t('legacy.Copy Title')}
                                        >
                                          <i className="fa-regular fa-copy text-[9px]"></i>
                                        </button>
                                        <span className="font-extrabold text-[11px] truncate text-charcoal">{w.title}</span>
                                      </div>
                                      <p className="text-[9px] text-stone-500 truncate">
                                        <button
                                          data-pdf-text
                                          onClick={(e) => handleOpenTagView('author', w.author, e)}
                                          className="hover:underline hover:text-forest truncate"
                                          title={`${t('legacy.Filter author:')} ${w.author}`}
                                        >
                                          {w.author || t('legacy.Unknown')}
                                        </button>
                                      </p>
                                    </td>
                                    <td className="px-2 py-2 text-center text-[10px]">
                                      <button
                                        data-pdf-text
                                        onClick={(e) => handleOpenTagView('category', w.category, e)}
                                        className="mx-auto block max-w-full truncate font-bold text-forest hover:underline hover:text-ochre"
                                        title={`${t('legacy.Filter category:')} ${categoryLabel(w.category)}`}
                                      >
                                        {categoryLabel(w.category) || t('legacy.General')}
                                      </button>
                                      <span className="text-[9px] text-stone-500 mt-0.5 block truncate">{displayValue(w.language) || '—'}</span>
                                    </td>
                                    <td className="px-2 py-2 text-center">
                                      <span className={`text-[9.5px] font-black uppercase tracking-wider ${isAvailable ? 'text-emerald-700' : 'text-purple-700'}`}>
                                        {isAvailable ? t('legacy.Yes') : t('legacy.No')}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <BrandingFooter onCallDeveloper={() => handleDirectDial('917218838122')} />
                  </>
                );
              })()}
            </div>
          )}

          {/* TAB 3: PERSONS DIRECTORY */}
          {activeTab === 'persons' && (
            <div className="space-y-3">
              {/* Status Capsule Filter Bar */}
              <div className="bg-white p-2 rounded-xl border border-sand/50 shadow-sm flex items-center space-x-1.5 overflow-x-auto hide-scrollbar">
                {['ALL', 'Lost', 'Holding', 'Gifted', 'Returned'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setPersonStatusFilter(st)}
                    className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase transition-all tracking-wide flex-none ${
                      personStatusFilter === st
                        ? 'bg-forest text-alabaster shadow-xs scale-102'
                        : 'bg-alabaster text-stone-600 hover:bg-sand/30 border border-sand/40'
                    }`}
                  >
                    {displayValue(st)}
                  </button>
                ))}
              </div>

              <div id="persons-table-export" className="bg-white rounded-xl border border-sand/50 shadow-sm overflow-hidden mb-4">
                <div className="flex justify-between items-center px-3 py-2.5 bg-stone-100 border-b border-sand/40">
                  <h2 className="text-xs font-black uppercase tracking-wider text-forest">{t('legacy.Readers summary')}</h2>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => handleExportPdf('persons-table-export', 'Readers_Summary.pdf', t('export.readers'))} className="text-stone-500 hover:text-forest p-1.5 rounded active:scale-90" title={t('legacy.Export Summary PDF')}>
                      <i className="fa-solid fa-share-nodes text-xs"></i>
                    </button>
                    <button onClick={() => setPersonModal({ isNew: true, person: {} })} className="no-print px-2.5 py-1 bg-forest text-white text-[10px] font-bold rounded-lg flex items-center space-x-1 active:scale-95 shadow-xs">
                      <i className="fa-solid fa-user-plus text-[9px]"></i><span>{t('legacy.Add Reader')}</span>
                    </button>
                  </div>
                </div>
                <div className="overflow-hidden">
                  <table className="w-full text-left text-[11px] table-fixed">
                    <thead className="bg-moss text-white uppercase font-bold text-[9px] tracking-wider">
                      <tr>
                        <th className="px-3 py-2">{t('legacy.Reader Name')}</th>
                        <th className="w-[5.5rem] px-1 py-2 text-center">{t('legacy.Books')}</th>
                        <th className="w-[5.75rem] px-1 py-2 text-right no-print">{t('legacy.Action')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sand/30 font-medium text-charcoal">
                      {(() => {
                        const q = searchQuery.toLowerCase().trim();
                        const visiblePersons = (appData.people || []).filter((p) => {
                          const allRecs = p.records || [];
                          const matchesQ = !q || p.name.toLowerCase().includes(q) || (p.phone || '').includes(q) || allRecs.some(r => (r.title || '').toLowerCase().includes(q));
                          if (!matchesQ) return false;
                          if (personStatusFilter === 'ALL') return true;
                          return allRecs.some(r => String(r.personStatus || '').toUpperCase() === personStatusFilter.toUpperCase());
                        });

                        if (visiblePersons.length === 0) {
                          return (
                            <tr>
                              <td colSpan="3" className="text-center py-8 text-stone-400 text-xs">
                                {t('legacy.No reader records found for this status filter.')}
                              </td>
                            </tr>
                          );
                        }

                        return visiblePersons.map((p) => {
                          const totalBooksCount = (p.records || []).length;
                          const holdingCount = (p.records || []).filter(r => String(r.personStatus || '').toUpperCase() === 'HOLDING').length;

                          return (
                            <tr key={p.name} className="hover:bg-sand/10 transition-colors" onClick={() => { setSelectedPerson(p); setActiveTab('personDetail'); }}>
                              <td className="px-3 py-2.5">
                                <button type="button" data-pdf-text className="block w-full truncate text-left font-extrabold text-xs text-charcoal">{p.name}</button>
                                <p className="text-[9px] text-stone-500 truncate">{p.phone || t('legacy.No mobile')} • {p.address || t('legacy.No address')}</p>
                              </td>
                              <td className="px-2 py-2.5 text-center">
                                <span className={`whitespace-nowrap text-[9px] font-black px-2 py-0.5 rounded-full ${holdingCount > 0 ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-stone-100 text-stone-700'}`}>
                                  {t(totalBooksCount === 1 ? 'counts.book' : 'counts.books', { count: formatKpiNumber(totalBooksCount) })}
                                </span>
                              </td>
                              <td className="px-0.5 py-1 text-right no-print">
                                <div className="flex items-center justify-end gap-0" onClick={event => event.stopPropagation()}>
                                  {p.phone && (
                                    <button onClick={() => handleDirectDial(p.phone)} className="grid h-9 w-7 shrink-0 place-items-center text-xs text-emerald-700 active:scale-90" title={t('legacy.Call')} aria-label={t('legacy.Call')}>
                                      <i className="fa-solid fa-phone"></i>
                                    </button>
                                  )}
                                  <button
                                    onClick={() => setPersonModal({ isNew: false, person: p })}
                                    className="grid h-9 w-7 shrink-0 place-items-center text-xs text-forest active:scale-90"
                                    title={t('legacy.Edit reader profile')} aria-label={t('legacy.Edit reader profile')}
                                  >
                                    <i className="fa-solid fa-pen"></i>
                                  </button>
                                  <button
                                    onClick={() => handleDeletePerson(p.name)}
                                    className="grid h-9 w-7 shrink-0 place-items-center text-xs text-rose-700 active:scale-90"
                                    title={t('legacy.Delete reader')} aria-label={t('legacy.Delete reader')}
                                  >
                                    <i className="fa-solid fa-trash"></i>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
              <BrandingFooter onCallDeveloper={() => handleDirectDial('917218838122')} />
            </div>
          )}

          {/* TAB 5: DEDICATED INDIVIDUAL PERSON PAGE */}
          {activeTab === 'personDetail' && selectedPerson && (
            <IndividualPersonPage
              person={(appData.people || []).find(p => p.name === selectedPerson.name) || selectedPerson}
              allBooks={appData.books}
              onBack={() => setActiveTab('persons')}
              onEditPerson={person => setPersonModal({ isNew: false, person })}
              onOpenBookJourney={(book) => { setSelectedBook(book); setActiveTab('bookDetail'); }}
              onEditBook={(book) => setBookModal({ isNew: false, book })}
              onSendReminder={(book, sendAll) => {
                const currentP = (appData.people || []).find(p => p.name === selectedPerson.name) || selectedPerson;
                if (sendAll) {
                  handleSendAllHoldingWhatsAppReminder(currentP);
                } else {
                  handleSendWhatsAppReminder(currentP.name, book);
                }
              }}
              onDirectDial={() => handleDirectDial(selectedPerson.phone)}
              onExportPdf={() => handleExportPdf('individual-person-report', `${selectedPerson.name}_Statement.pdf`, t('export.statement', { name: selectedPerson.name }))}
              onCallDeveloper={() => handleDirectDial('917218838122')}
            />
          )}

          {/* TAB 7: DEDICATED TAG VIEW (AUTHOR OR CATEGORY CONSOLIDATED MATCHING) */}
          {activeTab === 'tagView' && selectedTag && (
            <div className="space-y-3">
              <div className="no-print py-1 flex items-center justify-between">
                <button
                  onClick={() => { setActiveTab('books'); setSelectedTag(null); }}
                  className="text-xs font-black uppercase tracking-wider text-forest flex items-center space-x-1.5 active:opacity-70 transition-opacity"
                >
                  <i className="fa-solid fa-arrow-left text-sm"></i>
                  <span>{t('legacy.Back to Collections')}</span>
                </button>
                <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-forest text-alabaster border border-white/20">
                  {selectedTag.type === 'author' ? t('legacy.Author') : t('legacy.Category')}: {selectedTag.type === 'category' ? categoryLabel(selectedTag.value) : selectedTag.value}
                </span>
              </div>

              <div id="tag-books-table-export" className="bg-white rounded-xl border border-sand/50 shadow-sm overflow-hidden mb-4">
                <div className="flex justify-between items-center px-3 py-2 bg-stone-100 border-b border-sand/40">
                  <div>
                    <h2 className="text-xs font-black uppercase tracking-wider text-forest">
                      {selectedTag.type === 'category' ? categoryLabel(selectedTag.value) : selectedTag.value}
                    </h2>
                    <p className="text-[9px] text-stone-500">
                      {selectedTag.type === 'author' ? t('legacy.Books written by this author') : t('legacy.Books categorized under this genre')}
                    </p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handleExportPdf('tag-books-table-export', `${selectedTag.value.replace(/\s+/g, '_')}_Books.pdf`, t('export.books', { name: selectedTag.value }))}
                      className="text-stone-500 hover:text-forest p-1 rounded active:scale-90"
                      title={t('legacy.Export Table as PDF')}
                    >
                      <i className="fa-solid fa-share-nodes text-xs"></i>
                    </button>
                  </div>
                </div>

                <div className="overflow-hidden">
                  <table className="w-full text-left text-[11px] table-fixed">
                    <thead className="bg-moss text-white uppercase font-bold text-[9px] tracking-wider">
                      <tr>
                        <th className="px-2.5 py-2 w-[44%]">{t('legacy.Title & Details')}</th>
                        <th className="px-1.5 py-2 w-[19%]">{t('legacy.Initial Status')}</th>
                        <th className="px-1.5 py-2 w-[19%]">{t('legacy.Cur. Status')}</th>
                        <th className="px-2 py-2 w-[18%]">{t('legacy.Location')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sand/30 font-medium text-charcoal">
                      {(() => {
                        const tagBooks = (appData.books || []).filter(b =>
                          String(b[selectedTag.type] || '').trim().toLowerCase() === String(selectedTag.value).trim().toLowerCase()
                        );
                        if (tagBooks.length === 0) {
                          return <tr><td colSpan="4" className="text-center py-8 text-stone-400 text-xs">{t('legacy.No matching records')}</td></tr>;
                        }
                        return tagBooks.map(b => (
                          <tr
                            key={b.id}
                            className="hover:bg-sand/15 transition-colors cursor-pointer active:bg-sand/25"
                            onClick={() => { setSelectedBook(b); setActiveTab('bookDetail'); }}
                            title={t('legacy.Click to view Book Journey')}
                          >
                            <td className="px-2.5 py-2">
                              <div className="flex items-center space-x-1 truncate">
                                <button
                                  onClick={(e) => handleCopyTitle(b.title, e)}
                                  className="text-stone-400 hover:text-forest active:scale-90 p-0.5 flex-none"
                                  title={t('legacy.Copy Title')}
                                >
                                  <i className="fa-regular fa-copy text-[9px]"></i>
                                </button>
                                <span className="font-extrabold text-[11px] truncate text-charcoal">{b.title}</span>
                              </div>
                              <p className="text-[9px] text-stone-500 truncate flex items-center space-x-1">
                                <button
                                  data-pdf-text
                                  onClick={(e) => handleOpenTagView('author', b.author, e)}
                                  className="hover:underline hover:text-forest truncate text-left"
                                >
                                  {b.author || t('legacy.Unknown')}
                                </button>
                                <span>•</span>
                                <button
                                  data-pdf-text
                                  onClick={(e) => handleOpenTagView('category', b.category, e)}
                                  className="text-forest font-bold hover:underline hover:text-ochre"
                                >
                                  {categoryLabel(b.category) || t('legacy.General')}
                                </button>
                              </p>
                            </td>
                            <td className="px-1.5 py-2 text-[10px]" onClick={(e) => { e.stopPropagation(); setBookModal({ isNew: false, book: b }); }}>
                              <p className="font-semibold text-stone-700 whitespace-normal break-words hover:text-ochre">{displayValue(b.initialStatus) || '-'}</p>
                              <p className="text-[8.5px] text-stone-500 font-medium">{formatDisplayDate(b.bookInDate)}</p>
                            </td>
                            <td className="px-1.5 py-2" onClick={(e) => { e.stopPropagation(); setStatusModal({ book: b }); }}>
                              <span className={`text-[8.5px] uppercase tracking-wide leading-tight hover:underline ${getStatusBadgeStyle(b.currentStatus)}`}>
                                {displayStatus(b.currentStatus)}
                              </span>
                              <p className="text-[8.5px] text-stone-500 font-medium">{formatDisplayDate(b.eventDate)}</p>
                            </td>
                            <td className="px-2 py-2 text-[10px]">
                              <span className="font-bold text-stone-700 truncate block">{displayValue(b.location)}</span>
                              {b.person && <p className="text-[8px] text-forest truncate">@{b.person}</p>}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
              <BrandingFooter onCallDeveloper={() => handleDirectDial('917218838122')} />
            </div>
          )}

          {/* TAB 6: DEDICATED SINGLE BOOK JOURNEY & LIFECYCLE TIMELINE PAGE */}
          {activeTab === 'bookDetail' && selectedBook && (
            <BookJourneyPage
              onUpdated={setAppData}
              book={(appData.books || []).find(b => b.id === selectedBook.id) || selectedBook}
              onEditDetails={() => setBookModal({ isNew: false, book: (appData.books || []).find(b => b.id === selectedBook.id) || selectedBook })}
              onEditStatus={() => setStatusModal({ book: (appData.books || []).find(b => b.id === selectedBook.id) || selectedBook })}
              onNavigateToPerson={(personName) => {
                const foundP = (appData.people || []).find(p => String(p.name || '').toLowerCase() === String(personName || '').toLowerCase());
                if (foundP) {
                  setSelectedPerson(foundP);
                  setActiveTab('personDetail');
                } else {
                  alert(t('values.Reader missing', {name: personName}));
                }
              }}
              onExportPdf={() => handleExportPdf('book-journey-report', `${selectedBook.title.replace(/\s+/g, '_')}_Journey.pdf`, t('export.journey', { name: selectedBook.title }))}
              onCallDeveloper={() => handleDirectDial('917218838122')}
              onCopyTitle={handleCopyTitle}
              onOpenTag={handleOpenTagView}
            />
          )}
        </div>
      </div>

      <div className="system-footer-fill" />
      <nav aria-label={t('nav.primary')} className="floating-library-nav fixed z-40 mx-auto flex max-w-xl items-center gap-2">
        <div className="grid h-14 min-w-0 flex-1 grid-cols-5 items-stretch rounded-full bg-[#183531] p-1 text-white shadow-lg">
          {[
            ['home', 'house', 'legacy.Home'],
            ['books', 'book-bookmark', 'legacy.Books'],
            ['persons', 'users', 'legacy.Persons'],
            ['wishlist', 'bookmark', 'legacy.Wishlist'],
            ['readingYear', 'clock-rotate-left', 'nav.history'],
          ].map(([tab, icon, label]) => {
            const selected = activeTab === tab || (tab === 'persons' && activeTab === 'personDetail') ||
              (tab === 'books' && ['bookDetail', 'tagView'].includes(activeTab));
            return <button type="button" key={tab} aria-current={selected ? 'page' : undefined} onClick={() => setActiveTab(tab)}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-full ${selected ? 'bg-teal-400/[.16] font-bold text-teal-100' : 'text-white/85'}`}>
              <i aria-hidden="true" className={`fa-solid fa-${icon} text-[18px]`} />
              <span className="whitespace-nowrap text-[10px] leading-none">{t(label)}</span>
            </button>;
          })}
        </div>
        <button type="button" onClick={() => setBookModal({ isNew: true, book: {} })} aria-label={t('legacy.New Entry')}
          className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#14B8A6] to-[#0F766E] text-2xl text-white shadow-lg active:scale-95">
          <i aria-hidden="true" className="fa-solid fa-plus" />
        </button>
      </nav>

      {/* MID-CENTER MODALS WITH EXPLICIT FEEDBACK */}
      {bookModal && (
        <BookDetailsModal key={bookModal.shortcutKey}
          authors={authorNames}
          people={appData.people}
          isNew={bookModal.isNew}
          initial={bookModal.book}
          skipInitialLookup={bookModal.skipInitialLookup}
          initialEdition={bookModal.edition}
          config={appData.config}
          onAddReader={() => setPersonModal({ isNew: true, person: {} })}
          onClose={() => setBookModal(null)}
          onSuccess={(payload) => {
            setBookModal(null);
            if (payload) setAppData(payload);
            else fetchData();
            triggerStatus(bookModal.isNew ? 'New book added!' : 'Book details saved!', true);
          }}
        />
      )}
      {statusModal && (
        <StatusUpdateModal
          book={statusModal.book}
          people={appData.people}
          config={appData.config}
          onAddReader={() => setPersonModal({ isNew: true, person: {} })}
          onClose={() => setStatusModal(null)}
          onSuccess={(payload) => {
            setStatusModal(null);
            if (payload) setAppData(payload);
            else fetchData();
            triggerStatus('Status & custody updated!', true);
          }}
        />
      )}
      {personModal && (
        <PersonFormModal
          isNew={personModal.isNew}
          initial={personModal.person}
          onClose={() => setPersonModal(null)}
          onSuccess={(payload, savedName) => {
            setPersonModal(null);
            if (payload) setAppData(payload);
            else fetchData();
            if (!personModal.isNew && selectedPerson?.name === personModal.person.name) {
              const updatedReader = payload?.people?.find(person => person.name === savedName);
              if (updatedReader) setSelectedPerson(updatedReader);
            }
            triggerStatus(personModal.isNew ? 'Reader added!' : 'Reader updated!', true);
          }}
        />
      )}
      {adminConfigModal && (
        <AdminConfigModal
          type={adminConfigModal.type}
          records={[...(appData.books || []), ...(appData.wishlist || [])]}
          config={appData.config}
          onClose={() => setAdminConfigModal(null)}
          onSuccess={(payload) => {
            setAdminConfigModal(null);
            if (payload) setAppData(payload);
            else fetchData();
            triggerStatus('Configuration saved!', true);
          }}
        />
      )}

      {wishlistModal && (
        <WishlistFormModal key={wishlistModal.shortcutKey}
          authors={authorNames}
          isNew={wishlistModal.isNew}
          initial={wishlistModal.item}
          config={appData.config}
          onClose={() => setWishlistModal(null)}
          onSuccess={(payload) => {
            setWishlistModal(null);
            if (payload) setAppData(payload);
            else fetchData();
            triggerStatus(wishlistModal.isNew ? 'Wishlist book added!' : 'Wishlist item updated!', true);
          }}
        />
      )}

      {/* Styled In-App Restore Confirmation Modal */}
      {restoreConfirmFile && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-fade-in">
          <div className="bg-white w-full max-w-sm rounded-xl p-5 shadow-2xl border border-sand/40 space-y-3">
            <div className="flex items-center space-x-2.5 text-rose-700">
              <i className="fa-solid fa-triangle-exclamation text-xl"></i>
              <h3 className="text-sm font-black uppercase tracking-wide">{t('legacy.Restore Database')}</h3>
            </div>
            <p className="text-xs text-charcoal font-medium">
              <b>{restoreConfirmFile.fileName}</b> · {t('values.Restoring this file will replace your library.')}
            </p>
            <p className="rounded-lg bg-sand/20 p-2 text-xs font-bold text-forest">
              {t('legacy.Backup contents: {{books}} books, {{people}} readers, and {{wishlist}} wishlist items.', {
                books: restoreConfirmFile.counts.books,
                people: restoreConfirmFile.counts.people,
                wishlist: restoreConfirmFile.counts.wishlist
              })}
            </p>
            <p className="text-[11px] text-stone-500 italic">
              {t('legacy.Are you sure you want to proceed with this restore operation?')}
            </p>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                onClick={() => { setRestoreConfirmFile(null); if (backupFileInputRef.current) backupFileInputRef.current.value = ''; }}
                className="px-3 py-1.5 bg-stone-100 text-stone-700 text-xs font-bold rounded-lg hover:bg-stone-200 active:scale-95"
              >
                {t('legacy.Cancel')}
              </button>
              <button
                onClick={executeRestore}
                className="px-4 py-1.5 bg-rose-700 text-white text-xs font-black rounded-lg hover:bg-rose-800 active:scale-95 shadow-sm"
              >
                {t('legacy.Yes, Restore')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
