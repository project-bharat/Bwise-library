import React from 'react';
import { useTranslation } from '../i18n/useTranslation';
import { mergeEditionTags } from '../editionFields';

export default function EditionTags({tags, setTags, tagDraft, setTagDraft}) {
  const { t } = useTranslation();
  const addTags = text => {
    setTags(value => mergeEditionTags(value, text.split(',')));
    setTagDraft('');
  };
  return (
    <div>
      <label htmlFor="edition-tag-entry" className="edition-field">{t('meta.tags')}</label>
      <div className="edition-tags">
        {tags.map(tag => <button key={tag} type="button" className="rounded-full bg-teal-100 px-2 py-[3px] text-[11px] text-teal-900" aria-label={t('meta.removeTag', { tag })}
          onClick={() => setTags(value => value.filter(item => item !== tag))}>{tag} <i aria-hidden="true" className="fa-solid fa-xmark" /></button>)}
        <input id="edition-tag-entry" value={tagDraft} placeholder={tags.length ? '' : t('meta.tagPlaceholder')} onBlur={() => { if (tagDraft.trim()) addTags(tagDraft); }}
          onChange={e => {
            const parts = e.target.value.split(',');
            const draft = parts.pop();
            if (parts.length) setTags(value => mergeEditionTags(value, parts));
            setTagDraft(draft);
          }} onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && tagDraft.trim()) { e.preventDefault(); addTags(tagDraft); }
          }} />
      </div>
    </div>
  );
}
