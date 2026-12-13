// Validate real project reachability, old unlock bypasses and country isolation.
// Static execution of guards, not a claim of in-game UI testing.
const fs=require('fs'),path=require('path'),assert=require('assert'),h=require('./hoi4_script.cjs');
const {parse:P,scalar:S,children:C}=h,root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const m=JSON.parse(read('docs/幻想乡军事原版化迁移清单.json')),config=m.specialProjects.projects;
const projects=P(read('common/special_projects/projects/touhou_projects.txt'));
const baseline=JSON.parse(read('tools/military_migration_baseline.json'));
const original=P(baseline.sources['common/technologies/touhou_trump_card.txt'])[0].value.filter(n=>Array.isArray(n.value));
const checks=[];let scenarios=0;
function check(name,fn){fn();checks.push(name);}
const trim=x=>x.replace(/^"|"$/g,'');
function match(ns,s){return ns.every(n=>{
 if(['AND','FROM'].includes(n.key))return match(n.value,s);
 if(n.key==='OR')return n.value.some(c=>match([c],s));if(n.key==='NOT')return !match(n.value,s);
 if(n.key==='always')return n.value==='yes';if(n.key==='original_tag')return s.tag===n.value;
 if(n.key==='has_dlc')return s.dlcs.has(trim(n.value));if(n.key==='has_country_flag')return s.flags.has(n.value);
 if(n.key==='has_tech')return s.techs.has(n.value);if(n.key==='has_idea')return s.ideas.has(n.value);
 if(n.key==='controls_state')return s.states.has(+n.value);
 if(n.key==='is_special_project_completed')return s.projects.has(n.value.replace(/^sp:/,''));
 throw Error('Unimplemented test trigger '+n.key);
});}
const state=p=>({tag:p.owner,dlcs:new Set(p.requiredDLCs),flags:new Set(['touhou_country_flag_'+p.route+'_first_research']),techs:new Set(p.techs),ideas:new Set(),states:new Set([p.state]),projects:new Set(p.parent?[p.parent]:[])});
function canStart(n,s){scenarios++;return match(C(n,'allowed')[0].value,s)&&match(C(n,'available')[0].value,s)&&C(n,'special_project_parent').flatMap(x=>x.value).every(x=>s.projects.has(x.value));}
function walk(ns,visit){for(const n of ns){visit(n);if(Array.isArray(n.value))walk(n.value,visit);}}
check('Every original trump technology has one native project; no duplicates or missing tiers',()=>{
 assert.equal(projects.length,22);assert.deepStrictEqual(new Set(config.map(x=>x.legacy)),new Set(original.map(x=>x.key)));
 assert.deepStrictEqual(new Set(config.map(x=>x.id)),new Set(projects.map(x=>x.key)));
});
check('All projects require the active route, capital control, reform and every prerequisite',()=>{
 for(const p of config){const n=projects.find(x=>x.key===p.id);assert(canStart(n,state(p)),p.id+' unreachable');
  const noLand=state(p);noLand.states.clear();assert(!canStart(n,noLand),p.id+' ignores homeland');
  const wrong=state(p);wrong.flags.clear();assert(!canStart(n,wrong),p.id+' ignores route');
  for(const forbidden of ['out','changing']){const s=state(p);s.flags.add('touhou_country_flag_'+forbidden+'_first_research');assert(!canStart(n,s),p.id+' ignores '+forbidden);}
  const unreformed=state(p);unreformed.ideas.add('fantasy_research');assert(!canStart(n,unreformed));
  for(const t of p.techs){const s=state(p);s.techs.delete(t);assert(!canStart(n,s),p.id+' bypass '+t);}
  for(const dlc of p.requiredDLCs){const s=state(p);s.dlcs.delete(dlc);assert(!canStart(n,s),p.id+' missing DLC '+dlc);}
  if(p.parent){const s=state(p);s.projects.clear();assert(!canStart(n,s),p.id+' skips parent');}
 }
});
check('Same-route conquerors can research; native countries cannot even own these projects',()=>{
 for(const p of config){const n=projects.find(x=>x.key===p.id);const conqueror=state(p);conqueror.tag=p.owner==='ALI'?'MLS':'ALI';assert(canStart(n,conqueror));
  for(const tag of ['CHI','GER','JAP','USA','SOV','ENG','FRA']){const s=state(p);s.tag=tag;assert(!canStart(n,s),tag+' acquired '+p.id);}
 }
});
check('Puppet projects require actual control of Alice original capital; Goliath forms a full chain',()=>{
 for(const id of ['suicide_puppet_craft_1','suicide_puppet_craft_2']){const p=config.find(x=>x.legacy===id);assert.equal(p.state,1094);assert.equal(p.route,'magic');}
 for(let i=1;i<=4;i++)assert.equal(config.find(p=>p.legacy==='goliath_'+i).parent,'sp_touhou_goliath_'+(i-1));
 assert.equal(config.find(p=>p.legacy==='suicide_puppet_craft_2').parent,'sp_touhou_suicide_puppet_craft_1');
 for(const p of config){const seen=new Set([p.id]);let parent=p.parent;while(parent){assert(!seen.has(parent),'Cyclic project tree');seen.add(parent);const next=config.find(x=>x.id===parent);assert(next,'Missing parent '+parent);for(const d of next.requiredDLCs)assert(p.requiredDLCs.includes(d));parent=next.parent;}}
});
const special=m.models.filter(x=>x.style==='trump'),ids=new Set(special.flatMap(x=>[x.id,x.sourceModel].filter(Boolean)));
for(const plan of [m.armor,m.aircraft])for(const a of plan.aliases)if(ids.has(a.base))for(const id of [a.id,a.presetType])if(id)ids.add(id);
check('Only EVI starts with its fairy project; no direct special stock, designs or legacy permits',()=>{
 let startingCompletions=0;
 for(const folder of ['history/countries','history/units'])for(const file of h.files(path.join(root,folder)).filter(f=>f.endsWith('.txt')))walk(P(fs.readFileSync(file,'utf8')),n=>{
  assert(!(n.key==='set_country_flag'&&/^touhou_project_unlocked_/.test(n.value)),file);
  assert(!(n.key==='set_country_flag'&&special.some(x=>x.historicalFlag===n.value)),file);
  assert(!(['create_equipment_variant','add_equipment_to_stockpile'].includes(n.key)&&ids.has(S(n,'type'))),file);
  assert(!(n.key==='add_equipment_production'&&ids.has(S(C(n,'equipment')[0]||{},'type'))),file);
  assert(!ids.has(n.key),file+' initial air wing');
  if(n.key==='complete_special_project'&&JSON.stringify(n.value).includes('sp_touhou_')){
   assert.equal(path.relative(root,file).replaceAll('\\','/'),'history/countries/EVI - Evil.txt');
   assert.equal(n.value,'sp:sp_touhou_evil_army');startingCompletions++;
  }
 });
 assert.equal(startingCompletions,1);
 assert.deepStrictEqual(m.specialProjects.startingProjects,{EVI:['sp_touhou_evil_army']});
});
check('No live legacy project gates or direct flag grants survive in decisions, effects, events or production',()=>{
 for(const folder of ['common','events'])for(const file of h.files(path.join(root,folder)).filter(f=>f.endsWith('.txt')))walk(P(fs.readFileSync(file,'utf8')),n=>{
  if(['has_country_flag','set_country_flag'].includes(n.key)){
   const flag=Array.isArray(n.value)?S(n,'flag'):n.value;
   assert(!flag?.startsWith('touhou_project_unlocked_'),file);
  }
  assert(!(n.key==='complete_special_project'&&JSON.stringify(n.value).includes('sp_touhou_')),file);
 });
 assert.equal(P(read('common/decisions/touhou_trump_card.txt')).length,0);
});
check('Every special model and alias production requires its exact completed project and active route',()=>{
 const eq=new Map(h.definitions(root,'common/units/equipment','equipments').map(n=>[n.key,n]));
 for(const model of special){const p=config.find(x=>x.legacy===model.unlock),base=eq.get(model.id);assert(base);
  const candidates=[base];for(const plan of [m.armor,m.aircraft])for(const a of plan.aliases)if(a.base===model.id)for(const id of [a.id,a.presetType])if(id&&eq.has(id))candidates.push(eq.get(id));
  for(const e of candidates){const production=C(e,'can_be_produced')[0];if(!production)continue;
   const gates=[];walk(production.value,n=>{if(n.key==='is_special_project_completed')gates.push(n.value);});assert(gates.includes('sp:'+p.id),e.key+' wrong completed project '+gates);
   const s=state(p);s.techs=new Set(h.definitions(root,'common/technologies','technologies').map(x=>x.key));
   s.projects.clear();for(const q of config)s.flags.add('touhou_project_unlocked_'+q.legacy);s.flags.add('touhou_registered_model_'+model.id);
   assert(!match(production.value,s),e.key+' legacy flag bypass');
  }
 }
});
check('Projects have icons, translations, real research time and costs without native ID overrides',()=>{
 const gfx=new Set();for(const f of h.files(path.join(root,'interface')).filter(f=>f.endsWith('.gfx')))walk(P(fs.readFileSync(f,'utf8')),n=>{if(n.key?.toLowerCase()==='spritetype'&&S(n,'name'))gfx.add(trim(S(n,'name')));});
 const nativeIds=new Set();for(const f of h.files('F:/SteamLibrary/steamapps/common/Hearts of Iron IV/common/special_projects/projects').filter(f=>f.endsWith('.txt')))for(const n of P(fs.readFileSync(f,'utf8')))nativeIds.add(n.key);
 for(const n of projects){assert(!nativeIds.has(n.key));assert(gfx.has(S(n,'icon')),n.key+' missing art '+S(n,'icon'));assert(S(n,'prototype_time'));assert(C(n,'breakthrough_cost')[0].value.some(x=>+x.value>0));
  for(const lang of ['simp_chinese','english','russian']){const loc=read('localisation/'+lang+'/touhou_special_projects_l_'+lang+'.yml');for(const suffix of ['','_desc','_reward'])assert(loc.includes(' '+n.key+suffix+':0 '));}
 }
});
check('Regeneration is idempotent and cannot restore free starting missile ammunition',()=>{
 assert.equal(require('./migrate_special_projects.cjs').migrateSpecialProjects().changedFiles,0);
 assert.equal(require('./migrate_puppet_missile.cjs').migratePuppetMissile().changedFiles,0);
});
const report={checks:checks.length,scenarios,passed:checks,engineTested:false,limitation:'Script and condition evaluation only; facility UI and project completion must also be checked in a new game.'};
fs.writeFileSync('F:/Hoi4/touhou/special-projects-check.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
