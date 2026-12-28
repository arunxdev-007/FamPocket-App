import db,{migrate,transaction,query} from './database.js';
try {
  await migrate();
  await transaction(async()=>{
    const tables=await query("SELECT count(*) AS total FROM pg_class WHERE relnamespace='fampocket'::regnamespace AND relkind='r' AND relrowsecurity");
    if(Number(tables[0].total)<18) throw Error('Incomplete schema');
    console.log('FamPocket schema verified. '+tables[0].total+' protected tables.');
  });
} catch(error) {
  console.error('Migration failed',error.code || 'Check schema and access');
  process.exitCode=1;
} finally {await db.close()}
