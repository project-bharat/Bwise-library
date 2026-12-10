import { Capacitor, registerPlugin } from '@capacitor/core';

const contacts = registerPlugin('LibraryContacts');
let index = [];
let loaded = false;
let generation = 0;

export async function getDeviceContacts({ refresh = false } = {}) {
  if (Capacitor.getPlatform() !== 'android') return { permission: 'unavailable', contacts: [] };
  const request = ++generation;
  const { contacts: permission } = await contacts.checkPermissions();
  if (request !== generation) return null;
  if (permission !== 'granted') {
    index = [];
    loaded = false;
    return { permission, contacts: index };
  }
  if (refresh || !loaded) {
    const result = await contacts.getContacts({ projection: { name: true, phones: true } });
    if (request !== generation) return null;
    index = result.contacts.map(contact => ({
      name: String(contact.name?.display || contact.displayName || [contact.name?.given,contact.name?.middle,contact.name?.family].filter(Boolean).join(' ')).trim(),
      phone: (contact.phones || []).find(phone => phone.isPrimary && phone.number)?.number ||
        (contact.phones || []).find(phone => phone.number)?.number || '',
    })).filter(contact => contact.name);
    loaded = true;
  }
  return { permission, contacts: index };
}

export async function requestContactsPermission() {
  const result = await contacts.requestPermissions();
  if (result.contacts === 'granted') await getDeviceContacts({ refresh: true });
  return result;
}
