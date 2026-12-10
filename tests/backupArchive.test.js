import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { readBackupFile } from '../src/native/readBackupFile.js';

const archive = entries => new File([zipSync(entries)], 'backup.zip');
test('reads one backup inside a ZIP and preserves plain backup files', async () => {
  const data = '{"format":"BWISE_FULL_BACKUP_V1"}';
  assert.equal(await readBackupFile(archive({'library/backup.json':strToU8(data),'README.txt':strToU8('Library')})), data);
  assert.equal(await readBackupFile(new File([data], 'backup.json')), data);
});
test('rejects ambiguous and missing backup members', async () => {
  const data = strToU8('{}');
  await assert.rejects(readBackupFile(archive({'a.json':data,'b.csv':data})), /single/);
  await assert.rejects(readBackupFile(archive({'cover.png':data})), /complete/);
});
