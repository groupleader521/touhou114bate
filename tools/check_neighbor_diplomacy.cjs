'use strict';
// Validate generated or applied diplomacy, without changing game files.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const t=require('./focus_tree.cjs'),h=require('./hoi4_script.cjs');
const root=path.resolve(__dirname,'..'),game='F:/SteamLibrary/steamapps/common/Hearts of Iron IV';
const r=JSON.parse(fs.readFileSync(path.join(root,'docs/focus_trees/new_gensokyo.json'),'utf8'));
const baseline=JSON.parse(fs.readFileSync('F:/Hoi4/touhou/backups/neighbor_diplomacy/docs/focus_trees/new_gensokyo.json','utf8'));
const {outputs,report}=t.compile(r),applied=process.argv.includes('--applied');
let checks=0;function check(label,fn){try{fn();checks++;}catch(e){throw Error(label+': '+e.message);}}
const read=file=>outputs.get(file)??fs.readFileSync(path.join(root,file),'utf8');
const branch=r.nodes.filter(n=>n.id==='touhou_into_the_world'||n.id.startsWith('touhou_neighbor_')||n.id.startsWith('touhou_japan_'));
check('Complete regional graph',()=>{assert(r.nodes.length>=53);assert.equal(branch.length,17);const q={...r,nodes:branch,branches:r.branches.filter(b=>branch.some(n=>n.branch===b.id)),tree:{...r.tree,sharedRoots:['touhou_into_the_world']}};assert.deepEqual(t.graphCheck(q),{errors:[],warnings:[]});});
check('Unrelated focuses preserved',()=>{const unchanged=baseline.nodes.filter(n=>n.id!=='touhou_into_the_world'&&!r.migration.removeFocusIds.includes(n.id));assert.equal(unchanged.length,36);for(const n of unchanged)assert.deepEqual(r.nodes.find(x=>x.id===n.id),n);});
check('Ministry preserved without warning',()=>{const n=branch.find(n=>n.id==='touhou_into_the_world');assert(n.script.includes('add_political_power = 100'));assert(!n.script.includes('touhou_into_the_world_tooltip'));assert.equal(n.requires.allOf.length,0);for(const lang of ['simp_chinese','english','russian'])assert(!read(`localisation/${lang}/touhou/touhou_focus_l_${lang}.yml`).includes('touhou_into_the_world_tooltip:'));});
check('Old decisions retired, unrelated category retained',()=>{const nodes=h.parse(read('common/decisions/touhou_focus.txt'));assert(!nodes.some(n=>n.key==='touhou_diplomacy'));assert(nodes.some(n=>n.key==='touhou_devildom'));});
const events=h.parse(read('events/touhou_neighbor_diplomacy.txt')).filter(n=>n.key==='country_event');
check('Unique six event definitions',()=>{assert.equal(events.length,6);assert.equal(new Set(events.map(n=>h.scalar(n,'id'))).size,6);});
const eventById=id=>events.find(n=>h.scalar(n,'id')==='touhou_neighbor_diplomacy.'+id);
for(const [index,tag] of ['JAP','SOV','CHI','MAN'].entries()){
 if(tag==='JAP')continue; // Combat branch has its own timer and scope regression suite.
 const p='touhou_neighbor_'+tag.toLowerCase(),get=s=>branch.find(n=>n.id===p+'_'+s);
 check(tag+' dependencies and choices',()=>{assert.deepEqual(get('contact').requires.allOf,[{anyOf:['touhou_into_the_world']}]);for(const s of ['economic','military'])assert.deepEqual(get(s).requires.allOf,[{anyOf:[p+'_contact']}]);assert.deepEqual(get('economic').exclusive,[p+'_military']);assert.deepEqual(get('military').exclusive,[p+'_economic']);assert.deepEqual(get('agreement').requires.allOf,[{anyOf:[p+'_economic',p+'_military']}]);});
 check(tag+' availability and focus cost',()=>{for(const s of ['contact','economic','military','agreement']){const n=get(s),script={value:h.parse(n.script)},avail=h.children(script,'available')[0],target=h.children(avail,tag)[0];assert.equal(n.cost,5);assert.equal(h.scalar(target,'exists'),'yes');assert.equal(h.scalar(target,'has_capitulated'),'no');assert.equal(h.scalar(h.children(target,'NOT')[0],'has_war_with'),'ROOT');assert.equal(h.scalar(script,'cancel_if_invalid'),'yes');assert.equal(h.scalar(script,'continue_if_invalid'),'no');}});
 check(tag+' proposal event and wartime refusal',()=>{assert(get('agreement').script.includes(`id = touhou_neighbor_diplomacy.${100+index}`));const e=eventById(100+index);assert.equal(h.scalar(e,'is_triggered_only'),'yes');const options=h.children(e,'option');assert.equal(options.length,2);const accept=options.find(n=>h.scalar(n,'name').endsWith('.accept')),reject=options.find(n=>h.scalar(n,'name').endsWith('.reject'));const trigger=h.children(accept,'trigger')[0];assert.equal(h.scalar(h.children(trigger,'NOT')[0],'has_war_with'),'FROM');assert.equal(h.scalar(h.children(trigger,'FROM')[0],'exists'),'yes');assert.equal(h.scalar(h.children(trigger,'FROM')[0],'has_capitulated'),'no');assert.equal(h.scalar(trigger,'has_capitulated'),'no');assert.equal(h.children(reject,'trigger').length,0);assert(h.render(accept.value).includes('touhou_neighbor_diplomacy.200'));assert(h.render(reject.value).includes('touhou_neighbor_diplomacy.201'));});
}
check('Queued Japanese proposal is inert',()=>{const e=eventById(100);assert.equal(h.scalar(e,'hidden'),'yes');assert.equal(h.children(e,'option').length,0);assert.equal(h.children(e,'immediate')[0].value.length,0);});
const sprites=[root,game].flatMap(base=>h.files(path.join(base,'interface')).filter(f=>f.endsWith('.gfx')).map(f=>fs.readFileSync(f,'utf8'))).join('\n');
check('All referenced sprites defined',()=>{for(const id of new Set([...branch.map(n=>n.icon),...events.map(n=>h.scalar(n,'picture'))].filter(Boolean)))assert(new RegExp('name\\s*=\\s*"?'+id+'"?(?:\\s|$)').test(sprites),'Missing sprite '+id);});
for(const lang of ['simp_chinese','english','russian'])check(lang+' localization complete and unique',()=>{
 const files=new Set(h.files(path.join(root,'localisation',lang)).filter(f=>f.endsWith('.yml')).map(f=>path.relative(root,f).replaceAll('\\','/')));
 for(const f of outputs.keys())if(f.startsWith('localisation/'+lang+'/'))files.add(f);
 const counts=new Map();for(const f of files)for(const m of read(f).matchAll(/^\s*([\w.]+):\d*\s/gm))counts.set(m[1],(counts.get(m[1])||0)+1);
 const keys=branch.filter(n=>n.id!=='touhou_into_the_world').flatMap(n=>[n.id,n.id+'_desc']);
 for(const e of events){keys.push(h.scalar(e,'title'),h.scalar(e,'desc'));for(const o of h.children(e,'option'))keys.push(h.scalar(o,'name'));}
 for(const k of new Set(keys.filter(Boolean)))assert.equal(counts.get(k),1,k);
});
if(applied)check('Applied bytes match compiler outputs',()=>{for(const [file,content] of outputs)assert.equal(t.sha(fs.readFileSync(path.join(root,file))),t.sha(content),file);});
const out={checks,errors:[],warnings:report.warnings,nodes:r.nodes.length,newDiplomacyNodes:16,retiredFocuses:r.migration.removeFocusIds,applied,engineTested:false};
fs.writeFileSync('F:/Hoi4/touhou/docs/focus_trees/touhou_TOUHOU_focus/diplomacy-validation.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify(out,null,2));
