'use strict';
// Independent start-of-game spirit; the military migration generator does not own these files.
const fs=require('fs'),path=require('path'),h=require('./hoi4_script.cjs');
const root=path.resolve(__dirname,'..'),game=process.argv[2]||'F:/SteamLibrary/steamapps/common/Hearts of Iron IV';
const tags=['ALI','DES','HAK','DLD','HEL','SSS','OPP','RAB','TEM','BLQ','KAP','TEN','HUM','VAM','MLS','EVI'];
const id='touhou_unfamiliar_equipment',group='touhou_all_equipment_adaptation';
const definitions=new Map([...h.definitions(game,'common/units/equipment','equipments'),...h.definitions(root,'common/units/equipment','equipments')].map(n=>[n.key,n]));
const duplicates=[...h.definitions(game,'common/units/equipment','duplicate_archetypes'),...h.definitions(root,'common/units/equipment','duplicate_archetypes')];
const types=new Set();
for(const n of definitions.values()){if(h.scalar(n,'is_archetype')==='yes')types.add(n.key);const a=h.scalar(n,'archetype');if(a)types.add(a);}
for(const n of duplicates)types.add(n.key);
const enums=h.parse(fs.readFileSync(path.join(root,'common/script_enums.txt'),'utf8')).find(n=>n.key==='script_enum_equipment_bonus_type');
const registered=new Set(enums.value.map(n=>n.value));for(const t of types)if(!registered.has(t))throw Error('Equipment archetype is not registered: '+t);
function write(rel,s){const f=path.join(root,rel);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s);}
write('common/equipment_groups/touhou_equipment_adaptation.txt',`# One group: apply the reliability penalty once, even when multiple members match.\n${group} = {\n\tdescription = ${group}\n\tequipment_type = {\n${[...types].sort().map(t=>'\t\t'+t).join('\n')}\n\t}\n}\n`);
write('common/ideas/touhou_equipment_adaptation.txt',`ideas = {\n\tcountry = {\n\t\t${id} = {\n\t\t\tpicture = ${id}\n\t\t\tallowed = { always = no }\n\t\t\tallowed_civil_war = { always = yes }\n\t\t\tremoval_cost = -1\n\t\t\tmodifier = {\n\t\t\t\tarmy_attack_factor = -0.20\n\t\t\t\tarmy_defence_factor = -0.20\n\t\t\t}\n\t\t\tequipment_bonus = {\n\t\t\t\t${group} = { reliability = -0.15 instant = yes }\n\t\t\t}\n\t\t}\n\t}\n}\n`);
write('common/on_actions/touhou_equipment_adaptation.txt',`# Initialize once; later removal must not be undone on reload.\non_actions = {\n\ton_startup = {\n\t\teffect = {\n\t\t\tevery_country = {\n\t\t\t\tlimit = {\n\t\t\t\t\tOR = { ${tags.map(t=>'original_tag = '+t).join(' ')} }\n\t\t\t\t\tNOT = { has_country_flag = touhou_equipment_adaptation_initialized }\n\t\t\t\t}\n\t\t\t\tadd_ideas = ${id}\n\t\t\t\tset_country_flag = touhou_equipment_adaptation_initialized\n\t\t\t}\n\t\t}\n\t}\n}\n`);
write('interface/touhou_equipment_adaptation.gfx',`spriteTypes = {\n\tspriteType = {\n\t\tname = "GFX_idea_${id}"\n\t\ttexturefile = "gfx/interface/ideas/${id}.dds"\n\t}\n}\n`);
const text={simp_chinese:['不适应的装备','部队对外界军械还不熟悉。射击动作和保养方法各有一套，误操作与故障拖累了作战。','全部装备'],english:['Unfamiliar Equipment','Units are unfamiliar with outside-world equipment. Inconsistent handling and maintenance cause avoidable errors and breakdowns.','All Equipment'],russian:['Непривычное снаряжение','Части ещё не освоили внешнее вооружение. Разные способы обращения и обслуживания приводят к ошибкам и поломкам.','Всё снаряжение']};
for(const [language,[name,desc,groupName]] of Object.entries(text))write(`localisation/${language}/touhou_equipment_adaptation_l_${language}.yml`,`\uFEFFl_${language}:\n ${id}:0 "${name}"\n ${id}_desc:0 "${desc}"\n ${group}:0 "${groupName}"\n`);
console.log(JSON.stringify({idea:id,countries:tags,equipmentArchetypes:types.size,explicitModelsCovered:definitions.size,engineTested:false}));
