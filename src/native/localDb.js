import { sameEdition, suggestionId } from '../recommendations';
import { catalogCategories, canonicalCategory, categoryLabel } from '../genres';
import { mergeEditionTags } from '../editionFields';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { getItemStrict } from './storage';
import { getLocalDateKey, EMPTY_INITIAL_DATA } from '../utils';
import { parseFullBackup, validateBackupPayload } from './backupFormat';
import { validateAnnualReadingGoal } from '../utils/progress';

const DATA_FILE = 'bwise-library-data.json';
const BACKUP_FILE = `${DATA_FILE}.bak`;
const TEMP_FILE = `${DATA_FILE}.tmp`;
const LEGACY_CACHE_KEY = 'bwise_payload_cache_v1';
let writeQueue = Promise.resolve();
let mutationQueue = Promise.resolve();

const clone = (value) => JSON.parse(JSON.stringify(value));

function normalizePayload(value) {
  const source = value && typeof value === 'object' ? value : {};
  const config = { ...clone(EMPTY_INITIAL_DATA.config), ...source.config };
  config.locations = [...new Set([
    ...EMPTY_INITIAL_DATA.config.locations,
    ...(Array.isArray(config.locations) ? config.locations : []).filter(location => typeof location === 'string' && !/^R\d+\/\d+$/i.test(location.trim()))
  ])];
  if (!config.genreCatalogVersion) {
    config.categories = [...new Set([...(config.categories || []), ...catalogCategories])];
    config.genreCatalogVersion = 1;
  }
  const year = new Date().getFullYear();
  const oldGoal = Number(globalThis.localStorage?.getItem('bwise-reading-goal-' + year));
  if (!config.readingGoal && oldGoal >= 1 && oldGoal <= 9999) config.readingGoal = { year, target: oldGoal };
  const books = Array.isArray(source.books) ? source.books : [];
  const readingCompletions = Array.isArray(source.readingCompletions) ? source.readingCompletions.filter(item => item?.bookId != null) : [];
  const known = new Set(readingCompletions.map(item => String(item.bookId)));
  for (const book of books) {
    if (!book?.id || (book.copyGroup && String(book.copyGroup)!==String(book.id)) || known.has(String(book.id))) continue;
    const entry = book.journey?.find?.(item => isFinishedReading(item?.readingStatus || item?.newStatus) && /^\d{4}-\d{2}-\d{2}/.test(item.changeDate));
    if (entry || isFinishedReading(book.readingStatus)) {
      readingCompletions.push({ bookId: book.id, completedAt: entry?.changeDate.slice(0, 10) || '', legacy: !entry });
      known.add(String(book.id));
    }
  }
  return {
    ...clone(EMPTY_INITIAL_DATA),
    ...source,
    schemaVersion: Math.max(2, Number(source.schemaVersion) || 1),
    status: 'success',
    offline: false,
    config,
    books,
    people: Array.isArray(source.people) ? source.people : [],
    wishlist: Array.isArray(source.wishlist) ? source.wishlist : [],
    readingCompletions
  };
}

function isFinishedReading(status) {
  return ['FINISHED', 'DONE'].includes(String(status || '').toUpperCase());
}

function dataFilename(suffix) {
  return `${DATA_FILE}.${suffix}-${new Date().toISOString().replace(/[:.]/g, '-')}`;
}

async function fileExists(path) {
  if (!Capacitor.isNativePlatform()) {
    return window.localStorage.getItem(path) !== null;
  }
  const { files } = await Filesystem.readdir({ path: '', directory: Directory.Data });
  return (files || []).some(file => file.name === path);
}

async function readStoredFile(path) {
  if (!Capacitor.isNativePlatform()) return window.localStorage.getItem(path);
  if (!(await fileExists(path))) return null;
  const result = await Filesystem.readFile({ path, directory: Directory.Data, encoding: 'utf8' });
  return result.data;
}

