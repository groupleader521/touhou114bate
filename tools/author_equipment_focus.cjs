'use strict';
// Author only the formal recipe. Game files are written by focus_tree validate/preview/build/apply.
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),t=require('./focus_tree.cjs');
const root=path.resolve(__dirname,'..'),file=path.join(root,'docs/focus_trees/new_gensokyo.json');
const r=JSON.parse(fs.readFileSync(file,'utf8'));
for(const [rel,hash] of Object.entries(r.sources))assert.equal(fs.existsSync(path.join(root,rel))?t.sha(fs.readFileSync(path.join(root,rel))):null,hash,'Source changed: '+rel);
const backup='F:/Hoi4/touhou/backups/equipment_focus/docs/focus_trees/new_gensokyo.json';
if(!fs.existsSync(backup)){fs.mkdirSync(path.dirname(backup),{recursive:true});fs.copyFileSync(file,backup);fs.writeFileSync(path.dirname(backup)+'/baseline.json',JSON.stringify({bytes:fs.statSync(backup).size,sha256:t.sha(fs.readFileSync(backup))},null,2)+'\n');}
const prefix='touhou_equipment_',branch='equipment_adaptation',id=s=>prefix+s;
const plan=[
 ['assessment','装备适应委员会','Armament Adaptation Commission','Комиссия по освоению вооружения',2,0,[], 'GFX_goal_generic_army_doctrines','汇总各部队的故障记录与训练反馈，由军官、工匠和河童共同制定装备适应计划。'],
 ['manuals','编写军械操典','Standard Operating Manuals','Единые наставления',0,1,['assessment'],'GFX_goal_generic_small_arms','把装填、瞄准、故障排除和安全操作编成统一操典，让不同族群的士兵使用同一套动作。'],
 ['workshops','河童检修班','Kappa Maintenance Teams','Ремонтные группы капп',4,1,['assessment'],'GFX_goal_generic_production','让河童工匠带队检查武器和车辆，记录易损部位，将经验变成可以教授的检修方法。'],
 ['live_fire','实弹操作训练','Live-Fire Familiarization','Практические стрельбы',0,2,['manuals'],'GFX_goal_generic_army_artillery','让部队在真实后坐力、烟尘和故障条件下练习，把纸面规程变成稳定的操作习惯。'],
 ['standard_parts','零件规格统一','Interchangeable Components','Унификация деталей',4,2,['workshops'],'GFX_goal_generic_construct_mil_factory','统一易损件、工具和检验量规，减少装备因零件不合而停用的情况。'],
 ['acceptance','统一装备验收','Unified Acceptance Trials','Единая приёмка вооружения',2,3,['live_fire','standard_parts'],'GFX_goal_generic_production2','把部队的操作经验与工厂的检修标准合并为验收制度，确保每批装备都能按相同要求投入使用。'],
 ['maneuvers','人装协同演练','Combined Arms and Equipment Drills','Учения по взаимодействию',0,4,['acceptance'],'GFX_goal_generic_military_sphere','按新的操典组织联合演练，使人员、武器和指挥程序在压力下仍能协调运转。'],
 ['field_service','建立战地保养网','Field Maintenance Network','Сеть полевого обслуживания',4,4,['acceptance'],'GFX_goal_generic_production','将检修人员、备件和回收流程部署到部队身边，确保熟练操作能够持续转化为战斗力。'],
 ['army_trials','全军换装试验','Army-Wide Equipment Trials','Общевойсковые испытания',2,5,['maneuvers','field_service'],'GFX_goal_generic_army_tanks','在全军范围内检验训练与维护体系，修正各部队之间最后的规格差异和协同问题。'],
 ['standard_armament','幻想乡制式武装','Standard Armament of Gensokyo','Стандартное вооружение Генсокё',2,6,['army_trials'],'GFX_goal_generic_military_sphere','完成最后一轮定型，将陌生的外界军械变成幻想乡自己的制式武装。部队能够充分发挥装备性能，并以成熟的训练与维护体系保持优势。']
];
const milestones=['assessment','live_fire','acceptance','army_trials'];
const legacyIds=Array.from({length:10},(_,i)=>`touhou_equipment_mastery_${i+1}`);
const names={simp_chinese:['不适应的装备','初步适应的装备','磨合中的制式装备','逐渐成熟的装备体系','已完全适应装备'],english:['Unfamiliar Equipment','Basic Equipment Familiarity','Equipment Integration','Maturing Equipment System','Fully Adapted Equipment'],russian:['Непривычное снаряжение','Базовое освоение','Освоение штатного вооружения','Зрелая система вооружения','Полностью освоенное вооружение']};
const stages=Array.from({length:5},(_,n)=>({level:n,id:n===4?null:n?`touhou_equipment_adaptation_quarter_${n}`:'touhou_unfamiliar_equipment',attack:Number((-0.20+0.05*n).toFixed(4)),defence:Number((-0.20+0.05*n).toFixed(4)),reliability:Number((-0.15+0.0375*n).toFixed(4))}));
const bonuses=[
 {key:'manuals',name:['制式军械操典','Standard Armament Manuals','Единые наставления'],modifiers:{training_time_army_factor:-0.10},text:['陆军训练时间 −10%。','Army training time -10%.','Время обучения армии -10%.']},
 {key:'workshops',name:['河童检修体系','Kappa Maintenance System','Ремонтная система капп'],modifiers:{attrition:-0.10},text:['损耗 −10%。','Attrition -10%.','Потери от истощения -10%.']},
 {key:'standard_parts',name:['军械标准化生产','Standardized Armament Production','Стандартизированное производство'],modifiers:{industrial_capacity_factory:0.05},text:['军用工厂产出 +5%。','Factory output +5%.','Выпуск военных заводов +5%.']},
 {key:'maneuvers',name:['人装协同体系','Combined Arms Coordination','Система взаимодействия'],modifiers:{army_org_factor:0.10},text:['陆军组织度 +10%。','Army organization +10%.','Организация армии +10%.']},
 {key:'field_service',name:['战地保养网络','Field Maintenance Network','Сеть полевого обслуживания'],modifiers:{supply_consumption_factor:-0.10},text:['补给消耗 −10%。','Supply consumption -10%.','Потребление снабжения -10%.']},
 {key:'standard_armament',name:['幻想乡制式武装','Standard Armament of Gensokyo','Стандартное вооружение Генсокё'],modifiers:{army_attack_factor:0.05,army_defence_factor:0.05},reliability:0.05,text:['陆军攻击 +5%、防御 +5%、装备可靠性 +5%。','Army attack +5%, defence +5%, equipment reliability +5%.','Атака и защита армии +5%, надёжность техники +5%.']}
].map(b=>({...b,id:id(b.key)+'_bonus'}));
const prose={
 "assessment": "各部队报来的故障记录互不相通，同一种武器往往有几套用法。召集军官、河童技师和各工坊代表，查清常见故障的原因，再确定全军采用的操作要求。",
 "manuals": "新兵的操作方法全凭教官传授，换一个连队就得重新学。军械操典应列明装填、射击和排障步骤，配上拆解图，发到班组，作为日常训练的依据。",
 "workshops": "损坏的武器送回工坊后，常因缺少备件积压数日。由河童组织专门的检修班，登记故障、准备常用零件，能修的尽快修好，不能修的拆作备件。",
 "live_fire": "不少士兵会拆装武器，却缺少实弹射击的经验。增加靶场训练，把装填失误和临时故障也列入考核。教官要确认每个人都能独立操作，不能只看全队的成绩。",
 "standard_parts": "各家工坊沿用自己的零件规格，替换件送到部队也未必装得上。军需部门将发放统一图纸和量规，先从常用易损件开始，逐批更换不通用的零件。",
 "acceptance": "军械出厂后才发现问题，返修既耽误部队，也占用运力。制定统一验收要求，检查连续射击、行军运输和恶劣天气下的表现；不合格的批次由原工坊返修。",
 "maneuvers": "步兵、炮兵和装甲部队各自练得不错，合练时却常对不上行动时间。联合演习将固定通信口令和火力请求程序，重点检查部队交接与相互支援。",
 "field_service": "行军途中出现的小故障，未必需要把整件装备送回后方。给部队配备修理人员、工具和常用备件，在补给点设置检修站，减少故障造成的停顿和物资浪费。",
 "army_trials": "新规程不能只在少数试验部队中使用。安排各部队分批换装，在山地行军和野外演习中检查装备，记录备件消耗与维修时间，再据此修订全军标准。",
 "standard_armament": "全军换装试验中发现的问题已经修正。今后的军械按统一图纸生产，随装备下发操典、备件目录和检修要求。各部队可以按编制接装，不必再从头摸索用法。"
};
const englishProse={
 "assessment": "Units report equipment faults separately and use different procedures for the same weapons. Officers, kappa technicians and workshop representatives will review common faults and agree on army-wide operating requirements.",
 "manuals": "Training depends too much on individual instructors. Issue illustrated manuals covering loading, firing and fault clearance to every squad.",
 "workshops": "Damaged weapons often wait days for spare parts. Kappa maintenance teams will keep fault records, stock common parts and salvage components from weapons that cannot be repaired.",
 "live_fire": "Many soldiers can dismantle a weapon but have little live-fire experience. Training will include loading errors and stoppages, with each soldier assessed individually.",
 "standard_parts": "Workshop-specific parts often fail to fit equipment from other suppliers. The quartermaster service will issue common drawings and gauges, starting with frequently replaced components.",
 "acceptance": "Faults discovered after delivery delay units and consume transport capacity. Common acceptance tests will cover sustained fire, transport and bad weather; failed batches must be repaired before delivery.",
 "maneuvers": "Units that train separately often struggle to coordinate. Joint exercises will standardize signals and requests for supporting fire, with particular attention to handovers between units.",
 "field_service": "Minor faults on the march should be repaired locally. Assign mechanics, tools and common spare parts to units and establish repair stations at supply points.",
 "army_trials": "Equipment will be issued to units in stages for field trials. Record faults, spare-part consumption and repair times, then revise the army-wide standards.",
 "standard_armament": "Problems found during field trials have been corrected. Future equipment will follow common drawings and arrive with operating manuals, spare-parts lists and maintenance instructions."
};
const russianProse={
 "assessment": "Части по-разному используют одинаковое оружие и отдельно сообщают о поломках. Офицеры, техники-каппы и представители мастерских разберут частые неисправности и установят общие правила.",
 "manuals": "Подготовка слишком зависит от отдельных инструкторов. Каждое отделение получит иллюстрированное наставление по заряжанию, стрельбе и устранению задержек.",
 "workshops": "Повреждённое оружие простаивает в ожидании деталей. Ремонтные группы капп будут учитывать неисправности, запасать расходные детали и разбирать неисправимое оружие на запчасти.",
 "live_fire": "Многие бойцы умеют разбирать оружие, но редко стреляли боевыми патронами. На занятиях каждый должен освоить заряжание, стрельбу и устранение задержек.",
 "standard_parts": "Детали разных мастерских часто несовместимы. Снабженцы выдадут общие чертежи и калибры, начав с наиболее часто заменяемых деталей.",
 "acceptance": "Обнаруженные после поставки дефекты задерживают части и занимают транспорт. Единая приёмка проверит оружие при длительной стрельбе, перевозке и плохой погоде.",
 "maneuvers": "Раздельно подготовленные части испытывают трудности при совместных действиях. На учениях будут отработаны сигналы, запросы огневой поддержки и передача задач.",
 "field_service": "Мелкие поломки следует устранять на месте. Части получат механиков, инструменты и запасные детали, а пункты снабжения — ремонтные посты.",
 "army_trials": "Части получат новое вооружение по очереди и испытают его в полевых условиях. Учёт поломок, расхода деталей и времени ремонта позволит уточнить общие требования.",
 "standard_armament": "Выявленные при испытаниях недостатки устранены. Новое оружие будет выпускаться по общим чертежам и поступать с наставлениями, каталогами деталей и требованиями к обслуживанию."
};
for(const row of plan)row[8]=prose[row[0]];
names.simp_chinese[4]='运转自如的军备';names.english[4]='Assured Equipment Handling';names.russian[4]='Освоенное вооружение';
const quarterText=['§Y装备整顿§!\n初始惩罚减少§G25%§!。\n陆军攻击、防御：各恢复§G5个百分点§!\n装备可靠性：恢复§G3.75个百分点§!','Improve the existing equipment spirit: remove 25% of the initial penalties, restoring 5 percentage points of army attack and defence and 3.75 points of reliability. After four milestones, all penalties are gone and earned advantages remain.','Улучшить существующий национальный дух: убрать 25% исходных штрафов, восстановив по 5 пунктов атаки и защиты и 3,75 пункта надёжности. После четырёх этапов штрафы исчезнут, а преимущества сохранятся.'];
r.nodes=r.nodes.filter(n=>n.branch!==branch);r.branches=r.branches.filter(b=>b.id!==branch);r.branches.push({id:branch,name:'装备适应与制式化'});
r.tree.sharedRoots=[...new Set([...r.tree.sharedRoots,id('assessment')])];
for(const [key,name,en,ru,x,y,parents,icon,desc] of plan){r.nodes.push({id:id(key),name,description:desc,localization:'generate',kind:'shared_focus',file:'common/national_focus/touhou_equipment_focus.txt',branch,x:x===0?2:x===2?3:x,y,cost:key==='standard_armament'?10:5,icon,requires:{allOf:parents.map(p=>({anyOf:[id(p)]}))},exclusive:[],script:`available_if_capitulated = no\nai_will_do = { factor = 8 }\ncompletion_reward = {\n custom_effect_tooltip = ${id(key)}_reward_tt\n hidden_effect = {\n  set_country_flag = ${id(key)}_done\n  set_country_flag = touhou_equipment_adaptation_progressed\n  set_country_flag = touhou_equipment_adaptation_initialized\n  touhou_sync_equipment_adaptation_effect = yes\n }\n}\n`});}
r.migration??={files:[]};r.migration.files??=[];
function asset(rel,content){const f=path.join(root,rel);if(fs.existsSync(f))r.sources[rel]=t.sha(fs.readFileSync(f));r.migration.files=r.migration.files.filter(a=>a.file!==rel);r.migration.files.push({file:rel,content});}
const retired=[...legacyIds,...[1,2,3].map(n=>'touhou_equipment_adaptation_quarter_'+n),...bonuses.map(b=>b.id)];
const variants=[];
for(let level=0;level<=4;level++)for(let mask=0;mask<64;mask++){
 const mods={army_attack_factor:stages[level].attack,army_defence_factor:stages[level].defence};let reliability=stages[level].reliability;
 bonuses.forEach((b,i)=>{if(mask&(1<<i)){for(const [k,v] of Object.entries(b.modifiers))mods[k]=Number(((mods[k]||0)+v).toFixed(4));reliability+=b.reliability||0;}});
 variants.push({level,mask,id:level===0&&mask===0?'touhou_unfamiliar_equipment':`touhou_unfamiliar_equipment_state_${level}_${mask}`,modifiers:mods,reliability:Number(reliability.toFixed(4))});
}
const spirit=(key,mods,reliability)=>`  ${key} = {\n   picture = touhou_unfamiliar_equipment\n   allowed = { always = no }\n   allowed_civil_war = { always = yes }\n   removal_cost = -1\n   modifier = { ${Object.entries(mods).map(([k,v])=>k+' = '+v).join(' ')} }\n${reliability?`   equipment_bonus = { touhou_all_equipment_adaptation = { reliability = ${reliability} instant = yes } }\n`:''}  }\n`;
asset('common/ideas/touhou_equipment_mastery.txt','# Internal states of ONE equipment spirit; never grant multiple states together.\nideas = {\n country = {\n'+variants.slice(1).map(v=>spirit(v.id,v.modifiers,v.reliability)).join('')+'# Compatibility identifiers for removing previous separate spirits on load.\n'+retired.map(key=>spirit(key,{})).join('')+' }\n}\n');
const variable='touhou_equipment_adaptation_progress',maskVariable='touhou_equipment_adaptation_features';
asset('common/scripted_effects/touhou_equipment_adaptation.txt',`# Four reform milestones and six features are combined into one national spirit.\ntouhou_sync_equipment_adaptation_effect = {\n set_variable = { ${variable} = 0 }\n set_variable = { ${maskVariable} = 0 }\n`+milestones.map(key=>` if = { limit = { has_country_flag = ${id(key)}_done } add_to_variable = { ${variable} = 1 } }\n`).join('')+bonuses.map((b,i)=>` if = { limit = { has_country_flag = ${id(b.key)}_done } add_to_variable = { ${maskVariable} = ${1<<i} } }\n`).join('')+` remove_ideas = { ${[...variants.map(v=>v.id),...retired].join(' ')} }\n`+stages.map(s=>` if = {\n  limit = { check_variable = { var = ${variable} value = ${s.level} compare = equals } }\n`+variants.filter(v=>v.level===s.level).map(v=>`  if = { limit = { check_variable = { var = ${maskVariable} value = ${v.mask} compare = equals } } add_ideas = ${v.id} }\n`).join('')+' }\n').join('')+' set_country_flag = touhou_equipment_adaptation_initialized\n}\n');
asset('common/on_actions/touhou_equipment_mastery.txt',`# Merge earlier stage and bonus spirits using the existing completion flags.\non_actions = { on_startup = { effect = { every_country = {\n limit = { has_country_flag = touhou_equipment_adaptation_progressed }\n touhou_sync_equipment_adaptation_effect = yes\n} } } }\n`);
const stageProse=[
 [
  "部队对外界军械还不熟悉。射击动作和保养方法各有一套，误操作与故障拖累了作战。",
  "Units are unfamiliar with outside-world equipment. Inconsistent handling and maintenance cause avoidable errors and breakdowns.",
  "Части ещё не освоили внешнее вооружение. Разные способы обращения и обслуживания приводят к ошибкам и поломкам."
 ],
 [
  "常见军械故障已经开始集中处理，操作错误有所减少。部队仍需补足训练，维护标准也有待统一。",
  "Common faults are now being addressed systematically. Operating errors are less frequent, but training and maintenance standards still need improvement.",
  "Частые неисправности устраняются систематически. Ошибок стало меньше, но подготовку и обслуживание ещё предстоит улучшить."
 ],
 [
  "士兵已经熟悉武器操作，实弹训练中的失误明显减少。各部队采用的检验要求仍有差别，装备质量尚不稳定。",
  "Soldiers are familiar with their weapons and make fewer mistakes in live-fire training. Inspection requirements still vary between units.",
  "Бойцы освоили оружие и реже ошибаются на стрельбах. Требования к проверке техники пока различаются между частями."
 ],
 [
  "装备必须通过统一验收才能交给部队。训练和维护已有明确规程，还需要在全军换装中检验。",
  "Equipment must pass common acceptance tests before delivery. The new procedures still need to be tested across the army.",
  "Вооружение проходит единую приёмку перед поставкой. Новые правила ещё нужно проверить во всей армии."
 ],
 [
  "全军换装试验已经结束，因操作不熟和维护混乱造成的问题基本解决。部队按统一要求训练和保养装备。",
  "Army-wide trials are complete. Units now follow common operating and maintenance requirements, resolving the original equipment-handling problems.",
  "Общевойсковые испытания завершены. Части соблюдают единые правила эксплуатации и обслуживания, устранив прежние проблемы."
 ]
];
const featureProse={
 "manuals": "新兵按统一操典训练。",
 "workshops": "河童检修班负责修理和备件回收。",
 "standard_parts": "工坊按统一规格生产军械零件。",
 "maneuvers": "部队定期合练，使用统一的通信口令。",
 "field_service": "随军修理人员和检修站承担战地维护。",
 "standard_armament": "定型军械按全军标准生产和配发。"
};
for(const [language,idx] of [['simp_chinese',0],['english',1],['russian',2]]){
 const lines=[],loc=(key,value)=>lines.push(' '+key+':0 '+JSON.stringify(value));
 for(const v of variants.slice(1)){
  const final=v.level===4&&(v.mask&32);loc(v.id,final?bonuses.at(-1).name[idx]:names[language][v.level]);
  const flavor=final?[prose.standard_armament,englishProse.standard_armament,russianProse.standard_armament][idx]:stageProse[v.level][idx];
  const completed=bonuses.filter((_,i)=>v.mask&(1<<i));
  const details=completed.map(b=>idx===0?featureProse[b.key]:'§Y'+b.name[idx]+'§!').join('\n');
  loc(v.id+'_desc',flavor+(details?'\n\n'+details:''));
 }
 for(const legacy of retired){loc(legacy,['装备适应','Equipment Adaptation','Освоение вооружения'][idx]);loc(legacy+'_desc',stageProse[0][idx]);}
 for(const [key,zh,en,ru] of plan){const effect=milestones.includes(key)?quarterText[idx]:["§Y修改装备精神§!\n§G"+bonuses.find(b=>b.key===key).text[0]+"§!",'Improve the existing equipment spirit: '+bonuses.find(b=>b.key===key).text[1],'Улучшить существующий национальный дух: '+bonuses.find(b=>b.key===key).text[2]][idx];loc(id(key)+'_reward_tt',effect);if(language!=='simp_chinese'){loc(id(key),idx===1?en:ru);loc(id(key)+'_desc',idx===1?englishProse[key]:russianProse[key]);}}
 const baseFile=`localisation/${language}/touhou_equipment_adaptation_l_${language}.yml`;
 const baseSource=fs.readFileSync(path.join(root,baseFile),'utf8');
 asset(baseFile,baseSource.replace(/^ touhou_unfamiliar_equipment_desc:0 .*$/m,' touhou_unfamiliar_equipment_desc:0 '+JSON.stringify(stageProse[0][idx])));
 asset(`localisation/${language}/touhou_equipment_mastery_l_${language}.yml`,'\uFEFFl_'+language+':\n'+lines.join('\n')+'\n');
}
r.equipmentAdaptation={version:3,branch,focusIds:plan.map(([key])=>id(key)),milestones:milestones.map(id),stages,bonuses,names,legacyIds:retired,variants,singleSpirit:true,reference:'One evolving equipment spirit containing four 25-percent reform steps and six earned features.',position:{minX:2,maxX:4,minY:0,maxY:6}};
fs.writeFileSync(file,JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({totalFocuses:r.nodes.length,displayedSpirits:1,internalStates:variants.length,legacySpiritsToMerge:retired.length}));
