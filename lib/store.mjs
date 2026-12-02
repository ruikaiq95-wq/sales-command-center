import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
export class BriefStore {
  constructor(directory, filename='briefs.json') { this.directory = directory; this.file = join(directory, filename); this.queue = Promise.resolve(); }
  async read() { try { const data = JSON.parse(await readFile(this.file, 'utf8')); if (!Array.isArray(data)) throw new Error('Invalid saved data'); return data; } catch (e) { if (e.code === 'ENOENT') return []; throw new Error('Saved data could not be read. Restore data/briefs.json from a backup; it has not been overwritten.'); } }
  mutate(fn) { const task = this.queue.then(async () => { const records = await this.read(); const result = fn(records); if(result?.schemaVersion===1 && Buffer.byteLength(JSON.stringify(result))>300000)throw Error('Brief exceeds the portable 300 KB limit. Shorten the added content.'); await mkdir(this.directory, { recursive: true }); await writeFile(`${this.file}.tmp`, JSON.stringify(records, null, 2)); await rename(`${this.file}.tmp`, this.file); return result; }); this.queue = task.catch(() => {}); return task; }
  updateNotes(id, notes) {
    return this.mutate(records => {
      const record = records.find(brief => brief.id === id);
      if (!record) throw Object.assign(new Error('Brief not found.'), { status: 404 });
      record.notes = notes;
      record.updatedAt = new Date().toISOString();
      return record;
    });
  }
  updateDeepAudit(id, deepAudit) {
    return this.mutate(records => {
      const record = records.find(brief => brief.id === id);
      if (!record) throw Object.assign(new Error('Brief not found.'), { status: 404 });
      record.deepAudit = deepAudit;
      record.updatedAt = new Date().toISOString();
      return record;
    });
  }
  save(brief) { return this.mutate(records => { const index = records.findIndex(b => b.id === brief.id); if (index < 0) records.unshift(brief); else records[index] = brief; return brief; }); }
  remove(id) {
    return this.mutate(records => {
      const index = records.findIndex(b => b.id === id);
      if (index < 0) throw Object.assign(new Error('Brief not found.'), { status: 404 });
      return records.splice(index, 1)[0];
    });
  }
}
