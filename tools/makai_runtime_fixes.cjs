// Runtime-log fixes. Preserve native source verbatim outside the guarded blocks.
const fs=require('fs'),path=require('path'),assert=require('assert'),h=require('./hoi4_script.cjs');
const {parse:P,children:C,scalar:S,node:N,render:R}=h;
const INS='common/scripted_effects/INS_scripted_effects.txt',TOA='events/TOA_Generic_Events.txt';
exports.nativeFiles=[INS,TOA];
exports.build=function({game}){
 const out=new Map(),read=f=>fs.readFileSync(path.join(game,f),'utf8');
 const train=P(read('gfx/train_gfx_database/generic.txt'));
 const mapping=structuredClone(C(train.find(n=>n.key==='default'),'train_equipment_2')[0]);
 assert(mapping&&C(mapping,'wagons').length,'Native train mapping missing');mapping.key='makai_supply_train';
 const entities=new Set(train.filter(n=>n.key==='wagon_data').map(n=>S(n,'entity')));
 for(const n of mapping.value)for(const id of Array.isArray(n.value)?n.value.map(x=>x.value):[n.value])assert(entities.has(id),'Train entity missing wagon_data: '+id);
 out.set('gfx/train_gfx_database/touhou_makai.txt','# Private train uses the complete native military train wagon mapping.\n'+R([N('default',[mapping])]));
 const insSource=read(INS),ins=P(insSource).find(n=>n.key==='INS_set_hol_ally_strategy_effect');
 assert(ins,'Native INS effect missing');
 const limit=C(C(ins,'if')[0],'limit')[0];assert(limit);
 out.set(INS,insSource.slice(0,limit.valueStart+1)+'\n\t\t\thas_event_target = INS_dutch_indonesia'+insSource.slice(limit.valueStart+1));
 // Same-name definitions in a separate file did not override the native effect.
 out.set('common/scripted_effects/zz_touhou_ins_target_guard.txt','# Guard now lives in the matching INS_scripted_effects.txt path; no duplicate effect definition.\n');
 const toaSource=read(TOA),event=P(toaSource).find(n=>n.key==='country_event'&&S(n,'id')==='south_american_events.53');
 assert(event,'Native Monroe response missing');
 const war=C(C(event,'option')[0],'declare_war_on')[0];assert(war&&S(war,'target')==='FROM');
 const guarded=N('if',[N('limit',[N('FROM',[N('exists','yes')]),N('NOT',[N('has_war_with','FROM')])]),war]);
 out.set(TOA,toaSource.slice(0,war.start)+R([guarded],2).trim()+toaSource.slice(war.end));
 return out;
};
exports.validate=function({root,game}){
 const expected=exports.build({game});
 for(const [file,text]of expected)assert.equal(fs.readFileSync(path.join(root,file),'utf8'),text,'Runtime guard/mapping differs: '+file);
 // Only the event-target condition may differ in the native effect file.
 const read=(base,file)=>P(fs.readFileSync(path.join(base,file),'utf8'));
 const ins=read(root,INS),effect=ins.find(n=>n.key==='INS_set_hol_ally_strategy_effect');
 const limit=C(C(effect,'if')[0],'limit')[0];assert.equal(S(limit,'has_event_target'),'INS_dutch_indonesia');limit.value=limit.value.filter(n=>n.key!=='has_event_target');
 assert.equal(R(ins),R(read(game,INS)));
 const toa=read(root,TOA),option=C(toa.find(n=>n.key==='country_event'&&S(n,'id')==='south_american_events.53'),'option')[0];
 const guard=C(option,'if')[0],guardLimit=C(guard,'limit')[0];assert.equal(S(C(guardLimit,'NOT')[0],'has_war_with'),'FROM');assert.equal(S(C(guardLimit,'FROM')[0],'exists'),'yes');
 option.value[option.value.indexOf(guard)]=C(guard,'declare_war_on')[0];assert.equal(R(toa),R(read(game,TOA)));
 return {trainWagonMapping:true,nativeEventTargetGuard:true,duplicateWarGuard:true,otherNativeBehaviorPreserved:true,engineTested:false};
};
