// Narrow, repeatable migration. Also runs after the military generator so regeneration
// cannot recreate a strategic missile as a transferable aircraft weapon.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),h=require('./hoi4_script.cjs');
const {node:N,scalar:S,children:C,parse:P,render:R}=h;
const ID='suicide_puppet_equipment_2',LIC='touhou_puppet_ballistic_missile_license';
const PROJECT='touhou_project_unlocked_suicide_puppet_craft_2',FLAG='touhou_registered_model_'+ID;
const tags=['ALI','DES','HAK','DLD','HEL','SSS','OPP','RAB','TEM','BLQ','KAP','TEN','HUM','VAM','MLS','EVI'];
const obsolete=s=>typeof s==='string'&&s.includes(ID)&&(/plane_.*airframe_touhou_|touhou_air_|equipment_designer_/.test(s));
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
exports.migratePuppetMissile=function({root=path.resolve(__dirname,'..'),game='F:/SteamLibrary/steamapps/common/Hearts of Iron IV'}={}){
 const read=f=>fs.readFileSync(path.join(root,f),'utf8'),writes=new Map(),put=(f,s)=>{if(!fs.existsSync(path.join(root,f))||read(f)!==s)writes.set(f,s);};
 const manifestFile='docs/幻想乡军事原版化迁移清单.json',m=JSON.parse(read(manifestFile));
 // The native-project postprocessor owns final unlock gates and removes starting
 // ammunition. A standalone legacy migration must not restore its former grants.
 if(m.specialProjects)return {changedFiles:0,missile:ID,supersededBy:'nativeSpecialProjects'};
 const baseline=JSON.parse(read('tools/military_migration_baseline.json'));
 const native=h.definitions(game,'common/units/equipment','equipments');
 if(!native.some(n=>n.key==='ballistic_missile_equipment'))throw Error('Installed game lacks ballistic missiles');
 const old=P(baseline.sources['common/units/equipment/touhou_trump_card.txt'])[0].value.find(n=>n.key===ID);
 const allowed=[N('OR',tags.map(t=>N('original_tag',t))),N('has_country_flag',PROJECT)];
 const definition=N(ID,[N('archetype','ballistic_missile_equipment'),N('sprite','missile_default'),N('one_use_only','yes'),N('can_license','no'),N('is_buildable','yes'),N('active','no'),N('module_slots','none'),N('air_superiority','0'),N('manpower','1'),
  ...old.value.filter(n=>!['archetype','active','one_use_only'].includes(n.key)),
  ...['picture','variant_name','derived_variant_name'].map(k=>N(k,ID)),N('can_be_produced',[...structuredClone(allowed),N('has_country_flag',FLAG)])]);
 put('common/units/equipment/touhou_puppet_missile.txt','# Native ballistic missile: rocket-site barrage, not an aircraft design.\n'+R([N('equipments',[definition])]));
 put('common/technologies/touhou_puppet_missile.txt',R([N('technologies',[N(LIC,[N('allow',[N('always','no')]),N('research_cost','0'),N('start_year','1931'),N('enable_equipments',[N(null,ID)]),N('enable_building',[N('building','rocket_site'),N('level','3')])])])]));
 // Rewrite only the affected AST spans, retaining unrelated formatting and comments.
 function edit(f,visit){const source=read(f),edits=[];function walk(ns){for(const n of ns){const replacement=visit(n);if(replacement!==undefined){edits.push([n.start,n.end,replacement]);continue;}if(Array.isArray(n.value))walk(n.value);}}walk(P(source));let s=source;for(const [a,b,v]of edits.sort((a,b)=>b[0]-a[0]))s=s.slice(0,a)+v+s.slice(b);put(f,s);}
 function remove(f,predicate){edit(f,n=>predicate(n)?'':undefined);}
 remove('common/units/equipment/touhou_plane_airframes.txt',n=>obsolete(n.key));
 remove('common/units/equipment/modules/touhou_aircraft_modules.txt',n=>obsolete(n.key));
 remove('common/technologies/touhou_aircraft_component_licenses.txt',n=>obsolete(n.key));
 remove('interface/equipmentdesigner/planes/touhou_plane_blueprints.gui',n=>obsolete(S(n,'name')));
 remove('interface/zz_touhou_module_icons.gfx',n=>obsolete(S(n,'name')));
 remove('interface/zz_touhou_military_presentation.gfx',n=>obsolete(S(n,'name')));
 const effectsFile='common/scripted_effects/touhou_vanilla_military.txt';
 edit(effectsFile,n=>{
  if(['if','else_if'].includes(n.key)&&C(n,'limit').some(l=>obsolete(R(l.value))))return '';
 });
 const effects=P(writes.get(effectsFile)||read(effectsFile));
 const register=effects.find(n=>n.key==='touhou_register_country_equipment'),regBlock=C(register,'if')[0];
 regBlock.value=regBlock.value.filter(n=>S(n,'set_country_flag')!==FLAG);
 // enable_equipments already supplies version 0. Creating an unchanged national
 // variant as well produces a second, identical production-menu entry (version 1).
 regBlock.value.push(N('if',[N('limit',[...structuredClone(allowed),N('NOT',[N('has_country_flag',FLAG)])]),N('set_technology',[N(LIC,'1'),N('popup','no')]),N('set_country_flag',FLAG)]));
 put(effectsFile,'# Country-owned equipment and research synchronization.\n'+R(effects));
 const country='history/countries/ALI - Alice.txt';
 edit(country,n=>{
  if(['if','else_if'].includes(n.key)&&C(n,'limit').some(l=>obsolete(R(l.value))))return '';
  if(n.key==='set_air_oob'&&/^"ALI_1936_air_(bba|legacy)"$/.test(n.value))return '';
  if(n.key==='add_equipment_to_stockpile'&&S(n,'type')===ID&&C(n,'variant_name').length)return R([{...n,value:n.value.filter(c=>c.key!=='variant_name')}]).trimEnd();
 });
 let history=writes.get(country)||read(country);
 if(!history.includes('touhou_puppet_missile_starting_stock'))history+='\n# Original two ten-missile wings become twenty rounds in native missile stock.\n'+R([N('touhou_sync_vanilla_military','yes'),N('if',[N('limit',[N('NOT',[N('has_country_flag','touhou_puppet_missile_starting_stock')])]),N('add_equipment_to_stockpile',[N('type',ID),N('amount','20'),N('producer','ALI')]),N('set_country_flag','touhou_puppet_missile_starting_stock')])]);
 put(country,history);
 for(const f of ['history/units/ALI_1936_air_bba.txt','history/units/ALI_1936_air_legacy.txt'])put(f,'# Strategic dolls are ballistic missiles in ALI starting stock, not airport wings.\n');
 edit('common/ideas/touhou_trump_card.txt',n=>obsolete(n.key)?R([{...n,key:ID}]).trimEnd():undefined);
 edit('common/script_enums.txt',n=>n.key===null&&obsolete(n.value)?'':undefined);
 const enumFile='common/script_enums.txt',enums=P(writes.get(enumFile)||read(enumFile));
 const eqEnum=enums.find(n=>n.key==='script_enum_equipment_bonus_type');
 if(!eqEnum.value.some(n=>n.value===ID))eqEnum.value.push(N(null,ID));put(enumFile,R(enums));
 edit('history/states/1094-Magic_Forest.txt',n=>n.key==='buildings'&&!C(n,'rocket_site').length?R([{...n,value:[...n.value,N('rocket_site','1')]}]).trimEnd():undefined);
 // Remove obsolete designer labels in every language; keep the original equipment name.
 for(const file of h.files(path.join(root,'localisation')).filter(f=>f.endsWith('.yml'))){
  const f=path.relative(root,file).replaceAll('\\','/'),source=read(f);
  let s=source.split(/(?<=\n)/).filter(line=>!obsolete(line.match(/^\s*([^\s:#]+):/)?.[1])).join('');
  if(f==='localisation/simp_chinese/touhou/touhou_equipment_l_simp_chinese.yml')s=s.replace(/^(\s*suicide_puppet_equipment_2_desc:).*$/m,'$1'+'0 "一次性人偶弹道导弹。由军工厂生产并储存于导弹库存，通过火箭发射场执行原版导弹打击；不能作为飞机配件安装。"');
  if(f==='localisation/simp_chinese/touhou_vanilla_military_l_simp_chinese.yml'){
   for(const tag of tags)for(const suffix of ['','_short','_desc']){const key=tag+'_'+ID+suffix;if(!new RegExp('^ '+key+':','m').test(s))s+=' '+key+':0 "$'+ID+suffix+'$"\n';}
   if(!s.includes(' '+LIC+':'))s+=' '+LIC+':0 "人偶弹道导弹制造与发射许可"\n '+LIC+'_desc:0 "由人偶战略导弹项目开放，启用专用弹道导弹生产和火箭发射场建设。"\n';
  }put(f,s);
 }
 const air=m.aircraft;
 const retiredAircraftPresetIndex=air.presets.findIndex(p=>p.id===ID);
 const retiredAircraftPreset=air.presets[retiredAircraftPresetIndex]||m.puppetMissile?.retiredAircraftPreset;
 for(const key of ['originalModels','models','aliases','presets','licenses','modules'])air[key]=air[key].filter(x=>x.id!==ID&&!obsolete(x.id));
 delete air.replacements[ID];
 m.models=m.models.filter(x=>x.id!==ID&&!obsolete(x.id));m.models.push({id:ID,oldArchetype:'suicide_puppet_big_equipment',archetype:'ballistic_missile_equipment',unlock:'suicide_puppet_craft_2',style:'trump',modularHull:false,activationTechnology:LIC});
 m.units.suicide_puppet_2='ballistic_missile';m.archetypes.suicide_puppet_big_equipment='ballistic_missile_equipment';
 m.countryRegistrations=m.countryRegistrations.filter(x=>x.id!==ID);m.countryRegistrations.push({id:ID,flag:FLAG,style:'trump',modularHull:false,condition:allowed,design:null,activationTechnology:LIC});
 m.independentResearch.requirements=m.independentResearch.requirements.filter(x=>!obsolete(x.id));
 m.presentation.equipment=m.presentation.equipment.filter(x=>!obsolete(x.id));
 const display=m.presentation.equipment.find(x=>x.id===ID);if(display)display.presetDesign=false;
 m.presentation.sprites=m.presentation.sprites.filter(x=>!obsolete(x.name));
 m.moduleIcons.mappings=m.moduleIcons.mappings.filter(x=>!obsolete(x.module));m.moduleIcons.aircraftModules=air.modules.length;
 m.puppetMissile={id:ID,archetype:'ballistic_missile_equipment',unit:'ballistic_missile',license:LIC,project:PROJECT,startingStock:20,launchState:1094,removedAircraftModules:4,removedAircraftFrames:1,mission:'barrage_mission',legacyNumericFieldsPreserved:true,retiredAircraftPreset,retiredAircraftPresetIndex:retiredAircraftPresetIndex>=0?retiredAircraftPresetIndex:m.puppetMissile?.retiredAircraftPresetIndex};
 put('docs/飞机模块化迁移清单.json',JSON.stringify(air,null,2)+'\n');
 put('docs/配件图标映射清单.json',JSON.stringify(m.moduleIcons,null,2)+'\n');
 put('docs/人偶战略导弹迁移说明.txt','人偶战略导弹使用原版 ballistic_missile_equipment / ballistic_missile。\n原版任务：barrage_mission；部署设施：rocket_site。\n保留旧装备数值，包括航程15000、速度8000、战略轰炸1000、造价500；旧对地/对舰字段不再提供飞机任务。\n移除导弹的飞机机体、四个航空组件、航空许可和设计器入口。\n型号只通过专属科技激活基础版本，不再额外创建同名变体；开局库存也使用基础版本。\n专属项目只在原有16个模组国家内开放。非模组国家不获得导弹或发射场科技。\n爱丽丝新开局将原两队各10枚导弹改为20枚库存，魔法森林提供一级火箭发射场。\n旧存档已经生成的飞机设计/空军联队不保证自动转换；应使用新开局验收。\n生成器末尾运行此迁移，避免重新生成可移植弹头。\n');
 for(const [f,s]of writes)if(m.outputs[f]||f.startsWith('common/')||f.startsWith('history/')||f.startsWith('interface/')||f.startsWith('localisation/'))m.outputs[f]=sha(s);
 // On repeat runs the fixed model / license files remain managed even when unchanged.
 for(const f of ['common/units/equipment/touhou_puppet_missile.txt','common/technologies/touhou_puppet_missile.txt'])m.outputs[f]=sha(writes.get(f)||read(f));
 put(manifestFile,JSON.stringify(m,null,2)+'\n');
 const backupRoot='F:/Hoi4/touhou/backups/puppet_missile';
 for(const [f,s]of writes){const target=path.resolve(root,f);if(!target.startsWith(path.resolve(root)+path.sep))throw Error('Unsafe output '+f);const backup=path.resolve(backupRoot,f);if(!backup.startsWith(path.resolve(backupRoot)+path.sep))throw Error('Unsafe backup');if(fs.existsSync(target)&&!fs.existsSync(backup)){fs.mkdirSync(path.dirname(backup),{recursive:true});fs.copyFileSync(target,backup);}fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,s);}
 return {changedFiles:writes.size,missile:ID,aircraftPresets:air.presets.length,aircraftModules:air.modules.length};
};
if(require.main===module)console.log(JSON.stringify(exports.migratePuppetMissile({game:process.argv[2]||undefined}),null,2));
