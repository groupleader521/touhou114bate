// Last step after the military, missile and project migrations. Only owns the designer outputs below.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), assert = require('assert/strict');
const {parse,render,node:N,children:C,scalar:S} = require('./hoi4_script.cjs');
const {specialize} = require('./touhou_module_concepts.cjs');
const {optionalModuleDirectory} = require('./optional_designer_modules.cjs');

const root = path.resolve(__dirname,'..'), manifestFile = 'docs/幻想乡军事原版化迁移清单.json';
const dir = 'common/units/equipment/', modDir = dir+'modules/';
const read = f => fs.readFileSync(path.join(root,f),'utf8');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const round = v => Number(v.toFixed(8));
const statNodes = values => Object.entries(values).filter(([,v])=>v!==0).map(([k,v])=>N(k,String(round(v))));
const get = (n,k) => {const child=C(n,k); assert.equal(child.length,1,n.key+' / '+k); return child[0];};
function set(n,k,v) {
  const value = typeof v==='number'?String(round(v)):v;
  if(C(n,k).length) get(n,k).value=value;
  else n.value.push(N(k,value));
}
function addChoice(n,value) {
  if(!n.value.some(c=>c.value===value)) n.value.push(N(null,value));
}
function cap(frame,key,id,max) {
  const current = C(frame,'module_count_limit').find(n=>S(n,key)===id);
  const nodes=[N(key,id),N('count',String(max+1),'<')];
  if(current)current.value=nodes;
  else frame.value.push(N('module_count_limit',nodes));
}
const byKey = list => new Map(list.map(x=>[x.key,x]));
const slots = frame => get(frame,'module_slots');
const choices = (frame,slot) => get(get(slots(frame),slot),'allowed_module_categories');
const fitPrefix='fit_';

// The two earliest beast fighters previously carried near-1940 performance at 1933/36 prices.
// Keep the original p.expected intact for the historical migration audit.
const earlyFighters = {
  touhou_demonforce_fighter_equipment_0:{air_attack:24,air_defence:12},
  touhou_demonforce_fighter_equipment_1:{air_attack:38,air_defence:19}
};
exports.earlyFighters=earlyFighters;

