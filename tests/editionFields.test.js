import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../src/genres.json' with { type: 'json' };
import { editionFields, editionLanguages, mergeEditionTags } from '../src/editionFields.js';

test('uses canonical categories, keeps unmapped subjects, and accepts INR prices', () => {
  assert.deepEqual(editionFields('mr', ['Poetry / General'], { amount: 125, currencyCode: 'INR' }, 252),
    { language: 'Marathi', category: 'Poetry', amount: 125, tags: [], pageCount: 252 });
  assert.deepEqual(editionFields('/languages/hin', [{ name: 'Unknown subject' }], { amount: 12, currencyCode: 'USD' }),
    { language: 'Hindi', category: '', amount: null, tags: ['Unknown subject'], pageCount: null });
  assert.equal(editionFields('en').amount, null);
  assert.deepEqual(mergeEditionTags(['My Tag', 'custom'], ['my tag', 'new']), ['My Tag', 'custom', 'new']);
});

test('ranks specific subjects ahead of generic fiction and maps to localized catalog keys', () => {
  for (const [subject, category] of Object.entries({
    'Historical fiction': 'Historical',
    'Juvenile fiction': "Children's Literature",
    'Literary fiction': 'Novel',
    'Science fiction': 'Science Fiction & Fantasy',
    'Literary short stories': 'Short Stories',
    'Personal memoir': 'Autobiography',
    'Biography & Autobiography': 'Biography',
    'MEDITATION practice': 'Spiritual',
    'Technology & Engineering': 'Science & Technology',
    'Graphic novels': 'Comics & Graphic Novels',
    'Environment': 'Agriculture & Environment',
  })) {
    const result = editionFields(null, ['Fiction', subject]).category;
    assert.equal(result, category, subject);
    assert.ok(catalog[result]?.mr);
  }
  for (const category of Object.keys(catalog)) {
    assert.equal(editionFields(null, [category]).category, category);
  }
  assert.equal(editionFields(null, ['Fictionalized', 'Nonfiction']).category, '');
});

test('normalizes supported languages and maps other recognized codes to Other', () => {
  for (const [input, language] of Object.entries({
    ' EN ': 'English', eng: 'English', English: 'English',
    ' /languages/mar ': 'Marathi', mr: 'Marathi', marathi: 'Marathi',
    hin: 'Hindi', hi: 'Hindi', Hindi: 'Hindi',
    san: 'Sanskrit', sa: 'Sanskrit', SANSKRIT: 'Sanskrit',
    gu: 'Other', kan: 'Other', ta: 'Other', te: 'Other', bn: 'Other',
  })) {
    const result = editionFields(input).language;
    assert.equal(result, language);
    assert.ok(editionLanguages.includes(result));
  }
  assert.equal(editionFields('und').language, '');
  assert.equal(editionFields('invalid').language, '');
});

test('maps self-realization and conduct-of-life ISBN subjects to Self-Help', () => {
  assert.equal(editionFields('en', ['Self-realization', 'Conduct of life']).category, 'Personality Development / Self-Help');
  assert.equal(editionFields('en', ['Conduct of life']).category, 'Personality Development / Self-Help');
});
