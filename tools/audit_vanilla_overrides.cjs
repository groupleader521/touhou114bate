// Inventory shared runtime paths; never confuse independent files with zero object overrides.
const fs=require('fs'),path=require('path'),h=require('./hoi4_script.cjs');
const root=path.resolve(__dirname,'..'),game=process.argv[2]||'F:/SteamLibrary/steamapps/common/Hearts of Iron IV';
const reasons={
 'common/frontend/backgrounds/base_backgrounds.txt':'保留 24 张幻想乡背景。未勾选时显示原主题，避免已启用的 DLC 抢占默认背景。',
 'common/bookmarks/the_gathering_storm.txt':'幻想乡开局书签和默认国家。',
 'common/script_enums.txt':'该系统读取根目录单文件；原版枚举保留，仅追加专用型号的装备加成键。',
 'localisation/english/loading_tips_l_english.yml':'既有加载提示文本。',
 'localisation/simp_chinese/loading_tips_l_simp_chinese.yml':'既有加载提示文本。',
 'map/buildings.txt':'幻想乡地图建筑定位。',
 'map/adjacencies.csv':'幻想乡省份间特殊连接。',
 'map/definition.csv':'幻想乡地图省份索引、颜色与地形属性。',
 'map/heightmap.bmp':'幻想乡地图高度。',
 'map/provinces.bmp':'幻想乡地图省份边界。',
 'map/rivers.bmp':'幻想乡地图河流。',
 'map/terrain.bmp':'幻想乡地图地形。',
 'map/trees.bmp':'幻想乡地图树木分布。',
 'map/world_normal.bmp':'幻想乡地图地表法线。',
 'map/supply_nodes.txt':'幻想乡地图补给节点。',
 'map/unitstacks.txt':'幻想乡地图单位显示位置。',
 'map/weatherpositions.txt':'幻想乡地图天气显示位置。'
};
const errors=[],overrides=[];
// Custom Touhou combat tactics have been retired; load the game's table directly.
if(fs.existsSync(path.join(root,'common/combat_tactics.txt')))errors.push('Combat tactics must use the native table; remove the mod override');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'docs/幻想乡军事原版化迁移清单.json'),'utf8'));
const productionOverrides=require('./filter_native_production.cjs').validateProductionOverrides({root,game,manifest,errors});
const runtimeFixes=require('./makai_runtime_fixes.cjs');
const runtimeFiles=new Set(runtimeFixes.nativeFiles);
try{runtimeFixes.validate({root,game});}catch(e){errors.push('Runtime patch validation: '+e.message);}
for(const file of runtimeFiles)reasons[file]='已逐字与结构校验：仅增加缺失事件目标或重复宣战保护，其余原版内容保持。';
for(const file of h.files(root)){
 const relative=path.relative(root,file).replaceAll('\\','/');
 if(!/^(common|events|history|interface|localisation|map|gfx)\//.test(relative))continue;
 const native=path.join(game,relative);if(!fs.existsSync(native)||!fs.statSync(native).isFile())continue;
 const reason=reasons[relative]||(productionOverrides.allowedFiles.has(relative)?'已逐字校验：仅增加有可用幻想乡替代型号时的生产过滤，其余内容与当前原版一致。':null)||(/^gfx\/loadingscreens\/load_[1-9](?:_small)?\.dds$/.test(relative)?'沿用原版背景槽位，配套替换幻想乡大图和预览图。':null);
 if(!reason)errors.push('Unclassified native file override '+relative);
 if(relative.startsWith('common/technologies/')||(relative.startsWith('common/units/equipment/')&&!productionOverrides.allowedFiles.has(relative)))errors.push('Unapproved native source file override '+relative);
 overrides.push({file:relative,identical:fs.readFileSync(file).equals(fs.readFileSync(native)),reason});
}
const generatedSourceOverrides=overrides.filter(o=>manifest.outputs[o.file]);
if(generatedSourceOverrides.some(o=>o.file!=='common/script_enums.txt'&&!productionOverrides.allowedFiles.has(o.file)&&!runtimeFiles.has(o.file)))errors.push('Unexpected military generator native source override');
const read=(base,file)=>fs.readFileSync(path.join(base,file),'utf8');
const rows=(base,file)=>read(base,file).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);

