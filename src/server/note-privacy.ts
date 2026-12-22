import type {PoolConnection} from 'mariadb';
export function redactNotes(value:string,identities:string[]=[]){
 let text=value.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,'[email]').replace(/https?:\/\/[^\s]+/gi,'[link]').replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g,'[address]').replace(/(?<!\w)(?:\+\d{1,3}[ -]?|0)(?:\d[ -]?){8,12}\d(?!\w)/g,'[phone]');
 for(const name of [...new Set(identities)].map(x=>x.trim()).filter(x=>x.length>=3).sort((a,b)=>b.length-a.length)){
  const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  text=text.replace(new RegExp('(?<![\\p{L}\\p{N}])'+escaped+'(?![\\p{L}\\p{N}])','giu'),'[participant]');
 }
 return text;
}
export async function campaignNoteIdentities(db:PoolConnection,campaignId:string):Promise<string[]>{
 const rows=await db.query('SELECT u.name,u.email FROM users u JOIN campaign_members m ON m.user_id=u.id WHERE m.campaign_id=?',[campaignId]);
 return rows.flatMap((r:any)=>[String(r.name),String(r.email),...String(r.name).split(/\s+/)]);
}
export async function redactCampaignNotes(db:PoolConnection,campaignId:string,value:string){
 return redactNotes(value,await campaignNoteIdentities(db,campaignId));
}
export function consentStatus(ids:string[],granted:string[]){
 const required=[...new Set(ids)],allowed=new Set(granted);
 return {required:required.length,granted:required.filter(id=>allowed.has(id)).length,ready:required.every(id=>allowed.has(id))};
}
export async function purgeExpiredNotes(){
 const {pool}=await import("./db.js");
 const db=await pool.getConnection();try{await db.beginTransaction();
  const expired='s.started_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 YEAR)';
  await db.query('DELETE r FROM session_reports r JOIN note_report_origin o ON o.session_id=r.session_id JOIN live_sessions s ON s.id=r.session_id WHERE '+expired);
  for(const table of ['note_report_origin','note_chunks','note_recording_consent','note_recording_runs','session_notes'])await db.query('DELETE n FROM '+table+' n JOIN live_sessions s ON s.id=n.session_id WHERE '+expired);
  await db.commit();
 }catch(e){await db.rollback();throw e;}finally{db.release();}
}

// Once per upgraded database, redact legacy notes at rest and mark exact matches
// to previously copied reports; non-matching historical reports must be reviewed manually.
export async function sanitizeLegacyNotes(){
 const {pool}=await import('./db.js');const db=await pool.getConnection();
 try{
  const marker='note_privacy_backfill_v1';
  if((await db.query('SELECT version FROM schema_migrations WHERE version=?',[marker])).length)return;
  await db.beginTransaction();
  await db.query("INSERT IGNORE INTO note_report_origin(session_id) SELECT r.session_id FROM session_reports r JOIN session_notes n ON n.session_id=r.session_id WHERE CHAR_LENGTH(n.draft)>0 AND BINARY r.summary=BINARY n.draft");
  const sessions=await db.query('SELECT n.session_id,n.draft,s.campaign_id FROM session_notes n JOIN live_sessions s ON s.id=n.session_id');
  for(const session of sessions){
   const ids=await campaignNoteIdentities(db,session.campaign_id);
   const clean=(value:string)=>redactNotes(value,ids);
   await db.query('UPDATE session_notes SET draft=?,recording_id=NULL,recording_owner=NULL,recording_until=NULL,revision=revision+1 WHERE session_id=?',[clean(session.draft),session.session_id]);
   const chunks=await db.query('SELECT id,transcript FROM note_chunks WHERE session_id=?',[session.session_id]);
   for(const chunk of chunks)await db.query('UPDATE note_chunks SET transcript=? WHERE session_id=? AND id=?',[clean(chunk.transcript),session.session_id,chunk.id]);
   const [report]=await db.query('SELECT r.summary FROM session_reports r JOIN note_report_origin o ON o.session_id=r.session_id WHERE r.session_id=?',[session.session_id]);
   if(report)await db.query('UPDATE session_reports SET summary=?,revision=revision+1 WHERE session_id=?',[clean(report.summary),session.session_id]);
  }
  await db.query('INSERT INTO schema_migrations(version) VALUES (?)',[marker]);await db.commit();
 }catch(e){await db.rollback();throw e;}finally{db.release();}
}
