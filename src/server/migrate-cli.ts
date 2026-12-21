import {migrate,pool} from './db.js';
try {await migrate();console.log('Migrations complete.');} catch(e){console.error(e);process.exitCode=1;} finally {await pool.end();}
