#!/usr/bin/env node
'use strict';
// Recipe-driven HOI4 focus authoring. No dependencies beyond Node.js.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const h = require('./hoi4_script.cjs');
const ROOT = path.resolve(__dirname, '..'), EXTERNAL = 'F:/Hoi4/touhou';
const managed = new Set(['id','icon','cost','x','y','relative_position_id','prerequisite','mutually_exclusive']);
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const read = f => fs.readFileSync(f,'utf8');
const json = f => JSON.parse(read(f));
const pretty = v => JSON.stringify(v,null,2)+'\n';
function safe(base, rel) {
  if (!rel || path.isAbsolute(rel) || rel.includes(':') || rel.split(/[\\/]/).includes('..')) throw Error('Unsafe relative path: '+rel);
  const target = path.resolve(base,rel), root = path.resolve(base);
  if (!target.startsWith(root+path.sep)) throw Error('Path outside root: '+rel);
  let parent = target;
  while (!fs.existsSync(parent)) parent = path.dirname(parent);
  if (!fs.realpathSync(parent).toLowerCase().startsWith(fs.realpathSync(root).toLowerCase()+path.sep) && fs.realpathSync(parent).toLowerCase()!==fs.realpathSync(root).toLowerCase()) throw Error('Symlink escapes root: '+rel);
  return target;
}
function put(f,s) { fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,s); }
function inventory(root=ROOT) {
  const defs=[], trees=[];
  for (const f of h.files(path.join(root,'common/national_focus')).filter(f=>f.endsWith('.txt'))) {
    const src=read(f), rel=path.relative(root,f).replaceAll('\\','/');
    for (const n of h.parse(src)) {
      if(n.key==='shared_focus'&&Array.isArray(n.value)) defs.push({n,rel,src,kind:'shared_focus'});
      if(n.key==='focus_tree') {trees.push({n,rel,src});for(const c of h.children(n,'focus'))defs.push({n:c,rel,src,kind:'focus',tree:h.scalar(n,'id')});}
    }
  }
  return {defs,trees};
}
function importTree(treeId,root=ROOT) {
  const inv=inventory(root), matches=inv.trees.filter(d=>h.scalar(d.n,'id')===treeId);
  if(matches.length!==1)throw Error('Expected one tree: '+treeId);
  const tree=matches[0], roots=h.children(tree.n,'shared_focus').map(n=>n.value);
  const selected=new Set(roots);
  inv.defs.filter(d=>d.tree===treeId).forEach(d=>selected.add(h.scalar(d.n,'id')));
  for(let changed=true;changed;){changed=false;for(const d of inv.defs.filter(d=>d.kind==='shared_focus'))if(!selected.has(h.scalar(d.n,'id'))&&h.children(d.n,'prerequisite').some(g=>g.value.some(p=>selected.has(p.value)))){selected.add(h.scalar(d.n,'id'));changed=true;}}
  const dict=new Map();
  for(const id of selected){const found=inv.defs.filter(d=>h.scalar(d.n,'id')===id);if(found.length!==1)throw Error('Missing/duplicate focus '+id);dict.set(id,found[0]);}
  const loc=new Map();for(const f of h.files(path.join(root,'localisation/simp_chinese')).filter(f=>f.endsWith('.yml')))for(const m of read(f).matchAll(/^\s*([^\s:#]+):\d*\s*"(.*)"\s*$/gm))loc.set(m[1],m[2]);
  const positions=new Map();function pos(id,stack=[]){if(positions.has(id))return positions.get(id);if(stack.includes(id))throw Error('Relative-position cycle: '+stack.concat(id));const d=dict.get(id);if(!d)throw Error('Position references focus outside tree: '+id);const n=d.n,ref=h.scalar(n,'relative_position_id'),p=ref?pos(ref,stack.concat(id)):{x:0,y:0};const v={x:p.x+Number(h.scalar(n,'x')||0),y:p.y+Number(h.scalar(n,'y')||0)};positions.set(id,v);return v;}
  const nodes=[...dict].map(([id,d])=>({id,name:loc.get(id)||id,description:loc.get(id+'_desc')||'',localization:'existing',kind:d.kind,file:d.rel,branch:'',...pos(id),icon:h.scalar(d.n,'icon'),cost:Number(h.scalar(d.n,'cost')||10),requires:{allOf:h.children(d.n,'prerequisite').map(g=>({anyOf:h.children(g,'focus').map(p=>p.value)}))},exclusive:[...new Set(h.children(d.n,'mutually_exclusive').flatMap(g=>h.children(g,'focus').map(p=>p.value)))],script:h.render(d.n.value.filter(n=>!managed.has(n.key)))}));
  const actualRoots=nodes.filter(n=>!n.requires.allOf.length).map(n=>n.id);
  for(const n of nodes){let todo=[n.id],seen=new Set();while(todo.length){const id=todo.shift();if(seen.has(id))continue;seen.add(id);if(actualRoots.includes(id)){n.branch=id;break;}todo.push(...nodes.find(x=>x.id===id).requires.allOf.flatMap(g=>g.anyOf));}if(!n.branch)throw Error('Unrooted focus '+n.id);}
  const files=[...new Set([tree.rel,...nodes.map(n=>n.file)])];
  return {schemaVersion:1,tree:{id:treeId,file:tree.rel,sharedRoots:roots,script:h.render(tree.n.value.filter(n=>!['id','shared_focus','focus'].includes(n.key)))},branches:actualRoots.map(id=>({id,name:loc.get(id)||id})),sources:Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(safe(root,f)))])),nodes};
}
// Pure graph validator is shared with the browser editor.
function graphCheck(r) {
  const errors=[],warnings=[],add=(s)=>errors.push(s),idPattern=/^[A-Za-z0-9_]+$/;
  if(r.schemaVersion!==1||!r.tree||!Array.isArray(r.nodes)||!Array.isArray(r.branches))return {errors:['Invalid recipe schema'],warnings:[]};
  if(!idPattern.test(r.tree.id))add('Invalid tree ID');
  const ids=new Set(), branches=new Set(), map=new Map(),cells=new Map();
  for(const b of r.branches){if(!b.id||branches.has(b.id))add('Invalid/duplicate branch '+b.id);branches.add(b.id);}
  for(const n of r.nodes){if(!idPattern.test(n.id)||ids.has(n.id))add('Invalid/duplicate node '+n.id);ids.add(n.id);map.set(n.id,n);if(!branches.has(n.branch))add(n.id+': missing branch');if(!Number.isInteger(n.x)||!Number.isInteger(n.y)||n.y<0)add(n.id+': coordinates must be integers, y >= 0');if(!Number.isFinite(n.cost)||n.cost<=0)add(n.id+': cost must be positive');if(typeof n.icon!=='string'||!n.icon.trim())add(n.id+': missing icon');if(!['focus','shared_focus'].includes(n.kind))add(n.id+': invalid definition kind');if(!n.requires||!Array.isArray(n.requires.allOf)||!Array.isArray(n.exclusive)){add(n.id+': invalid prerequisites/exclusivity');continue;}const cell=n.x+','+n.y;if(cells.has(cell))add(n.id+': overlaps '+cells.get(cell));cells.set(cell,n.id);if(!n.name)warnings.push(n.id+': missing display name');}
  for(const n of r.nodes){if(!n.requires||!Array.isArray(n.requires.allOf)||!Array.isArray(n.exclusive))continue;
    for(const g of n.requires.allOf){if(!Array.isArray(g.anyOf)||!g.anyOf.length){add(n.id+': empty OR group');continue;}if(new Set(g.anyOf).size!==g.anyOf.length)add(n.id+': duplicate prerequisite');for(const id of g.anyOf){if(!ids.has(id))add(n.id+': missing prerequisite '+id);else {if(id===n.id)add(n.id+': self prerequisite');if(map.get(id).y>=n.y)add(n.id+': prerequisite must be above child: '+id);}}}
    for(const id of n.exclusive){if(!ids.has(id)||id===n.id)add(n.id+': invalid exclusive '+id);else if(!map.get(id).exclusive?.includes(n.id))add(n.id+': exclusivity must be reciprocal with '+id);}
  }
  for(const id of r.tree.sharedRoots||[])if(!ids.has(id)||map.get(id).kind!=='shared_focus')add('Missing shared root '+id);
  for(const n of r.nodes)if(n.kind==='shared_focus'&&!n.requires?.allOf?.length&&!(r.tree.sharedRoots||[]).includes(n.id))add('Shared root not attached to tree: '+n.id);
  if(errors.length)return {errors,warnings};
  const visiting=new Set(),done=new Set();function visit(id){if(visiting.has(id)){add('Prerequisite cycle at '+id);return;}if(done.has(id))return;visiting.add(id);for(const g of map.get(id).requires.allOf)for(const p of g.anyOf)visit(p);visiting.delete(id);done.add(id);}for(const id of ids)visit(id);
  if(errors.length)return {errors,warnings};
  // Enumerate alternative prerequisite plans; never silently claim success on a search limit.
  const memo=new Map();let plans=0;const LIMIT=30000;
  const compatible=s=>[...s].every(id=>map.get(id).exclusive.every(other=>!s.has(other)));
  function solve(id){if(memo.has(id))return memo.get(id);let out=[new Set([id])];for(const group of map.get(id).requires.allOf){const alternatives=group.anyOf.flatMap(solve),next=[],seen=new Set();for(const a of out)for(const b of alternatives){if(++plans>LIMIT)throw Error('Prerequisite plan limit exceeded; simplify OR combinations or inspect separately');const merged=new Set([...a,...b]);if(compatible(merged)){const key=[...merged].sort().join('|');if(!seen.has(key)){seen.add(key);next.push(merged);}}}out=next;}memo.set(id,out);return out;}
  try{for(const id of ids)if(!solve(id).length)add(id+': impossible prerequisite / exclusive combination');}catch(e){add(e.message);}
  const reached=new Set(r.tree.sharedRoots||[]);r.nodes.filter(n=>n.kind==='focus').forEach(n=>reached.add(n.id));for(let changed=true;changed;){changed=false;for(const n of r.nodes)if(!reached.has(n.id)&&n.requires.allOf.some(g=>g.anyOf.some(id=>reached.has(id)))){reached.add(n.id);changed=true;}}
  for(const id of ids)if(!reached.has(id))add('Not attached to tree: '+id);
  for(const b of r.branches)if(!r.nodes.some(n=>n.branch===b.id))warnings.push('Empty branch '+b.id);
  // Geometric diagnostics for direct preview edges.
  for(const n of r.nodes)for(const g of n.requires.allOf)for(const id of g.anyOf){const p=map.get(id);for(const o of r.nodes)if(o.id!==id&&o.id!==n.id&&o.y>p.y&&o.y<n.y){const x=p.x+(n.x-p.x)*(o.y-p.y)/(n.y-p.y);if(Math.abs(o.x-x)<0.65)warnings.push('Edge '+id+' -> '+n.id+' passes through '+o.id);}}
  const edges=r.nodes.flatMap(n=>n.requires.allOf.flatMap(g=>g.anyOf.map(id=>[map.get(id),n])));
  const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){const [a,b]=edges[i],[c,d]=edges[j];if(new Set([a.id,b.id,c.id,d.id]).size===4&&cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)warnings.push('Crossing edges: '+a.id+' -> '+b.id+' / '+c.id+' -> '+d.id);}
  return {errors:[...new Set(errors)],warnings:[...new Set(warnings)]};
}
function validate(r,root=ROOT) {
  const result=graphCheck(r);if(result.errors.length)return result;
  for(const n of r.nodes){try{safe(root,n.file);if(!/^common\/national_focus\/.+\.txt$/.test(n.file))throw Error('Invalid focus output path');for(const c of h.parse(n.script||''))if(managed.has(c.key))throw Error('Managed field in script: '+c.key);if(!['existing','generate'].includes(n.localization))throw Error('Invalid localization mode');if(n.localization==='generate'&&(!n.name||!n.description))throw Error('New localization needs name and description');}catch(e){result.errors.push(n.id+': '+e.message);}}
  for(const n of r.nodes)if(!/^[A-Za-z0-9_]+$/.test(n.icon))result.errors.push(n.id+': icon must be a sprite identifier');
  try{safe(root,r.tree.file);if(!/^common\/national_focus\/.+\.txt$/.test(r.tree.file))throw Error('Invalid tree output path');for(const n of h.parse(r.tree.script||''))if(['id','focus','shared_focus'].includes(n.key))throw Error('Managed tree field in script');}catch(e){result.errors.push(e.message);}
  const inv=inventory(root);
  for(const n of r.nodes){const hits=inv.defs.filter(d=>h.scalar(d.n,'id')===n.id);if(hits.some(d=>d.rel!==n.file||d.kind!==n.kind||(n.kind==='focus'&&d.tree!==r.tree.id))||hits.length>1)result.errors.push('Definition collision: '+n.id);}
  const trees=inv.trees.filter(d=>h.scalar(d.n,'id')===r.tree.id);if(trees.length>1||trees.some(t=>t.rel!==r.tree.file))result.errors.push('Tree definition collision');
  const localizationFile=`localisation/simp_chinese/${r.tree.id}_authored_l_simp_chinese.yml`;
  const newKeys=new Set(r.nodes.filter(n=>n.localization==='generate').flatMap(n=>[n.id,n.id+'_desc']));
  for(const f of h.files(path.join(root,'localisation/simp_chinese')).filter(f=>f.endsWith('.yml')&&path.relative(root,f).replaceAll('\\','/')!==localizationFile))for(const m of read(f).matchAll(/^\s*([^\s:#]+):/gm))if(newKeys.has(m[1]))result.errors.push('Localization already defined elsewhere: '+m[1]);
  const changedShared=new Set(r.nodes.filter(n=>n.kind==='shared_focus').map(n=>n.id));
  for(const t of inv.trees.filter(t=>h.scalar(t.n,'id')!==r.tree.id)){const roots=h.children(t.n,'shared_focus').map(n=>n.value);if(roots.some(id=>changedShared.has(id)))result.warnings.push('Shared definitions also used by tree: '+h.scalar(t.n,'id'));}
  return result;
}
function nodeText(n) {
  return `${n.kind} = {\n\tid = ${n.id}\n\ticon = ${n.icon}\n\tcost = ${n.cost}\n\tx = ${n.x}\n\ty = ${n.y}\n`+n.requires.allOf.map(g=>'\tprerequisite = { '+g.anyOf.map(id=>'focus = '+id).join(' ')+' }\n').join('')+(n.exclusive.length?'\tmutually_exclusive = { '+n.exclusive.map(id=>'focus = '+id).join(' ')+' }\n':'')+(n.script||'').split('\n').filter(Boolean).map(l=>'\t'+l+'\n').join('')+'}\n';
}
function compile(r,root=ROOT) {
  const report=validate(r,root);if(report.errors.length)throw Error(report.errors.join('\n'));
  const inv=inventory(root), outputs=new Map(), edits=new Map();
  const add=(file,start,end,text)=>{if(!edits.has(file))edits.set(file,[]);edits.get(file).push({start,end,text});};
  const tree=inv.trees.find(d=>h.scalar(d.n,'id')===r.tree.id);
  const removed=new Set(r.migration?.removeFocusIds||[]);
  for(const id of removed){if(!/^[A-Za-z0-9_]+$/.test(id)||r.nodes.some(n=>n.id===id))throw Error('Invalid retirement ID '+id);}
  if(tree){const old=importTree(r.tree.id,root);for(const n of old.nodes)if(!r.nodes.some(x=>x.id===n.id)&&!removed.has(n.id))throw Error('Removing existing focus requires a reference migration; refused: '+n.id);}
  const treeText=`focus_tree = {\n\tid = ${r.tree.id}\n${r.tree.script||''}${(r.tree.sharedRoots||[]).map(id=>'\tshared_focus = '+id+'\n').join('')}${r.nodes.filter(n=>n.kind==='focus').map(nodeText).join('')}\n}`;
  if(tree){const oldIds=h.children(tree.n,'focus').map(n=>h.scalar(n,'id'));if(oldIds.some(id=>!r.nodes.some(n=>n.id===id)&&!removed.has(id)))throw Error('Deleting existing embedded focuses requires an explicit migration; refused');}
  add(r.tree.file,tree?.n.start??-1,tree?.n.end??-1,treeText);
  for(const n of r.nodes.filter(n=>n.kind==='shared_focus')){const old=inv.defs.find(d=>h.scalar(d.n,'id')===n.id);add(n.file,old?.n.start??-1,old?.n.end??-1,nodeText(n).trimEnd());}
  for(const id of removed)for(const old of inv.defs.filter(d=>h.scalar(d.n,'id')===id)){if(old.kind==='shared_focus'){let start=old.n.start,end=old.n.end;const lineStart=old.src.lastIndexOf('\n',start-1)+1;if(/^[\t ]*$/.test(old.src.slice(lineStart,start)))start=lineStart;const tail=old.src.slice(end).match(/^[\t ]*(?:\r?\n|$)/);if(tail)end+=tail[0].length;add(old.rel,start,end,'');}else if(old.tree!==r.tree.id)throw Error('Retired focus belongs to another tree: '+id);}
  for(const [file,list] of edits){const f=safe(root,file),exists=fs.existsSync(f),buf=exists?fs.readFileSync(f):null;const expected=r.sources?.[file];if(exists&&(!expected||sha(buf)!==expected))throw Error('Source changed / unmanaged file: '+file+'; import or explicitly reconcile recipe first');if(!exists&&expected)throw Error('Source disappeared: '+file);let src=buf?buf.toString('utf8'):'';for(const e of list.filter(e=>e.start>=0).sort((a,b)=>b.start-a.start))src=src.slice(0,e.start)+e.text+src.slice(e.end);for(const e of list.filter(e=>e.start<0))src+='\n'+e.text+'\n';h.parse(src);outputs.set(file,src);}
  const generated=r.nodes.filter(n=>n.localization==='generate');if(generated.length){const file=`localisation/simp_chinese/${r.tree.id}_authored_l_simp_chinese.yml`,f=safe(root,file);if(fs.existsSync(f)&&sha(fs.readFileSync(f))!==r.sources?.[file])throw Error('Localization source changed: '+file);const esc=s=>s.replaceAll('\\','\\\\').replaceAll('"','\\"').replaceAll('\n','\\n');outputs.set(file,'\uFEFFl_simp_chinese:\n'+generated.map(n=>` ${n.id}:0 "${esc(n.name)}"\n ${n.id}_desc:0 "${esc(n.description)}"`).join('\n')+'\n');}
  // Explicit companion changes participate in the same hash checks / backup transaction.
  for(const asset of r.migration?.files||[]){if(!/^(common|events|localisation)\/.+\.(txt|yml)$/.test(asset.file))throw Error('Invalid migration output path');if(outputs.has(asset.file))throw Error('Migration overlaps generated output: '+asset.file);const f=safe(root,asset.file);if(fs.existsSync(f)&&sha(fs.readFileSync(f))!==r.sources?.[asset.file])throw Error('Migration source changed: '+asset.file);if(asset.file.endsWith('.txt'))h.parse(asset.content);outputs.set(asset.file,asset.content);}
  if(removed.size){const files=new Set([...outputs.keys(),...['common','events','history'].flatMap(dir=>h.files(path.join(root,dir)).filter(f=>f.endsWith('.txt')).map(f=>path.relative(root,f).replaceAll('\\','/')))]);for(const file of files){if(!file.endsWith('.txt'))continue;const src=outputs.get(file)??read(safe(root,file));const tokens=[...src.matchAll(/"(?:\\.|[^"\\])*"|#[^\r\n]*|[^\s{}=<>!#"]+/g)].filter(m=>!m[0].startsWith('#')).map(m=>m[0].replace(/^"|"$/g,''));for(const id of removed)if(tokens.includes(id))throw Error('Retired focus still referenced in '+file+': '+id);}}
  return {outputs,report};
}
function layout(r) {
  const map=new Map(r.nodes.map(n=>[n.id,n])),memo=new Map();function depth(id,seen=[]){if(seen.includes(id))throw Error('Cycle');if(memo.has(id))return memo.get(id);const n=map.get(id);if(!n)throw Error('Missing '+id);const parents=n.requires.allOf.flatMap(g=>g.anyOf);const d=parents.length?1+Math.max(...parents.map(p=>depth(p,seen.concat(id)))):0;memo.set(id,d);return d;}r.nodes.forEach(n=>n.y=depth(n.id));
  let offset=0;for(const b of r.branches){const ns=r.nodes.filter(n=>n.branch===b.id),rows=new Map();for(const n of ns){if(!rows.has(n.y))rows.set(n.y,[]);rows.get(n.y).push(n);}const width=Math.max(1,...[...rows.values()].map(a=>a.length))*3;for(const row of rows.values())row.sort((a,b)=>a.x-b.x||a.id.localeCompare(b.id)).forEach((n,i)=>n.x=offset+i*3);offset+=width+3;}return r;
}
function apply(r,recipeFile,outputs,root=ROOT,external=EXTERNAL) {
  const backupBase=`backups/focus_tree/${r.tree.id}`,manifestFile=safe(external,backupBase+'/manifest.json');
  const manifest=fs.existsSync(manifestFile)?json(manifestFile):{tree:r.tree.id,files:{},meaning:'First application restore baseline; immutable original bytes'};
  const changes=[...outputs].map(([file,text])=>({file,target:safe(root,file),data:Buffer.from(text),old:fs.existsSync(safe(root,file))?fs.readFileSync(safe(root,file)):null}));
  for(const c of changes)if((c.old?sha(c.old):undefined)!==r.sources?.[c.file])throw Error('Source changed between build and apply: '+c.file);
  // Check ALL backup conflicts before touching any game file.
  for(const c of changes){const backup=safe(external,backupBase+'/'+c.file),entry=manifest.files[c.file];if(entry){if(entry.exists&&(!fs.existsSync(backup)||sha(fs.readFileSync(backup))!==entry.sha256))throw Error('Backup integrity failure: '+c.file);}else if(fs.existsSync(backup))throw Error('Unmanaged backup conflict: '+backup);}
  for(const c of changes)if(!manifest.files[c.file]){if(c.old)put(safe(external,backupBase+'/'+c.file),c.old);manifest.files[c.file]={exists:!!c.old,bytes:c.old?.length||0,sha256:c.old?sha(c.old):null};}put(manifestFile,pretty(manifest));
  const oldRecipe=fs.readFileSync(recipeFile),written=[];try{for(const c of changes){const now=fs.existsSync(c.target)?fs.readFileSync(c.target):null;if((now?sha(now):null)!==(c.old?sha(c.old):null))throw Error('Concurrent edit before write: '+c.file);written.push(c);put(c.target,c.data);if(sha(fs.readFileSync(c.target))!==sha(c.data))throw Error('Write verification failed '+c.file);}r.sources={...r.sources,...Object.fromEntries(changes.map(c=>[c.file,sha(c.data)]))};put(recipeFile,pretty(r));}catch(e){for(const c of written){if(c.old)put(c.target,c.old);else if(fs.existsSync(c.target))fs.unlinkSync(c.target);}put(recipeFile,oldRecipe);throw e;}
}
function preview(r) { return require('./focus_tree_editor.cjs').html(r,graphCheck.toString()); }
function main(args) {
  const [cmd,input,output]=args;
  if(cmd==='import'){if(!input||!output)throw Error('import TREE_ID RECIPE.json');const f=safe(ROOT,output);if(fs.existsSync(f))throw Error('Recipe already exists; choose another stable name or reconcile it');put(f,pretty(importTree(input)));console.log('Imported '+output);return;}
  if(cmd==='init'){if(!input||!output||!/^[A-Za-z0-9_]+$/.test(input))throw Error('init TREE_ID RECIPE.json');const f=safe(ROOT,output);if(fs.existsSync(f))throw Error('Recipe exists');const id=input+'_start',file='common/national_focus/'+input+'.txt';put(f,pretty({schemaVersion:1,tree:{id:input,file,sharedRoots:[],script:'default = no\ncountry = { factor = 0 }\n'},branches:[{id:'main',name:'主线'}],sources:{},nodes:[{id,name:'起点',description:'填写国策说明',localization:'generate',kind:'focus',file,branch:'main',x:0,y:0,icon:'GFX_goal_generic_political_pressure',cost:5,requires:{allOf:[]},exclusive:[],script:'completion_reward = { add_political_power = 50 }\n'}]}));console.log('Created '+output+'; configure country selection or scripted loading before use');return;}
  if(!['validate','layout','preview','build','apply'].includes(cmd)||!input)throw Error('Usage: node tools/focus_tree.cjs import|init TREE_ID RECIPE.json | validate|layout|preview|build|apply RECIPE.json');
  const recipeFile=safe(ROOT,input),r=json(recipeFile),base=`docs/focus_trees/${r.tree.id}`;
  if(!/^[A-Za-z0-9_]+$/.test(r.tree?.id||''))throw Error('Invalid tree ID');
  if(cmd==='layout'){layout(r);const result=validate(r);if(result.errors.length)throw Error(result.errors.join('\n'));put(recipeFile,pretty(r));console.log('Updated recipe layout; game files unchanged');return;}
  if(cmd==='validate'||cmd==='preview'){const result=validate(r);put(safe(EXTERNAL,base+'/validation.json'),pretty({...result,nodes:r.nodes.length,branches:r.branches.length,engineTested:false}));if(cmd==='preview')put(safe(EXTERNAL,base+'/editor.html'),preview(r));console.log(pretty(result));if(result.errors.length)process.exitCode=1;return;}
  const {outputs,report}=compile(r);for(const [file,text] of outputs)put(safe(EXTERNAL,base+'/generated/'+file),text);put(safe(EXTERNAL,base+'/build.json'),pretty({files:[...outputs].map(([file,text])=>({file,bytes:Buffer.byteLength(text),sha256:sha(text)})),...report,engineTested:false}));if(cmd==='apply'){apply(r,recipeFile,outputs);console.log('Applied with verified restore baseline');}else console.log('Generated review files; game files unchanged');
}
module.exports={graphCheck,validate,importTree,compile,layout,preview,apply,sha,safe,nodeText};
if(require.main===module)try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
