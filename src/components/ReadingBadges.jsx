import React from 'react';
import { formatLocaleNumber } from '../i18n';
import { useTranslation } from '../i18n/useTranslation';
import { READING_BADGES, summarizeReadingProgress } from '../utils/progress';

const badgeAssets = import.meta.glob('../../resources/brand/Bwise_Brand_Assets/badges/badge_*.png', {
  eager: true,
  query: '?url',
  import: 'default'
});

export default function ReadingBadges({ completions }) {
  const { t, language } = useTranslation();
  const progress = summarizeReadingProgress(completions);
  const nextBadge = READING_BADGES.find(badge => progress.lifetimeFinished < badge.threshold);
  return (
      <div className="rounded-2xl border border-sand/60 bg-white p-4 shadow-sm">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-forest">{t('progress.milestones')}</h2>
            <p className="mt-1 text-xs text-stone-600">{t('progress.lifetimeCount', {
              count: formatLocaleNumber(progress.lifetimeFinished, {}, language)
            })}</p>
          </div>
          {nextBadge
            ? <p className="text-right text-xs font-semibold text-ochre">{t('progress.toNextBadge', {
              count: formatLocaleNumber(nextBadge.threshold - progress.lifetimeFinished, {}, language)
            })}</p>
            : <p className="text-right text-xs font-semibold text-emerald-700">{t('progress.allBadgesEarned')}</p>}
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
