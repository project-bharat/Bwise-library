import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {audience,readShelf} from '../src/family.js';
const source = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
test('neutral age entry fails closed',()=>{
  for(const v of ['', ' ', '-1','018','1e2','18.5','121','NaN']) assert.equal(audience(v),null);
  for(const v of ['0','4','9','12','13','17']) assert.equal(audience(v),'family');
  for(const v of ['18','40','120']) assert.equal(audience(v),'standard');
});
test('offline shelf preserves valid books and rejects malformed data',()=>{
  assert.deepEqual(readShelf(null),[]);
  const entries=[{title:'A book',read:false}];
  assert.deepEqual(readShelf(JSON.stringify(entries)),entries);
  for(const v of ['{}','[null]','[{"title":"Bad"}]','broken']) assert.throws(()=>readShelf(v));
});
test('reviewer identity matches in native and web, Google verification remains mandatory',()=>{
  const native=source('native/premium-android/ReviewerAccess.java');
  const web=source('src/components/PremiumFlow.jsx');
  const hash=native.match(/REVIEWER_HASH = "([a-f0-9]{64})"/)[1];
  assert.ok(web.includes(hash));
  assert.match(native,/email_verified/);
  assert.match(native,/nonce.equals/);
  assert.match(native,/signature.verify/i);
});
