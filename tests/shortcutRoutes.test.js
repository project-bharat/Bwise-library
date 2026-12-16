import assert from 'node:assert/strict';
import test from 'node:test';
import { launcherAction, listenForShortcuts } from '../src/native/shortcutRoutes.js';

test('launcher URLs recognize the three explicit routes and existing pinned shortcuts', () => {
  assert.equal(launcherAction('bwise://shortcut/add-book'), 'add_book');
  assert.equal(launcherAction('bwise://shortcut/add-wishlist'), 'add_wishlist');
  assert.equal(launcherAction('bwise://shortcut/scan-isbn'), 'scan_isbn');
  assert.equal(launcherAction('bwise://new-book'), 'add_book');
  assert.equal(launcherAction('bwise://wishlist-book'), 'add_wishlist');
  assert.equal(launcherAction('bwise://scan-isbn'), 'scan_isbn');
  assert.equal(launcherAction('bwise://shortcut/unknown'), null);
});

test('a cold-start replay is consumed once and a later tap of the same shortcut still opens it', async () => {
  const url = 'bwise://shortcut/add-wishlist';
  const destinations = [];
  let emit;
  const app = {
    async addListener(event, callback) {
      assert.equal(event, 'appUrlOpen');
      emit = callback;
      callback({ url });
      return { remove() {} };
    },
    async getLaunchUrl() { return { url }; }
  };
  await listenForShortcuts(app, action => destinations.push(action), assert.fail);
  assert.deepEqual(destinations, ['add_wishlist']);
  emit({ url });
  assert.deepEqual(destinations, ['add_wishlist', 'add_wishlist']);
});

test('the launch URL opens the scanner even without an appUrlOpen replay', async () => {
  const destinations = [];
  const app = {
    async addListener() { return { remove() {} }; },
    async getLaunchUrl() { return { url: 'bwise://shortcut/scan-isbn' }; }
  };
  await listenForShortcuts(app, action => destinations.push(action), assert.fail);
  assert.deepEqual(destinations, ['scan_isbn']);
});
