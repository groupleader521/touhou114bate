const fs=require('fs'),path=require('path'),assert=require('assert'),h=require('./hoi4_script.cjs');
const root=path.resolve(__dirname,'..'),game='F:/SteamLibrary/steamapps/common/Hearts of Iron IV';
const {parse:P,render:R,scalar:S,children:C}=h;
const m=JSON.parse(fs.readFileSync(path.join(root,'docs/幻想乡军事原版化迁移清单.json'),'utf8'));
const native=new Map(h.definitions(game,'common/units/equipment','equipments').map(n=>[n.key,n]));
const local=new Map(h.definitions(root,'common/units/equipment','equipments').map(n=>[n.key,n]));
const modTags=['ALI','DES','HAK','DLD','HEL','SSS','OPP','RAB','TEM','BLQ','KAP','TEN','HUM','VAM','MLS','EVI'];
const allModTags=[...modTags,'MKI'];
const nativeTags=[...new Set(h.files(path.join(game,'common/country_tags'))
 .filter(f=>f.endsWith('.txt')).flatMap(f=>P(fs.readFileSync(f,'utf8')).map(n=>n.key)))]
 .filter(t=>/^[A-Z0-9]{3}$/.test(t)&&!allModTags.includes(t));
const rows=m.productionFiltering.replacements;
const registered=new Set(m.countryRegistrations.map(x=>x.flag));
const godFlag='touhou_god_of_makai_country_flag',license='makai_modern_equipment_license';
const techs=new Set([...h.definitions(game,'common/technologies','technologies').map(n=>n.key),license]);
const aat='"Arms Against Tyranny"';
const restrictions=['BUL_army_restrictions','BUL_army_restrictions_aat'];
function state(tag,style='magic',ready=true){
 const flags=new Set(ready?registered:[]);
 if(style)flags.add('touhou_country_flag_'+style+'_first_research');
 if(ready)flags.add(godFlag);
 return {tag,flags,techs:ready?techs:new Set(),dlc:true,idea:null};
}
// Interpret only the trigger subset used by these guards. Fail on new syntax.
function match(ns,s){
 let previousIf;
 return ns.every(n=>{
  if(n.key==='if'){
   const limits=C(n,'limit');
   assert.equal(limits.length,1);
   previousIf=match(limits[0].value,s);
   return !previousIf||match(n.value.filter(x=>x.key!=='limit'),s);
  }
  if(n.key==='else'){
   assert.notEqual(previousIf,undefined,'Unexpected else without if');
   const skip=previousIf;
   previousIf=undefined;
   return skip||match(n.value,s);
  }
  previousIf=undefined;
  switch(n.key){
   case 'AND':return match(n.value,s);
   case 'OR':return n.value.some(x=>match([x],s));
   case 'NOT':return !n.value.some(x=>match([x],s));
   case 'original_tag':return n.value===s.tag;
   case 'has_country_flag':return s.flags.has(n.value);
   case 'has_tech':return s.techs.has(n.value);
   case 'always':return n.value==='yes';
   case 'has_dlc':assert.equal(n.value,aat);return s.dlc;
   case 'has_idea':assert(restrictions.includes(n.value));return n.value===s.idea;
   default:throw Error('Unexpected filter condition '+n.key);
  }
 });
}
function producible(n,s){
 assert(n,'Missing equipment definition');
 return match(C(n,'can_be_produced').flatMap(t=>t.value),s);
}
function vanillaGate(id){
 const n=native.get(id);
 if(C(n,'can_be_produced').length)return n;
 for(const key of ['archetype','parent']){
  const parent=native.get(S(n,key));
  if(parent&&C(parent,'can_be_produced').length)return parent;
 }
 return n;
}
const checks=[];
let scenarios=0;
function check(name,fn){fn();checks.push(name);}
check('Only actual production gates require a native file override',()=>{
 const errors=[];
 const approved=require('./filter_native_production.cjs').validateProductionOverrides({root,game,manifest:m,errors});
 assert.deepStrictEqual(errors,[]);
 const ids=new Set(rows.map(x=>x.native));
 assert(ids.size>0&&ids.size===rows.length,'Missing or duplicate production inventory');
 const files=new Set(rows.map(row=>path.relative(game,native.get(row.native).file).replaceAll('\\','/')));
 assert.deepStrictEqual(approved.allowedFiles,files);
 assert.deepStrictEqual(new Set(Object.keys(m.productionFiltering.sources)),files);
 const equipmentDir=path.join(root,'common/units/equipment');
 for(const file of h.files(equipmentDir)){
  const relative=path.relative(root,file).replaceAll('\\','/');
  if(file.endsWith('.txt')&&fs.existsSync(path.join(game,relative)))assert(files.has(relative),'Unused override '+relative);
 }
 for(const id of approved.allowedIds){
  const a=local.get(id),b=native.get(id);assert(a&&b);
  assert.equal(R(a.value.filter(x=>x.key!=='can_be_produced')),R(b.value.filter(x=>x.key!=='can_be_produced')),'Native stats/upgrade chain changed '+id);
  if(!ids.has(id))assert.equal(R(a.value),R(b.value),'Untargeted native definition changed '+id);
 }
});
check('Native and Touhou routes respect original restrictions and available replacements',()=>{
 const pairs=rows.map(row=>({...row,original:vanillaGate(row.native)}));
 assert(nativeTags.includes('BUL'));
 for(const tag of [...nativeTags,...allModTags]){
  const mod=allModTags.includes(tag);
  for(const style of ['magic','wakan','demonforce','out',null])
  for(const ready of (mod?[false,true]:[true]))
  for(const tech of (mod?[false,true]:[true])){
   const s=state(tag,style,ready);
   s.techs=tech?techs:new Set();
   for(const dlc of [false,true])for(const idea of [null,...restrictions]){
    s.dlc=dlc;s.idea=idea;
    for(const row of pairs){
     const replacement=mod&&row.models.some(id=>producible(local.get(id),s));
     const expected=producible(row.original,s)&&!replacement;
     assert.equal(producible(local.get(row.native),s),expected,[tag,style,row.native,ready,tech,dlc,idea].join('/'));
     scenarios++;
    }
   }
  }
 }
});
check('Bulgaria uses the matching inherited restriction with and without AAT',()=>{
 for(const dlc of [false,true])for(const idea of [null,...restrictions]){
  const s={...state('BUL'),dlc,idea};
  assert.equal(producible(local.get('armored_support_vehicle_1'),s),idea!==restrictions[Number(dlc)]);
 }
});
check('MKI advanced models require both the country flag and the licence',()=>{
 const models=JSON.parse(fs.readFileSync(path.join(root,'docs/魔界装备迁移清单.json'),'utf8')).models.filter(x=>x.modular===false);
 assert(models.length>0);
 for(const model of models){
  const affected=rows.filter(row=>row.models.includes(model.id));
  assert(affected.length,'Unmapped MKI replacement '+model.id);
  for(const flag of [true,false])for(const tech of [true,false]){
   const s=state('MKI',null,false);
   if(flag)s.flags.add(godFlag);
   if(tech)s.techs.add(license);
   assert.equal(producible(local.get(model.id),s),flag&&tech,model.id);
   for(const row of affected)assert.equal(producible(local.get(row.native),s),!(flag&&tech),row.native);
  }
 }
});
check('Alice screenshot regression leaves one infantry choice and one support choice at game start',()=>{
 const s=state('ALI','magic',false);s.techs.add('infantry_weapons');s.techs.add('tech_support');
 for(const [vanilla,own]of [['infantry_equipment_0','touhou_magic_infantry_equipment_0'],['support_equipment_1','touhou_support_equipment_1']]){
  assert(producible(local.get(vanilla),s),'Native fallback missing before registration');assert(!producible(local.get(own),s));
  s.flags.add('touhou_registered_model_'+own);assert(!producible(local.get(vanilla),s),'Duplicate native entry remains');assert(producible(local.get(own),s),'Own model hidden');
 }
 assert.equal(S(local.get('touhou_magic_infantry_equipment_0'),'build_cost_ic'),'0.47');
});
check('Route changes restore unmatched native equipment and retain unreached-tier fallback',()=>{
 const s=state('ALI','magic');assert(!producible(local.get('infantry_equipment_0'),s));
 s.flags.delete('touhou_country_flag_magic_first_research');s.flags.add('touhou_country_flag_out_first_research');assert(producible(local.get('infantry_equipment_0'),s));
 s.flags.delete('touhou_country_flag_out_first_research');s.flags.add('touhou_country_flag_demonforce_first_research');
 assert(producible(local.get('artillery_equipment_1'),s),'Demonforce has no ordinary artillery counterpart');
 assert(!producible(local.get('anti_air_equipment_1'),s));
 s.flags.delete('touhou_registered_model_touhou_demonforce_infantry_equipment_3');assert(producible(local.get('infantry_equipment_3'),s),'Unregistered tier lost fallback');
});
check('Version-zero suffix customization is confined to the 16 mod countries',()=>{
 for(const lang of ['simp_chinese','english','russian']){
  const file=path.join(root,'localisation',lang,'touhou_equipment_versions_l_'+lang+'.yml'),text=fs.readFileSync(file,'utf8');
  const keys=[...text.matchAll(/^\s*([^\s:]+):0 ""$/gm)].map(x=>x[1]);assert.deepStrictEqual(new Set(keys),new Set(modTags.map(t=>t+'_EQUIPMENT_VERSION_0')));
  assert(!/^\s*EQUIPMENT_VERSION/m.test(text));assert(!/_VERSION_[1-9]/.test(text));
 }
});
check('Filter regeneration is idempotent',()=>assert.equal(require('./filter_native_production.cjs').filterNativeProduction({dryRun:true}).changedFiles,0));
const report={checks:checks.length,scenarios,nativeCountries:nativeTags.length,modCountries:allModTags.length,
 nativeModels:rows.length,sourceFiles:Object.keys(m.productionFiltering.sources).length,passed:checks,engineTested:false,
 limitation:'Static production guard simulation. Does not exercise the in-game production UI.'};
fs.writeFileSync('F:/Hoi4/touhou/production-filter-check.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
