import { DatabaseSync, backup } from 'node:sqlite';
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join, relative, isAbsolute } from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');
const [mode, destination, source] = process.argv.slice(2);
if (!destination || !['backup', 'restore'].includes(mode) || (mode === 'restore' && !source))
  throw Error('Expected backup NEW_DIRECTORY or restore NEW_DIRECTORY SNAPSHOT_DIRECTORY');
const restore = mode === 'restore';
const root = resolve(restore ? source : process.env.DATA_DIR || 'data');
const files = restore ? join(root, 'uploads') : resolve(process.env.UPLOAD_DIR || 'data/uploads');
const target = resolve(destination);
for (const input of [root, files]) {
  const path = relative(input, target);
  if (!isAbsolute(path) && !path.startsWith('..')) throw Error('Choose a separate, empty destination outside the source.');
}
if (restore && !existsSync(join(root,'verified'))) throw Error('Incomplete backup');
if (!existsSync(files)) throw Error('Check upload directory');
const database = new DatabaseSync(join(root, 'fampocket.sqlite'), { readOnly: true });
try {
  mkdirSync(target, { mode: 0o700 });
  const output = join(target,'fampocket.sqlite');
  await backup(database, output);
  const copy = new DatabaseSync(output, { readOnly:true });
  try {
    if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
        copy.prepare('PRAGMA foreign_key_check').get()) throw Error('Database check failed');
  } finally { copy.close(); }
  cpSync(files, join(target, 'uploads'), { recursive:true, force:false, errorOnExist:true });
  if (!restore) writeFileSync(join(target,'verified'),new Date().toISOString(),{flag:'wx'});
  console.log('Verified database and copied uploads to a new directory.');
} finally { database.close(); }
