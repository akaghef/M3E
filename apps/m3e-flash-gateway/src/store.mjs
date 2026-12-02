import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { hash } from './structure.mjs';
export const terminal = new Set(['succeeded','failed','indeterminate']);
export class Store {
  constructor(dir) {
    fs.mkdirSync(dir,{recursive:true,mode:0o700}); this.dir=dir;
    this.db=new DatabaseSync(path.join(dir,'jobs.sqlite'));
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, request_id TEXT UNIQUE NOT NULL, input_hash TEXT NOT NULL, phase TEXT NOT NULL, due INTEGER NOT NULL, lease INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT NOT NULL, created INTEGER NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL);`);
  }
  create(input,requestId) {
    const digest=hash(input), old=this.db.prepare('SELECT * FROM jobs WHERE request_id=?').get(requestId);
    if(old) { if(old.input_hash!==digest) throw new Error('idempotency_conflict'); return this.get(old.id); }
    const id='m3ef_'+crypto.randomUUID(), now=Date.now();
    const j={id,request_id:requestId,input_hash:digest,input,phase:'queued',created_at:now,deadline:now+30*60*1000,task_id:crypto.randomUUID(),saved_file_id:crypto.randomUUID(),attempts:{},stage_attempts:0,version:0};
    this.db.prepare('INSERT INTO jobs(id,request_id,input_hash,phase,due,data) VALUES (?,?,?,?,?,?)').run(id,requestId,digest,j.phase,now,JSON.stringify(j));
    this.event(id,'received',{input_hash:digest,type:input.source.type}); return j;
  }
  get(id) { const r=this.db.prepare('SELECT data FROM jobs WHERE id=?').get(id); if(!r) throw new Error('job_not_found'); return JSON.parse(r.data); }
  save(j,due=Date.now(),release=false) { j.version++; this.db.prepare(`UPDATE jobs SET phase=?,due=?,data=?${release?',lease=0':''} WHERE id=?`).run(j.phase,due,JSON.stringify(j),j.id); }
  claim() {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const now=Date.now();
      if(this.db.prepare('SELECT id FROM jobs WHERE lease>? LIMIT 1').get(now)){this.db.exec('COMMIT');return null;}
      const r=this.db.prepare("SELECT * FROM jobs WHERE phase NOT IN ('succeeded','failed','indeterminate') AND due<=? AND lease<=? ORDER BY due, rowid LIMIT 1").get(now,now);
      if(!r){this.db.exec('COMMIT');return null;}
      const j=JSON.parse(r.data); j.lease_token=crypto.randomUUID();
      this.db.prepare('UPDATE jobs SET lease=?, data=? WHERE id=?').run(now+12*60*1000,JSON.stringify(j),j.id);
      this.db.exec('COMMIT'); return j;
    }catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  event(id,kind,data) { this.db.prepare('INSERT INTO events(job_id,created,kind,data) VALUES (?,?,?,?)').run(id,Date.now(),kind,JSON.stringify(data)); }
  events(id) { return this.db.prepare('SELECT seq,created,kind,data FROM events WHERE job_id=? ORDER BY seq').all(id).map(e=>({...e,data:JSON.parse(e.data)})); }
  close(){this.db.close();}
}
