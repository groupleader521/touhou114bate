// Native Special Projects are the sole source of Touhou trump equipment.
// Keep this narrow postprocessor after the military and missile generators.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),h=require('./hoi4_script.cjs');
const {node:N,parse:P,render:R,scalar:S,children:C}=h;
const tags=['ALI','DES','HAK','DLD','HEL','SSS','OPP','RAB','TEM','BLQ','KAP','TEN','HUM','VAM','MLS','EVI'];
const routes={ALI:'magic',DES:'wakan',HAK:'demonforce',DLD:'demonforce',HEL:'demonforce',SSS:'wakan',OPP:'demonforce',RAB:'demonforce',TEM:'magic',BLQ:'wakan',KAP:'demonforce',TEN:'demonforce',HUM:'wakan',VAM:'magic',MLS:'magic',EVI:'wakan'};
const capitals={ALI:1094,DES:1099,HAK:1100,DLD:1097,HEL:1096,SSS:1107,OPP:1098,RAB:1104,TEM:1102,BLQ:1101,KAP:1083,TEN:1084,HUM:1105,VAM:1106,MLS:1093,EVI:1082};
// Territory and route restrictions are mod design, not claims about Touhou canon.
const rows=[
 ['suicide_puppet_craft_1','ALI','air','神风人偶',['basic_small_airframe','radio'],'By Blood Alone',null,'suicide_puppet_equipment_1','东方求闻史纪/爱丽丝·玛格特洛依德/中日对照'],
 ['suicide_puppet_craft_2','ALI','air','人偶战略导弹',['experimental_rockets','radio_detection'],'Gotterdammerung','suicide_puppet_craft_1','suicide_puppet_equipment_2','东方非想天则/爱丽丝·玛格特洛依德'],
 ['goliath_0','ALI','land','人偶巨大化计划',['gwtank_chassis'],'No Step Back',null,'goliath_equipment_1','东方非想天则/爱丽丝·玛格特洛依德'],
 ['goliath_1','ALI','land','歌利亚试验型',['basic_heavy_tank_chassis'],'No Step Back','goliath_0','goliath_equipment_1','东方非想天则/爱丽丝·玛格特洛依德'],
 ['goliath_2','ALI','land','歌利亚改良型',['improved_heavy_tank_chassis'],'No Step Back','goliath_1','goliath_equipment_2','东方非想天则/爱丽丝·玛格特洛依德'],
 ['goliath_3','ALI','land','歌利亚完成型',['advanced_heavy_tank_chassis'],'No Step Back','goliath_2','goliath_equipment_3','东方非想天则/爱丽丝·玛格特洛依德'],
 ['goliath_4','ALI','land','歌利亚人偶',['super_heavy_tank_chassis'],'No Step Back','goliath_3','goliath_equipment_4','东方非想天则/爱丽丝·玛格特洛依德'],
 ['tengu_fighter','TEN','air','风神之翼',['basic_small_airframe','radio'],'By Blood Alone',null,'tengu_fighter_equipment_0','东方求闻史纪/天狗'],
 ['oni_champion','HEL','land','妖力复合装甲',['gwtank_chassis','basic_heavy_tank_chassis'],'No Step Back',null,'oni_champion_equipment_0','东方求闻口授/星熊勇仪'],
 ['cas_boli_fighter','BLQ','air','现世阴阳玉',['basic_small_airframe'],'By Blood Alone',null,'cas_boli_equipment_0','东方求闻史纪/博丽灵梦'],
 ['desires_bomber','DES','air','诡道符咒',['basic_large_airframe'],'By Blood Alone',null,'desires_equipment_0','东方求闻口授/丰聪耳神子'],
 ['evil_army','EVI','land','妖精军备计划',['infantry_weapons1'],null,null,'evil_equipment_0','东方求闻史纪/妖精'],
 ['human_army','HUM','land','卫队装备',['infantry_weapons1'],null,null,'human_equipment_0','东方求闻史纪/上白泽慧音'],
 ['DLD_animal','DLD','land','心灵控制器',['radio','tech_support'],null,null,'animal_equipment_0','东方求闻口授/古明地觉'],
 ['dragon','VAM','land','龙虎卫装备',['infantry_weapons1','tech_support'],null,null,'dragon_equipment_0','东方求闻史纪/蕾米莉亚·斯卡蕾特'],
 ['die','OPP','land','收割者',['motorised_infantry'],null,null,'die_equipment_0','东方求闻史纪/小野塚小町/中日对照'],
 ['rabbit_team','RAB','land','月都参谋连用车',['tech_support','radio','motorised_infantry'],null,null,'rabbit_team_equipment_0','东方求闻史纪/铃仙·优昙华院·因幡'],
 ['deep_sea','KAP','naval','便携式淡化设备',['early_ship_hull_submarine'],'Man the Guns',null,'deep_sea_equipment_0','东方求闻口授/河城荷取'],
 ['soul','HAK','land','白玉楼移动补给站',['tech_support','motorised_infantry'],null,null,'soul_equipment_0','东方求闻史纪/西行寺幽幽子'],
 ['wunv','SSS','land','未来医疗设备',['tech_support','tech_field_hospital'],null,null,'wunv_equipment_0','东方求闻口授/东风谷早苗'],
 ['lotus','TEM','naval','星莲船',['early_ship_hull_carrier'],'Man the Guns',null,'lotus_equipment_0','东方求闻口授/村纱水蜜'],
 ['magician','MLS','land','超·极限花火',['artillery2'],null,null,'magician_equipment_0','东方求闻史纪/雾雨魔理沙']
];
const projects=rows.map(([legacy,owner,specialization,name,techs,dlc,parent,equipment,source])=>({id:'sp_touhou_'+legacy,legacy,owner,route:routes[owner],state:capitals[owner],specialization,name,techs,dlc,parent:parent?'sp_touhou_'+parent:null,equipment,source:'https://thwiki.cc/'+source}));
const byLegacy=new Map(projects.map(p=>[p.legacy,p]));
// Explicit starting-army exception: EVI retains its native fairy equipment.
const startingProjects={EVI:['sp_touhou_evil_army']};
for(const p of projects){const dlcs=new Set(p.dlc?[p.dlc]:[]);let parent=p.parent;while(parent){const ancestor=projects.find(x=>x.id===parent);if(ancestor.dlc)dlcs.add(ancestor.dlc);parent=ancestor.parent;}p.requiredDLCs=[...dlcs];}
const lore={
 ALI:'原作依据：爱丽丝以魔法操纵人偶，居住于魔法森林；非想天则出现试验中「歌利亚人偶」。模组设计：将人偶工坊作为研发据点，神风与战略导弹、各级军用歌利亚是本模组的军事化分支。',
 TEN:'原作依据：天狗活动于妖怪之山，具有强大的飞行能力和高度组织化社会。模组设计：风神之翼归妖力航空路线，必须控制天狗据点。',
 HEL:'原作依据：星熊勇仪活动于旧地狱，以怪力乱神能力著称。模组设计：将鬼族强韧体能转化为妖力复合装甲研发，并要求重型底盘基础。',
 BLQ:'原作依据：博丽灵梦是博丽神社巫女，能够在空中飞行并承担结界维护。模组设计：现世阴阳玉归灵力航空，必须控制博丽神社据点。',
 DES:'原作依据：丰聪耳神子是修道的仙人，能理解多人的话语和欲望。模组设计：诡道符咒归本项目既有灵力路线；轰炸装备和航空门槛不是原作设定。',
 EVI:'原作依据：妖精体现自然现象，具有受伤后再生的特性。模组设计：妖精军备沿用灵力路线与本模组妖精国家首都；妖精国开局已完成本项目，用于装备既有部队，其他国家仍须研发。',
 HUM:'原作依据：上白泽慧音生活在人类村落并从事教育。模组设计：卫队装备需要控制人类村落，并完成步兵武器基础；归类沿用本国灵力路线。',
 DLD:'原作依据：古明地觉住在地灵殿，具有读心能力，也能理解动物。模组设计：心灵控制器借用这组能力与据点关联，实际的军用控制器不是原作器械。',
 VAM:'原作依据：蕾米莉亚居于红魔馆，吸血鬼具有强大身体能力。模组设计：龙虎卫装备沿用红魔馆既有魔力路线，需要本国据点与步兵、支援技术；并非制造原作的龙。',
 OPP:'原作依据：小野塚小町是三途河摆渡人，使用大镰刀并能操纵距离。模组设计：收割者归本国妖力路线并要求机动基础，沿用本模组彼岸国家首都。',
 RAB:'原作依据：铃仙与其他兔子联系密切，活动于迷途竹林。模组设计：月都参谋连用车属于军用通信、机动支援，归本国妖力路线；原作并无该型号车辆。',
 KAP:'原作依据：河城荷取活动于玄武涧，河童精于制作道具并拥有操纵水的能力。模组设计：海军水下设备要求河童据点及潜艇基础，沿用妖力路线。',
 HAK:'原作依据：幽幽子居于冥界白玉楼并管理幽灵。模组设计：移动补给站把白玉楼作为研发据点，要求支援与机动技术；军需装备是模组扩展。',
 SSS:'原作依据：早苗居于守矢神社，有引发奇迹的能力。模组设计：未来医疗设备归既有灵力路线，并要求野战医院基础；不把模组医疗器械称为原作科技。',
 TEM:'原作依据：村纱水蜜是船幽灵，与命莲寺有关联。模组设计：星莲船归命莲寺既有魔力路线，要求航母船体基础；海军装备性能与研发门槛由模组定义。',
 MLS:'原作依据：魔理沙住在魔法森林，擅长光与热的魔法并持续进行魔法实验。模组设计：超·极限花火以其据点和魔力路线为基础，需要火炮技术支撑。'
};
for(const p of projects)p.lore=lore[p.owner];
const routeGate=p=>[N('has_country_flag','touhou_country_flag_'+p.route+'_first_research'),N('NOT',[N('has_country_flag','touhou_country_flag_out_first_research')]),N('NOT',[N('has_country_flag','touhou_country_flag_changing_first_research')])];
const gate=p=>N('AND',[N('is_special_project_completed','sp:'+p.id),...routeGate(p)]);
exports.projects=projects;
exports.migrateSpecialProjects=function({root=path.resolve(__dirname,'..'),game='F:/SteamLibrary/steamapps/common/Hearts of Iron IV'}={}){
 const writes=new Map(),read=f=>writes.get(f)??fs.readFileSync(path.join(root,f),'utf8');
 const put=(f,s)=>{if(!fs.existsSync(path.join(root,f))||fs.readFileSync(path.join(root,f),'utf8')!==s)writes.set(f,s);};
 const manifestFile='docs/幻想乡军事原版化迁移清单.json',m=JSON.parse(read(manifestFile));
 const nativeTech=new Set(h.definitions(game,'common/technologies','technologies').map(n=>n.key));
 for(const p of projects)for(const t of p.techs)if(!nativeTech.has(t))throw Error('Unknown native prerequisite '+t);
 const specialModels=m.models.filter(x=>x.style==='trump'),specialIds=new Set(specialModels.flatMap(x=>[x.id,x.sourceModel].filter(Boolean)));
 for(const plan of [m.armor,m.aircraft])for(const a of plan.aliases)if(specialIds.has(a.base))for(const id of [a.id,a.presetType])if(id)specialIds.add(id);
 const historical=new Set(specialModels.map(x=>x.historicalFlag).filter(Boolean));
 const legacyPrefix='touhou_project_unlocked_';
 // Tier context is obtained from the containing license/preset, not from a root
 // block that may contain every Goliath tier.
 function tierHint(value,fallback){const tiers=[...new Set(JSON.stringify(value).match(/goliath_(?:equipment_)?[1-4]\b/g)||[])].map(x=>x.at(-1));const unique=[...new Set(tiers)];return unique.length===1?unique[0]:fallback;}
 function transform(ns,hint){const result=ns.flatMap(n=>{
   const nextHint=tierHint(n,hint);
   if(n.key==='set_country_flag'&&n.value.startsWith(legacyPrefix))return [];
   if(n.key==='has_country_flag'&&historical.has(n.value))return [N('always','no')];
   if(n.key==='has_country_flag'&&n.value.startsWith(legacyPrefix)){
     let id=n.value.slice(legacyPrefix.length);if(id==='goliath_0'&&nextHint)id='goliath_'+nextHint;
     const p=byLegacy.get(id);if(!p)throw Error('Unmapped special technology '+id);return [gate(p)];
   }
   if(Array.isArray(n.value))return [{...n,value:transform(n.value,nextHint)}];return [n];
 });
 // EVI's own completed fairy project supplies its innate armor foundation.
 // Other countries still need gwtank_chassis; project and route gates remain mandatory.
 const fairyGate=result.some(n=>n.key==='AND'&&C(n,'is_special_project_completed').some(c=>c.value==='sp:sp_touhou_evil_army'));
 return fairyGate?result.map(n=>n.key==='has_tech'&&n.value==='gwtank_chassis'?N('OR',[n,N('original_tag','EVI')]):n):result;
 }
 function editAst(f,fn){const before=read(f),ns=P(before),out=fn(ns);if(JSON.stringify(ns)!==JSON.stringify(out))put(f,R(out));}
 // Remove old instant-unlock decisions completely; projects are displayed by facilities.
 put('common/decisions/touhou_trump_card.txt','# Trump equipment is researched in common/special_projects/projects/touhou_projects.txt.\n');
 // Every live old gate becomes a native completion check, including production,
 // designer licenses and advisors. Ordinary countries retain their own databases.
 for(const folder of ['common','events'])for(const file of h.files(path.join(root,folder)).filter(f=>f.endsWith('.txt'))){
   const f=path.relative(root,file).replaceAll('\\','/');if(f.startsWith('common/special_projects/'))continue;
   const source=read(f);if(source.includes(legacyPrefix)||[...historical].some(x=>source.includes(x))||(source.includes('sp:sp_touhou_evil_army')&&source.includes('gwtank_chassis')))editAst(f,ns=>transform(ns));
 }
 // No direct initial special designs, stock, modules, historical bypasses or production.
 function stripHistory(ns){return ns.flatMap(n=>{
   if(n.key==='set_country_flag'&&(n.value.startsWith(legacyPrefix)||historical.has(n.value)||n.value==='touhou_puppet_missile_starting_stock'||([...specialIds].some(id=>n.value==='touhou_tank_design_v1_'+id||n.value==='touhou_air_design_v1_'+id||n.value==='touhou_registered_model_'+id))))return [];
   if(['create_equipment_variant','add_equipment_to_stockpile'].includes(n.key)&&specialIds.has(S(n,'type')))return [];
   if(n.key==='add_equipment_production'&&specialIds.has(S(C(n,'equipment')[0]||{},'type')))return [];
   if(specialIds.has(n.key)&&Array.isArray(n.value))return [];
   if(Array.isArray(n.value)){
     const value=stripHistory(n.value);
     if(['if','else_if','else'].includes(n.key)&&!value.some(c=>c.key!=='limit'))return [];
     return [{...n,value}];
   }return [n];
 });}
 for(const folder of ['history/countries','history/units'])for(const file of h.files(path.join(root,folder)).filter(f=>f.endsWith('.txt'))){
   const f=path.relative(root,file).replaceAll('\\','/');if(!tags.some(t=>path.basename(file).startsWith(t)))continue;
   editAst(f,stripHistory);
 }
 // Complete the one authorized project before the first equipment synchronization.
 editAst('history/countries/EVI - Evil.txt',ns=>{
   const project='sp:sp_touhou_evil_army';
   const result=ns.filter(n=>!(n.key==='complete_special_project'&&n.value===project));
   const index=result.findIndex(n=>n.key==='touhou_sync_vanilla_military');
   if(index<0)throw Error('EVI starting equipment synchronization is missing');
   result.splice(index,0,N('complete_special_project',project));
   return result;
 });
 // Remove the legacy no-NSB stand-in for the now-locked Oni project as well.
 for(const f of ['history/countries/HEL - Hell.txt','history/units/HEL_1936.txt'])editAst(f,ns=>{
   function walk(xs){return xs.flatMap(n=>{
     if(n.key==='add_equipment_to_stockpile'&&S(n,'type')==='heavy_tank_equipment_1')return [];
     if(n.key==='add_equipment_production'&&S(C(n,'equipment')[0]||{},'type')==='heavy_tank_equipment_1')return [];
     if(Array.isArray(n.value)){const value=walk(n.value);if(['if','else_if','else'].includes(n.key)&&!value.some(c=>c.key!=='limit'))return [];return [{...n,value}];}return [n];
   });}return walk(ns);
 });
 // All pre-existing project flags become inert. No old-save auto-completion.
 const projectNodes=projects.map(p=>N(p.id,[
   N('specialization','specialization_'+p.specialization),N('icon','GFX_'+(specialModels.find(x=>x.sourceModel===p.equipment)?.id||p.equipment)+'_medium'),
   N('allowed',[N('OR',tags.map(t=>N('original_tag',t))),...p.requiredDLCs.map(dlc=>N('has_dlc','"'+dlc+'"'))]),
   N('available',[N('FROM',[...routeGate(p),N('controls_state',String(p.state)),N('NOT',[N('has_idea','fantasy_research')]),...p.techs.map(t=>N('has_tech',t))])]),
   ...(p.parent?[N('special_project_parent',[N(null,p.parent)])]:[]),
   N('breakthrough_cost',[N('specialization_'+p.specialization,p.legacy==='suicide_puppet_craft_2'?'2':'1')]),
   N('resource_cost',[N('resources',[N('steel','2'),...(p.specialization==='air'?[N('aluminium','2')]:[])])]),
   N('prototype_time','sp_time.prototype.medium'),N('complexity','sp_complexity.medium'),N('ai_will_do',[N('base','1')]),
   N('project_output',[N('country_effects',[N('custom_effect_tooltip',p.id+'_reward'),N('touhou_sync_vanilla_military','yes')]),
    ...(p.id==='sp_touhou_lotus'?[N('enable_equipment_modules',P(read('common/units/equipment/modules/touhou_ship_modules.txt'))[0].value
      .filter(n=>n.key.startsWith('ship_lotus_')).map(n=>N(null,n.key)))]:[])])
 ]));
 put('common/special_projects/projects/touhou_projects.txt','# Native facility projects. Route + homeland + prerequisite research are mandatory.\n'+R(projectNodes));
 const routeNames={magic:'魔力',wakan:'灵力',demonforce:'妖力'};
 for(const lang of ['simp_chinese','english','russian']){
   let loc='\uFEFFl_'+lang+':\n';
   for(const p of projects){
     const name=lang==='simp_chinese'?p.name:(p.legacy==='evil_army'?'Fairy Armament Program':p.legacy==='goliath_0'?'Goliath Development Program':'$'+(p.legacy.startsWith('goliath_')?p.equipment:p.legacy)+'$');
     const desc=lang==='simp_chinese'?`需要启用${routeNames[p.route]}路线、完成科研改革并控制[${p.state}.GetName]（$${p.owner}$原始首都地区）。研究所、科学家、突破点和前置技术均需满足。${p.parent?'还需完成前一阶段项目。':''}${p.legacy==='evil_army'?'妖精国开局已完成本项目，以装备既有部队；其他国家仍需研发。':'本项目不会在开局完成。'}不能通过外交好感直接解锁。`:`Requires the ${p.route} research tradition, research reform, control of [${p.state}.GetName] (original $${p.owner}$ capital), prerequisites and a staffed research facility. ${p.legacy==='evil_army'?'EVI starts with this project completed for its existing army; other countries must research it.':'Not completed at game start.'}`;
     loc+=' '+p.id+':0 "'+name+'"\n '+p.id+'_desc:0 "'+desc+'"\n '+p.id+'_reward:0 "'+(lang==='simp_chinese'?(p.legacy==='goliath_0'?'开放歌利亚试验型后续项目。':'开放'+p.name+'的专属制造许可；设计器装备仍需相应底盘及基础组件技术。'):'Unlocks the corresponding equipment licenses; designer foundations are still required.')+'"\n';
   }
   put('localisation/'+lang+'/touhou_special_projects_l_'+lang+'.yml',loc);
 }
 // Keep the manifest's AST conditions synchronized with generated runtime guards.
 function metadata(x,hint){if(!x||typeof x!=='object')return x;const next=tierHint(x,hint);if(Array.isArray(x)){if(x.length&&x[0]&&Object.hasOwn(x[0],'key'))return transform(x,next);return x.map(v=>metadata(v,next));}return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,metadata(v,next)]));}
 for(const key of ['countryRegistrations','armor','aircraft','independentResearch'])m[key]=metadata(m[key]);
 const fairyLicenseIds=new Set(['touhou_tank_frame_license_evil_armor_0','touhou_tank_license_evil_armor_0']);
 const fairyLocFile='localisation/simp_chinese/touhou_tank_designer_l_simp_chinese.yml';
 let fairyLoc=read(fairyLocFile);
 for(const requirement of m.independentResearch.requirements.filter(r=>r.licenses.some(id=>fairyLicenseIds.has(id)))){
   const previous=requirement.text;
   requirement.text='已完成§Y$sp_touhou_evil_army$§!；妖精国无需普通坦克基础，其他国家另需§Y$gwtank_chassis$§!';
   fairyLoc=fairyLoc.split('\n').map(line=>line.startsWith(' '+requirement.id+'_desc:')?line.replace(previous,requirement.text):line).join('\n');
 }
 put(fairyLocFile,fairyLoc);
 m.specialProjects={version:2,initialUnlocks:true,startingProjects,oldSaveAutoCompletion:false,projects};
 if(m.puppetMissile)m.puppetMissile.startingStock=0;
 put('docs/装甲模块化迁移清单.json',JSON.stringify(m.armor,null,2)+'\n');
 put('docs/飞机模块化迁移清单.json',JSON.stringify(m.aircraft,null,2)+'\n');
 put('docs/特殊项目迁移清单.json',JSON.stringify(m.specialProjects,null,2)+'\n');
 put('docs/特殊项目研发说明.txt','幻想乡王牌装备：22项原版特殊项目\n\n妖精国 EVI 开局完成“妖精军备计划”，供既有步兵、突击师和炮兵师使用妖精装备，不额外赠送普通科技。其妖精装甲许可仍受项目完成和灵力路线限制；其他国家还需战间期坦克基础。除此以外，所有特殊项目必须重新研发，开局不直接授予特殊装备预设、库存或生产线。旧存档的旧项目标记不能解锁新品；既有库存和在役单位不做破坏性清除，完整验收请新开局。\n\n只有原有16个模组国家参与。按现有魔力/灵力/妖力路线分配，外界路线及切换中不能研发或生产专属装备。每项必须控制来源国原始首都地区（非迁都后的首都），完成科研改革和前置技术，在对应研究所由科学家消耗突破点研发。占领要求为直接控制整个首都地区，盟友控制、好感及军事通行均不替代。\n\n研究完成不赠送装备；神风→导弹、歌利亚巨大化→试验→改良→完成→最终型逐项研发。已完成项目不会因路线切换丢失，但换到不匹配路线后专属生产与组件许可关闭；切回可恢复。领土控制是启动研发门槛，不销毁已经掌握的技术。\n\n下列Wiki引用支持人物、能力和据点关系；装备名称沿用本模组。军事化装备、路线归类、占领要求、资源和研发时间均为模组玩法设计，不声称为东方原作设定。\n\n'+projects.map(p=>`${p.name}：${routeNames[p.route]}；${p.owner} 首都地区 ${p.state}；${p.specialization} 研究所；前置 ${p.techs.join('、')}${p.parent?'；上级 '+p.parent:''}${p.requiredDLCs.length?'；DLC '+p.requiredDLCs.join(' + '):''}\n${p.lore}\n参考：${p.source}`).join('\n\n')+'\n');
 const missileDoc='docs/人偶战略导弹迁移说明.txt';
 if(fs.existsSync(path.join(root,missileDoc)))put(missileDoc,read(missileDoc).replace(/爱丽丝新开局将原两队各10枚导弹改为20枚库存，魔法森林提供一级火箭发射场。/,'开局不再提供导弹库存。必须完成神风人偶及人偶战略导弹特殊项目；魔法森林保留一级火箭发射场，设施本身不解锁导弹。'));
 const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
 for(const [f,s]of writes)if(m.outputs[f]||/^(common|history|localisation)\//.test(f))m.outputs[f]=sha(s);
 put(manifestFile,JSON.stringify(m,null,2)+'\n');
 const backupRoot=path.resolve('F:/Hoi4/touhou/backups/special_projects');
 for(const [f,s]of writes){const target=path.resolve(root,f),backup=path.resolve(backupRoot,f);if(!target.startsWith(path.resolve(root)+path.sep)||!backup.startsWith(backupRoot+path.sep))throw Error('Unsafe path '+f);if(fs.existsSync(target)&&!fs.existsSync(backup)){fs.mkdirSync(path.dirname(backup),{recursive:true});fs.copyFileSync(target,backup);}fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,s);}
 return {changedFiles:writes.size,projects:projects.length,startingProjects};
};
if(require.main===module)console.log(JSON.stringify(exports.migrateSpecialProjects(),null,2));
