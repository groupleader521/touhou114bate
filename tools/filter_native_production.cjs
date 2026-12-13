// Preserve the installed vanilla files verbatim except for country-scoped
// production guards on fixed equipment with an available Touhou replacement.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),h=require('./hoi4_script.cjs');
const {node:N,parse:P,render:R,children:C,scalar:S}=h;
const rootDefault=path.resolve(__dirname,'..'),gameDefault='F:/SteamLibrary/steamapps/common/Hearts of Iron IV';
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const tags=['ALI','DES','HAK','DLD','HEL','SSS','OPP','RAB','TEM','BLQ','KAP','TEN','HUM','VAM','MLS','EVI'];
function plan(root,game,m){
 const native=new Map(h.definitions(game,'common/units/equipment','equipments').map(n=>[n.key,n]));
 const local=new Map(h.definitions(root,'common/units/equipment','equipments').map(n=>[n.key,n]));
 const replacements=new Map();
 for(const model of m.models.filter(x=>['magic','wakan','demonforce','support'].includes(x.style)&&!x.armorChassis&&!x.airframe)){
  const id=model.id==='touhou_support_equipment_1'?'support_equipment_1':model.id.replace(/^touhou_(magic|wakan|demonforce)_/,'');
  if(!native.has(id)||S(native.get(id),'archetype')!==model.archetype)throw Error('No exact vanilla counterpart '+model.id);
  const condition=C(local.get(model.id),'can_be_produced')[0]?.value;
  if(!condition)throw Error('Replacement lacks production guard '+model.id);
  if(!replacements.has(id))replacements.set(id,[]);
  replacements.get(id).push({id:model.id,style:model.style,condition});
 }
 // MKI has one advanced private replacement per fixed logistics/infantry role.
 // Hide every native tier only while that replacement is actually available.
 const makaiFile=path.join(root,'docs/魔界装备迁移清单.json');
 if(fs.existsSync(makaiFile))for(const model of JSON.parse(fs.readFileSync(makaiFile,'utf8')).models.filter(x=>x.modular===false)){
  const condition=C(local.get(model.id),'can_be_produced')[0]?.value;
  if(!condition)throw Error('Missing MKI production gate '+model.id);
  for(const n of native.values())if(S(n,'archetype')===model.archetype&&S(n,'is_archetype')!=='yes'){
   if(!replacements.has(n.key))replacements.set(n.key,[]);
   replacements.get(n.key).push({id:model.id,style:'makai',condition});
  }
 }
 const files=new Map();
 for(const [id,models]of replacements){const nativeNode=native.get(id),file=path.relative(game,nativeNode.file).replaceAll('\\','/');
  if(!files.has(file))files.set(file,{source:fs.readFileSync(nativeNode.file,'utf8'),edits:[]});
  // Refuse a new inheritance structure rather than shadow an upstream DLC gate.
  const inherited=[];
  for(const key of ['archetype','parent']){const ancestor=native.get(S(nativeNode,key));if(ancestor&&C(ancestor,'can_be_produced').length){
   if(id!=='armored_support_vehicle_1'||key!=='archetype')throw Error('New inherited production gate needs review: '+id);
   inherited.push(...structuredClone(C(ancestor,'can_be_produced')[0].value));
  }}
  const existing=C(nativeNode,'can_be_produced');
  const original=existing.length?existing.flatMap(n=>n.value):inherited;
  const gate=N('can_be_produced',[...original,N('NOT',[N('OR',models.map(x=>N('AND',structuredClone(x.condition))))])]);
  const source=files.get(file).source;
  if(existing.length>1)throw Error('Multiple native production gates '+id);
  if(existing.length)files.get(file).edits.push([existing[0].start,existing[0].end,R([gate],2).trim()]);
  else files.get(file).edits.push([nativeNode.end-1,nativeNode.end-1,'\n'+R([gate],2)+'\t']);
 }
 return {files,replacements,native};
}
exports.filterNativeProduction=function({root=rootDefault,game=gameDefault,previousManifest,dryRun=false}={}){
 const manifestFile='docs/幻想乡军事原版化迁移清单.json',m=JSON.parse(fs.readFileSync(path.join(root,manifestFile),'utf8'));
 const p=plan(root,game,m),writes=new Map(),put=(f,s)=>{if(!fs.existsSync(path.join(root,f))||fs.readFileSync(path.join(root,f),'utf8')!==s)writes.set(f,s);};
 const sources={};
 // Never recreate an unused vanilla copy. Retire the file externally first,
 // so a stale production gate or a user's edits cannot be silently discarded.
 const priorSources={...previousManifest?.productionFiltering?.sources,...m.productionFiltering?.sources};
 for(const file of Object.keys(priorSources))if(!p.files.has(file)){
  if(fs.existsSync(path.join(root,file)))throw Error('Review and move unused production override to the external directory: '+file);
  delete m.outputs[file];
 }
 for(const [file,{source,edits}]of p.files){let text=source;for(const [a,b,v]of edits.sort((a,b)=>b[0]-a[0]))text=text.slice(0,a)+v+text.slice(b);
  const target=path.join(root,file),prior=m.productionFiltering?.sources?.[file]||previousManifest?.productionFiltering?.sources?.[file];
  if(fs.existsSync(target)&&!prior&&fs.readFileSync(target,'utf8')!==text)throw Error('Unmanaged vanilla override exists; refusing to replace '+file);
  if(prior&&fs.existsSync(target)&&(m.outputs[file]||previousManifest?.outputs?.[file])!==sha(fs.readFileSync(target,'utf8')))throw Error('Production file edited outside generator '+file);
  put(file,text);sources[file]=sha(source);m.outputs[file]=sha(text);
 }
 // Suppress only version zero, only for these countries. Upgrade versions keep
 // their normal suffix; global/foreign equipment naming is untouched.
 for(const lang of ['simp_chinese','english','russian']){
  const file='localisation/'+lang+'/touhou_equipment_versions_l_'+lang+'.yml';
  const text='\uFEFFl_'+lang+':\n'+tags.map(t=>' '+t+'_EQUIPMENT_VERSION_0:0 ""').join('\n')+'\n';put(file,text);m.outputs[file]=sha(text);
 }
 m.productionFiltering={sources,replacements:[...p.replacements].map(([native,models])=>({native,models:models.map(x=>x.id)})),policy:'Hide native fixed models only while a same-tier Touhou counterpart or the MKI advanced replacement passes its complete production guard. Preserve native stats, inherited restrictions, stockpiles and other countries.'};
 put('docs/生产列表去重说明.txt','生产列表同名条目修复\n\n截图中的0.47是幻想乡步兵装备，0.43是原版初始步兵装备。支援装备也有独立的原版与幻想乡型号；并非导弹迁移那种重复注册。Mk0是引擎基础型号版本后缀。\n\n对'+p.replacements.size+'个有对应专属定型装备的原版型号添加生产条件。只有本国对应同级专用型号已经可生产，才隐藏原版型号；非模组国家、未解锁替代型号或当前路线没有替代型号时，原版条件保持可用。MKI 使用已可生产的高级专属定型装备替代同类原版各级型号；装甲工程车保留继承的原版保加利亚限制。现有库存和军队不删除，已有队列不主动删除；坦克/飞机设计器不作文件覆盖。\n\n为保证引擎加载一致，模组覆盖'+p.files.size+'份原版装备文件的副本；副本来自当前安装版本，除目标型号的can_be_produced外，其余内容保持原样。维护工具会校验上游文件摘要和全部定义，游戏更新后应重新运行tools/filter_native_production.cjs并校验。禁止直接在这些副本上改数值。\n\n16个模组国家的基础型号版本后缀设为空；原版国家及升级型号的后缀不变。旧存档已保存的自定义名称可能仍显示Mk0。\n');
 put(manifestFile,JSON.stringify(m,null,2)+'\n');
 if(dryRun)return {changedFiles:writes.size,nativeModels:p.replacements.size,sourceFiles:p.files.size};
 const backupRoot=path.resolve('F:/Hoi4/touhou/backups/production_filter');
 for(const [f,s]of writes){const target=path.resolve(root,f),backup=path.resolve(backupRoot,f);if(!target.startsWith(path.resolve(root)+path.sep)||!backup.startsWith(backupRoot+path.sep))throw Error('Unsafe output');if(fs.existsSync(target)&&!fs.existsSync(backup)){fs.mkdirSync(path.dirname(backup),{recursive:true});fs.copyFileSync(target,backup);}fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,s);}
 return {changedFiles:writes.size,nativeModels:p.replacements.size,sourceFiles:p.files.size};
};
exports.validateProductionOverrides=function({root=rootDefault,game=gameDefault,manifest,errors=[]}={}){
 const m=manifest||JSON.parse(fs.readFileSync(path.join(root,'docs/幻想乡军事原版化迁移清单.json'),'utf8'));
 const allowedIds=new Set(),allowedFiles=new Set();
 if(!m.productionFiltering)return {allowedIds,allowedFiles};
 const p=plan(root,game,m),actualReplacements=JSON.stringify([...p.replacements].map(([native,models])=>({native,models:models.map(x=>x.id)})));
 if(actualReplacements!==JSON.stringify(m.productionFiltering.replacements))errors.push('Production filter inventory mismatch');
 for(const [file,{source,edits}]of p.files){let expected=source;for(const [a,b,v]of edits.sort((a,b)=>b[0]-a[0]))expected=expected.slice(0,a)+v+expected.slice(b);
  if(m.productionFiltering.sources[file]!==sha(source))errors.push('Installed vanilla file changed; regenerate production filter '+file);
  if(m.outputs[file]!==sha(expected))errors.push('Production output hash mismatch '+file);
  const target=path.join(root,file);if(!fs.existsSync(target)||fs.readFileSync(target,'utf8')!==expected){errors.push('Production override changes something beyond authorized gates '+file);continue;}
  allowedFiles.add(file);for(const n of P(source).filter(n=>n.key==='equipments').flatMap(n=>n.value))if(n.key)allowedIds.add(n.key);
 }
 for(const f of Object.keys(m.productionFiltering.sources))if(!p.files.has(f))errors.push('Unexpected production override '+f);
 return {allowedIds,allowedFiles};
};
if(require.main===module)console.log(JSON.stringify(exports.filterNativeProduction(),null,2));