function auditSupply(){
 // Follow the 19 original hubs by province colour (d5c1796), not by an ID
 // offset. Native updates have renumbered the province table more than once.
 const expected=new Set([
  '183;173;17','230;80;243','105;35;210','19;178;184','148;228;144',
  '19;184;174','94;202;206','47;96;20','240;29;173','70;57;57',
  '0;100;56','0;89;137','248;195;157','255;239;0','0;154;86',
  '255;251;209','116;117;45','169;112;173','8;124;255'
 ]);
 const defs=new Map(rows(root,'map/definition.csv').map(line=>{
  const [id,r,g,b,kind]=line.split(';');
  return [id,{rgb:[r,g,b].join(';'),kind}];
 }));
 const nativeIds=new Set(rows(game,'map/definition.csv').map(line=>line.split(';')[0]));
 function hubs(base){
  const found=new Map();
  for(const row of rows(base,'map/supply_nodes.txt')){
   const match=/^(\d+)\s+(\d+)$/.exec(row);
   if(!match){errors.push('Invalid supply node: '+row);continue;}
   const [,level,id]=match;
   if(found.has(id))errors.push('Repeated supply node in '+base+': '+id);
   found.set(id,level);
  }
  return found;
 }
 const vanilla=hubs(game),local=hubs(root),custom=[];
 for(const [id,level]of vanilla)if(local.get(id)!==level)errors.push('Missing or changed vanilla supply node '+id);
 for(const [id,level]of local){
  if(vanilla.has(id))continue;
  const def=defs.get(id);
  if(nativeIds.has(id)||def?.kind!=='land'||level!=='1'||!expected.delete(def.rgb)){
   errors.push('Unexpected supply node '+id);
  }
  custom.push(Number(id));
 }
 if(expected.size)errors.push('Missing Touhou supply nodes by colour: '+[...expected].join(', '));
 return {native:vanilla.size,custom:custom.sort((a,b)=>a-b),total:local.size};
}

function auditBackgrounds(){
 const dir='gfx/loadingscreens/';
 const folder='common/frontend/backgrounds';
 const database=h.parse(read(root,folder+'/base_backgrounds.txt'));
 const fallback='load_touhou_botb';
 // In 1.20, DLC entries take priority over the last ordinary entry.
 // Check the active database, not just the presence of the artwork.
 const extra=h.files(path.join(root,folder)).filter(f=>f.endsWith('.txt')&&path.basename(f)!=='base_backgrounds.txt');
 if(extra.length)errors.push('Review additional menu background registrations: '+extra.join(', '));
 if(database.at(-1)?.key!==fallback||database.some(n=>!Array.isArray(n.value)||n.value.length)){
  errors.push('The unselected menu must default to '+fallback+' without a DLC or locale condition');
 }
 const sprites=[...h.parse(read(game,'interface/small_background.gfx')),
  ...h.parse(read(root,'interface/touhou_backgrounds.gfx'))].flatMap(n=>n.value);
 if(h.parse(read(root,'descriptor.mod')).some(n=>n.key==='replace_path'&&/loadingscreens|frontend/.test(n.value))){
  errors.push('Backgrounds must not hide the vanilla or DLC directories');
 }
 const names=database.map(n=>n.key);
 const files=new Set(fs.readdirSync(path.join(root,dir)).filter(f=>f.endsWith('.dds')));
 if(names.length!==24||new Set(names).size!==names.length)errors.push('Expected 24 distinct Touhou menu backgrounds');
 for(const name of names){
  if(!/^load_(?:[1-9]|touhou_\w+)$/.test(name)){
   errors.push('Invalid menu background '+name);
   continue;
  }
  const matching=sprites.filter(n=>h.scalar(n,'name')==='"GFX_'+name+'_small"');
  if(matching.length!==1||h.scalar(matching[0],'texturefile')!=='"'+dir+name+'_small.dds"'){
   errors.push('Missing or conflicting background preview '+name);
  }
  for(const small of [false,true]){
   const file=name+(small?'_small':'')+'.dds';
   if(!files.delete(file)){errors.push('Missing texture '+file);continue;}
   const data=fs.readFileSync(path.join(root,dir,file));
   if(data.length<128||data.toString('ascii',0,4)!=='DDS '||data.readUInt32LE(4)!==124){
    errors.push('Invalid DDS header '+file);continue;
   }
   const w=data.readUInt32LE(16),height=data.readUInt32LE(12);
   const dxt1=data.toString('ascii',84,88)==='DXT1';
   const bytes=dxt1?Math.ceil(w/4)*Math.ceil(height/4)*8:w*height*4;
   if(!w||w*3!==height*4||(small&&w!==192)||(!small&&w<1920)||
      (!dxt1&&data.readUInt32LE(88)!==32)||data.length!==128+bytes){
    errors.push('Unsupported background dimensions or DDS payload '+file);
   }
  }
 }
 if(files.size)errors.push('Unregistered background textures '+[...files].join(', '));
 return {artworks:names.length,independent:names.filter(n=>n.startsWith('load_touhou_')).length,
  defaultBackground:names.at(-1),thumbnail:[192,144]};
}

const supply=auditSupply(),backgrounds=auditBackgrounds();
const result={supply,backgrounds,nativeCombatTacticsSourceOverrides:overrides.filter(o=>o.file==='common/combat_tactics.txt').length,nativeTechnologySourceOverrides:overrides.filter(o=>o.file.startsWith('common/technologies/')).length,remainingTextSourceOverrides:overrides.filter(o=>/\.(txt|gui|gfx|yml|lua|csv)$/.test(o.file)).length,generatedSourceOverrides:generatedSourceOverrides.map(o=>o.file),overrides,errors,limitation:'Static path and content checks. Gameplay and UI results are recorded separately.'};
fs.writeFileSync(path.join(root,'docs/原版文件覆盖审计.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));if(errors.length)process.exitCode=1;
