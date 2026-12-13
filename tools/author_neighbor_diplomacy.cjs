'use strict';
// Authoring recipe only. Use focus_tree validate/preview/build/apply to change game files.
const fs=require('fs'),path=require('path'),h=require('./hoi4_script.cjs'),tool=require('./focus_tree.cjs');
const root=path.resolve(__dirname,'..'),recipePath=path.join(root,'docs/focus_trees/new_gensokyo.json');
const r=JSON.parse(fs.readFileSync(recipePath,'utf8'));
const retired=['touhou_focus_intervene','touhou_focus_diplomacy','touhou_threat_assessment','touhou_east_mystical_power','touhou_close_action','touhou_war_world','touhou_underground','touhou_strategy_mediate'];
const backup='F:/Hoi4/touhou/backups/neighbor_diplomacy/docs/focus_trees/new_gensokyo.json';
if(!fs.existsSync(backup)){fs.mkdirSync(path.dirname(backup),{recursive:true});fs.copyFileSync(recipePath,backup);fs.writeFileSync(path.dirname(backup)+'/baseline.json',JSON.stringify({file:'docs/focus_trees/new_gensokyo.json',bytes:fs.statSync(backup).size,sha256:tool.sha(fs.readFileSync(backup))},null,2));}
// Refuse to replace any source previously touched by another task.
for(const [file,hash] of Object.entries(r.sources))if(fs.existsSync(path.join(root,file))&&tool.sha(fs.readFileSync(path.join(root,file)))!==hash)throw Error('Source changed: '+file);
r.nodes=r.nodes.filter(n=>!retired.includes(n.id)&&!n.id.startsWith('touhou_neighbor_')&&!n.id.startsWith('touhou_japan_'));
r.branches=r.branches.filter(b=>!b.id.startsWith('neighbor_')&&b.id!=='japan_defence');
const ministry=r.nodes.find(n=>n.id==='touhou_into_the_world');ministry.x=32;ministry.y=0;ministry.script=ministry.script.replace(/\s*custom_effect_tooltip = touhou_into_the_world_tooltip\s*/,'\n');
r.migration={removeFocusIds:[...new Set([...(r.migration?.removeFocusIds||[]),...retired])],files:r.migration?.files||[]};
function asset(file,content){const f=path.join(root,file);if(fs.existsSync(f))r.sources[file]=tool.sha(fs.readFileSync(f));r.migration.files=r.migration.files.filter(a=>a.file!==file);r.migration.files.push({file,content});}
const decisionFile='common/decisions/touhou_focus.txt',decisionSource=fs.readFileSync(path.join(root,decisionFile),'utf8');
const oldCategory=h.parse(decisionSource).find(n=>n.key==='touhou_diplomacy');
asset(decisionFile,oldCategory?decisionSource.slice(0,oldCategory.start)+decisionSource.slice(oldCategory.end):decisionSource);
for(const language of ['simp_chinese','english','russian']){
 const file=`localisation/${language}/touhou/touhou_focus_l_${language}.yml`,s=fs.readFileSync(path.join(root,file),'utf8');
 asset(file,s.split(/\r?\n/).filter(line=>!/^\s*touhou_into_the_world_tooltip:/.test(line)).join('\n'));
}
const definitions=[
 {tag:'JAP',key:'jap',name:'日本',en:'Japan',ru:'Япония',x:26,contact:'跨海接触日本',econ:'日本民用技术交流',mil:'日本军事观察团',agreement:'对日合作备忘录',description:'日本及其控制下的朝鲜位于幻想乡周边海域。设立正式联络渠道，明确彼此的边界与交往规则。'},
 {tag:'SOV',key:'sov',name:'苏联',en:'the Soviet Union',ru:'Советский Союз',x:30,contact:'联络苏联远东',econ:'远东工业技术交流',mil:'远东军事观察团',agreement:'远东合作备忘录',description:'苏联远东与幻想乡的对外通道相连。通过驻远东机构建立联系，减少误判并寻找务实合作。'},
 {tag:'CHI',key:'chi',name:'中国',en:'China',ru:'Китай',x:34,contact:'派遣对华使团',econ:'对华民用技术交流',mil:'对华军事观察团',agreement:'对华合作备忘录',description:'中国是东亚的重要力量。派遣使团了解当地局势，为人员往来和技术交流建立正式渠道。'},
 {tag:'MAN',key:'man',name:'满洲',en:'Manchukuo',ru:'Маньчжоу-го',x:38,contact:'接触满洲当局',econ:'满洲工业技术交流',mil:'满洲军事观察团',agreement:'满洲交流备忘录',description:'满洲位于东北亚交通网络之中。与当地行政机构接触，在现有外交权限内协商技术与人员交流。'}
];
let events='add_namespace = touhou_neighbor_diplomacy\n',loc={simp_chinese:[],english:[],russian:[]};
function locLine(lang,key,value){loc[lang].push(' '+key+':0 '+JSON.stringify(value));}
function text(key,zh,en,ru){locLine('simp_chinese',key,zh);locLine('english',key,en);locLine('russian',key,ru);}
for(const [index,d] of definitions.entries()){
 if(d.tag==='JAP')continue; // Japan has a dedicated combat route; retain other event IDs.
 const prefix='touhou_neighbor_'+d.key,branch='neighbor_'+d.key,contact=prefix+'_contact',econ=prefix+'_economic',mil=prefix+'_military',agreement=prefix+'_agreement';
 r.branches.push({id:branch,name:d.name+'互动'});
 const avail=`available = { ${d.tag} = { exists = yes has_capitulated = no NOT = { has_war_with = ROOT } } }\ncancel_if_invalid = yes\ncontinue_if_invalid = no\navailable_if_capitulated = no\nai_will_do = { factor = 2 }\n`;
 const mutual=modifier=>`add_opinion_modifier = { target = ${d.tag} modifier = ${modifier} }\n${d.tag} = { add_opinion_modifier = { target = ROOT modifier = ${modifier} } }`;
 function node(id,name,desc,x,y,groups,reward,exclusive=[],icon='GFX_goal_generic_intelligence_exchange'){
  r.nodes.push({id,name,description:desc,localization:'generate',kind:'shared_focus',file:'common/national_focus/touhou_neighbor_diplomacy.txt',branch,x,y,cost:5,icon,requires:{allOf:groups.map(anyOf=>({anyOf}))},exclusive,script:avail+`completion_reward = {\n${reward}\n}\n`});
 }
 node(contact,d.contact,d.description,d.x,1,[[ministry.id]],mutual('touhou_neighbor_contact_opinion')+'\nadd_political_power = 25');
 node(econ,d.econ,`优先与${d.name}交换民用生产与维修经验。获得一次工业研究加成，并改善双边关系。`,d.x-1,2,[[contact]],mutual('touhou_neighbor_exchange_opinion')+`\nadd_tech_bonus = { name = ${econ} bonus = 0.25 uses = 1 category = industry }`,[mil],'GFX_goal_generic_construct_civ_factory');
 node(mil,d.mil,`邀请与派遣面向${d.name}的军事观察人员，学习组织和后勤经验。获得少量陆军经验及一次支援科技研究加成。`,d.x+1,2,[[contact]],mutual('touhou_neighbor_exchange_opinion')+`\narmy_experience = 10\nadd_tech_bonus = { name = ${mil} bonus = 0.25 uses = 1 category = support_tech }`,[econ],'GFX_goal_generic_army_doctrines');
 const eventId=100+index;
 node(agreement,d.agreement,`在初步交流基础上，向${d.name}提出限期合作备忘录。对方可以接受或拒绝；接受后双方改善关系，并各获得一次工业研究加成。`,d.x,3,[[econ,mil]],`${d.tag} = { country_event = { id = touhou_neighbor_diplomacy.${eventId} days = 1 } }`,[],'GFX_goal_generic_forceful_treaty');
 for(const [id,enName,ruName] of [[contact,'Contact '+d.en,'Контакты: '+d.ru],[econ,'Civilian Exchange: '+d.en,'Гражданский обмен: '+d.ru],[mil,'Military Observers: '+d.en,'Военные наблюдатели: '+d.ru],[agreement,'Cooperation Memorandum: '+d.en,'Меморандум о сотрудничестве: '+d.ru]]){locLine('english',id,enName);locLine('english',id+'_desc','Develop regional relations through diplomatic contact and limited technical cooperation. The partner must exist and be at peace with us. Cooperation memoranda require their acceptance.');locLine('russian',id,ruName);locLine('russian',id+'_desc','Развитие региональных отношений через дипломатические контакты и ограниченное техническое сотрудничество. Партнёр должен существовать и не воевать с нами. Меморандум требует его согласия.');}
 events+=`\ncountry_event = {\n id = touhou_neighbor_diplomacy.${eventId}\n title = touhou_neighbor_diplomacy.proposal.t\n desc = touhou_neighbor_diplomacy.proposal.d\n picture = GFX_report_event_generic_sign_treaty1\n is_triggered_only = yes\n option = {\n  name = touhou_neighbor_diplomacy.accept\n  trigger = { FROM = { exists = yes has_capitulated = no } has_capitulated = no NOT = { has_war_with = FROM } }\n  ai_chance = { factor = 65 }\n  add_opinion_modifier = { target = FROM modifier = touhou_neighbor_agreement_opinion }\n  add_tech_bonus = { name = ${agreement} bonus = 0.25 uses = 1 category = industry }\n  FROM = {\n   add_opinion_modifier = { target = ROOT modifier = touhou_neighbor_agreement_opinion }\n   add_tech_bonus = { name = ${agreement} bonus = 0.25 uses = 1 category = industry }\n   set_country_flag = ${agreement}_accepted\n   country_event = { id = touhou_neighbor_diplomacy.200 days = 1 }\n  }\n }\n option = {\n  name = touhou_neighbor_diplomacy.reject\n  ai_chance = { factor = 35 }\n  if = { limit = { FROM = { exists = yes } } FROM = { country_event = { id = touhou_neighbor_diplomacy.201 days = 1 } } }\n }\n}\n`;
}
for(const [eventId,key] of [[200,'accepted'],[201,'rejected']])events+=`\ncountry_event = { id = touhou_neighbor_diplomacy.${eventId} title = touhou_neighbor_diplomacy.${key}.t desc = touhou_neighbor_diplomacy.${key}.d picture = GFX_report_event_generic_sign_treaty1 is_triggered_only = yes option = { name = touhou_neighbor_diplomacy.acknowledge } }\n`;
text('touhou_neighbor_diplomacy.proposal.t','幻想乡提出合作备忘录','A Cooperation Proposal from Gensokyo','Предложение о сотрудничестве от Генсокё');
text('touhou_neighbor_diplomacy.proposal.d','[From.GetName]希望在既有交流基础上与我们签订合作备忘录，扩大民用技术与人员交流。我们可以接受这项有限合作，也可以暂缓回应。','[From.GetName] proposes a memorandum to expand civilian technical exchanges. We may accept this limited cooperation or decline.','[From.GetName] предлагает расширить обмен гражданскими технологиями. Мы можем принять предложение или отказаться.');
text('touhou_neighbor_diplomacy.accept','接受合作提议','Accept the proposal','Принять предложение');text('touhou_neighbor_diplomacy.reject','目前不宜推进','Decline for now','Пока отказаться');text('touhou_neighbor_diplomacy.acknowledge','我们了解了','Understood','Понятно');
text('touhou_neighbor_diplomacy.accepted.t','合作备忘录获准','Memorandum Accepted','Меморандум принят');text('touhou_neighbor_diplomacy.accepted.d','[From.GetName]同意了我们的合作提议。双方将扩大技术交流，并以定期联络维持友好关系。','[From.GetName] has accepted our proposal. Both sides will expand technical exchanges and maintain regular contact.','[From.GetName] принимает наше предложение. Стороны расширят технический обмен и регулярные контакты.');
text('touhou_neighbor_diplomacy.rejected.t','合作提议被搁置','Proposal Declined','Предложение отклонено');text('touhou_neighbor_diplomacy.rejected.d','[From.GetName]暂时不愿推进合作备忘录。此前的交流成果仍然保留。','[From.GetName] is unwilling to proceed with the memorandum. Our earlier exchanges remain in place.','[From.GetName] пока не готово подписать меморандум. Результаты прежних обменов сохраняются.');
for(const [id,zh,en,ru] of [['contact','正式外交接触','Diplomatic Contact','Дипломатические контакты'],['exchange','技术与人员交流','Technical Exchange','Технический обмен'],['agreement','区域合作备忘录','Cooperation Memorandum','Меморандум о сотрудничестве']])text('touhou_neighbor_'+id+'_opinion',zh,en,ru);
asset('events/touhou_neighbor_diplomacy.txt',events);
asset('common/opinion_modifiers/touhou_neighbor_diplomacy.txt','opinion_modifiers = {\n touhou_neighbor_contact_opinion = { value = 20 months = 24 }\n touhou_neighbor_exchange_opinion = { value = 10 months = 24 }\n touhou_neighbor_agreement_opinion = { value = 30 months = 24 }\n}\n');
for(const [lang,lines] of Object.entries(loc))asset(`localisation/${lang}/touhou_neighbor_diplomacy_l_${lang}.yml`,'\uFEFFl_'+lang+':\n'+lines.join('\n')+'\n');
// Old save spirits remain defined, but their permanent superpowered effects are retired.
asset('common/on_actions/touhou_retire_old_diplomacy.txt',`on_actions = { on_startup = { effect = { every_country = {\n if = { limit = { OR = { has_idea = touhou_focus_intervene_0 has_idea = touhou_focus_intervene_1 has_idea = touhou_focus_intervene_2 } }\n remove_ideas = touhou_focus_intervene_0\n remove_ideas = touhou_focus_intervene_1\n remove_ideas = touhou_focus_intervene_2\n }\n} } } }\n`);
require('./author_japan_conflict.cjs')(r,asset);
fs.writeFileSync(recipePath,JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({nodes:r.nodes.length,retired:r.migration.removeFocusIds.length,newNodes:16,branches:r.branches.length,companionFiles:r.migration.files.length}));
