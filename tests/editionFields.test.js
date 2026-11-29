import test from 'node:test';
import assert from 'node:assert/strict';
import { editionFields } from '../src/editionFields.js';

test('use exact catalog mappings and prices denominated in INR', () => {
  assert.deepEqual(editionFields('mr', ['Poetry / General'], {amount: 125, currencyCode: 'INR'}, 252),
    {language:'Marathi', category:'Poetry', amount:125, tags:['Poetry / General'], pageCount:252});
  assert.deepEqual(editionFields('/languages/hin', [{name:'Unknown subject'}], {amount:12, currencyCode:'USD'}),
    {language:'Hindi', category:'', amount:null, tags:['Unknown subject'], pageCount:null});
  assert.equal(editionFields('en').amount, null);
});
