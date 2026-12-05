import React, { useState } from 'react';
import ReadingBadges from './ReadingBadges';
import { normalizeAnnualReadingGoal } from '../utils/progress';
import { useTranslation } from '../i18n/useTranslation';
import { formatLocaleDate, getLocale } from '../i18n';
import { categoryLabel } from '../genres';

export default function ReadingYear({ books, completions, readingGoal, monthlyReadingGoals = {}, onSaveGoal, onOpenBooks, onOpenWishlist, onOpenBook }) {
  const { t, language } = useTranslation();
  const now = new Date();
  const currentYear = now.getFullYear();
  const today = now.toLocaleDateString('sv-SE');
  const monthKey = today.slice(0, 7);
  const [year, setYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [editing, setEditing] = useState('');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const goal = normalizeAnnualReadingGoal(readingGoal, year);
  const monthlyGoal = Number(monthlyReadingGoals?.[monthKey]) || 0;
  const authors = new Map();
  const genres = new Map();
  const ratings = [];
  const months = Array.from({ length: 12 }, () => []);
  const byId = new Map(books.map(book => [String(book.id), book]));
  for (const { bookId, completedAt } of completions) {
    if (typeof completedAt !== 'string' || !completedAt.startsWith(year + '-') || completedAt > today) continue;
    const month = Number(completedAt.slice(5, 7));
    if (month < 1 || month > 12) continue;
    const book = byId.get(String(bookId));
    months[month - 1].push({ bookId, book, completedAt });
    const author = book?.author?.trim();
    if (author && author !== 'Unknown') authors.set(author, (authors.get(author) || 0) + 1);
    if (book?.category) genres.set(book.category, (genres.get(book.category) || 0) + 1);
    if (book?.rating >= 1 && book.rating <= 5) ratings.push(Number(book.rating));
  }

  const total = months.reduce((sum, entries) => sum + entries.length, 0);
  const locale = getLocale(language);
  const number = value => value.toLocaleString(locale, { useGrouping: false, numberingSystem: language === 'en' ? 'latn' : 'deva' });
  const leaders = counts => [...counts].filter(([, count]) => count === Math.max(...counts.values())).map(([name]) => name);
  const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short' });
  const fullMonth = new Intl.DateTimeFormat(locale, { month: 'long' });
  const remaining = Math.max(0, goal - total);
  const elapsed = (now - new Date(year, 0, 1)) / (new Date(year + 1, 0, 1) - new Date(year, 0, 1));
  const pace = total >= goal ? 'reached' : total >= Math.floor(goal * elapsed) ? 'onPace' : 'behind';
  const percentage = goal ? Math.round(total / goal * 100) : 0;

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await onSaveGoal(editing === 'monthly' ? { month: monthKey, target: Number(draft) } : { year, target: Number(draft) });
      setEditing('');
      setError('');
    } catch { setError(t('progress.saveFailed')); }
    finally { setSaving(false); }
  }

  function goalTile(period, target, completed) {
    return <div key={period} className="min-w-0 rounded-xl bg-teal-50 p-3">
      <p className="text-sm font-bold text-forest">{t('year.' + period)}</p>
      <p className="mt-1 text-lg font-black text-forest">{target ? number(completed) + ' / ' + number(target) : '—'}</p>
      <button type="button" className="mt-2 rounded-lg bg-forest px-3 py-2 text-xs font-bold text-white" onClick={() => {
        setDraft(target || '');
        setEditing(period);
        setError('');
      }}>{t(target ? 'year.editGoal' : 'year.setGoal')}</button>
    </div>;
  }

  return <section className="space-y-4">
    <h1 className="text-2xl font-black text-forest">{t('year.title')}</h1>
    <div className="flex flex-wrap items-center gap-2" aria-label={t('year.years')}>
      <span className="text-xs font-bold text-stone-600">{t('year.years')}</span>
      {[currentYear, currentYear - 1, currentYear - 2, currentYear - 3].map(value =>
        <button key={value} type="button" aria-pressed={value === year} onClick={() => { setYear(value); setEditing(''); setSelectedMonth(null); }}
          className={`rounded-full px-4 py-2 text-sm font-bold ${value === year ? 'bg-[#122926] text-white shadow ring-2 ring-teal-200' : 'bg-[#3A534F] text-white'}`}>{number(value)}</button>)}
    </div>
    <div className="flex items-center gap-5 rounded-2xl bg-gradient-to-br from-[#073837] via-[#08645c] to-[#073837] p-5 text-white shadow-lg">
      <div role="img" aria-label={goal ? percentage + '%' : number(total)} className="grid h-28 w-28 shrink-0 place-items-center rounded-full p-2 shadow-lg"
        style={{ background: `conic-gradient(#99F6E4, #14B8A6 ${Math.min(percentage, 100)}%, rgba(255,255,255,.15) 0)` }}>
        <div className="grid h-full w-full place-items-center rounded-full bg-[#074742] text-lg font-black"><div className="text-center leading-tight">{number(total)}{goal > 0 && ' / ' + number(goal)}{goal > 0 && <div className="text-sm text-teal-100">{number(percentage)}%</div>}</div></div>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-bold">{t(total === 1 ? 'year.oneRead' : 'year.booksRead', { count: number(total) })}{goal > 0 && <> • {t('year.moreToGo', { count: number(remaining) })}</>}</p>
        {goal > 0 && <div className="flex flex-wrap gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-2 rounded-[10px] bg-[#F3D27A] px-2.5 py-1.5 text-[#183531]"><i aria-hidden="true" className="fa-solid fa-stopwatch"/>{t('year.' + pace)}</span>
        </div>}
      </div>
    </div>
    <section className="space-y-3 rounded-2xl bg-white p-4">
      <h2 className="flex items-center gap-2 font-black text-forest"><i aria-hidden="true" className="fa-regular fa-calendar" />{t('year.calendar')}</h2>
      <div className="grid grid-cols-4 gap-2">
        {months.map((entries, index) => {
          const date = new Date(year, index, 1);
          const label = shortMonth.format(date);
          const count = entries.length;
          return <button type="button" key={index} disabled={!count} aria-expanded={selectedMonth === index}
            aria-controls="reading-month-books" aria-label={fullMonth.format(date) + ': ' + number(count)}
            onClick={() => setSelectedMonth(value => value === index ? null : index)}
            className={`rounded-lg border p-2 text-center text-forest ${selectedMonth === index ? 'border-teal-700 bg-teal-100 ring-1 ring-teal-600' : count ? 'border-teal-300 bg-teal-50' : 'border-slate-200 bg-slate-50'}`}>
            <span className="block text-xs font-bold">{language === 'en' && index === 8 ? 'Sep' : label}</span>
            <b className={`mt-1 block rounded-md px-1 py-0.5 ${count ? 'bg-gradient-to-r from-teal-100 to-emerald-50' : 'bg-white text-slate-500'}`}>{number(count)}</b>
          </button>;
        })}
      </div>
      <div id="reading-month-books" hidden={selectedMonth === null}>
        {selectedMonth !== null && <>
          <h3 className="font-bold text-forest">{fullMonth.format(new Date(year, selectedMonth, 1))} {number(year)}</h3>
          <ul className="mt-1 divide-y divide-teal-100">
            {months[selectedMonth].map(({ bookId, book, completedAt }) => <li key={bookId} className="flex items-center justify-between gap-2 py-2">
              {book ? <button type="button" className="text-left font-bold text-forest underline" onClick={() => onOpenBook(book)}>{book.title}</button>
                : <span>{t('year.removedBook')}</span>}
              <time dateTime={completedAt} className="shrink-0 text-xs text-slate-600">{formatLocaleDate(completedAt + 'T00:00:00', { day: 'numeric', month: 'short' }, language)}</time>
            </li>)}
          </ul>
        </>}
      </div>
    </section>
    <div className="grid gap-2 sm:grid-cols-2">
      {[[authors, 'meta.author', 'author', 'user'], [genres, 'year.genre', 'category', 'bookmark']].map(([counts, label, type, icon]) => counts.size > 0 && <div key={type} className="rounded-xl bg-white p-4">
        <h2 className="mb-4 flex items-center gap-2 font-black text-forest"><i aria-hidden="true" className={`fa-solid fa-${icon}`} />{t(label)}</h2>
        {leaders(counts).map(name => <button key={name} className="mb-2 mr-2 inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-3.5 py-[5px] text-left text-[13px] leading-[1.2] font-bold text-forest hover:bg-teal-100" onClick={() => onOpenBooks(type, name)}>
          {type === 'category' ? categoryLabel(name, language) : name}
        </button>)}
      </div>)}
    </div>
    {!!ratings.length && <p>{t('meta.average')} <b>{number(Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)))} ★</b></p>}
    {year === currentYear && <section className="space-y-2 rounded-2xl bg-white p-4">
      <h2 className="flex items-center gap-2 font-black text-forest"><i aria-hidden="true" className="fa-solid fa-bullseye" />{t('year.readingGoal')}</h2>
      <div className="grid grid-cols-2 gap-2">
        {goalTile('annual', goal, total)}
        {goalTile('monthly', monthlyGoal, months[now.getMonth()].length)}
      </div>
      {editing && <form className="flex flex-wrap items-end gap-2 rounded-xl border bg-alabaster p-3" onSubmit={save}>
        <label className="flex-1 text-sm font-bold">{t('year.' + editing)}
          <input required autoFocus type="number" min="1" max="9999" step="1" value={draft} onChange={event => setDraft(event.target.value)} className="mt-1 block w-full rounded-lg border p-2" />
        </label>
        <button type="button" className="px-2 py-2 text-sm" onClick={() => setEditing('')}>{t('legacy.Cancel')}</button>
        <button className="rounded-lg bg-forest px-3 py-2 text-sm font-bold text-white" disabled={saving}>{t('year.save')}</button>
        {error && <p className="w-full" role="alert">{error}</p>}
      </form>}
    </section>}
    <ReadingBadges completions={completions} onWishlist={onOpenWishlist} onContinue={() => onOpenBooks('readingStatus', 'READING')} />
  </section>;
}
