import {randomUUID} from 'node:crypto';
export function newRun(mode) {
  return {id:randomUUID(),provider:'Codex CLI',mode,status:'running',started:new Date().toISOString(),ended:null,
    input:null,cachedInput:null,output:null,reasoning:null,searches:null,elapsedMs:null,promptLength:null,sourceCount:null,cacheHits:null,
    model:null,requestedEffort:mode==='Deep'?'medium':'low',effort:null,reportedModel:null,reportedEffort:null,promptVersion:'1.5.0',briefId:null};
}
export function eventMeter(run) {
  const items=new Set(), turns=new Set(), readings=[];
  let started=0, completed=false;
  return event=>{
    if(event.type==='turn.started'){started++;completed=false;}
    if(typeof event.model==='string')run.reportedModel=event.model.slice(0,150);
    if(typeof event.reasoning_effort==='string')run.reportedEffort=event.reasoning_effort.slice(0,150);
    if(event.type==='item.completed'&&event.item?.type==='web_search'&&!['failed','in_progress'].includes(event.item.status)) {
      const id=event.item.id;
      if(id&&items.has(id))return;
      if(id)items.add(id);
      run.searches=(run.searches??0)+1;
    }
    if(event.type==='turn.completed') {
      const id=event.turn_id||started;
      if(completed||turns.has(id))return;
      completed=true;turns.add(id);readings.push(event.usage||{});
      for(const [k,key] of Object.entries({input:'input_tokens',cachedInput:'cached_input_tokens',output:'output_tokens',reasoning:'reasoning_output_tokens'})) {
        const values=readings.map(r=>r[key]);run[k]=values.every(v=>Number.isSafeInteger(v)&&v>=0)?values.reduce((a,b)=>a+b,0):null;
      }
    }
  };
}
export function endRun(run,status) {
  run.status=status;run.ended=new Date().toISOString();run.elapsedMs=Math.max(0,Date.parse(run.ended)-Date.parse(run.started));return run;
}
export function runSummary(runs) {
  return ['Quick','Deep','Identity','Competitors'].map(mode=>{
    const rows=runs.filter(r=>r.mode===mode && r.scope!=='prompt-test');
    const medians={};
    for(const k of ['elapsedMs','input','output','searches']) {
      const vals=rows.map(r=>r[k]).filter(Number.isFinite).sort((a,b)=>a-b), n=vals.length;
      medians[k]={n,value:n?(vals[Math.floor((n-1)/2)]+vals[Math.floor(n/2)])/2:null};
    }
    return {mode,count:rows.length,medians};
  });
}

function median(values) {
  const vals = values.filter(Number.isFinite).sort((a, b) => a - b);
  const n = vals.length;
  return { n, value: n ? Math.round((vals[Math.floor((n - 1) / 2)] + vals[Math.floor(n / 2)]) / 2) : null };
}

export function workspaceUsage(briefs = [], runs = []) {
  const localAi = briefs.filter(b => b.preparation?.method === 'ollama');
  const rules = briefs.filter(b => b.preparation?.method === 'rules');
  const deepBriefs = briefs.filter(b => b.deepAudit?.status === 'complete');
  const deepRuns = runs.filter(r => r.provider === 'Antigravity' && r.status === 'complete');
  return [
    {
      mode: 'Local AI (Ollama)',
      count: localAi.length,
      medians: {
        elapsedMs: median(localAi.map(b => b.preparation?.elapsedMs)),
        inputTokens: median(localAi.map(b => b.preparation?.inputTokens)),
        outputTokens: median(localAi.map(b => b.preparation?.outputTokens))
      }
    },
    {
      mode: 'Rules (Local)',
      count: rules.length,
      medians: {
        elapsedMs: median(rules.map(b => b.preparation?.elapsedMs))
      }
    },
    {
      mode: 'Antigravity Deep Audit',
      count: Math.max(deepBriefs.length, deepRuns.length),
      medians: {
        elapsedMs: median(deepRuns.map(r => r.elapsedMs))
      }
    }
  ];
}
