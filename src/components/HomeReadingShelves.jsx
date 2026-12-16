import React from 'react';
import { sameEdition } from '../recommendations';

function alternate(first, second) {
  const cards = [];
  for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
    if (first[index]) cards.push(first[index]);
    if (second[index]) cards.push(second[index]);
  }
  return cards;
}

function Shelf({ title, subtitle, cards, empty }) {
  return (
    <section className="px-3.5 pt-4" aria-label={title}>
      <h2 className="text-sm font-black tracking-wide text-[#122926]">{title}</h2>
      <p className="mb-2 text-xs text-[#183531]">{subtitle}</p>
      {cards.length ? (
        <ul className="flex snap-x gap-3 overflow-x-auto pb-2 pr-3">
          {cards.map(({ key, book, badge, action, onClick }) => (
            <li key={key} className={`flex min-h-40 w-[78%] max-w-[17rem] shrink-0 snap-start flex-col gap-3 rounded-2xl border border-white/20 bg-gradient-to-br p-3 text-white shadow-sm ${badge.startsWith('COLLECTED') ? 'from-[#122926] to-[#285E58]' : 'from-[#185B55] to-[#1E7E72]'}`}>
              <div className="flex flex-1 items-start gap-2.5">
                <div className="grid h-16 w-11 shrink-0 place-items-center overflow-hidden rounded-md bg-[#122926]/40 text-[#D8F3EC]">
                  <i aria-hidden="true" className="fa-solid fa-book col-start-1 row-start-1" />
                  {book.coverData && (
                    <img alt="" src={book.coverData} loading="lazy" decoding="async"
                      onError={event => { event.currentTarget.hidden = true; }}
                      className="col-start-1 row-start-1 h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="line-clamp-2 text-sm font-black">{book.title}</h3>
                  {book.author && <p className="line-clamp-1 text-xs text-[#D8F3EC]">{book.author}</p>}
                  {(book.genre || book.language) && (
                    <p className="line-clamp-1 text-xs text-[#D8F3EC]">{[book.genre, book.language].filter(Boolean).join(' • ')}</p>
                  )}
                  <span className="mt-1 inline-block rounded-md bg-[#D8F3EC] px-1.5 py-1 text-[10px] font-bold text-[#122926]">{badge}</span>
                </div>
              </div>
              <button type="button" onClick={onClick}
                className={`rounded-full border px-3 py-2 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${badge === 'SUGGESTED FOR YOU' ? 'border-[#D8F3EC]/50 text-white' : 'border-transparent bg-[#EBF5F2] text-[#122926]'}`}>
                {action}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="text-xs text-[#183531]">{empty}</p>}
    </section>
  );
}

export default function HomeReadingShelves({ books, wishlist, suggestions, onStart, onCollect, onWishlist }) {
  const possession = item => String(item.status || '').trim().toLowerCase() === 'in possession';
  const unread = book => !book.readingStatus || ['UNREAD', 'WISHLISTED'].includes(book.readingStatus);
  const ready = (book, wish) => ({
    key: (wish ? 'wish:' : 'book:') + book.id,
    book,
    badge: wish ? 'WISHLIST • IN POSSESSION' : 'COLLECTED • UNREAD',
    action: 'Start Reading →',
    onClick: () => onStart(wish ? {...book, currentStatus: 'COLLECTED'} : book, wish ? book.id : undefined)
  });
  const available = books.filter(book => ['COLLECTED', 'WISHLISTED'].includes(book.currentStatus) && unread(book));
  const reading = alternate(
    available.filter(book => book.currentStatus !== 'WISHLISTED' && book.readingStatus !== 'WISHLISTED').map(book => ready(book, false)),
    [
      ...available.filter(book => book.currentStatus === 'WISHLISTED' || book.readingStatus === 'WISHLISTED')
        .map(book => ({...ready(book, false), badge: 'WISHLIST • IN POSSESSION'})),
      ...wishlist.filter(book => possession(book) && unread(book) && !available.some(copy => String(copy.id) === String(book.id)))
        .map(book => ready(book, true))
    ]
  );
  const discovery = alternate(
    wishlist.filter(book => !possession(book)).map(book => ({
      key: 'wish:' + book.id, book, badge: 'WISHLIST • NOT IN POSSESSION', action: '+ Add to Collection', onClick: () => onCollect(book)
    })),
    suggestions.filter(book => ![...books, ...wishlist].some(item => sameEdition(item, book))).map((book, index) => ({
      key: 'suggestion:' + (book.lookupId || book.isbn || index), book, badge: 'SUGGESTED FOR YOU', action: '+ Add Wishlist', onClick: () => onWishlist(book)
    }))
  );
  return (
    <>
      <Shelf title="📖 READY TO READ" subtitle="Unread • In Possession" cards={reading} empty="No unread books in your possession." />
      <Shelf title="🔖 SUGGESTED TO GET" subtitle="Wishlist • Recommended for You" cards={discovery} empty="No books to suggest yet." />
    </>
  );
}
