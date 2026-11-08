'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),t=require('./focus_tree.cjs'),h=require('./hoi4_script.cjs');
const root=path.resolve(__dirname,'..'),game='F:/SteamLibrary/steamapps/common/Hearts of Iron IV';
const r=JSON.parse(fs.readFileSync(path.join(root,'docs/focus_trees/new_gensokyo.json'),'utf8')),{outputs}=t.compile(r),applied=process.argv.includes('--applied');
const read=f=>outputs.get(f)??fs.readFileSync(path.join(root,f),'utf8'),parse=f=>h.parse(read(f));
const nodes=r.nodes.filter(n=>n.branch==='equipment_adaptation'),ids=nodes.map(n=>n.id),base='touhou_unfamiliar_equipment',variable='touhou_equipment_adaptation_progress';
const spirits=[base,...[1,2,3].map(i=>'touhou_equipment_adaptation_quarter_'+i)];
const legacyIds=Array.from({length:10},(_,i)=>'touhou_equipment_mastery_'+(i+1));
const milestones=['assessment','live_fire','acceptance','army_trials'].map(k=>'touhou_equipment_'+k);
const expectedBonuses={manuals:{training_time_army_factor:-0.1},workshops:{attrition:-0.1},standard_parts:{industrial_capacity_factory:0.05},maneuvers:{army_org_factor:0.1},field_service:{supply_consumption_factor:-0.1},standard_armament:{army_attack_factor:0.05,army_defence_factor:0.05}};
const bonusIds=Object.keys(expectedBonuses).map(k=>'touhou_equipment_'+k+'_bonus');
const retired=[...legacyIds,...spirits.slice(1),...bonusIds];
const family=Array.from({length:5},(_,level)=>Array.from({length:64},(_,mask)=>level===0&&mask===0?base:'touhou_unfamiliar_equipment_state_'+level+'_'+mask)).flat();
assert.equal(nodes.length,10);assert.equal(r.nodes.length,63);assert(r.tree.sharedRoots.includes('touhou_equipment_assessment'));
assert.deepEqual(t.graphCheck({...r,nodes,branches:r.branches.filter(b=>b.id==='equipment_adaptation'),tree:{...r.tree,sharedRoots:['touhou_equipment_assessment']}}),{errors:[],warnings:[]});
for(const n of nodes){assert(n.x>=2&&n.x<=4&&n.y<=6);assert.equal(n.exclusive.length,0);assert.equal(n.cost,n.id==='touhou_equipment_standard_armament'?10:5);}
const prior=JSON.parse(fs.readFileSync('F:/Hoi4/touhou/backups/equipment_focus/docs/focus_trees/new_gensokyo.json','utf8'));
assert.equal(prior.nodes.length,53);
const replacedJapan=['contact','economic','military','agreement'].map(s=>'touhou_neighbor_jap_'+s);
for(const n of prior.nodes)if(!replacedJapan.includes(n.id))assert.deepEqual(r.nodes.find(x=>x.id===n.id),n,'Existing focus changed: '+n.id);
for(const id of replacedJapan){assert(r.migration.removeFocusIds.includes(id));assert(!r.nodes.some(n=>n.id===id));}
for(const key of ['acceptance','army_trials']){const n=nodes.find(n=>n.id==='touhou_equipment_'+key);assert.equal(n.requires.allOf.length,2);assert(n.requires.allOf.every(g=>g.anyOf.length===1),'Both branches must be required');}
const defs=[...h.children(parse('common/ideas/touhou_equipment_adaptation.txt')[0],'country')[0].value,...h.children(parse('common/ideas/touhou_equipment_mastery.txt')[0],'country')[0].value];
const stats=[];
for(let level=0;level<=4;level++)for(let mask=0;mask<64;mask++){
 const key=level===0&&mask===0?base:'touhou_unfamiliar_equipment_state_'+level+'_'+mask;
 const expected={army_attack_factor:Number((-0.2+level*0.05).toFixed(4)),army_defence_factor:Number((-0.2+level*0.05).toFixed(4))};let reliability=Number((-0.15+level*0.0375).toFixed(4));
 Object.values(expectedBonuses).forEach((mods,i)=>{if(mask&(1<<i)){for(const [k,v] of Object.entries(mods))expected[k]=Number(((expected[k]||0)+v).toFixed(4));if(i===5)reliability=Number((reliability+0.05).toFixed(4));}});
 const d=defs.find(n=>n.key===key);assert(d,key);assert.equal(h.scalar(d,'picture'),base);assert.deepEqual(Object.fromEntries(h.children(d,'modifier')[0].value.map(n=>[n.key,Number(n.value)])),expected,key);
 const eq=h.children(d,'equipment_bonus');assert.equal(eq.length,reliability?1:0);if(eq.length){assert.equal(eq[0].value.length,1);assert.equal(eq[0].value[0].key,'touhou_all_equipment_adaptation');assert.equal(Number(h.scalar(eq[0].value[0],'reliability')),reliability);assert.equal(h.scalar(eq[0].value[0],'instant'),'yes');}
 stats.push({level,mask,modifiers:expected,reliability});
}
for(const id of retired){const d=defs.find(n=>n.key===id);assert(d);assert.equal(h.children(d,'modifier')[0].value.length,0,'Legacy spirit retains effects');assert.equal(h.children(d,'equipment_bonus').length,0);}
const previous=JSON.parse(fs.readFileSync('F:/Hoi4/touhou/backups/equipment_focus_quarters/docs/focus_trees/new_gensokyo.json','utf8'));
for(const n of nodes){const old=previous.nodes.find(x=>x.id===n.id);for(const k of ['x','y','cost','requires','exclusive'])assert.deepEqual(n[k],old[k],'Changed layout/prerequisites '+n.id);}
const sync=parse('common/scripted_effects/touhou_equipment_adaptation.txt')[0].value;
const c=()=>({tag:'ALI',flags:new Set(),ideas:new Set([base]),vars:{}});
function test(ns,s){return ns.every(n=>{switch(n.key){case 'NOT':return !test(n.value,s);case 'OR':return n.value.some(x=>test([x],s));case 'has_country_flag':return s.flags.has(n.value);case 'original_tag':return s.tag===n.value;case 'check_variable':assert.equal(h.scalar(n,'compare'),'equals');return s.vars[h.scalar(n,'var')]===Number(h.scalar(n,'value'));default:throw Error('Unknown trigger '+n.key);}});}
function run(ns,s){for(const n of ns){switch(n.key){case 'if':if(test(h.children(n,'limit')[0].value,s))run(n.value.filter(x=>x.key!=='limit'),s);break;case 'hidden_effect':run(n.value,s);break;case 'set_country_flag':s.flags.add(n.value);break;case 'set_variable':for(const v of n.value)s.vars[v.key]=Number(v.value);break;case 'add_to_variable':for(const v of n.value)s.vars[v.key]=(s.vars[v.key]||0)+Number(v.value);break;case 'remove_ideas':for(const v of n.value)s.ideas.delete(v.value);break;case 'add_ideas':s.ideas.add(n.value);break;case 'touhou_sync_equipment_adaptation_effect':run(sync,s);break;case 'custom_effect_tooltip':break;default:throw Error('Unknown effect '+n.key);}}}
function reward(n,s){run(h.children({value:h.parse(n.script)},'completion_reward')[0].value,s);}
const snapshot=s=>JSON.stringify({flags:[...s.flags].sort(),ideas:[...s.ideas].sort(),vars:s.vars});
function assertStage(s,done){const level=milestones.filter(id=>done.includes(id)).length;assert.equal(s.vars[variable],level);let mask=0;Object.keys(expectedBonuses).forEach((k,i)=>{if(done.includes('touhou_equipment_'+k))mask|=1<<i;});assert.equal(s.vars.touhou_equipment_adaptation_features,mask);assert.deepEqual([...s.ideas],[level===0&&mask===0?base:'touhou_unfamiliar_equipment_state_'+level+'_'+mask]);assert(s.flags.has('touhou_equipment_adaptation_initialized'));}
// Every reachable ordering of the two prerequisite diamonds must produce the same stages.
let paths=0,prefixes=0;
function visit(done,s){if(done.length===10){paths++;return;}for(const n of nodes.filter(n=>!done.includes(n.id)&&n.requires.allOf.every(g=>g.anyOf.some(id=>done.includes(id))))){const next={...s,flags:new Set(s.flags),ideas:new Set(s.ideas),vars:{...s.vars}};reward(n,next);assertStage(next,[...done,n.id]);assert.equal(next.vars[variable]-(s.vars[variable]||0),milestones.includes(n.id)?1:0);const before=snapshot(next);reward(n,next);run(sync,next);assert.equal(snapshot(next),before,'Repeated reward or load stacked a stage');prefixes++;visit([...done,n.id],next);}}
visit([],c());assert.equal(paths,12);
// Exhaust all flag subsets, including unusual save/console states, and remove duplicate spirits.
for(let mask=0;mask<1024;mask++){const s=c();s.ideas=new Set([...family,...retired]);const done=[];ids.forEach((id,i)=>{if(mask&(1<<i)){s.flags.add(id+'_done');done.push(id);}});run(sync,s);assertStage(s,done);}
function startup(file,s){const on=parse(file)[0],each=h.children(h.children(h.children(on,'on_startup')[0],'effect')[0],'every_country')[0];if(test(h.children(each,'limit')[0].value,s))run(each.value.filter(n=>n.key!=='limit'),s);}
const originalStartup='common/on_actions/touhou_equipment_adaptation.txt',repairStartup='common/on_actions/touhou_equipment_mastery.txt';
for(let level=1;level<=10;level++)for(const order of [[originalStartup,repairStartup],[repairStartup,originalStartup]]){const s=c();ids.slice(0,level).forEach(id=>s.flags.add(id+'_done'));s.flags.add('touhou_equipment_adaptation_progressed');for(const file of order)startup(file,s);assertStage(s,ids.slice(0,level));}
for(const tag of ['JAP','SOV','MKI','KTL']){const s=c();s.tag=tag;s.ideas.clear();startup(originalStartup,s);startup(repairStartup,s);assert.equal(s.ideas.size,0);}
const sprites=[root,game].flatMap(base=>h.files(path.join(base,'interface')).filter(f=>f.endsWith('.gfx')).map(f=>fs.readFileSync(f,'utf8'))).join('\n');
for(const icon of new Set(nodes.map(n=>n.icon)))assert(new RegExp('name\\s*=\\s*"?'+icon+'"?(?:\\s|$)').test(sprites),'Missing sprite '+icon);
for(const lang of ['simp_chinese','english','russian']){
 const content=read('localisation/'+lang+'/touhou_equipment_mastery_l_'+lang+'.yml');assert(content.startsWith('\uFEFFl_'+lang+':'));const sources=content+(lang==='simp_chinese'?read('localisation/simp_chinese/touhou_TOUHOU_focus_authored_l_simp_chinese.yml'):'');
 const counts=new Map();for(const match of sources.matchAll(/^ ([a-zA-Z0-9_]+):/gm))counts.set(match[1],(counts.get(match[1])||0)+1);
 for(const key of [...family.slice(1),...retired,...ids].flatMap(k=>[k,k+'_desc']).concat(ids.map(id=>id+'_reward_tt')))assert.equal(counts.get(key),1,key);
 const full='touhou_unfamiliar_equipment_state_4_63';assert(content.includes(full+':0 "'+({simp_chinese:'幻想乡制式武装',english:'Standard Armament of Gensokyo',russian:'Стандартное вооружение Генсокё'}[lang])+'"'));
}
for(const n of nodes){assert(n.description.trim().length>0,'Missing narrative description');assert(!n.description.includes('个百分点'),'Numerical tooltip leaked into narrative');}
if(applied)for(const [file,content] of outputs)assert.equal(t.sha(fs.readFileSync(path.join(root,file))),t.sha(content),'Applied output differs: '+file);
const report={passed:true,focuses:10,debuffMilestones:4,integratedFeatures:6,displayedSpirits:1,internalAttributeStates:320,legacyStageMigration:true,legalCompletionOrders:paths,testedOrderPrefixes:prefixes,flagCombinations:1024,startupOrders:20,nonTargetCountries:4,existingFocusesPreserved:49,retiredJapaneseFocuses:4,layout:{minX:2,maxX:4,minY:0,maxY:6,errors:[],warnings:[]},stagesWithStats:stats,applied,engineTested:false};
fs.writeFileSync('F:/Hoi4/touhou/docs/focus_trees/touhou_TOUHOU_focus/equipment-validation.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({...report,stagesWithStats:undefined},null,2));
