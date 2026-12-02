import {modelStatus} from './lib/ollama.mjs';
import {researchJobs} from './lib/jobs.mjs';
import {runSummary,workspaceUsage} from './lib/telemetry.mjs';
import {productFacts} from './lib/metadata.mjs';
import {validateAlignment} from './lib/identity.mjs';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { generateBrief, exampleBrief, validateBrief } from './lib/brief.mjs';
import { BriefStore } from './lib/store.mjs';
import { runResearch } from './lib/research.mjs';

import { validateMarketLibrary } from './lib/market-intelligence.mjs';

export const installId = createHash('sha256').update(fileURLToPath(import.meta.url)).digest('hex');

export function createApp(directory = join(fileURLToPath(new URL('.', import.meta.url)), 'data'), researcher = runResearch, libraryUrl = new URL('./knowledge/market-signals.json', import.meta.url), options={}) {
  const store = new BriefStore(directory);
  const runs = new BriefStore(directory,'research-runs.json');
  const recoverRuns=runs.read().then(async rows=>{
    if(rows.some(r=>r.status==='running'))await runs.mutate(entries=>{for(const r of entries)if(r.status==='running')r.status='interrupted';});
  }).catch(()=>{}); // Access errors are reported by the ledger on its next read/write.
  const productUrl=options.productUrl||new URL('./knowledge/chatfeatured-product-knowledge.json',import.meta.url);
  const products=readFile(productUrl,'utf8').then(JSON.parse).then(productFacts).catch(()=>[]);
  const jobs=researchJobs({store,runs,directory,researcher,catalogue:()=>products,inspect:options.inspect,prepare:options.prepare,readiness:options.readiness,infer:options.infer});
  let marketLibrary;
  return http.createServer(async (req, res) => {
    const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };
    try {
      const address = req.socket.localPort;
      if (![ `127.0.0.1:${address}`, `localhost:${address}` ].includes(req.headers.host)) return send(403, { error: 'Local access only.' });
      if (req.headers.origin && ![`http://127.0.0.1:${address}`, `http://localhost:${address}`].includes(req.headers.origin)) return send(403, { error: 'Cross-origin access denied.' });
      const path = new URL(req.url, 'http://localhost').pathname;
      let body;
      if (req.method === 'POST') {
        if (!req.headers['content-type']?.startsWith('application/json')) return send(415, { error: 'JSON required.' });
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 300000) return send(413, { error: 'Brief exceeds 300 KB.' });
          chunks.push(chunk);
        }
        try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(400, { error: 'Invalid JSON.' }); }
      }
      if (req.method === 'GET' && path === '/api/health') return send(200, { app: 'sales-command-center', installId });
      if (req.method === 'GET' && path === '/api/market-library') {
        marketLibrary ??= readFile(libraryUrl, 'utf8').then(JSON.parse).then(validateMarketLibrary).catch(() => null);
        const library = await marketLibrary;
        return library ? send(200, library) : send(503, { error: 'Market evidence is unavailable. Check knowledge/market-signals.json and restart the app.' });
      }
      if (req.method === 'GET' && path === '/api/briefs') {
        let list = await store.read();
        const brainRoot = options.brainDir || join(homedir(), '.gemini', 'antigravity', 'brain');
        let changed = false;
        for (const b of list) {
          const cid = b.deepAudit?.status === 'running' && typeof b.deepAudit.conversationId === 'string' ? b.deepAudit.conversationId : '';
          if (!cid || !/^[a-z0-9-]+$/i.test(cid)) continue;
          try {
            const md = (await readFile(join(brainRoot, cid, 'deep-audit.md'), 'utf8')).trim();
            if (md.length >= 120 && md.length <= 60000) {
              const now = new Date().toISOString();
              await store.updateDeepAudit(b.id, { status: 'complete', markdown: md, updatedAt: now, conversationId: cid });
              await runs.mutate(entries => {
                const active = entries.find(r => r.provider === 'Antigravity' && r.briefId === b.id && r.status === 'running');
                if (active) { active.status = 'complete'; active.ended = now; active.elapsedMs = Math.max(0, Date.parse(now) - Date.parse(active.started)); }
              }).catch(() => {});
              changed = true;
            }
          } catch { /* Artifact not written yet; keep polling. */ }
        }
        if (changed) list = await store.read();
        return send(200, list);
      }
      if(req.method==='GET'&&path==='/api/local-model')return send(200,await (options.readiness||modelStatus)());
      if(req.method==='GET'&&path==='/api/product-knowledge')return send(200,await products);
      if(req.method==='GET'&&path==='/api/usage'){await recoverRuns;const [rows,briefs]=await Promise.all([runs.read(),store.read()]);return send(200,{runs:rows,summary:runSummary(rows),workspace:workspaceUsage(briefs,rows)});}
      if(req.method==='GET'&&path.startsWith('/api/research/'))return send(200,jobs.get(path.split('/').pop()));
      if(req.method==='POST'&&path==='/api/research'){await recoverRuns;return send(202,jobs.start(body));}
      if(req.method==='POST'&&path.startsWith('/api/research/'))return send(200,jobs.action(path.split('/').pop(),body));
      if (req.method === 'POST' && ['/api/generate', '/api/example', '/api/import'].includes(path)) {
        const files={hybrid:'hybrid-equipment.json',lodge:'lodge-retail.json',mismatch:'palletry-mismatch.json'};
        const exampleFile=Object.hasOwn(files,body?.example)?files[body.example]:null;
        const brief = path === '/api/example' ? (exampleFile?validateBrief(JSON.parse(await readFile(new URL('examples/'+exampleFile,import.meta.url),'utf8'))):exampleBrief()) : path === '/api/import' ? validateBrief(body) : generateBrief(body);
        if(path==='/api/example'){brief.mode='example';brief.origin='example';brief.productFacts=await products;}
        if(path==='/api/import'){brief.origin=brief.origin||(['live','offline','example'].includes(body.mode)?body.mode:'imported');if(brief.identity?.state==='supported')validateAlignment(brief,brief.identity);}
        brief.id = randomUUID(); brief.createdAt = new Date().toISOString(); brief.updatedAt = brief.createdAt;
        await store.save(brief); return send(201, brief);
      }
      if (req.method === 'POST' && path.startsWith('/api/notes/')) {
        if (typeof body?.notes !== 'string' || body.notes.length > 20000) return send(400, { error: 'Notes must be at most 20,000 characters.' });
        return send(200, await store.updateNotes(path.split('/').pop(), body.notes));
      }
      if (req.method === 'POST' && path.startsWith('/api/delete/')) {
        await store.remove(path.split('/').pop());
        return send(200, { deleted: true });
      }
      if (req.method === 'POST' && path === '/api/enterprise-audit') {
        if (typeof body?.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 20000) return send(400, { error: 'Invalid audit prompt.' });
        const title = typeof body?.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 140) : 'Enterprise AEO Audit';
        const ls = process.env.ANTIGRAVITY_LS_ADDRESS, csrf = process.env.ANTIGRAVITY_CSRF_TOKEN;
        if (!ls || !csrf) return send(200, { launched: false, reason: 'Antigravity bridge unavailable in standalone mode.' });
        try {
          const payload = {
            title,
            tags: ['enterprise-aeo-audit'],
            model: 'flash',
            ...(process.env.ANTIGRAVITY_PROJECT_ID ? { projectId: process.env.ANTIGRAVITY_PROJECT_ID } : {}),
            prompt: [{ text: body.prompt.trim() }]
          };
          const resp = await fetch(`http://${ls}/product.v1.ConversationService/CreateConversation`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Connect-Protocol-Version': '1', 'x-antigravity-csrf-token': csrf },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(8000)
          });
          if (!resp.ok) return send(200, { launched: false, reason: 'Antigravity returned HTTP ' + resp.status + '.' });
          const data = await resp.json();
          const conversationId = data.conversation?.id || null;
          if (typeof body?.briefId === 'string' && body.briefId.trim()) {
            const bid = body.briefId.trim();
            const now = new Date().toISOString();
            await store.updateDeepAudit(bid, { status: 'running', markdown: '', updatedAt: now, ...(conversationId ? { conversationId } : {}) }).catch(() => {});
            await runs.save({ id: randomUUID(), provider: 'Antigravity', mode: 'Antigravity Deep Audit', status: 'running', started: now, ended: null, elapsedMs: null, briefId: bid, conversationId }).catch(() => {});
          }
          return send(200, { launched: true, conversationId, title });
        } catch {
          return send(200, { launched: false, reason: 'Could not reach Antigravity.' });
        }
      }
      if (req.method === 'POST' && path.startsWith('/api/deep-audit/')) {
        const id = path.split('/').pop();
        if (typeof body?.markdown !== 'string' || body.markdown.length > 60000) return send(400, { error: 'Deep Audit markdown must be a string up to 60,000 characters.' });
        const status = body?.status === 'running' ? 'running' : 'complete';
        const now = new Date().toISOString();
        const deepAudit = { status, markdown: body.markdown.trim(), updatedAt: now, ...(typeof body?.conversationId === 'string' && body.conversationId.trim() ? { conversationId: body.conversationId.trim().slice(0, 120) } : {}) };
        if (status === 'complete') {
          await runs.mutate(entries => {
            const active = entries.find(r => r.provider === 'Antigravity' && r.briefId === id && r.status === 'running');
            if (active) { active.status = 'complete'; active.ended = now; active.elapsedMs = Math.max(0, Date.parse(now) - Date.parse(active.started)); }
            else entries.unshift({ id: randomUUID(), provider: 'Antigravity', mode: 'Antigravity Deep Audit', status: 'complete', started: now, ended: now, elapsedMs: null, briefId: id });
          }).catch(() => {});
        }
        return send(200, await store.updateDeepAudit(id, deepAudit));
      }
      const files = {
        '/': ['public/index.html', 'text/html'], '/app.js': ['public/app.js', 'text/javascript'], '/style.css': ['public/style.css', 'text/css'],
        '/fonts/geist-latin-wght.woff2': ['public/fonts/geist-latin-wght.woff2', 'font/woff2'],
        '/fonts/geist-mono-latin-wght.woff2': ['public/fonts/geist-mono-latin-wght.woff2', 'font/woff2'],
        '/lib/opportunity-report.mjs':['lib/opportunity-report.mjs','text/javascript'],
        '/lib/metadata.mjs':['lib/metadata.mjs','text/javascript'],
        '/report-view.js':['public/report-view.js','text/javascript'],
        '/lib/buyer-profile.mjs': ['lib/buyer-profile.mjs', 'text/javascript'],
        '/lib/market-intelligence.mjs': ['lib/market-intelligence.mjs', 'text/javascript']
      };
      if (req.method !== 'GET' || !Object.hasOwn(files,path)) return send(404, { error: 'Not found.' });
      const [file, type] = files[path];
      const contentType = type.startsWith('text/') ? `${type}; charset=utf-8` : type;
      const cacheControl = type.startsWith('font/') ? 'public, max-age=86400' : 'no-store';
      res.writeHead(200, { 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'", 'Cache-Control': cacheControl });
      res.end(await readFile(new URL(file, import.meta.url)));
    } catch (e) { send(e.status || 400, { error: e.message || 'Unable to complete request.' }); }
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const port = Number(process.env.PORT || 4318);
  const app = createApp();
  app.on('error', e => { console.error(`Could not launch: ${e.message}`); process.exitCode = 1; });
  app.listen(port, '127.0.0.1', () => console.log(`Sales Command Center: http://127.0.0.1:${port}`));
}
