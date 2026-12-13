// Regression checks on the shipped scripts, independent of the generator's arithmetic.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const h=require('./hoi4_script.cjs'),{children:C,scalar:S}=h;
const root=path.resolve(__dirname,'..'),game=process.env.HOI4_GAME||'F:/SteamLibrary/steamapps/common/Hearts of Iron IV';
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const manifest=JSON.parse(read('docs/幻想乡军事原版化迁移清单.json'));
const {armor,aircraft}=manifest;
const dir='common/units/equipment';
const index=nodes=>new Map(nodes.map(n=>[n.key,n]));
const equipment=index(h.definitions(root,dir,'equipments'));
const parts=index(h.definitions(root,dir+'/modules','equipment_modules'));
const native=index(h.definitions(game,dir+'/modules','equipment_modules'));
const aliases=new Map([...armor.aliases,...aircraft.aliases].map(a=>[a.id,a]));
const near=(a,b,info)=>assert(Math.abs(a-b)<1e-6,info+': '+a+' != '+b);
const report={presets:0,airPackages:0,fighters:0,armorFamilies:0,projectParts:0,shipHulls:0};
const slots=n=>C(n,'module_slots')[0].value;
function categories(slot){return C(slot,'allowed_module_categories').flatMap(b=>b.value.map(n=>n.value));}
function accepts(frame,slot,id,control){
  const cat=S(parts.get(id)||native.get(id),'category');
  const direct=categories(slots(frame).find(n=>n.key===slot));
  if(direct.includes(cat))return true;
  return control&&C(parts.get(control),'allowed_module_categories').some(b=>C(b,slot).some(v=>v.value.some(n=>n.value===cat)));
}
function limited(frame,key,id,max){
  assert(C(frame,'module_count_limit').some(n=>S(n,key)===id&&C(n,'count')[0].op==='<'&&+S(n,'count')===max+1),frame.key+' lacks limit on '+id);
}
function sum(frame,ids){
  const total={},scale={};
  for(const field of frame.value)if(typeof field.value==='string'&&Number.isFinite(+field.value))total[field.key]=+field.value;
  for(const id of ids.filter(k=>k!=='empty')){
    const part=parts.get(id)||native.get(id);assert(part,id);
    for(const [key,obj] of [['add_stats',total],['multiply_stats',scale]])for(const b of C(part,key))for(const v of b.value)obj[v.key]=(obj[v.key]||0)+Number(v.value);
  }
  for(const [k,v] of Object.entries(scale))total[k]=(total[k]||0)*(1+v);
  return total;
}
const scripts=h.parse(read('common/scripted_effects/touhou_vanilla_military.txt'));
const designs=new Map();
(function visit(nodes){
  for(const n of nodes)if(Array.isArray(n.value)){
    if(C(n,'create_equipment_variant').length)designs.set(S(n,'set_country_flag'),C(n,'create_equipment_variant')[0]);
    visit(n.value);
  }
})(scripts);
const defines=fs.readFileSync(path.join(game,'common/defines/00_defines.lua'),'utf8');
function define(k){return +defines.match(new RegExp('\\b'+k+'\\s*=\\s*([\\d.]+)'))[1];}
const categoryIcons=new Set(manifest.categoryIcons.map(m=>m.category));
for(const plan of [aircraft,armor]){
  const categoryOwners=new Map();
  for(const frame of plan.models){
    const n=equipment.get(frame.id);
    for(const s of slots(n))for(const cat of categories(s)){
      if(!categoryOwners.has(cat))categoryOwners.set(cat,new Set());
      categoryOwners.get(cat).add(frame.id);
    }
  }
  for(const m of plan.modules){
    const category=S(parts.get(m.id),'category');
    assert.equal(category,m.category,m.id);
    assert(categoryIcons.has(category),category);
    const live=C(parts.get(m.id),'add_stats')[0];
    for(const [k,v] of Object.entries(m.values||{}))near(+(S(live,k)||0),v,m.id+' '+k);
  }
  for(const p of plan.presets){
    const alias=aliases.get(p.type),frame=equipment.get(alias?.base||p.type);
    const design=designs.get(p.flag);
    assert(design&&S(design,'type')===p.type,p.id);
    const installed=Object.fromEntries(C(design,'modules')[0].value.map(n=>[n.key,n.value]));
    assert.deepEqual(installed,p.modules,p.id);
    for(const [slot,id] of Object.entries(installed))if(id!=='empty'){
      assert(accepts(frame,slot,id,installed.turret_type_slot),p.id+' '+slot);
    }
    const stats=sum(frame,Object.values(installed));
    if(plan===aircraft){
      const main=installed.fixed_main_weapon_slot, cat=S(parts.get(main),'category');
      assert.deepEqual(categoryOwners.get(cat),new Set([frame.key]),main+' transferred to another frame');
      for(const s of slots(frame).filter(s=>s.key!=='fixed_main_weapon_slot'))assert(!categories(s).includes(cat),main+' allowed as secondary');
      for(const id of [installed.special_type_slot_1,installed.special_type_slot_2])limited(frame,'category',S(parts.get(id),'category'),1);
      near(stats.weight/stats.thrust,.88,p.name+' weight');
      stats.air_agility+=(stats.thrust-stats.weight)*define('THRUST_WEIGHT_AGILITY_FACTOR');
      for(const k of ['air_defence','air_attack','air_agility','air_range','maximum_speed','build_cost_ic','reliability'])near(stats[k]||0,p.balance?.[k]??p.expected[k]??0,p.name+' '+k);
      if(['fighter','heavy_fighter'].includes(p.role))report.fighters++;
      report.airPackages++;
    }
    report.presets++;
  }
  // All project components stay on the project that paid for them, including engines and defensive kits.
  for(const model of plan.models.filter(m=>m.style==='trump')){
    const lic=plan.licenses.find(l=>l.id===model.license);
    for(const id of lic.modules){
      const cat=S(parts.get(id),'category');
      assert.deepEqual(categoryOwners.get(cat),new Set([model.id]),'Project part leak: '+id);
      report.projectParts++;
    }
  }
}
for(const m of armor.models.filter(m=>!m.nativeStatSource)){
  const f=equipment.get(m.id),family=armor.allocated.filter(a=>a.base===m.id);
  const first=family.find(a=>a.chassis===a.base),control=first.modules.turret_type_slot;
  const gun=C(parts.get(first.modules.main_armament_slot),'add_stats')[0];
  assert(!S(gun,'hardness')&&!S(gun,'armor_value'),m.id);
  near(+S(f,'hardness'),first.expected.hardness,m.id);
  assert(+(S(gun,'breakthrough')||0)<=first.expected.breakthrough*.101,m.id);
  for(const a of family.filter(a=>a!==first)){
    const cat=S(parts.get(a.modules.main_armament_slot),'category');
    const controls=[...parts.values()].filter(n=>C(n,'allowed_module_categories').some(b=>C(b,'main_armament_slot').some(v=>v.value.some(k=>k.value===cat))));
    assert.deepEqual(controls.map(n=>n.key),[control],a.chassis);
    assert(![...equipment.values()].some(f=>C(f,'module_slots').some(b=>Array.isArray(b.value)&&b.value.some(s=>categories(s).includes(cat)))),cat);
    const minimum=sum(f,[control,a.modules.main_armament_slot]);
    for(const k of ['breakthrough','armor_value','defense'])assert(minimum[k]>=-1e-6,a.chassis+' '+k);
  }
  report.armorFamilies++;
}
const tank=armor.presets.find(p=>p.id==='touhou_magic_medium_tank_equipment_2');
const frame=equipment.get(tank.type);
assert(accepts(frame,'main_armament_slot','tank_medium_cannon_2',tank.modules.turret_type_slot));
const swapped=sum(frame,Object.values({...tank.modules,main_armament_slot:'tank_medium_cannon_2'}));
near(swapped.hardness,.85,tank.name);near(swapped.breakthrough,68,tank.name);near(swapped.armor_value,75,tank.name);
report.refit={hardness:swapped.hardness,breakthrough:swapped.breakthrough,armor:swapped.armor_value};
const project=h.parse(read('common/special_projects/projects/touhou_projects.txt')).find(n=>n.key==='sp_touhou_lotus');
const unlocks=C(C(project,'project_output')[0],'enable_equipment_modules')[0].value.map(n=>n.value);
const shipParts=[...parts.keys()].filter(k=>k.startsWith('ship_lotus_'));
assert.equal(shipParts.length,15);assert.deepEqual(unlocks.sort(),shipParts.sort());
for(const id of ['lotus_equipment_0','lotus_equipment_1','lotus_equipment_2']){
  const hull=equipment.get(id);
  for(const key of ['secondary_battery','dp_light_battery'])limited(hull,'module','ship_lotus_'+key,2);
  assert(h.render(C(hull,'can_be_produced')).includes('is_special_project_completed = sp:sp_touhou_lotus'));
  for(const part of shipParts)assert(slots(hull).some(s=>categories(s).includes(S(parts.get(part),'category'))),id+' '+part);
  report.shipHulls++;
}
const lotus=equipment.get('lotus_equipment_2');
const deckCount=slots(lotus).filter(s=>categories(Array.isArray(s.value)?s:slots(lotus).find(n=>n.key===s.value)).includes('ship_lotus_plus')).length;
assert.equal(deckCount,5);
const ship=ids=>sum(lotus,ids.map(k=>'ship_lotus_'+k));
const fast=ship(['engine_DD','armor_thin','deck_space_plus']);
const profile=define('HIT_PROFILE_MULT')*fast.surface_visibility/(define('HIT_PROFILE_SPEED_FACTOR')*fast.naval_speed+define('HIT_PROFILE_SPEED_BASE'));
const economy=ship(['engine_CV','armor_thick',...Array(deckCount).fill('deck_space_plus')]);
const aa=ship(['engine_BB','armor','fire_control_system','deck_space_plus',...Array(deckCount-1).fill('anti_air'),'dp_light_battery','dp_light_battery']);
near(economy.build_cost_ic,36000,'carrier price');near(profile,100*14/48,'profile');near(aa.anti_air_attack,183.48,'AA stacking');
report.lotus={economyCost:economy.build_cost_ic,capacity:economy.carrier_size*define('CARRIER_SIZE_STAT_INCREMENT'),speed:fast.naval_speed,visibility:fast.surface_visibility,profile,oneDeckAA:aa.anti_air_attack};
assert.equal(report.presets,98);assert.equal(report.airPackages,42);assert.equal(report.fighters,19);
assert.equal(report.armorFamilies,17);assert.equal(report.projectParts,46);
assert.equal(require('./designer_balance.cjs').build().outputs.size,0,'Generated files are out of date');
console.log(JSON.stringify(report,null,2));
