'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto'),h=require('./hoi4_script.cjs');
const root=path.resolve(__dirname,'..'),game=process.argv[2]||'F:/SteamLibrary/steamapps/common/Hearts of Iron IV',S=h.scalar,C=h.children;
const parse=f=>h.parse(fs.readFileSync(path.join(root,f),'utf8'));
const id='touhou_unfamiliar_equipment',group='touhou_all_equipment_adaptation',tags=['ALI','DES','HAK','DLD','HEL','SSS','OPP','RAB','TEM','BLQ','KAP','TEN','HUM','VAM','MLS','EVI'];
const idea=C(C(parse('common/ideas/touhou_equipment_adaptation.txt')[0],'country')[0],id)[0];
assert(idea);assert.equal(S(idea,'picture'),id);assert.equal(S(idea,'removal_cost'),'-1');
const mod=C(idea,'modifier')[0];assert.equal(Number(S(mod,'army_attack_factor')),-0.2);assert.equal(Number(S(mod,'army_defence_factor')),-0.2);
const bonus=C(idea,'equipment_bonus')[0];assert.equal(bonus.value.length,1);assert.equal(bonus.value[0].key,group);assert.equal(Number(S(bonus.value[0],'reliability')),-0.15);assert.equal(S(bonus.value[0],'instant'),'yes');
const members=C(parse('common/equipment_groups/touhou_equipment_adaptation.txt')[0],'equipment_type')[0].value.map(n=>n.value),set=new Set(members);assert.equal(set.size,members.length);
const enums=new Set(parse('common/script_enums.txt').find(n=>n.key==='script_enum_equipment_bonus_type').value.map(n=>n.value));for(const type of set)assert(enums.has(type),'Unregistered '+type);
const eq=new Map([...h.definitions(game,'common/units/equipment','equipments'),...h.definitions(root,'common/units/equipment','equipments')].map(n=>[n.key,n]));
for(const n of eq.values())assert(set.has(n.key)||set.has(S(n,'archetype')),'Uncovered equipment '+n.key);
for(const n of [...h.definitions(game,'common/units/equipment','duplicate_archetypes'),...h.definitions(root,'common/units/equipment','duplicate_archetypes')])assert(set.has(n.key),'Uncovered role '+n.key);
const on=parse('common/on_actions/touhou_equipment_adaptation.txt')[0];assert.equal(on.value.length,1);assert.equal(on.value[0].key,'on_startup');
const each=C(C(on.value[0],'effect')[0],'every_country')[0],limit=C(each,'limit')[0];assert.deepEqual(C(limit,'OR')[0].value.map(n=>n.value).sort(),tags.slice().sort());
function evaluate(ns,tag,initialized){return ns.every(n=>n.key==='OR'?n.value.some(x=>evaluate([x],tag,initialized)):n.key==='NOT'?!evaluate(n.value,tag,initialized):n.key==='original_tag'?n.value===tag:n.key==='has_country_flag'?initialized:false);}
let scenarios=0;for(const tag of [...tags,'MKI','KTL','GER','CHI','USA'])for(const initialized of [false,true]){assert.equal(evaluate(limit.value,tag,initialized),tags.includes(tag)&&!initialized);scenarios++;}
assert.equal(S(each,'add_ideas'),id);assert.equal(S(each,'set_country_flag'),'touhou_equipment_adaptation_initialized');
const sprite=C(parse('interface/touhou_equipment_adaptation.gfx')[0],'spriteType')[0];assert.equal(JSON.parse(S(sprite,'name')),'GFX_idea_'+id);const texture=JSON.parse(S(sprite,'texturefile')),buffer=fs.readFileSync(path.join(root,texture));assert.equal(buffer.subarray(0,4).toString(),'DDS ');assert.equal(buffer.readUInt32LE(12),68);assert.equal(buffer.readUInt32LE(16),60);
for(const lang of ['simp_chinese','english','russian']){const b=fs.readFileSync(path.join(root,`localisation/${lang}/touhou_equipment_adaptation_l_${lang}.yml`));assert.equal(b.subarray(0,3).toString('hex'),'efbbbf');const text=b.toString('utf8');for(const key of [id,id+'_desc',group])assert(text.includes(' '+key+':0 "'));}
const metadata=JSON.parse(fs.readFileSync(path.join(root,'docs/national_spirit_art/conversion_metadata.json'),'utf8'))[0];assert.equal(metadata.textureSha256,crypto.createHash('sha256').update(buffer).digest('hex'));
const report={passed:true,countries:tags,excluded:['MKI','KTL','native countries'],startupScenarios:scenarios,equipmentArchetypes:set.size,effectiveEquipmentDefinitions:eq.size,armyAttack:-0.2,armyDefence:-0.2,reliabilityEquipmentBonus:-0.15,stacking:'Additive with existing national spirits; single equipment bonus group',icon:{size:[60,68],format:'DDS',sha256:metadata.textureSha256},engineTested:false};
const out='F:/Hoi4/touhou/docs/national_spirit_art/equipment_adaptation_validation.json';fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
