import {inspectSite} from '../lib/identity.mjs';
import {prepareLocal} from '../lib/local-brief.mjs';
import {generationTimeoutMs, modelStatus, modelOptions, runtimeVersion} from '../lib/ollama.mjs';
import {replayPacket} from './replay-packet.mjs';
import {readFile, writeFile} from 'node:fs/promises';
import {basename, resolve} from 'node:path';
import {performance} from 'node:perf_hooks';

const args = process.argv.slice(2);
const saveReport = args.includes('--report');
const replayIndex = args.indexOf('--replay');
const replayFile = replayIndex < 0 ? null : args[replayIndex + 1];
const urls = args.filter((arg, i) => !arg.startsWith('--') && (replayIndex < 0 || i !== replayIndex + 1));
if ((replayIndex >= 0 && (!replayFile || replayFile.startsWith('--') || urls.length)) || (replayIndex < 0 && !urls.length))
  throw Error('Supply up to four URLs, or --replay path/to/benchmark.json. Add --report to save the results.');
const status = await modelStatus();
const ollamaVersion = await runtimeVersion().catch(() => null);

async function evaluate(url, archived) {
  try {
    let identity, packet, collectMs = null;
    if (archived) {
      ({identity, packet} = replayPacket(archived));
    } else {
      const start = performance.now();
      const result = await inspectSite(url);
      identity = result.identity;
      if (identity.state !== 'supported') return {url, identity: identity.state, reason: identity.reason, checks: result.checks.map(c => [c.kind, c.httpStatus, c.detail])};
      packet = await result.collect();
      collectMs = Math.round(performance.now() - start);
    }
    const versions = [];
    for (const mode of ['Rules', 'Local AI']) {
      const rejectedRows = [];
      const b = await prepareLocal(identity, packet, {mode, readiness: async () => status,
        onDiagnostic: row => rejectedRows.push(row)});
      const p = b.preparation;
      const placement = p.method === 'ollama' && Number.isFinite(p.vramBytes) && p.loadedBytes > 0 ?
        (p.vramBytes === 0 ? 'CPU' : p.vramBytes >= p.loadedBytes ? 'GPU' : 'CPU and GPU') : null;
      versions.push({requested: mode, actual: p, placement, rejectedRows,
        channels: Object.fromEntries(Object.entries(b.buyerChannels).map(([k, c]) => [k, {status: c.status, offerings: c.offerings}])),
        overview: b.sections[0].items.map(i => i.title), questions: b.sections[3].items.map(i => i.text),
        sections: b.sections, buyerEvidence: b.buyerChannels, humanEditingMinutes: null});
    }
    return {url, company: identity.name, identity: identity.state, collectMs, pages: packet.pages.map(p => p.url),
      sources: packet.pages.map(({id, url, title, accessed, excerpts, families}) => ({id, url, title, accessed, excerpts, families})),
      gaps: packet.gaps, versions};
  } catch (e) {
    return {url, error: e.message};
  }
}

const accounts = [];
if (replayFile) {
  const archive = JSON.parse(await readFile(replayFile, 'utf8'));
  if (!Array.isArray(archive.accounts) || !archive.accounts.length || archive.accounts.length > 4)
    throw Error('Replay needs a benchmark containing one to four accounts.');
  for (const account of archive.accounts) accounts.push(await evaluate(account.url, account));
} else {
  for (const url of urls.slice(0, 4)) accounts.push(await evaluate(url));
}
const evaluatedAt = new Date().toISOString();
const output = JSON.stringify({release: '1.5.0', evaluatedAt, runtime: process.version, platform: process.platform,
  architecture: process.arch, input: replayFile ? {mode: 'replay', file: basename(replayFile)} : {mode: 'live'},
  modelStatus: status, ollamaVersion, modelOptions, think: false, generationTimeoutMs, accounts}, null, 2);
if (saveReport) {
  const file = resolve('local-research-benchmark-' + evaluatedAt.replace(/[:.]/g, '-') + '.json');
  await writeFile(file, output + '\n', {flag: 'wx'});
  console.log(status.message);
  for (const a of accounts) console.log(a.url, '·', a.versions?.map(v => v.requested + ' → ' + v.actual.method).join(', ') || a.reason || a.error);
  console.log('Benchmark saved to ' + file);
} else console.log(output);
