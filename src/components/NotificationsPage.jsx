import React, { useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { useTranslation } from '../i18n/useTranslation';
import { isNative } from '../native/storage';
import { openDeviceSettings } from '../native/deviceSettings';
import { nextReadingReminderId } from '../native/dueNotifications';
import EditionDetails from './modals/EditionDetails';

export default function NotificationsPage({ reminders, onSave, due, suggestions, onBack, onBook, onRemind, onWishlist, onPermissionChange }) {
  const { t } = useTranslation();
  const [permission,setPermission]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const [editing,setEditing]=useState(null);
  const [preview,setPreview]=useState(null);
  const [closing,setClosing]=useState(false);
  useEffect(()=>{
    if(!isNative()) return;
    let active=true;
    const refresh=()=>LocalNotifications.checkPermissions().then(result=>{if(active)setPermission(result.display);}).catch(()=>{});
    refresh();
    const listener=App.addListener('resume',refresh);
    return ()=>{active=false;listener.then(handle=>handle.remove()).catch(()=>{});};
  },[]);
  useEffect(()=>{
    if(!closing)return;
    const timer=setTimeout(onBack,200);
    return ()=>clearTimeout(timer);
  },[closing,onBack]);
  useEffect(()=>{
    const back=event=>{if(!preview){event.preventDefault();setClosing(true);}};
    window.addEventListener('bwise-edition-back',back);
    return ()=>window.removeEventListener('bwise-edition-back',back);
  },[preview]);
  async function request() {
    try {
      if(permission==='denied') await openDeviceSettings('notifications');
      else {
        const result=await LocalNotifications.requestPermissions();
        setPermission(result.display);
        onPermissionChange();
      }
    } catch {setError(true);}
  }
  async function save(next) {
    if(busy)return;
    setBusy(true);
    setError(false);
    try {await onSave(next);setEditing(null);}
    catch {setError(true);}
    finally {setBusy(false);}
  }
  return <section className={'device-page z-[70] notification-page '+(closing?'notification-exit':'')} aria-labelledby="notifications-title">
    <header className="edition-header flex items-center gap-2 px-3 pb-2 pt-[calc(var(--safe-top)+.5rem)]">
      <button type="button" className="page-header-action" onClick={()=>setClosing(true)} aria-label={t('common.back')}>←</button>
      <h1 id="notifications-title" className="min-w-0 flex-1 text-lg font-black">{t('legacy.Notifications')}</h1>
      <i aria-hidden="true" className="fa-regular fa-bell mr-2 text-teal-100/70"/>
    </header>
    <div className="mx-auto w-full max-w-lg flex-1 space-y-4 overflow-y-auto p-4 pb-[calc(1rem+var(--safe-bottom))]">
      {permission && permission !== 'granted' && (
        <section className="notification-permission">
          <span className="notification-permission-icon"><i aria-hidden="true" className="fa-solid fa-bell"/></span>
          <div className="min-w-0">
            <p>{t('notificationPage.permission')}</p>
            <button type="button" className="notification-action" onClick={request}>
              <i aria-hidden="true" className="fa-solid fa-bell"/>
              {t('notificationPage.enable')}
              <i aria-hidden="true" className="fa-solid fa-arrow-right"/>
            </button>
          </div>
        </section>
      )}
      <section className="notification-card overflow-hidden">
        <header className="notification-reminders-header">
          <h2><i aria-hidden="true" className="fa-regular fa-clock"/>{t('notificationPage.reminders')}</h2>
          <button type="button" className="notification-action notification-action-primary" onClick={()=>{
            const id=nextReadingReminderId(reminders);
            if(id) setEditing({id,time:'09:00',label:'',enabled:true});
          }}><i aria-hidden="true" className="fa-solid fa-plus"/>{t('notificationPage.add')}</button>
        </header>
        {reminders.map(item=>(
          <div key={item.id} className="notification-reminder-row">
            <button type="button" className="min-w-0 flex-1 break-words text-left" onClick={()=>setEditing(item)}>
              <strong className="block">{item.label || t('setup.morningTitle')}</strong>
              <span className="notification-time"><i aria-hidden="true" className="fa-regular fa-clock"/>{item.time}</span>
            </button>
            <input className="notification-toggle" type="checkbox" aria-label={item.label || t('setup.morningTitle')}
              disabled={busy} checked={item.enabled}
              onChange={event=>save(reminders.map(reminder=>reminder.id===item.id ? {...reminder,enabled:event.target.checked} : reminder))}/>
          </div>
        ))}
        {editing && <form className="grid gap-2 border-t border-teal-100 p-3" onSubmit={event=>{event.preventDefault();save([...reminders.filter(r=>r.id!==editing.id),{...editing,label:editing.label.trim()}].sort((a,b)=>a.time.localeCompare(b.time)));}}>
          <label className="edition-field">{t('notificationPage.label')}<input maxLength={80} value={editing.label} onChange={event=>setEditing({...editing,label:event.target.value})}/></label>
          <label className="edition-field">{t('notificationPage.time')}<input required type="time" value={editing.time} onChange={event=>setEditing({...editing,time:event.target.value})}/></label>
          <div className="flex flex-wrap gap-2"><button className="edition-submit px-4" disabled={busy}>{t('meta.save')}</button><button type="button" onClick={()=>setEditing(null)}>{t('meta.cancel')}</button>
            {reminders.some(r=>r.id===editing.id)&&<button type="button" disabled={busy} onClick={()=>save(reminders.filter(r=>r.id!==editing.id))}>{t('common.delete')}</button>}</div>
        </form>}
      </section>
      {due.length > 0 && (
        <section className="space-y-2">
          <h2 className="notification-section-title"><i aria-hidden="true" className="fa-regular fa-calendar"/>{t('counts.dueLoans',{count:due.length})}</h2>
          {due.map(({book,dueLabel})=>(
            <NotificationBookCard key={book.id} book={book} subtitle={book.person} status={dueLabel}
              onView={()=>onBook(book)} viewLabel={t('notificationPage.view')}
              onAction={()=>onRemind(book)} actionLabel={t('legacy.Remind')} icon="fa-brands fa-whatsapp"/>
          ))}
        </section>
      )}
      {suggestions.length > 0 && (
        <section className="space-y-2">
          <h2 className="notification-section-title"><i aria-hidden="true" className="fa-solid fa-book-open-reader"/>{t('notificationPage.suggestions')}</h2>
          {suggestions.map(book=>(
            <NotificationBookCard key={book.lookupId || book.isbn || book.title} book={book} subtitle={book.author}
              onView={()=>setPreview(book)} viewLabel={t('notificationPage.view')}
              onAction={()=>onWishlist(book).catch(()=>setError(true))} actionLabel={t('legacy.Wishlist')} icon="fa-solid fa-heart-circle-plus"/>
          ))}
        </section>
      )}
      {!due.length&&!suggestions.length&&<p className="text-sm">{t('legacy.You’re all caught up.')}</p>}
      {error&&<p role="alert" className="text-rose-800">{t('notificationPage.error')}</p>}
    </div>
    {preview&&<EditionDetails edition={preview} onClose={()=>setPreview(null)} extraAction={<button type="button" className="edition-submit mt-3 w-full" onClick={()=>onWishlist(preview).then(()=>setPreview(null)).catch(()=>setError(true))}>{t('legacy.Wishlist')}</button>}/>}
  </section>;
}

function NotificationBookCard({ book, subtitle, status, onView, viewLabel, onAction, actionLabel, icon }) {
  const coverClass = book.coverData ? 'object-cover' : 'bg-teal-800 object-contain p-2';
  return (
    <article className="notification-card flex gap-3 p-3">
      <img alt="" src={book.coverData || '/brand-white.png'} className={'h-[3.75rem] w-11 shrink-0 rounded-md '+coverClass}/>
      <div className="min-w-0 flex-1">
        <h3 className="break-words font-black leading-tight">{book.title}</h3>
        {subtitle && <p className="mt-0.5 break-words text-sm">{subtitle}</p>}
        {status && <p className="mt-0.5 text-sm font-bold text-rose-800">{status}</p>}
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          <button type="button" className="notification-action" onClick={onView}>{viewLabel}</button>
          <button type="button" className="notification-action notification-action-primary" onClick={onAction}>
            <i aria-hidden="true" className={icon}/>{actionLabel}
          </button>
        </div>
      </div>
    </article>
  );
}
