import React, { useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { useTranslation } from '../../i18n/useTranslation';
import { getDeviceContacts, requestContactsPermission } from '../../native/contacts';
import { openDeviceSettings } from '../../native/deviceSettings';
import { libraryApi } from '../../native/libraryApi';

const normalize = value => value.normalize('NFKC').toLocaleLowerCase().trim().replace(/\s+/g,' ');

export default function PersonFormModal({ isNew, initial, onClose, onSuccess, onNotifications, onBackup, onMenu }) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial.name || '');
  const [phone, setPhone] = useState(initial.phone || '');
  const [address, setAddress] = useState(initial.address || '');
  const [match, setMatch] = useState(false);
  const [directory, setDirectory] = useState({ contacts: [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const refresh = async (force = false) => {
      try { const next = await getDeviceContacts({ refresh: force }); if (active && next) setDirectory(next); }
      catch { if (active) setDirectory({ contacts: [], permission: 'denied' }); }
    };
    refresh();
    const resume = App.addListener('resume', () => refresh(true));
    return () => { active = false; resume.then(handle => handle.remove()).catch(()=>{}); };
  }, []);
  const term = normalize(name);
  const suggestions = match && term ? directory.contacts
    .map(contact=>({...contact, normalized:normalize(contact.name)}))
    .filter(contact=>term.split(' ').every(token=>contact.normalized.includes(token)))
    .sort((a,b)=>Number(b.normalized.startsWith(term))-Number(a.normalized.startsWith(term)) || a.name.localeCompare(b.name)).slice(0,8) : [];

  async function grant() {
    try {
      if (directory.permission === 'denied') await openDeviceSettings('contacts');
      else {
        await requestContactsPermission();
        const next = await getDeviceContacts();
        if (next) setDirectory(next);
      }
    } catch { setError(t('legacy.Unable to read device contacts.')); }
  }

  async function save(event) {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      const payload = await libraryApi.updatePerson({ isNew, oldName: initial.name || '', name: name.trim(), phone, address, email:initial.email || '' });
      onSuccess(payload,name.trim());
    } catch (failure) { setError(t('values.Could not save: {{error}}',{error:failure.message}));setSaving(false); }
  }
  return <section className="device-page z-[60]" aria-labelledby="reader-title">
    <header className="edition-header flex items-center gap-2 px-3 pb-2 pt-[calc(var(--safe-top)+.5rem)]">
      <button type="button" className="page-header-action" aria-label={t('common.back')} onClick={onClose}>←</button>
      <h1 id="reader-title" className="flex-1 font-black">{t(isNew?'legacy.Add Reader Profile':'legacy.Edit Reader Profile')}</h1>
      <button type="button" className="page-header-action" aria-label={t('premium.cloud')} onClick={onBackup}><i className="fa-solid fa-cloud-arrow-up"/></button>
      <button type="button" className="page-header-action" aria-label={t('legacy.Notifications')} onClick={onNotifications}><i className="fa-regular fa-bell"/></button>
      <button type="button" className="page-header-action" aria-label={t('legacy.Open Menu')} onClick={onMenu}><i className="fa-solid fa-bars"/></button>
    </header>
    <form onSubmit={save} className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 overflow-y-auto p-4 pb-[calc(1.5rem+var(--safe-bottom))]">
      <label className="edition-field">{t('legacy.Name')} *<input required value={name} onChange={event=>{setName(event.target.value);setMatch(true);}} autoComplete="off"/></label>
      {suggestions.length>0 && <ul className="divide-y rounded-xl bg-white px-3 shadow-sm">{suggestions.map(({name,phone},i)=><li key={i}><button type="button" className="flex w-full items-center gap-3 py-2 text-left" onClick={()=>{setName(name);if(phone)setPhone(phone);setMatch(false);}}><i aria-hidden="true" className="fa-solid fa-address-book text-teal-700"/><span><strong className="block">{name}</strong><small>{phone||t('legacy.No phone number')}</small></span></button></li>)}</ul>}
      {match && term && directory.permission && !['granted','unavailable'].includes(directory.permission) && <button type="button" className="search-shortcut self-start" onClick={grant}>{t('readerPage.enableContacts')}</button>}
      <label className="edition-field">{t('legacy.Phone')}<input type="tel" value={phone} onChange={event=>setPhone(event.target.value)}/></label>
      <label className="edition-field">{t('legacy.Address')}<textarea rows="2" value={address} onChange={event=>setAddress(event.target.value)}/></label>
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      <button type="submit" disabled={saving} className="edition-submit rounded-full">{t('readerPage.save')}</button>
    </form>
  </section>;
}
