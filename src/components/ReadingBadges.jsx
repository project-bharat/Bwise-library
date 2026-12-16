import React from 'react';
import { formatLocaleNumber } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import { READING_BADGES, summarizeReadingProgress } from '../utils/progress';

const badgeAssets = import.meta.glob('../../resources/brand/Bwise_Brand_Assets/badges/badge_*.png', {
  eager: true,
  query: '?url',
  import: 'default'
});

export default function ReadingBadges({ completions, onWishlist, onContinue }) {
  const { t, language } = useTranslation();
  const progress = summarizeReadingProgress(completions);
  const nextBadge = READING_BADGES.find(badge => progress.lifetimeFinished < badge.threshold);
  return (
      <div className="rounded-2xl border border-sand/60 bg-white p-4 shadow-sm">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-black text-forest"><i aria-hidden="true" className="fa-solid fa-trophy" />{t('year.achievements')}</h2>
            <p className="mt-1 text-xs text-stone-600">{t('progress.lifetimeCount', {
              count: formatLocaleNumber(progress.lifetimeFinished, {}, language)
            })}</p>
          </div>
        </div>
        <div className="mt-3 rounded-xl bg-teal-50 p-3 text-center">
          <p className="text-sm font-bold text-forest">{nextBadge ? t('progress.toNextBadge', {
            count: formatLocaleNumber(nextBadge.threshold - progress.lifetimeFinished, {}, language)
          }) : t('progress.allBadgesEarned')}</p>
          {nextBadge && onWishlist && <div className="mt-2 flex flex-wrap justify-center gap-2">
            <button type="button" className="rounded-lg bg-forest px-3 py-2 text-xs font-bold text-white" onClick={onContinue}>{t('year.resume')}</button>
            <button type="button" className="rounded-lg border border-teal-300 px-3 py-2 text-xs font-bold text-forest" onClick={onWishlist}>{t('year.pick')}</button>
          </div>}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          {READING_BADGES.map(badge => {
            const earned = progress.lifetimeFinished >= badge.threshold;
            const state = earned ? '' : '_locked';
            const source = `../../resources/brand/Bwise_Brand_Assets/badges/${badge.asset}${state}.png`;
            return (
              <article
                key={badge.asset}
                className={`rounded-xl border p-2 text-center ${earned ? 'border-emerald-200 bg-emerald-50/60' : 'border-stone-200 bg-stone-50'}`}
                aria-label={`${t(badge.label)}: ${earned ? t('progress.earned') : t('progress.locked')}`}
              >
                <img
                  src={badgeAssets[source]}
                  alt={t(badge.label)}
                  loading="lazy"
                  className="mx-auto aspect-square w-full max-w-36 object-contain"
                />
                <p className="mt-1 text-sm font-extrabold text-charcoal">{t(badge.label)}</p>
                <p className={`text-xs font-bold ${earned ? 'text-emerald-700' : 'text-stone-500'}`}>
                  {earned ? t('progress.earned') : t('progress.locked')}
                </p>
              </article>
            );
          })}
        </div>
      </div>
  );
}