async function writeStoredFile(path, text) {
  if (!Capacitor.isNativePlatform()) {
    window.localStorage.setItem(path, text);
    return;
  }

  await Filesystem.writeFile({
    path,
    directory: Directory.Data,
    data: text,
    encoding: 'utf8',
    recursive: true
  });
}

async function removeStoredFile(path) {
  if (!Capacitor.isNativePlatform()) {
    window.localStorage.removeItem(path);
    return;
  }
  if (await fileExists(path)) await Filesystem.deleteFile({ path, directory: Directory.Data });
}

function validateStoredPayload(raw) {
  return normalizePayload(validateBackupPayload(JSON.parse(raw)));
}

async function quarantineStoredFile(raw) {
  await writeStoredFile(dataFilename('corrupt'), raw);
}

async function replacePayloadFile(serialized, rotateBackup) {
  await writeStoredFile(TEMP_FILE, serialized);
  const current = await readStoredFile(DATA_FILE);

  if (current !== null && rotateBackup) {
    let validCurrent = false;
    try {
      validateStoredPayload(current);
      validCurrent = true;
    } catch (_) {
      await quarantineStoredFile(current);
    }
    if (validCurrent) await writeStoredFile(BACKUP_FILE, current);
  }

  try {
    await removeStoredFile(DATA_FILE);
    if (Capacitor.isNativePlatform()) {
      await Filesystem.rename({ from: TEMP_FILE, to: DATA_FILE, directory: Directory.Data });
    } else {
      const temporary = window.localStorage.getItem(TEMP_FILE);
      if (temporary === null) throw new Error('The temporary library snapshot is missing.');
      window.localStorage.setItem(DATA_FILE, temporary);
      window.localStorage.removeItem(TEMP_FILE);
    }
  } catch (error) {
    if (!(await fileExists(DATA_FILE))) {
      const backup = await readStoredFile(BACKUP_FILE);
      if (backup !== null) await writeStoredFile(DATA_FILE, backup);
    }
    throw error;
  }
}

async function persistPayload(payload, { rotateBackup = true } = {}) {
  const normalized = normalizePayload(payload);
  delete normalized.recoveryNotice;
  const serialized = JSON.stringify(normalized);
  writeQueue = writeQueue.catch(() => {}).then(() => replacePayloadFile(serialized, rotateBackup));
  await writeQueue;
}

async function loadPayload() {
  const raw = await readStoredFile(DATA_FILE);
  if (raw !== null) {
    try {
      const parsed = JSON.parse(raw);
      const payload = normalizePayload(validateBackupPayload(parsed));
      const needsMigration = Number(parsed.schemaVersion || 1) < 2 ||
        !Array.isArray(parsed.readingCompletions) ||
        payload.readingCompletions.length > parsed.readingCompletions.length;
      if (needsMigration) await persistPayload(payload);
      return payload;
    } catch (error) {
      await quarantineStoredFile(raw);
      const backup = await readStoredFile(BACKUP_FILE);
      if (backup === null) {
        throw new Error(`Library data is unreadable. A damaged copy was preserved; restore a backup to continue. ${error.message}`);
      }
      try {
        const recovered = validateStoredPayload(backup);
        await persistPayload(recovered, { rotateBackup: false });
        recovered.recoveryNotice = 'Recovered library from local backup';
        return recovered;
      } catch (backupError) {
        throw new Error(`Library data and its local backup are unreadable. Restore a verified backup to continue. ${backupError.message}`);
      }
    }
  }

  const backup = await readStoredFile(BACKUP_FILE);
  if (backup !== null) {
    try {
      const recovered = validateStoredPayload(backup);
      await persistPayload(recovered, { rotateBackup: false });
      recovered.recoveryNotice = 'Recovered library from local backup';
      return recovered;
    } catch (error) {
      throw new Error(`The local library backup is unreadable. Restore a verified backup to continue. ${error.message}`);
    }
  }

  const legacy = await getItemStrict(LEGACY_CACHE_KEY);
  if (legacy) {
    let migrated;
    try {
      migrated = validateStoredPayload(legacy);
    } catch (error) {
      throw new Error(`The previous local library cache is unreadable and was not replaced. ${error.message}`);
    }
    await persistPayload(migrated, { rotateBackup: false });
    return migrated;
  }

  const initial = normalizePayload(EMPTY_INITIAL_DATA);
  await persistPayload(initial, { rotateBackup: false });
  return initial;
}

