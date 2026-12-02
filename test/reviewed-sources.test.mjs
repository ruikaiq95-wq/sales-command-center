import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBrief,validateBrief} from '../lib/brief.mjs';
import {addReviewedSources,addCategoryCompetitors} from '../lib/reviewed-sources.mjs';
function fixture(){
 const b=generateBrief({company:'WLMOUSE',website:'https://www.wlmouse.com/'});
 b.sources.push({id:'official',title:'Mouse',url:b.website,accessed:'2026-11-26'});
 b.buyerChannels={B2C:{status:'confirmed',buyers:['individual shoppers'],offerings:['Gaming Mouse'],salesMotion:'direct',unknowns:[],evidence:[{sourceId:'official',claim:'Gaming mouse for individual shoppers; add to cart.'}],familyEvidence:[{offering:'Gaming Mouse',buyers:['individual shoppers'],sources:['official']}]},B2B:{status:'not established',buyers:[],offerings:[],salesMotion:'',unknowns:[],evidence:[]}};
 return b;
}
test('reviewed competitors and community themes are scoped, cited, dated and idempotent',async()=>{
 const b=fixture(),r=await addReviewedSources(b,{today:'2026-11-26'});
 assert.equal(r.competitorMap.length,3);
 assert.ok(r.competitorMap.every(c=>c.overlaps[0].offerings.join()==='Gaming Mouse'));
 const reddit=r.sections[2].items.filter(i=>i.title.startsWith('Reddit'));
 assert.equal(reddit.length,2);assert.ok(reddit.every(i=>i.status==='hypothesis'&&i.text.includes('Frequency is unmeasured')));
 assert.equal(r.sources.find(s=>s.id==='reviewed-reddit-0').accessed,'2026-11-26');
 assert.doesNotThrow(()=>validateBrief(r));
 assert.deepEqual(await addReviewedSources(r,{today:'2026-11-26'}),r);
 assert.equal(b.competitorMap,undefined);
 assert.strictEqual(await addReviewedSources(b,{today:'2027-03-01'}),b);
 const other={...b,website:'https://other-company.com/'};
 assert.strictEqual(await addReviewedSources(other,{today:'2026-11-26'}),other);
 const noFamily=fixture();noFamily.buyerChannels.B2C.status='not established';
 assert.strictEqual(await addReviewedSources(noFamily,{today:'2026-11-26'}),noFamily);
 const qk=generateBrief({company:'Qwertykeys',website:'https://www.qwertykeys.com/'});
 qk.sources.push({id:'official',title:'Keyboards',url:qk.website,accessed:'2026-11-26'});
 qk.buyerChannels={B2C:{status:'confirmed',buyers:['individual shoppers'],offerings:['Keyboards'],salesMotion:'direct',unknowns:[],evidence:[{sourceId:'official',claim:'Mechanical keyboards for individual shoppers; add to cart.'}],familyEvidence:[{offering:'Keyboards',buyers:['individual shoppers'],sources:['official']}]},B2B:{status:'not established',buyers:[],offerings:[],salesMotion:'',unknowns:[],evidence:[]}};
 const qkOut=await addReviewedSources(qk,{today:'2026-11-26'});
 assert.equal(qkOut.competitorMap.length,3);
 assert.deepEqual(qkOut.competitorMap.map(c=>c.name),['Keychron','Mode Designs','MonsGeek']);
 const am=generateBrief({company:'Angry Miao',website:'https://store.angrymiao.com/'});
 am.sources.push({id:'official',title:'Peripherals',url:am.website,accessed:'2026-11-26'});
 am.buyerChannels={B2C:{status:'confirmed',buyers:['individual shoppers'],offerings:['Gaming Mouse','Keyboard'],salesMotion:'direct',unknowns:[],evidence:[{sourceId:'official',claim:'Gaming mouse and mechanical keyboards; add to cart.'}],familyEvidence:[{offering:'Gaming Mouse',buyers:['individual shoppers'],sources:['official']},{offering:'Keyboard',buyers:['individual shoppers'],sources:['official']}]},B2B:{status:'not established',buyers:[],offerings:[],salesMotion:'',unknowns:[],evidence:[]}};
 const amOut=await addCategoryCompetitors(am,{today:'2026-11-26'});
 assert.equal(amOut.competitorMap.length,6);
 assert.ok(amOut.competitorMap.some(c=>c.name==='Razer') && amOut.competitorMap.some(c=>c.name==='Keychron'));
});
