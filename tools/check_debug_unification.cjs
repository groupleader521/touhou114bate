'use strict';
// AST/scope simulation, not an HOI4 engine test. Reward implementations are checked separately.
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),h=require('./hoi4_script.cjs');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),parse=f=>h.parse(read(f));
const effects=new Map(['common/scripted_effects/touhou_debug_unification.txt','common/scripted_effects/touhou_unified_reform.txt','common/scripted_effects/touhou_progression_effects.txt','common/scripted_effects/all_scripted_effects.txt'].flatMap(parse).map(n=>[n.key,n.value]));
const trigger=parse('common/scripted_triggers/touhou_debug_unification.txt')[0];
const tags=h.children(trigger,'OR')[0].value.map(n=>n.value),reforms=['society','fiscal','research','army','industry'];
assert.equal(new Set(tags).size,16);
const decision=h.children(parse('common/decisions/touhou_debug_decisions.txt')[0],'touhou_debug_become_new_gensokyo')[0];
assert.equal(h.scalar(decision,'cost'),'0');assert.equal(h.scalar(decision,'fire_only_once'),'yes');assert.equal(h.scalar(h.children(decision,'ai_will_do')[0],'factor'),'0');
assert.equal(h.scalar(h.children(parse('common/decisions/categories/touhou_debug_decision_categories.txt')[0],'visible')[0],'is_debug'),'yes');
const allEvents=parse('events/touhou.txt'),event=allEvents.find(n=>h.scalar(n,'id')==='touhou_end.4');
const oldEvents=h.parse(fs.readFileSync('F:/Hoi4/touhou/backups/debug_unification/events/touhou.txt','utf8')),oldEvent=oldEvents.find(n=>h.scalar(n,'id')==='touhou_end.4');
const original=h.children(oldEvent,'option')[0].value.filter(n=>!['name','ai_chance','touhou_load_unified_focus_effect'].includes(n.key));
const shared=effects.get('touhou_begin_unified_reform_effect');
assert.equal(h.render(shared.find(n=>n.key==='if').value.filter(n=>n.key!=='limit')),h.render(original),'Reform effects must retain original values and character logic');
const japanEvents=new Set(['touhou_difficulty_select.8','touhou_difficulty_select.81']);
assert.equal(h.render(allEvents.filter(n=>n!==event&&!japanEvents.has(h.scalar(n,'id')))),h.render(oldEvents.filter(n=>n!==oldEvent&&!japanEvents.has(h.scalar(n,'id')))),'Unrelated events changed');
const option=h.children(event,'option')[0];assert.equal(h.scalar(option,'touhou_begin_unified_reform_effect'),'yes');
assert(read('common/decisions/touhou.txt').includes('country_event = { id = touhou_end.4 days = 10 }'),'Normal waiting period changed');
let scenarios=0;
function country(tag,original=tag){return {tag,original,exists:true,ai:true,debug:true,subject:false,government:'neutrality',flags:new Set(),ideas:new Set(),characters:new Set(),vars:{},timers:new Set(),rewards:{},tree:'national',completed:['existing_focus'],loads:0,pp:0,stability:0,war:0};}
function evaluate(ns,c,world){return ns.every(n=>{
 const v=n.value;
 switch(n.key){
 case 'OR':return v.some(x=>evaluate([x],c,world));case 'NOT':return !v.every(x=>evaluate([x],c,world));
 case 'touhou_is_original_gensokyo_country':return evaluate(trigger.value,c,world)===(v==='yes');
 case 'original_tag':return c.original===v;case 'is_ai':return c.ai===(v==='yes');case 'is_debug':return c.debug===(v==='yes');
 case 'exists':return c.exists===(v==='yes');case 'is_subject':return c.subject===(v==='yes');case 'has_government':return c.government===v;
 case 'has_country_flag':return c.flags.has(v);case 'has_idea':return c.ideas.has(v);case 'has_character':return c.characters.has(v);
 case 'has_variable':return Object.hasOwn(c.vars,v);case 'has_focus_tree':return c.tree===v;case 'has_state_flag':return c.gensokyo&&v==='is_gensokyo_state_flag';
 default:throw Error('Unmodelled trigger '+n.key);
 }
});}
function run(ns,c,world,prev=null){for(const n of ns){const v=n.value;
 if(effects.has(n.key)){run(effects.get(n.key),c,world,prev);continue;}
 const reform=reforms.find(x=>n.key===`touhou_${x}_reform_finish_effect`);
 if(reform){assert.equal(c.timers.size,0,'Cancel active reforms before paying rewards');c.rewards[reform]=(c.rewards[reform]||0)+1;c.flags.add(`touhou_${reform}_reform_finished_flag`);if(reform==='society'){if(c.ideas.delete('fantasy_live'))c.ideas.add('fantasy_live2');}else c.ideas.delete('fantasy_'+({fiscal:'government'}[reform]||reform));continue;}
 switch(n.key){
 case 'if':if(evaluate(h.children(n,'limit')[0].value,c,world))run(v.filter(x=>x.key!=='limit'),c,world,prev);break;
 case 'hidden_effect':run(v,c,world,prev);break;
 case 'ROOT':run(v,world.player,world,c);break;
 case 'overlord':run(v,world.overlord,world,c);break;
 case 'every_other_country':for(const target of world.countries.filter(x=>x!==c&&x.exists))if(evaluate(h.children(n,'limit')[0].value,target,world))run(v.filter(x=>x.key!=='limit'),target,world,c);break;
 case 'every_state':for(const state of world.states)if(evaluate(h.children(n,'limit')[0].value,state,world))run(v.filter(x=>x.key!=='limit'),state,world,c);break;
 case 'annex_country':assert.equal(h.scalar(n,'target'),'PREV');assert.equal(h.scalar(n,'transfer_troops'),'yes');assert(prev!==c);prev.exists=false;world.annexed.push(prev.tag);for(const state of world.states)if(state.owner===prev.tag)state.owner=c.tag;break;
 case 'set_autonomy':assert.equal(h.scalar(n,'target'),'ROOT');assert.equal(h.scalar(n,'autonomy_state'),'autonomy_free');world.player.subject=false;break;
 case 'transfer_state_to':assert.equal(v,'ROOT');c.owner=world.player.tag;break;
 case 'add_core_of':assert.equal(v,'ROOT');c.core=world.player.tag;break;
 case 'remove_decision':c.timers.delete(v);break;
 case 'set_country_flag':c.flags.add(v);break;
 case 'set_global_flag':world.flags.add(v);break;
 case 'set_cosmetic_tag':c.cosmetic=v;break;
 case 'set_variable':for(const x of v){if(x.key.startsWith('global.')){assert.equal(x.value,'ROOT');world.unifier=c.tag;}else c.vars[x.key]=Number(x.value);}break;
 case 'load_focus_tree':assert.equal(h.scalar(n,'keep_completed'),'yes');c.tree=h.scalar(n,'tree');c.loads++;break;
 case 'touhou_start_japan_invasion_countdown_effect':assert.equal(c.tree,'touhou_TOUHOU_focus');break; // Timer behavior is exercised by check_japan_conflict.cjs.
 case 'add_political_power':c.pp+=Number(v);break;case 'add_stability':c.stability+=Number(v);break;case 'add_war_support':c.war+=Number(v);break;
 case 'remove_ideas':if(Array.isArray(v))v.forEach(x=>c.ideas.delete(x.value));else c.ideas.delete(v);break;
 case 'add_dynamic_modifier':c.dynamic=h.scalar(n,'modifier');break;
 case 'generate_character':c.characters.add(h.scalar(n,'token_base'));break;
 case 'dismantle_faction':c.faction=false;break;
 case 'custom_effect_tooltip':case 'name':case 'ai_chance':break;
 default:throw Error('Unmodelled effect '+n.key);
 }
}}
const snapshot=w=>JSON.stringify(w,(_k,v)=>v instanceof Set?[...v].sort():v);
for(const [index,tag] of tags.entries())for(const mode of ['fresh','active_reforms','partial_reforms','unified','legacy_unified']){
 const player=country(tag);player.ai=false;player.subject=mode==='fresh';player.government=['fascism','communism','democratic','neutrality'][index%4];player.ideas=new Set(['fantasy_live','fantasy_government','fantasy_research','fantasy_army','fantasy_industry']);
 const world={player,countries:[player,...tags.filter(x=>x!==tag).map(x=>country(x)),...['JAP','SOV','MKI','KTL'].map(x=>country(x)),country('D01',tag)],flags:new Set(),annexed:[],states:[{gensokyo:true,owner:tag},{gensokyo:true,owner:'JAP'},{gensokyo:false,owner:'JAP'}]};world.overlord=world.countries.find(c=>c.tag==='JAP');
 if(mode==='active_reforms')player.timers=new Set(reforms.map(x=>'touhou_'+x+'_reform'));
 if(mode==='partial_reforms')for(const x of ['society','research']){player.flags.add(`touhou_${x}_reform_finished_flag`);player.rewards[x]=1;}
 if(mode.includes('unified')){player.flags.add('touhou_country_flag_unity_end');player.flags.add('touhou_all_country_unify_for_country');player.vars.touhou_var_fantasy_consumer_goods_expected_value=-0.17;player.tree='touhou_TOUHOU_focus';if(mode==='unified')player.flags.add('touhou_unified_reform_initialized');}
 assert(evaluate(h.children(decision,'allowed')[0].value,player,world));assert(evaluate(h.children(decision,'available')[0].value,player,world));
 run(h.children(decision,'complete_effect')[0].value,player,world);
 assert.equal(world.annexed.length,16);assert(!world.annexed.includes(tag));for(const x of ['JAP','SOV','MKI','KTL'])assert(world.countries.find(c=>c.tag===x).exists);
 assert.equal(world.states[2].owner,'JAP');for(const state of world.states.slice(0,2)){assert.equal(state.owner,tag);assert.equal(state.core,tag);}
 assert.equal(player.subject,false);assert.equal(player.cosmetic,'TOUHOU_UNIFIED');assert.equal(world.unifier,tag);assert(world.flags.has('touhou_all_country_unify'));
 assert.equal(player.timers.size,0);for(const x of reforms){assert(player.flags.has(`touhou_${x}_reform_finished_flag`));assert.equal(player.rewards[x],1);}
 assert.equal(player.tree,'touhou_TOUHOU_focus');assert.deepEqual(player.completed,['existing_focus']);assert(!evaluate(h.children(decision,'visible')[0].value,player,world));
 assert.equal(player.vars.touhou_var_fantasy_consumer_goods_expected_value,mode.includes('unified')?-0.17:0.2);
 const after=snapshot(world);run(effects.get('touhou_debug_become_new_gensokyo_effect'),player,world);assert.equal(snapshot(world),after,'Repeated decision changed state');
 run(option.value,player,world);assert.equal(snapshot(world),after,'Previously opened reform event reset state');assert(!evaluate(h.children(event,'trigger')[0].value,player,world),'Delayed reform event still eligible');scenarios++;
}
for(const [tag,ai,debug] of [['JAP',false,true],['MKI',false,true],['KTL',false,true],['ALI',true,true],['ALI',false,false]]){const player=country(tag);player.ai=ai;player.debug=debug;const w={player};const before=snapshot(w);run(effects.get('touhou_debug_become_new_gensokyo_effect'),player,w);assert.equal(snapshot(w),before);scenarios++;}
for(const [lang,file] of [['simp_chinese','touhou/touhou_debug_decisions'],['english','touhou_debug_unification'],['russian','touhou_debug_unification']]){const b=fs.readFileSync(path.join(root,`localisation/${lang}/${file}_l_${lang}.yml`));assert.equal(b.subarray(0,3).toString('hex'),'efbbbf');for(const k of ['touhou_debug_become_new_gensokyo','touhou_debug_become_new_gensokyo_desc','touhou_debug_become_new_gensokyo_tt'])assert.equal([...b.toString().matchAll(new RegExp('^ '+k+':','gm'))].length,1);}
const report={passed:true,scopeSimulationScenarios:scenarios,reformEventEffectsPreserved:true,normalTenDayWaitPreserved:true,localizationLanguages:3,engineTested:false,limits:'AST scope simulation; native annexation, autonomy, timer cancellation and UI refresh still need engine testing.'};
const out='F:/Hoi4/touhou/docs/debug_unification/validation.json';fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