function nextId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function recordFinishedBook(payload, book, completedAt) {
  const bookId = String(book.copyGroup || book.id || '');
  if (!bookId) return;
  const index = payload.readingCompletions.findIndex(item => String(item.bookId) === bookId);
  if (index >= 0) {
    const existing = payload.readingCompletions[index];
    if (completedAt && existing.completedAt !== completedAt) {
      payload.readingCompletions[index] = { ...existing, completedAt, legacy: false };
    }
    return;
  }
  payload.readingCompletions.push({ bookId, completedAt: completedAt || '' });
}

function rebuildPeople(payload) {
  const peopleByName = new Map();
  payload.people.forEach(person => {
    if (person && person.name) {
      const history = (Array.isArray(person.records) ? person.records : []).filter(record => record && !record.librarySnapshot);
      peopleByName.set(String(person.name).toLowerCase(), { ...person, records: history });
    }
  });

  payload.books.forEach(book => {
    const name = String(book.person || (String(book.personStatus || '').toLowerCase() === 'returned' ? book.prevPerson : '') || '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (!peopleByName.has(key)) peopleByName.set(key, { name, phone: '', address: '', email: '', records: [] });
    const person = peopleByName.get(key);
    // Older versions stored the current assignment alongside historical ledger rows.
    const previous = person.records.findIndex(record => !record.recordId && String(record.bookId || record.id) === String(book.id)
      && (record.eventDate === book.eventDate || String(record.personStatus).toLowerCase() === 'holding'));
    const snapshot = previous < 0 ? {} : person.records.splice(previous, 1)[0];
    person.records.push({
      ...snapshot,
      librarySnapshot: true,
      id: book.id,
      bookId: book.id,
      title: book.title,
      author: book.author,
      category: book.category,
      language: book.language,
      amount: book.amount,
      personStatus: book.personStatus || 'Holding',
      eventDate: book.eventDate,
      promiseReturnDate: book.promiseReturnDate || '',
      currentStatus: book.currentStatus,
      location: book.location
    });
  });

  for (const book of payload.books) {
    const lender = peopleByName.get(String(book.lender || '').trim().toLowerCase());
    if (!lender) continue;
    const returned = Boolean(book.lenderReturnedAt);
    lender.records.push({
      id: 'lender-' + book.id,
      bookId: book.id,
      librarySnapshot: true,
      loanDirection: 'inbound',
      title: book.title,
      author: book.author,
      category: book.category,
      language: book.language,
      amount: book.amount,
      personStatus: returned ? 'Returned' : 'Borrowed',
      eventDate: book.lenderReturnedAt || book.bookInDate,
      currentStatus: returned ? 'RETURNED' : 'BORROWED'
    });
  }

  payload.people = Array.from(peopleByName.values());
  return payload;
}

async function readLibrary() {
  const payload = await loadPayload();
  const result = clone(rebuildPeople(payload));
  if (payload.recoveryNotice) result.recoveryNotice = payload.recoveryNotice;
  return result;
}

// Reads may migrate or recover a snapshot, so serialize them with mutations.
export function getLocalPayload() {
  const result = mutationQueue.then(readLibrary);
  mutationQueue = result.catch(() => {});
  return result;
}

async function mutateLocalNow(method, args = []) {
  if (method === 'importFullBackup') {
    const restored = normalizePayload(parseFullBackup(String(args[0] || '')));
    rebuildPeople(restored);
    await persistPayload(restored);
    return clone(restored);
  }

  const payload = await loadPayload();
  const value = args[0];

  switch (method) {
    case 'getLibraryPayload':
      return clone(rebuildPeople(payload));

    case 'saveBook': {
      const { journeyNote = '', copyOf, wishlistId, ...book } = value || {};
      if (wishlistId != null) {
        const wishIndex = payload.wishlist.findIndex(item => String(item.id) === String(wishlistId));
        const wish = payload.wishlist[wishIndex];
        if (String(wish?.status || '').trim().toLowerCase() !== 'in possession') {
          throw new Error('Wishlist book is no longer in possession');
        }
        const { id, status, ...metadata } = wish;
        book.id = nextId('book');
        payload.books.push({
          ...metadata,
          id: book.id,
          currentStatus: 'COLLECTED',
          initialStatus: 'Purchased',
          initialReadingStatus: 'UNREAD',
          readingStatus: 'UNREAD',
          location: 'At Home',
          bookInDate: getLocalDateKey(),
          journey: []
        });
        payload.wishlist.splice(wishIndex, 1);
      }
      const index = payload.books.findIndex(item => String(item.id) === String(book.id) && book.id !== '');
      if (index >= 0) {
        const previous = payload.books[index];
        const merged = { ...previous, ...book, createdAt: previous.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
        const trackedFields = ['currentStatus', 'readingStatus', 'location', 'person', 'personStatus', 'promiseReturnDate', 'lender', 'lenderReturnedAt'];
        const changed = trackedFields.some(field =>
          String(previous[field] || '') !== String(merged[field] || '')
        );
        const journey = Array.isArray(previous.journey) ? [...previous.journey] : [];
        if (isFinishedReading(merged.readingStatus) && !isFinishedReading(previous.readingStatus)) {
          recordFinishedBook(payload, merged, merged.finishedAt || getLocalDateKey());
        }
        if (changed || journeyNote) {
          const today = getLocalDateKey();
          const reading = merged.readingStatus ? ` · Reading: ${merged.readingStatus}` : '';
          const borrower = merged.person ? ` · Reader: ${merged.person}` : '';
          const due = merged.promiseReturnDate ? ` · Due: ${merged.promiseReturnDate}` : '';
          journey.push({
            journeyId: nextId('journey'),
            changeDate: merged.eventDate || today,
            newStatus: merged.currentStatus || previous.currentStatus || 'Status Updated',
            lender: merged.lender || '',
            readingStatus: merged.readingStatus || '',
            location: merged.location || 'At Home',
            person: merged.person || '',
            personStatus: merged.personStatus || '',
            promiseReturnDate: merged.promiseReturnDate || '',
            notes: journeyNote || `Updated status to ${merged.currentStatus || 'current stage'}${reading}${borrower}${due}`
          });
        }
        if (previous.copyGroup && previous.readingStatus !== merged.readingStatus) {
          for (const sibling of payload.books) {
            if (sibling.id === previous.id || sibling.copyGroup !== previous.copyGroup) continue;
            sibling.readingStatus = merged.readingStatus;
            sibling.updatedAt = merged.updatedAt;
            sibling.journey = [...(sibling.journey || []), {
              journeyId: nextId('journey'), changeDate: merged.eventDate || getLocalDateKey(),
              readingStatus: merged.readingStatus, newStatus: sibling.currentStatus,
              location: sibling.location, person: sibling.person, lender: sibling.lender,
              personStatus: sibling.personStatus, promiseReturnDate: sibling.promiseReturnDate
            }];
          }
        }
        payload.books[index] = { ...merged, journey };
      } else {
        book.id = book.id || nextId('book');
        if (copyOf) {
          const original = payload.books.find(b => String(b.id) === String(copyOf));
          if (!original) throw new Error('Original copy unavailable');
          const group = original.copyGroup || original.id;
          original.copyGroup = group;
          original.copyNumber ||= 1;
          const siblings = payload.books.filter(b => b.copyGroup === group);
          book.copyGroup = group;
          book.copyNumber = Math.max(...siblings.map(b => b.copyNumber || 1)) + 1;
          book.readingStatus = original.readingStatus || 'UNREAD';
        }
        book.initialReadingStatus = book.readingStatus || 'UNREAD';
        book.createdAt ||= new Date().toISOString();
        book.updatedAt = new Date().toISOString();
        if (!copyOf && isFinishedReading(book.readingStatus)) recordFinishedBook(payload, book, book.finishedAt || getLocalDateKey());
        payload.books.push({ ...book, journey: Array.isArray(book.journey) ? book.journey : [] });
      }
      break;
    }

    case 'addNewBook': {
      const book = { ...(value || {}), id: (value && value.id) || nextId('book'), createdAt: value?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
      if (isFinishedReading(book.readingStatus)) recordFinishedBook(payload, book, book.finishedAt || getLocalDateKey());
      payload.books.push(book);
      break;
    }

    case 'updateBookStatus': {
      const book = value || {};
      const index = payload.books.findIndex(item => String(item.id) === String(book.id));
      if (index >= 0) {
        const previous = payload.books[index];
        const merged = { ...previous, ...book, createdAt: previous.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
        const trackedFields = ['currentStatus', 'readingStatus', 'location', 'person', 'personStatus', 'promiseReturnDate'];
        const changed = trackedFields.some(field =>
          String(previous[field] || '') !== String(merged[field] || '')
        );
        const journey = Array.isArray(previous.journey) ? [...previous.journey] : [];
        if (isFinishedReading(merged.readingStatus) && !isFinishedReading(previous.readingStatus)) {
          recordFinishedBook(payload, merged, merged.finishedAt || getLocalDateKey());
        }
        if (changed) {
          const today = getLocalDateKey();
          journey.push({
            journeyId: nextId('journey'),
            changeDate: merged.eventDate || today,
            newStatus: merged.currentStatus || previous.currentStatus || 'Status Updated',
            readingStatus: merged.readingStatus || '',
            location: merged.location || 'At Home',
            person: merged.person || '',
            personStatus: merged.personStatus || '',
            promiseReturnDate: merged.promiseReturnDate || '',
            notes: `Updated status to ${merged.currentStatus || 'current stage'}${merged.readingStatus ? ` · Reading: ${merged.readingStatus}` : ''}${merged.person ? ` · Reader: ${merged.person}` : ''}${merged.promiseReturnDate ? ` · Due: ${merged.promiseReturnDate}` : ''}`
          });
        }
        if (previous.copyGroup && previous.readingStatus !== merged.readingStatus) {
          for (const sibling of payload.books) {
            if (sibling.id === previous.id || sibling.copyGroup !== previous.copyGroup) continue;
            sibling.readingStatus = merged.readingStatus;
            sibling.updatedAt = merged.updatedAt;
            sibling.journey = [...(sibling.journey || []), {
              journeyId: nextId('journey'), changeDate: merged.eventDate || getLocalDateKey(),
              readingStatus: merged.readingStatus, newStatus: sibling.currentStatus,
              location: sibling.location, person: sibling.person, lender: sibling.lender,
              personStatus: sibling.personStatus, promiseReturnDate: sibling.promiseReturnDate
            }];
          }
        }
        payload.books[index] = { ...merged, journey };
      }
      break;
    }

    case 'deleteBook': {
      const id = typeof value === 'object' ? value.id : value;
      payload.books = payload.books.filter(book => String(book.id) !== String(id));
      break;
    }

    case 'initializeReadingReminders':
      payload.config.readingReminders ??= value;
      break;

    case 'saveReadingReminders':
      payload.config.readingReminders = value;
      break;

    case 'saveDiscoveryPreferences':
      payload.config.user_preferences = value;
      break;

    case 'toggleSuggestionLike': {
      const likes = payload.config.suggestionLikes || [];
      const id = suggestionId(value);
      const {isbn,title,author,category,language,lookupId,subjects}=value;
      payload.config.suggestionLikes = likes.some(book=>suggestionId(book)===id)
        ? likes.filter(book=>suggestionId(book)!==id)
        : [...likes,{isbn,title,author,category,language,lookupId,subjects,signal_type:'LIKE',timestamp:new Date().toISOString()}];
      break;
    }

    case 'saveWishlistBook': {
      const {preventDuplicate,...item} = value || {};
      if(preventDuplicate && payload.wishlist.some(book=>sameEdition(book,item))) return clone(payload);
      const index = payload.wishlist.findIndex(record => String(record.id) === String(item.id) && item.id !== '');
      const rawStatus = String(item.status || '').toLowerCase().trim();
      const isInPossession = rawStatus.includes('in possession') && !rawStatus.includes('not in possession');

      if (isInPossession) {
        // Promote the wishlist row into inventory and remove the wishlist record in one local transaction.
        // A title can belong to multiple translations, editions or physical copies.
        // Only an explicit record identity may promote a legacy wishlisted inventory row.
        const existingIndex = payload.books.findIndex(book =>
          item.id != null && item.id !== '' && String(book.id) === String(item.id) &&
          [book.readingStatus, book.currentStatus].some(status => String(status).toUpperCase() === 'WISHLISTED')
        );
        const today = getLocalDateKey();
        const existing = payload.books[existingIndex];
        const source = { ...existing, ...payload.wishlist[index], ...item };
        const currentStatus = source.currentStatus === 'WISHLISTED' ? 'COLLECTED' : source.currentStatus || 'COLLECTED';
        const promoted = {
          ...existing,
          id: existing?.id ?? nextId('book'),
          createdAt: existing?.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          title: String(source.title || '').trim(),
          author: source.author ?? '',
          category: source.category ?? '',
          language: source.language ?? '',
          amount: source.amount == null || source.amount === '' ? null : Number(source.amount),
          isbn: source.isbn,
          coverData: source.coverData,
          coverName: source.coverName,
          coverSource: source.coverSource,
          pageCount: source.pageCount,
          rating: source.rating,
          tags: source.tags,
          metadataLockedFields: source.metadataLockedFields,
          initialStatus: source.initialStatus || 'Purchased',
          currentStatus,
          readingStatus: 'UNREAD',
          location: source.location || (currentStatus === 'LENT' ? 'To Person' : currentStatus === 'LOST' ? 'Unknown' : 'At Home'),
          bookInDate: source.bookInDate || today,
          eventDate: today,
          notes: source.notes ?? '',
          person: '',
          personStatus: 'Returned',
          promiseReturnDate: '',
          journey: existing?.journey || []
        };
        if (existing) payload.books[existingIndex] = promoted;
        else payload.books.push(promoted);
        // Remove only the source wishlist row after its inventory copy is ready.
        payload.wishlist = payload.wishlist.filter(record => String(record.id) !== String(item.id));
      } else if (index >= 0) {
        payload.wishlist[index] = { ...payload.wishlist[index], ...item };
      } else {
        item.id = item.id || nextId('wish');
        payload.wishlist.push(item);
      }
      break;
    }

    case 'deleteWishlistBook': {
      const id = typeof value === 'object' ? value.id : value;
      payload.wishlist = payload.wishlist.filter(item => String(item.id) !== String(id));
      break;
    }

    case 'updatePerson':
    case 'addPerson': {
      const person = value || {};
      const oldName = String(person.oldName || '');
      const index = payload.people.findIndex(item =>
        String(item.name).toLowerCase() === String(oldName || person.name).toLowerCase()
      );
      const saved = { ...(index >= 0 ? payload.people[index] : {}), ...person, records: index >= 0 ? payload.people[index].records || [] : [] };
      delete saved.isNew;
      delete saved.oldName;
      if (index >= 0) payload.people[index] = saved;
      else payload.people.push(saved);
      if (oldName && oldName !== saved.name) {
        payload.books = payload.books.map(book => ({
          ...book,
          person: book.person === oldName ? saved.name : book.person,
          prevPerson: book.prevPerson === oldName ? saved.name : book.prevPerson,
        lender: book.lender === oldName ? saved.name : book.lender
        }));
      }
      break;
    }

    case 'deletePerson': {
      const name = typeof value === 'object' ? value.name : value;
      payload.people = payload.people.filter(person => String(person.name) !== String(name));
      payload.books = payload.books.map(book => ({
        ...book,
        person: book.person === name ? '' : book.person,
        prevPerson: book.prevPerson === name ? '' : book.prevPerson
      }));
      break;
    }

    case 'renameGenre': {
      const oldName=String(args[0]||'').trim(), next=String(args[1]||'').trim();
      const fold=v=>String(v||'').normalize('NFKC').trim().toLowerCase();
      const defaults=catalogCategories.flatMap(v=>[v,categoryLabel(v,'mr'),categoryLabel(v,'hi')]);
      if(defaults.some(v=>fold(v)===fold(oldName)) || catalogCategories.includes(canonicalCategory(oldName))) throw new Error('Default genres cannot be edited.');
      if(!next || [...defaults,...payload.config.categories.filter(v=>v!==oldName)].some(v=>fold(v)===fold(next))) throw new Error('Genre already exists or is empty.');
      if(!payload.config.categories.includes(oldName)) throw new Error('Genre not found.');
      payload.config.categories=payload.config.categories.map(v=>v===oldName?next:v);
      for(const list of [payload.books,payload.wishlist]) for(const book of list||[]) if(book.category===oldName) book.category=next;
      break;
    }

    case 'deleteAdminConfigItem': {
      const type = String(args[0] || '');
      const item = String(args[1] || '').trim();
      const configKey = ({ Category: 'categories', Location: 'locations', Current_Status: 'currentStatuses', Current_Statuses: 'currentStatuses', Initial_Status: 'initialStatuses' })[type] || (type.toLowerCase().includes('categor') ? 'categories' : type.toLowerCase().includes('location') ? 'locations' : 'currentStatuses');
      if (configKey === 'categories' && catalogCategories.includes(canonicalCategory(item))) throw new Error('Default genres cannot be deleted.');
      payload.config[configKey] = (payload.config[configKey] || []).filter(value => String(value) !== item);
      break;
    }

    case 'addAdminConfigItem': {
      const type = String(args[0] || '');
      const item = String(args[1] || '').trim();
      const configKey = ({
        Category: 'categories',
        Location: 'locations',
        Current_Status: 'currentStatuses',
        Current_Statuses: 'currentStatuses',
        Initial_Status: 'initialStatuses'
      })[type] || (type.toLowerCase().includes('categor') ? 'categories' : type.toLowerCase().includes('location') ? 'locations' : 'currentStatuses');
      if (configKey === 'categories' && [...catalogCategories.flatMap(v=>[v,categoryLabel(v,'mr'),categoryLabel(v,'hi')]), ...payload.config.categories].some(v=>String(v).trim().toLowerCase()===item.toLowerCase())) throw new Error('Genre already exists.');
      if (item && !payload.config[configKey].includes(item)) payload.config[configKey].push(item);
      break;
    }

    case 'saveReadingGoal': {
      const goal = args[0] || {};
      if (goal.month != null) {
        if (typeof goal.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(goal.month)) {
          throw new Error('The reading-goal month is invalid.');
        }
        payload.config.monthlyReadingGoals = {
          ...payload.config.monthlyReadingGoals,
          [goal.month]: validateAnnualReadingGoal(goal.target)
        };
        break;
      }
      const year = Number(goal.year);
      if (!Number.isInteger(year) || year < 2000 || year > 9999) {
        throw new Error('The reading-goal year is invalid.');
      }
      payload.config.readingGoal = { year, target: validateAnnualReadingGoal(goal.target) };
      break;
    }

    case 'exportFullBackup': {
      const backup = clone(payload);
      delete backup.status;
      delete backup.offline;
      if (value === 'json') return JSON.stringify({ format: 'BWISE_FULL_BACKUP_V1', payload: backup }, null, 2);
      return [
        'BWISE_FULL_BACKUP_V1,1',
        `payload_json,"${JSON.stringify(backup).replace(/"/g, '""')}"`
      ].join('\r\n');
    }

    case 'saveEditionCover': {
      const book = payload.books.find(item => item.id === value.id);
      if (!book || book.isbn !== value.isbn || (book.coverData && !value.manual)) return clone(payload);
      book.coverData = value.coverData;
      book.coverSource = value.manual ? 'manual' : 'isbn';
      break;
    }

    case 'applyEditionLookup': {
      const book = payload.books.find(item => item.id === value.id);
      if (!book || book.isbn !== value.isbn || book.metadataStatus !== 'pending') return clone(payload);
      const allows = field => !book.metadataLockedFields?.includes(field);
      if (value.info) {
        if (allows('language') && !book.language && value.info.language) book.language = value.info.language;
        if (allows('category') && !book.category && payload.config.categories.includes(value.info.category)) book.category = value.info.category;
        if (allows('amount') && book.amount == null && value.info.amount != null) book.amount = value.info.amount;
        if (allows('pageCount') && !book.pageCount && value.info.pageCount) book.pageCount = value.info.pageCount;
        if (allows('tags') && value.info.tags?.length) book.tags = mergeEditionTags(book.tags, value.info.tags);
        if (!book.coverData && value.info.coverData) {
          book.coverData = value.info.coverData;
          book.coverSource = 'isbn';
        }
        if (book.title === book.isbn) book.title = value.info.title;
        if (allows('author') && (!book.author || book.author === 'Unknown') && value.info.author) book.author = value.info.author;
      }
      book.metadataStatus = value.info ? 'complete' : 'missing';
      break;
    }

    case 'exportBooksCsv':
      return recordsToCsv('Books', payload.books);
    case 'exportPersonsLedgerCsv':
      return recordsToCsv('People', payload.people);
    case 'exportLentSummaryCsv':
      return recordsToCsv('Lent', payload.books.filter(book => book.person || book.currentStatus === 'LENT'));

    default:
      throw new Error(`Unsupported local operation: ${method}`);
  }

  const saved = rebuildPeople(payload);
  await persistPayload(saved);
  return clone(saved);
}

function recordsToCsv(title, records) {
  const rows = [[title, 'Record JSON'], ...records.map(record => [title, JSON.stringify(record)])];
  return rows.map(row => row.map(cell => {
    const text = String(cell == null ? '' : cell);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(',')).join('\r\n');
}

// Serialize complete read-modify-write operations so rapid edits cannot overwrite each other.
export function mutateLocal(method, args = []) {
  const operation = () => mutateLocalNow(method, args);
  const result = mutationQueue.then(operation, operation);
  mutationQueue = result.catch(() => {});
  return result;
}

export function restoreCloudLibrary(payload) {
  const operation = async () => {
    const lists = ['books', 'people', 'wishlist'];
    if (!payload || !payload.config || typeof payload.config !== 'object' || Array.isArray(payload.config)
        || lists.some(key => !Array.isArray(payload[key])
          || payload[key].some(item => !item || typeof item !== 'object' || Array.isArray(item)))
        || payload.books.some(book => typeof book.title !== 'string')
        || payload.people.some(person => typeof person.name !== 'string')
        || payload.wishlist.some(item => typeof item.title !== 'string')) {
      throw new Error('invalidBackup');
    }
    const normalized = normalizePayload(payload);
    await persistPayload(normalized);
    return { data: clone(rebuildPeople(normalizePayload(clone(normalized)))), serialized: JSON.stringify(normalized) };
  };
  const result = mutationQueue.then(operation, operation);
  mutationQueue = result.catch(() => {});
  return result;
}
