// Only the test APK gets this fixture. Use private test keys with the actual native plugins.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
await build({
  stdin: { resolveDir: process.cwd(), contents: `
    import { getDatabase, isNativeDatabase } from '@/offline/database';
    import { createLocalExpense, updateLocalExpense, deleteLocalExpense, listLocalExpenses } from '@/repositories/expenseRepository';
    import { getPendingQueue } from '@/repositories/localRepository';
    import { saveSession, clearSession, getSessionToken } from '@/offline/sessionStore';
    async function run() {
      if (!isNativeDatabase()) throw Error('web fallback');
      const family_group_id = 'testfamily';
      const user = {id:'qa' + Date.now(), family_group_id};
      await saveSession('fixture', user);
      if (await getSessionToken() !== 'fixture') throw Error('secure storage');
      const db = await getDatabase();
      const row = await createLocalExpense({amount:11, date:'2026-12-02', family_group_id},user);
      await updateLocalExpense(family_group_id,row.id,{amount:12.5});
      await db.close();
      await db.open();
      const rows = await listLocalExpenses(family_group_id);
      const queue = await getPendingQueue();
      if (rows.length !== 1 || rows[0].amount !== 12.5 || queue.length !== 1 || queue[0].payload.amount !== 12.5)
        throw Error('lost edit');
      await saveSession('other',{id:user.id+'b',family_group_id});
      if ((await getPendingQueue()).length) throw Error('account crossover');
      await saveSession('fixture',user);
      await deleteLocalExpense(family_group_id,row.id);
      if ((await listLocalExpenses(family_group_id)).length || (await getPendingQueue())[0]?.action !== 'delete')
        throw Error('delete queue');
      await clearSession();
      if (await getSessionToken()) throw Error('session not cleared');
    }
    run().then(() => window.fpNativeResult = 'pass', e => window.fpNativeResult = 'error: ' + e.message);
  ` },
  bundle:true, format:'iife', target:'chrome83', alias:{'@':resolve('src')},
  outfile:'android/app/build/generated/fpTestAssets/native.js',
  plugins:[{name:'test-keys',setup(builder) {
    builder.onLoad({filter:/sessionStore\.js$/}, async args => ({
      contents:(await readFile(args.path,'utf8')).replaceAll('fampocket_session_', 'fp_instrumentation_')
    }));
  }}]
});
