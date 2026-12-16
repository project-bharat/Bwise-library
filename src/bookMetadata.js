import { editionFields, mergeEditionTags } from './editionFields.js';
import { compactCover } from './coverImage.js';
import { isbn13 } from './isbn.js';

const cacheName = 'bwise-editions-v4';
const path = (isbn, kind) => new URL('/edition-cache/' + isbn + '/' + kind, location.origin).href;
const opening = (name = cacheName) => globalThis.caches?.open(name).catch(() => null);
const pending = new Map();

async function request(url, type = 'json') {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(response.status === 404 ? 'notFound' : 'lookupUnavailable');
    return type === 'blob' ? await response.blob() : await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function volumeDetails(item) {
  const volume = item.volumeInfo;
  return {
    ...editionFields(volume.language, volume.categories, item.saleInfo?.listPrice, volume.pageCount),
    isbn: volume.industryIdentifiers?.map(id => isbn13(id.identifier)).find(Boolean) || '',
    title: volume.title,
    subtitle: volume.subtitle, publisher: volume.publisher, publishedDate: volume.publishedDate,
    description: volume.description, subjects: volume.categories || [], dataSource: 'Google Books',
    listPrice: item.saleInfo?.listPrice ? item.saleInfo.listPrice.amount + ' ' + item.saleInfo.listPrice.currencyCode : '',
    author: (volume.authors || []).join(', ')
  };
}

async function addCover(info, image, source = 'isbn') {
  const url = image?.replace(/^http:/, 'https:');
  if (!url?.startsWith('https://')) return;
  try {
    const blob = await request(url, 'blob');
    if (/^image\/(jpeg|png|webp)$/.test(blob.type) && blob.size < 2000000) {
      info.coverData = await compactCover(blob);
      info.coverSource = source;
      return blob;
    }
  } catch { /* Metadata is still usable when the image is unavailable. */ }
}

export async function searchBookMetadataPage(query, offset = 0, preferredLanguage, field) {
  const code = isbn13(query);
  if (code) {
    const result = offset ? null : await lookupEdition(code);
    return { books: result ? [{ ...result, isbn: code }] : [], hasMore: false };
  }
  const term = query.trim(), size = 8;
  const googleParams = new URLSearchParams({q:term,maxResults:String(size),startIndex:String(offset),printType:'books'});
  const openParams = new URLSearchParams({q:term,limit:String(size),offset:String(offset),fields:'key,title,author_name,cover_i,isbn,language,publisher,first_publish_year,number_of_pages_median,subject'});
  if (field === 'author' || field === 'title') {
    googleParams.set('q',(field==='author'?'inauthor:':'intitle:') + term);
    openParams.delete('q'); openParams.set(field,term);
  }
  const lang = { English:['en','eng'], Marathi:['mr','mar'], Hindi:['hi','hin'] }[preferredLanguage];
  if (lang) {
    googleParams.set('langRestrict',lang[0]);
    openParams.set('q',term+' language:'+lang[1]);
  }
  const [google,open] = await Promise.allSettled([
    request('https://www.googleapis.com/books/v1/volumes?'+googleParams),
    request('https://openlibrary.org/search.json?'+openParams)
  ]);
  if(google.status==='rejected' && open.status==='rejected') throw new Error('lookupUnavailable');
  const g=google.value?.items || [], o=open.value?.docs || [];
  const books=await Promise.all([
    ...g.filter(item=>item.volumeInfo?.title).map(async item=>{
      const info={...volumeDetails(item),lookupId:'google:'+item.id};
      await addCover(info,item.volumeInfo.imageLinks?.thumbnail,'online'); return info;
    }),
    ...o.filter(book=>book.title).map(async book=>{
      const info={...editionFields(book.language,book.subject,null,book.number_of_pages_median),lookupId:'open:'+book.key,
        title:book.title,author:(book.author_name||[]).join(', '),isbn:(book.isbn||[]).map(isbn13).find(Boolean)||'',
        publisher:(book.publisher||[]).slice(0,3).join(', '),publishedDate:book.first_publish_year,subjects:(book.subject||[]).slice(0,30),dataSource:'Open Library'};
      if(book.cover_i) await addCover(info,'https://covers.openlibrary.org/b/id/'+book.cover_i+'-M.jpg','online'); return info;
    })
  ]);
  return {books,hasMore:g.length===size || o.length===size};
}
export async function searchBookMetadata(query) {
  return (await searchBookMetadataPage(query)).books;
}

async function findEdition(isbn) {
  const cache = await opening();
  const cached = await cache?.match(path(isbn, 'info'));
  if (cached) {
    const info = await cached.json();
    if (!info.coverData) {
      const image = await cache.match(path(isbn, 'cover'));
      if (image) info.coverData = await compactCover(await image.blob()).catch(() => null);
    }
    return info;
  }
  if (navigator.onLine === false) {
    for (const name of ['bwise-editions-v3', 'bwise-editions-v2', 'bwise-editions-v1']) {
      const oldCache = await opening(name);
      const oldInfo = await oldCache?.match(path(isbn, 'info'));
      if (oldInfo) {
        const info = await oldInfo.json();
        return info.coverData ? { ...info, coverSource: 'isbn' } : info;
      }
    }
    throw new Error('lookupUnavailable');
  }
  let info, image;
  let primaryUnavailable = false;
  let fallbackUnavailable = false;
  try {
    const data = await request('https://www.googleapis.com/books/v1/volumes?q=isbn:' + isbn);
    const item = data.items?.find(({volumeInfo: book}) =>
      book?.title && book.industryIdentifiers?.some(id => isbn13(id.identifier) === isbn));
    const volume = item?.volumeInfo;
    if (volume) {
      info = volumeDetails(item);
      image = volume.imageLinks?.thumbnail?.replace(/^http:/, 'https:');
    }
  } catch { primaryUnavailable = true; }
  if (!info?.author || !info.category || !info.language || !info.pageCount) {
    const key = 'ISBN:' + isbn;
    const [books, isbnRecord] = await Promise.allSettled([
      request('https://openlibrary.org/api/books?format=json&jscmd=data&bibkeys=' + key),
      !info?.language || !info?.pageCount ? request('https://openlibrary.org/isbn/' + isbn + '.json') : null,
    ]);
    fallbackUnavailable = [books, isbnRecord].some(result => result.status === 'rejected' && result.reason?.message !== 'notFound');
    const edition = books.value?.[key];
    const record = isbnRecord.value;
    const subjects = [...(edition?.subjects || []), ...(record?.subjects || [])];
    const metadata = editionFields([...(edition?.languages || []), ...(record?.languages || [])], subjects, null,
      edition?.number_of_pages || record?.number_of_pages);
    if (info) {
      info.author ||= (edition?.authors || []).map(entry => entry.name).filter(Boolean).join(', ');
      info.category ||= metadata.category;
      info.language ||= metadata.language;
      info.pageCount ||= metadata.pageCount;
      info.tags = mergeEditionTags(info.tags, metadata.tags);
      if (edition || record) info.dataSource = 'Google Books / Open Library';
    } else if (edition?.title || record?.title) {
      info = { ...metadata, isbn, title: edition?.title || record.title,
        subtitle: edition?.subtitle || record?.subtitle, publisher: (edition?.publishers || record?.publishers || []).map(p=>p.name || p).join(', '),
        publishedDate: edition?.publish_date || record?.publish_date, subjects: subjects.map(p=>p.name || p),
        description: typeof record?.description === 'string' ? record.description : record?.description?.value, dataSource: 'Open Library',
        author: (edition?.authors || []).map(entry => entry.name).filter(Boolean).join(', ') };
    } else if (fallbackUnavailable) {
      throw new Error('lookupUnavailable');
    }
    const editionName = record?.edition_name || edition?.edition_name;
    if (info && editionName) info.edition = editionName;
    image ||= edition?.cover?.medium;
  }
  if (!info) {
    if (primaryUnavailable) throw new Error('lookupUnavailable');
    return null;
  }
  const blob = await addCover(info, image);
  if (blob) {
    try { await cache?.put(path(isbn, 'cover'), new Response(blob)); } catch { /* Storage may be full. */ }
  }
  try { if (!fallbackUnavailable && !primaryUnavailable) await cache?.put(path(isbn, 'info'), new Response(JSON.stringify(info))); } catch { /* Storage may be full. */ }
  return info;
}

export function lookupEdition(input) {
  const isbn = isbn13(input);
  if (!isbn) return Promise.reject(new Error('invalid'));
  if (!pending.has(isbn)) pending.set(isbn, findEdition(isbn).finally(() => pending.delete(isbn)));
  return pending.get(isbn);
}

export async function cachedCover(input) {
  const isbn = isbn13(input);
  if (!isbn) return null;
  for (const name of [cacheName, 'bwise-editions-v3', 'bwise-editions-v2', 'bwise-editions-v1']) {
    const cache = await opening(name);
    const response = await cache?.match(path(isbn, 'cover'));
    if (response) return URL.createObjectURL(await response.blob());
  }
  return null;
}
