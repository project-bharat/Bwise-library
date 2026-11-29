import React, { useState } from 'react';
import { useTranslation } from '../i18n/useTranslation';
import { categoryLabel } from '../genres';
import { displayStatus } from '../utils';
import { displayValue } from '../i18n';

const reportTypes = ['catalog', 'status', 'borrowed', 'summary'];
const borrowed = book => Boolean(book.lender) || /^borrowed from (friend|library)$/i.test(book.initialStatus || '');

export default function ReportsPage({ books, people, wishlist, onExport }) {
  const { t } = useTranslation();
  const [report, setReport] = useState('catalog');
  const rows = report === 'borrowed' ? books.filter(borrowed) : books;
  const reportTitle = t('reports.' + report);
  const metrics = [
    [t('legacy.Books'), books.length],
    [t('legacy.Reader Directory'), people.length],
    [t('reports.wishlist'), wishlist.length],
    [t('reports.borrowed'), books.filter(borrowed).length]
  ];

  return <section className="space-y-3 pb-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <label className="flex-1 font-bold text-forest">{t('reports.title')}
        <select className="mt-1 block w-full rounded-lg border bg-white p-2" value={report} onChange={event => setReport(event.target.value)}>
          {reportTypes.map(type => <option key={type} value={type}>{t('reports.' + type)}</option>)}
        </select>
      </label>
      <button type="button" className="rounded-lg bg-forest px-4 py-2 font-bold text-white" onClick={() => onExport(report, reportTitle)}>
        <i aria-hidden="true" className="fa-solid fa-download mr-2" />PDF
      </button>
    </div>
    <article id="library-report" className="rounded-xl bg-white p-4 text-forest">
      <h2 className="mb-3 text-lg font-black">{reportTitle}</h2>
      {report === 'summary' ? <dl className="grid grid-cols-2 gap-3">
        {metrics.map(([label, count]) => <div key={label} className="rounded-lg bg-teal-50 p-3"><dt>{label}</dt><dd className="text-xl font-black">{count}</dd></div>)}
      </dl> : <table className="w-full table-fixed border-collapse text-left text-xs">
        <thead className="border-b border-forest"><tr>
          <th className="p-2">{t('legacy.Book Title')}</th>
          <th className="p-2">{t('legacy.Author')}</th>
          <th className="p-2">{t(report === 'catalog' ? 'legacy.Category' : 'legacy.Current Status')}</th>
          {report === 'borrowed' && <th className="p-2">{t('custody.lender')}</th>}
          {report === 'status' && <th className="p-2">{t('legacy.Location')}</th>}
        </tr></thead>
        <tbody>
          {rows.map(book => <tr key={book.id} className="break-words border-b border-stone-200">
            <td className="p-2 font-bold">{book.title}</td>
            <td className="p-2">{book.author}</td>
            <td className="p-2">{report === 'catalog' ? categoryLabel(book.category) : displayStatus(book.currentStatus)}</td>
            {report === 'borrowed' && <td className="p-2">{book.lender || displayValue(book.initialStatus)}</td>}
            {report === 'status' && <td className="p-2">{displayValue(book.location) || '—'}</td>}
          </tr>)}
        </tbody>
      </table>}
    </article>
  </section>;
}