function build() {
  const previous = new Map(), outputs = new Map();
  function input(file) {
    if(!previous.has(file))previous.set(file,read(file));
    return previous.get(file);
  }
  const json = file=>JSON.parse(input(file));
  const saveJson = (file,data)=>outputs.set(file,JSON.stringify(data,null,2)+'\n');
  const master=json(manifestFile), {armor,aircraft}=master;
  const armorFile='docs/装甲模块化迁移清单.json', aircraftFile='docs/飞机模块化迁移清单.json';
  assert.deepEqual(armor,json(armorFile),'Armor migration manifests diverged');
  assert.deepEqual(aircraft,json(aircraftFile),'Aircraft migration manifests diverged');
  const catalogFile='docs/特殊配件与副武器设计清单.json', catalog=json(catalogFile);
  assert.equal(aircraft.presets.length,42,'Run the missile migration before balancing');
  assert.equal(armor.presets.length,56);
  const scripts=[];
  function script(file) {
    const text=input(file), tree=parse(text);
    scripts.push({file,tree,header:text.slice(0,tree[0].start)});
    return tree[0].value;
  }
  const tanks=byKey(script(dir+'touhou_tank_chassis.txt'));
  const roles=byKey(script(dir+'zz_touhou_tank_role_adjustments.txt'));
  const planes=byKey(script(dir+'touhou_plane_airframes.txt'));
  const parts=byKey([...script(modDir+'touhou_tank_modules.txt'),...script(modDir+'touhou_aircraft_modules.txt')]);
  const records=new Map([...armor.modules,...aircraft.modules].map(r=>[r.id,r]));
  const icons=script('interface/zz_touhou_module_categories.gfx');
  const titles={armor:new Map(),aircraft:new Map()};
  const categories=new Set(master.categoryIcons.map(x=>x.category));
  function fit(id,tag,title) {
    const m=records.get(id), part=parts.get(id),kind=id.startsWith('touhou_air_')?'aircraft':'armor';
    const category='touhou_'+fitPrefix+tag;
    m.fitCategory=fitPrefix+tag;
    m.category=category;
    set(part,'category',category);
    if(!categories.has(category)) {
      const asset=m.iconAsset, sprite='GFX_EMI_'+category;
      const texture='gfx/interface/equipmentdesigner/touhou_modules/icons/'+asset+'.dds';
      assert(fs.existsSync(path.join(root,texture)),texture);
      master.categoryIcons.push({kind,category,sprite,asset,texture});
      icons.push(N('spriteType',[N('name',JSON.stringify(sprite)),N('texturefile',JSON.stringify(texture)),N('legacy_lazy_load','no')]));
      categories.add(category);
    }
    titles[kind].set(category,title);
    return category;
  }
  function updatePart(id,changes) {
    const part=parts.get(id), record=records.get(id);
    const old=Object.fromEntries(get(part,'add_stats').value.map(c=>[c.key,+c.value]));
    const next={...old,...changes};
    const values=Object.fromEntries(Object.entries(next).filter(([,v])=>v!==0).map(([k,v])=>[k,round(v)]));
    assert(values.build_cost_ic>0,id);
    record.values=values;
    set(part,'add_stats',statNodes(values));
    set(part,'dismantle_cost_ic',Math.max(.1,values.build_cost_ic*.25));
  }

  // Use the untouched final equipment targets, never the output of a previous pass.
  // The role copies for artillery/AA override hardness in vanilla's duplicate_archetypes.
  const copies=byKey(require('./hoi4_script.cjs').definitions(
    process.env.HOI4_GAME || 'F:/SteamLibrary/steamapps/common/Hearts of Iron IV',
    dir,'duplicate_archetypes'));
  for(const model of armor.models.filter(m=>!m.nativeStatSource)) {
    const frame=tanks.get(model.id), tag=model.id.split('_touhou_')[1], project=model.style==='trump';
    const family=armor.allocated.filter(p=>p.base===model.id);
    const first=family.find(p=>p.chassis===model.id);
    const main=first.expected, part=first.modules;
    const min=k=>Math.min(...family.map(p=>p.expected[k]||0));
    const cost=min('build_cost_ic'), defense=min('defense'), plate=min('armor_value')*.6;
    const gunBreak=Math.min(6,main.breakthrough*.1);
    const controlBreak=(main.breakthrough-gunBreak)*.5;
    // The shared chassis and matched control carry all structural stats. A role mount
    // can only be selected through that control, so its role deductions cannot migrate.
    function body(n) {
      set(n,'breakthrough',controlBreak);
      set(n,'defense',main.defense-defense*.75);
      set(n,'armor_value',main.armor_value-plate);
      set(n,'build_cost_ic',cost*.34);
    }
    body(frame);
    set(frame,'hardness',main.hardness);
    updatePart(part.engine_type_slot,{build_cost_ic:cost*.12});
    updatePart(part.suspension_type_slot,{build_cost_ic:cost*.06});
    updatePart(part.armor_type_slot,{build_cost_ic:cost*.1,armor_value:plate,defense:defense*.4});
    updatePart(part.turret_type_slot,{build_cost_ic:cost*.12,breakthrough:controlBreak,defense:defense*.35});
    const frames=[frame];
    for(const alias of armor.aliases.filter(a=>a.base===model.id)) {
      const rule=copies.get(alias.archetype);
      assert(rule,'Missing native copy rule '+alias.archetype);
      const forced=C(rule,'for_each').flatMap(f=>C(f,'hardness')).map(n=>S(n,'set')).find(x=>x!==undefined);
      alias.hardness=forced===undefined?main.hardness:Number(forced);
      if(alias.presetType) {
        const n=roles.get(alias.presetType);
        body(n); set(n,'hardness',alias.hardness); frames.push(n);
      }
    }
    const category=fit(part.turret_type_slot,'control_'+tag,'专用操控座');
    const control=parts.get(part.turret_type_slot);
    if(!C(control,'allowed_module_categories').length)set(control,'allowed_module_categories',[N('main_armament_slot',[])]);
    const expanded=get(get(control,'allowed_module_categories'),'main_armament_slot');
    for(const n of frames) {
      const turret=choices(n,'turret_type_slot');
      if(project) {
        // No transplanting special project components or buying the special chassis at a fraction of its cost.
        for(const [slot,title] of [['engine_type_slot','专用动力'],['suspension_type_slot','专用悬挂'],['armor_type_slot','专用装甲']]) {
          choices(n,slot).value=[N(null,fit(part[slot],slot.split('_')[0]+'_'+tag,title))];
        }
        turret.value=[N(null,category)];
        expanded.value=[];
      } else addChoice(turret,category);
    }
    for(const allocation of family) {
      const target=allocation.expected, id=allocation.modules.main_armament_slot;
      const alias=armor.aliases.find(a=>a.id===allocation.chassis||a.presetType===allocation.chassis);
      const support=allocation!==first;
      updatePart(id,{
        build_cost_ic:target.build_cost_ic-cost*.74,
        breakthrough:target.breakthrough-2*controlBreak,defense:target.defense-main.defense,
        armor_value:target.armor_value-main.armor_value,hardness:target.hardness-(alias?.hardness??main.hardness)
      });
      if(project||support) {
        const cat=fit(id,'mount_'+tag,'配套任务武装');
        if(project)for(const n of frames)choices(n,'main_armament_slot').value=[N(null,cat)];
        else addChoice(expanded,cat);
      }
    }
  }
  // The radio designs are authored once, shared with the optional-module generator.
  for(const r of catalog.armor.filter(r=>r.category==='touhou_tank_radio_module')) {
    const {values,multiply}=specialize({key:r.conceptKey.split('/').at(-1)},r.style,'armor');
    Object.assign(r,{values,multiply});
    const record=records.get(r.id);
    Object.assign(record,{values,multiply});
    const part=parts.get(r.id);
    set(part,'add_stats',statNodes(values));
    set(part,'multiply_stats',statNodes(multiply));
    set(part,'dismantle_cost_ic',Math.max(.1,values.build_cost_ic*.25));
  }
  saveJson(catalogFile,catalog);
  outputs.set('docs/特殊配件与副武器目录.txt',optionalModuleDirectory(catalog));

  // A calibrated mission package is a complete role conversion, never an auxiliary.
  // Keep the optional weapons on the usual categories so they still work in the auxiliary slots.
  for(const model of aircraft.models.filter(m=>!m.utilityFrame)) {
    const frame=planes.get(model.id), tag=model.id.split('_touhou_')[1], project=model.style==='trump';
    const family=aircraft.presets.filter(p=>p.base===model.id), part=family[0].modules;
    const engine=part.engine_type_slot, protection=part.special_type_slot_1, range=part.special_type_slot_2;
    const thrust=records.get(engine).values.thrust;
    const target=p=>({...p.expected,...earlyFighters[p.id]});
    const min=k=>Math.min(...family.map(p=>target(p)[k]||0));
    const defense=min('air_defence'), reliability=min('reliability');
    // 40% frame + 18% protection + 10% range + 20% mission. Deduct the resulting
    // native agility bonus once, so a stock plane does not gain free agility.
    set(frame,'weight',thrust*.4);
    set(frame,'air_agility',min('air_agility')*.5-thrust*.12*.5);
    set(frame,'air_defence',defense*.35);
    set(frame,'reliability',reliability*.75);
    updatePart(protection,{weight:thrust*.18,air_defence:defense*.65,reliability:reliability*.25});
    const size=model.archetype.split('_')[0];
    const key=project?tag:size;
    if(project) {
      choices(frame,'engine_type_slot').value=[N(null,fit(engine,'air_engine_'+tag,'专用推进组件'))];
    }
    for(const [id,type,label] of [[protection,'shield','防护组件'],[range,'range','续航组件']]) {
      const cat=fit(id,'air_'+type+'_'+key,project?'专用'+label:label);
      for(const slot of slots(frame).value.filter(s=>s.key.startsWith('special_type_slot_'))) {
        const list=get(slot,'allowed_module_categories');
        if(list.value.some(n=>n.value==='touhou_plane_special_module_'+size))addChoice(list,cat);
      }
      cap(frame,'category',cat,1);
    }
    const primary=choices(frame,'fixed_main_weapon_slot');
    if(project)primary.value=[];
    for(const p of family) {
      const id=p.modules.fixed_main_weapon_slot, expected=target(p);
      const cat=fit(id,'air_mission_'+tag,'机型专用任务组件');
      addChoice(primary,cat);
      updatePart(id,{weight:thrust*.2,air_attack:expected.air_attack||0,air_defence:expected.air_defence-defense});
      if(earlyFighters[p.id])p.balance={...earlyFighters[p.id]};
    }
  }
  for(const kind of ['armor','aircraft']) {
    const file='localisation/simp_chinese/touhou_'+(kind==='armor'?'tank':'aircraft')+'_designer_l_simp_chinese.yml';
    let lines=input(file).trimEnd().split(/\r?\n/).filter(l=>!/^ (EQ_MOD_CAT_)?touhou_fit_/.test(l));
    const descriptions=new Map();
    for(const r of master[kind].modules.filter(m=>!m.optional)) {
      const id=r.id;
      if(id.startsWith('touhou_air_weapon_')) descriptions.set(id,'只装在配套机体的主任务槽。副武器槽可另选轻型武装和任务设备。');
      if(id.startsWith('touhou_tank_weapon_')) descriptions.set(id,r.fitCategory?'按对应底盘和操控座调整战斗舱布局。更换任务武装会改变车辆的防护和突破能力。':'提供火力和少量突破。换装保留底盘的硬度、装甲和操控座的协同能力。');
      if(id.endsWith('_control')&&r.fitCategory) {
        const mounts=C(parts.get(id),'allowed_module_categories').flatMap(b=>b.value).flatMap(s=>s.value);
        const paired=mounts.some(v=>v.value.startsWith('touhou_fit_mount_'));
        descriptions.set(id,'协调乘员或操偶者的动作，提升进攻时的突破能力。'+(paired?'搭配这套操控座才能使用本型底盘的专用任务武装。':''));
      }
    }
    const requirements=new Map(master.independentResearch.requirements.map(r=>[r.id,r.text]));
    descriptions.set('touhou_tank_wakan_light_control','采用原版轻型三人炮塔的尺寸和数值；灵力共鸣组织武器操控。');
    descriptions.set('touhou_tank_wakan_medium_control','采用原版中型三人炮塔的尺寸和数值。');
    lines=lines.map(line=>{
      const match=line.match(/^ (\S+)_desc:0 /);
      if(!match||!descriptions.has(match[1]))return line;
      const id=match[1], gate=requirements.get(id);
      assert(gate,'Missing research gate '+id);
      const suffix='\n\n研发条件：'+gate+'。须采用对应制造体系；配件用于幻想乡专用'+(kind==='armor'?'底盘':'机体')+'。';
      return match[0]+JSON.stringify(descriptions.get(id)+suffix);
    });
    for(const [cat,title] of titles[kind])lines.push(' '+cat+':0 "'+title+'"',' EQ_MOD_CAT_'+cat+'_TITLE:0 "幻想乡·'+title+'"');
    outputs.set(file,lines.join('\n')+'\n');
  }

  // Keep comments in the hand-maintained ship file and leave all unrelated equipment intact.
  const shipFile=modDir+'touhou_ship_modules.txt', shipText=input(shipFile);
  const ships=parse(shipText)[0].value.filter(n=>n.key.startsWith('ship_lotus_'));
  assert.equal(ships.length,15);
  const edits=[];
  function shipStats(id,field,changes) {
    const block=get(ships.find(n=>n.key==='ship_lotus_'+id),field);
    for(const [k,v] of Object.entries(changes))edits.push([get(block,k),String(v)]);
  }
  shipStats('engine_DD','add_stats',{reliability:-.2,fuel_consumption:32});
  shipStats('engine_DD','multiply_stats',{naval_speed:.4,naval_range:.15});
  shipStats('armor_thin','multiply_stats',{surface_visibility:-.3});
  shipStats('armor_thick','multiply_stats',{armor_value:-.55,max_strength:-.4,surface_visibility:.25,build_cost_ic:-.25});
  shipStats('dp_light_battery','multiply_stats',{anti_air_attack:.12});
  shipStats('secondary_battery','multiply_stats',{lg_armor_piercing:.12,hg_armor_piercing:.12});
  shipStats('fire_control_system','multiply_stats',{anti_air_attack:.15});
  let text=shipText;
  for(const [node,v] of edits.sort((a,b)=>b[0].start-a[0].start))text=text.slice(0,node.valueStart)+v+text.slice(node.end);
  outputs.set(shipFile,text);
  const hulls=script(dir+'zz_touhou_trump_card.txt').filter(n=>/^lotus_equipment_\d$/.test(n.key));
  assert.equal(hulls.length,3);
  for(const hull of hulls) {
    for(const part of ['dp_light_battery','secondary_battery'])cap(hull,'module','ship_lotus_'+part,2);
  }
  const projectFile='common/special_projects/projects/touhou_projects.txt';
  const base=input(projectFile), projects=parse(base);
  const result=get(projects.find(n=>n.key==='sp_touhou_lotus'),'project_output');
  set(result,'enable_equipment_modules',ships.map(n=>N(null,n.key)));
  outputs.set(projectFile,base.slice(0,projects[0].start)+render(projects));

  for(const {file,tree,header} of scripts)outputs.set(file,header+render(tree));
  saveJson(armorFile,armor);saveJson(aircraftFile,aircraft);
  for(const [file,data] of outputs) {
    const original=input(file);
    if(master.outputs[file]) {
      assert.equal(sha(original),master.outputs[file],'Managed file changed externally: '+file);
      master.outputs[file]=sha(data);
    }
    if(file.endsWith('.txt')&&!file.startsWith('docs/'))parse(data);
    if(original===data)outputs.delete(file);
  }
  saveJson(manifestFile,master);
  if(outputs.get(manifestFile)===input(manifestFile))outputs.delete(manifestFile);
  return {outputs,previous};
}
exports.build=build;
if(require.main===module) {
  const {outputs,previous}=build(), apply=process.argv.includes('--apply');
  console.log([...outputs.keys()].join('\n'));
  if(apply) {
    for(const [file,original] of previous)assert.equal(sha(read(file)),sha(original),'Changed during build: '+file);
    for(const [file,data] of outputs)fs.writeFileSync(path.join(root,file),data);
  }
  console.log((apply?'Applied ':'Pending ')+outputs.size+' files');
}
