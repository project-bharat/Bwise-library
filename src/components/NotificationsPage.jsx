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
  const cover=book=><img alt="" src={book.coverData||'/brand-white.png'} className={'h-16 w-11 shrink-0 rounded-md '+(book.coverData?'object-cover':'bg-teal-800 p-2 object-contain')}/>;
  return <section className={'device-page z-[70] notification-page '+(closing?'notification-exit':'')} aria-labelledby="notifications-title">
    <header className="edition-header flex items-center gap-2 px-3 pb-2 pt-[calc(var(--safe-top)+.5rem)]">
      <button type="button" className="page-header-action" onClick={()=>setClosing(true)} aria-label={t('common.back')}>←</button>
      <h1 id="notifications-title" className="text-lg font-black">{t('legacy.Notifications')}</h1>
    </header>
    <div className="mx-auto w-full max-w-lg flex-1 space-y-4 overflow-y-auto p-4 pb-[calc(1rem+var(--safe-bottom))]">
      {permission && permission!=='granted' && <div className="rounded-xl bg-teal-100 p-4"><p>{t('notificationPage.permission')}</p><button type="button" className="edition-submit mt-2 px-4" onClick={request}>{t('notificationPage.enable')}</button></div>}
      <section className="rounded-xl bg-white p-4">
        <div className="flex items-center justify-between gap-2"><h2 className="font-black">{t('notificationPage.reminders')}</h2><button type="button" className="search-shortcut" onClick={()=>{const id=nextReadingReminderId(reminders);if(id)setEditing({id,time:'09:00',label:'',enabled:true});}}>{t('notificationPage.add')}</button></div>
        {reminders.map(item=><div key={item.id} className="mt-2 flex items-center gap-3 border-t pt-2">
          <button type="button" className="flex-1 text-left" onClick={()=>setEditing(item)}><strong>{item.label||t('setup.morningTitle')}</strong><span className="block text-sm">{item.time}</span></button>
          <input type="checkbox" aria-label={item.label||t('setup.morningTitle')} disabled={busy} checked={item.enabled} onChange={event=>save(reminders.map(r=>r.id===item.id?{...r,enabled:event.target.checked}:r))}/>
        </div>)}
        {editing && <form className="mt-3 grid gap-2" onSubmit={event=>{event.preventDefault();save([...reminders.filter(r=>r.id!==editing.id),{...editing,label:editing.label.trim()}].sort((a,b)=>a.time.localeCompare(b.time)));}}>
          <label className="edition-field">{t('notificationPage.label')}<input maxLength={80} value={editing.label} onChange={event=>setEditing({...editing,label:event.target.value})}/></label>
          <label className="edition-field">{t('notificationPage.time')}<input required type="time" value={editing.time} onChange={event=>setEditing({...editing,time:event.target.value})}/></label>
          <div className="flex flex-wrap gap-2"><button className="edition-submit px-4" disabled={busy}>{t('meta.save')}</button><button type="button" onClick={()=>setEditing(null)}>{t('meta.cancel')}</button>
            {reminders.some(r=>r.id===editing.id)&&<button type="button" disabled={busy} onClick={()=>save(reminders.filter(r=>r.id!==editing.id))}>{t('common.delete')}</button>}</div>
        </form>}
      </section>
      {due.map(({book,dueLabel})=><article key={book.id} className="flex gap-3 rounded-xl bg-white p-3">{cover(book)}<div className="min-w-0 flex-1"><strong>{book.title}</strong><p className="text-sm">{book.person} · {dueLabel}</p><div className="mt-1 flex gap-3 text-sm font-bold"><button type="button" onClick={()=>onBook(book)}>{t('notificationPage.view')}</button><button type="button" onClick={()=>onRemind(book)}><i className="fa-brands fa-whatsapp mr-1"/>{t('legacy.Remind')}</button></div></div></article>)}
      {suggestions.map(book=><article key={book.lookupId||book.isbn||book.title} className="flex gap-3 rounded-xl bg-white p-3">{cover(book)}<div className="min-w-0 flex-1"><strong>{book.title}</strong><p className="text-sm">{book.author}</p><div className="mt-1 flex gap-3 text-sm font-bold"><button type="button" onClick={()=>setPreview(book)}>{t('notificationPage.view')}</button><button type="button" onClick={()=>onWishlist(book).catch(()=>setError(true))}>{t('legacy.Wishlist')}</button></div></div></article>)}
      {!due.length&&!suggestions.length&&<p className="text-sm">{t('legacy.You’re all caught up.')}</p>}
      {error&&<p role="alert" className="text-rose-800">{t('notificationPage.error')}</p>}
    </div>
    {preview&&<EditionDetails edition={preview} onClose={()=>setPreview(null)} extraAction={<button type="button" className="edition-submit mt-3 w-full" onClick={()=>onWishlist(preview).then(()=>setPreview(null)).catch(()=>setError(true))}>{t('legacy.Wishlist')}</button>}/>}
  </section>;
}
