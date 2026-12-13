'use strict';
const assert=require('assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const t=require('./focus_tree.cjs'),h=require('./hoi4_script.cjs');
const base='F:/Hoi4/touhou/tmp/focus_tree_tests',root=path.join(base,'fixture'),external=path.join(base,'external');
fs.mkdirSync(base,{recursive:true});const marker=path.join(base,'owner.json');
if(!fs.existsSync(marker)&&fs.readdirSync(base).length)throw Error('Refusing unmanaged fixture directory');
if(fs.existsSync(marker)&&JSON.parse(fs.readFileSync(marker,'utf8')).owner!=='focus_tree.test.cjs')throw Error('Wrong fixture owner');
fs.writeFileSync(marker,JSON.stringify({owner:'focus_tree.test.cjs'}));fs.mkdirSync(root,{recursive:true});fs.mkdirSync(external,{recursive:true});
let count=0;function test(name,fn){fn();count++;console.log('PASS '+name);}const clone=x=>JSON.parse(JSON.stringify(x));
const node=(id,x,y,groups=[])=>({id,name:id,description:'Description',localization:'existing',kind:'shared_focus',file:'common/national_focus/test.txt',branch:'main',x,y,cost:5,icon:'GFX_test',requires:{allOf:groups.map(anyOf=>({anyOf}))},exclusive:[],script:'completion_reward = { add_political_power = 10 }\n'});
const r={schemaVersion:1,tree:{id:'test',file:'common/national_focus/test.txt',sharedRoots:['a'],script:'default = no\n'},branches:[{id:'main',name:'主线'}],sources:{},nodes:[node('a',0,0),node('b',-2,1,[['a']]),node('c',2,1,[['a']]),node('d',0,2,[['b','c']])]};
test('OR prerequisites permit either exclusive parent',()=>{const q=clone(r);q.nodes[1].exclusive=['c'];q.nodes[2].exclusive=['b'];assert.deepEqual(t.graphCheck(q).errors,[]);});
test('AND of exclusive parents is impossible',()=>{const q=clone(r);q.nodes[1].exclusive=['c'];q.nodes[2].exclusive=['b'];q.nodes[3].requires.allOf=[{anyOf:['b']},{anyOf:['c']}];assert(t.graphCheck(q).errors.some(x=>x.includes('impossible')));});
for(const [name,mutate] of [
  ['missing dependency',q=>q.nodes[1].requires.allOf[0].anyOf=['missing']],
  ['self dependency',q=>q.nodes[1].requires.allOf[0].anyOf=['b']],
  ['cycle',q=>q.nodes[0].requires.allOf=[{anyOf:['d']}]],
  ['overlap',q=>{q.nodes[1].x=0;q.nodes[1].y=0;}],
  ['missing branch',q=>q.nodes[1].branch='bad'],
  ['asymmetric exclusion',q=>q.nodes[1].exclusive=['c']],
  ['empty OR',q=>q.nodes[1].requires.allOf=[{anyOf:[]}]],
  ['unattached root',q=>q.tree.sharedRoots=[]],
  ['duplicate IDs',q=>q.nodes[1].id='a'],
  ['noninteger position',q=>q.nodes[1].x=0.5],
  ['invalid cost',q=>q.nodes[1].cost=0]
])test(name,()=>{const q=clone(r);mutate(q);assert(t.graphCheck(q).errors.length);});
test('layout deterministic and preserves logic',()=>{const a=clone(r),b=clone(r);a.nodes.forEach(n=>{n.x=0;n.y=0;});b.nodes.forEach(n=>{n.x=0;n.y=0;});assert.deepEqual(t.layout(a),t.layout(b));assert.deepEqual(t.graphCheck(a).errors,[]);assert.deepEqual(a.nodes.map(n=>n.requires),r.nodes.map(n=>n.requires));});
const fixture=path.join(root,r.tree.file);fs.mkdirSync(path.dirname(fixture),{recursive:true});
const source='focus_tree = { id = test default = no shared_focus = a }\n'+r.nodes.map(t.nodeText).join('\n')+'\n# Preserve unrelated definition and comment\nshared_focus = { id = unrelated x = 50 y = 0 cost = 5 icon = GFX_test completion_reward = { add_stability = 0.02 } }\n';fs.writeFileSync(fixture,source);
const imported=t.importTree('test',root);
test('import includes precisely reachable nodes',()=>{assert.equal(imported.nodes.length,4);assert(!imported.nodes.some(n=>n.id==='unrelated'));});
test('source hash prevents stale overwrite',()=>{fs.writeFileSync(fixture,source+'\n# other work');assert.throws(()=>t.compile(imported,root),/Source changed/);fs.writeFileSync(fixture,source);});
test('managed fields cannot leak through raw script',()=>{const q=clone(imported);q.nodes[0].script+='x = 9';assert(t.validate(q,root).errors.length);});
test('unclosed effect is rejected',()=>{const q=clone(imported);q.nodes[0].script='completion_reward = {';assert(t.validate(q,root).errors.length);});
test('path traversal is rejected',()=>{assert.throws(()=>t.safe(root,'../outside.txt'));});
const built=t.compile(imported,root);
test('new embedded tree generates UTF-8 BOM localization',()=>{const q=clone(r);q.tree={id:'fresh',file:'common/national_focus/fresh.txt',sharedRoots:[],script:'default = no\ncountry = { factor = 0 }\n'};q.nodes=[{...node('fresh_start',0,0),kind:'focus',file:q.tree.file,localization:'generate'}];const out=t.compile(q,root).outputs;assert(out.get('localisation/simp_chinese/fresh_authored_l_simp_chinese.yml').startsWith('\uFEFFl_simp_chinese:'));const tree=h.parse(out.get(q.tree.file)).find(n=>n.key==='focus_tree');assert.equal(h.children(tree,'focus').length,1);});
test('relative positions resolve to absolute positions',()=>{const modified=source.replace('id = b\n','id = b\n relative_position_id = a\n').replace('id = a\n','id = a\n');fs.writeFileSync(fixture,modified);const q=t.importTree('test',root);assert.equal(q.nodes.find(n=>n.id==='b').x,-2);assert(!q.nodes.find(n=>n.id==='b').script.includes('relative_position_id'));fs.writeFileSync(fixture,source);});
test('edits between compilation and apply are protected',()=>{fs.writeFileSync(fixture,source+'\n# concurrent edit');assert.throws(()=>t.apply(imported,path.join(root,'unused.json'),built.outputs,root,external),/Source changed between/);assert(fs.readFileSync(fixture,'utf8').endsWith('# concurrent edit'));fs.writeFileSync(fixture,source);});
test('unrelated definitions/comments remain byte-identical',()=>assert(built.outputs.get(r.tree.file).includes(source.slice(source.indexOf('# Preserve')))));
test('compile is deterministic',()=>assert.deepEqual([...built.outputs],[...t.compile(imported,root).outputs]));
test('removing live nodes requires reference migration',()=>{const q=clone(imported);q.nodes=q.nodes.filter(n=>n.id!=='d');assert.throws(()=>t.compile(q,root),/Removing existing/);});
test('explicit retirement removes only the declared definition',()=>{const q=clone(imported);q.nodes=q.nodes.filter(n=>n.id!=='d');q.migration={removeFocusIds:['d']};const out=t.compile(q,root).outputs.get(r.tree.file);assert(!h.parse(out).some(n=>h.scalar(n,'id')==='d'));assert(out.includes(source.slice(source.indexOf('# Preserve'))));});
test('retirement rejects dangling references and migrates companions atomically',()=>{
  const rel='common/decisions/retirement_test.txt',file=path.join(root,rel),content='test = { available = { has_completed_focus = d } }';fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,content);
  try {const q=clone(imported);q.nodes=q.nodes.filter(n=>n.id!=='d');q.migration={removeFocusIds:['d']};assert.throws(()=>t.compile(q,root),/Retired focus still referenced/);q.sources[rel]=t.sha(Buffer.from(content));q.migration.files=[{file:rel,content:'test = { available = { always = no } }'}];assert.equal(t.compile(q,root).outputs.get(rel),q.migration.files[0].content);fs.writeFileSync(file,content+'\n# another task');assert.throws(()=>t.compile(q,root),/Source changed|Migration source changed/);}finally{fs.unlinkSync(file);}
});
test('browser JavaScript parses including hostile text',()=>{const q=clone(imported);q.nodes[0].description='</script><script>throw 1</script>';const html=t.preview(q);assert.equal((html.match(/<script>/g)||[]).length,1);new vm.Script(html.match(/<script>([\s\S]*)<\/script>/)[1]);});
// Execute the generated browser script against a minimal DOM to exercise real form handlers.
test('editor renders, saves prerequisites, moves branches, undoes and exports',()=>{
  const elements=new Map();const element=id=>{if(!elements.has(id))elements.set(id,{id,value:'',innerHTML:'',textContent:'',style:{},setAttribute(){},setPointerCapture(){},click(){}});return elements.get(id);};
  const ctx={document:{getElementById:element,createElement:()=>element('download')},window:{},alert:m=>{throw Error(m);},Blob:class {},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},setTimeout:fn=>fn()};vm.createContext(ctx);vm.runInContext(t.preview(imported).match(/<script>([\s\S]*)<\/script>/)[1],ctx);
  assert(element('svg').innerHTML.includes('data-id="a"'));assert(element('status').textContent.includes('0 错误'));
  for(const [id,value] of Object.entries({nid:'a',name:'新名称',desc:'说明',branch:'a',x:'0',y:'0',cost:'5',icon:'GFX_test',pre:'',exclusive:'',loc:'existing',script:'completion_reward = { add_political_power = 10 }'}))element(id).value=value;
  element('commit').onclick();assert(element('svg').innerHTML.includes('新名称'));element('dx').value='3';element('dy').value='0';element('moveBranch').onclick();assert.equal(vm.runInContext('recipe.nodes[0].x',ctx),3);element('undo').onclick();assert.equal(vm.runInContext('recipe.nodes[0].x',ctx),0);element('save').onclick();assert.equal(element('download').download,'test.json');
});
test('apply verifies output and can regenerate idempotently',()=>{const file=path.join(root,'recipe.json');fs.writeFileSync(file,JSON.stringify(imported));t.apply(imported,file,built.outputs,root,external);assert.equal(fs.readFileSync(fixture,'utf8'),built.outputs.get(r.tree.file));const next=t.compile(imported,root);assert.deepEqual([...next.outputs],[...built.outputs]);});
test('first baseline preserves original bytes',()=>{const backup=path.join(external,'backups/focus_tree/test',r.tree.file);assert.equal(fs.readFileSync(backup,'utf8'),source);});
const real=JSON.parse(fs.readFileSync(path.join(__dirname,'../docs/focus_trees/new_gensokyo.json'),'utf8'));
test('real tree preserves every effect and prerequisite',()=>{
  assert(real.nodes.length>=53);const compiled=t.compile(real);for(const n of real.nodes){const nodes=h.parse(compiled.outputs.get(n.file));const out=nodes.find(x=>h.scalar(x,'id')===n.id);assert(out,'Missing '+n.id);const skip=new Set(['id','icon','cost','x','y','relative_position_id','prerequisite','mutually_exclusive']);assert.equal(h.render(out.value.filter(x=>!skip.has(x.key))),h.render(h.parse(n.script)));assert.deepEqual(h.children(out,'prerequisite').map(g=>h.children(g,'focus').map(p=>p.value)),n.requires.allOf.map(g=>g.anyOf));assert.equal(Number(h.scalar(out,'x')),n.x);assert.equal(Number(h.scalar(out,'y')),n.y);}
});
fs.writeFileSync(path.join(base,'validation.json'),JSON.stringify({passed:count,errors:[],engineTested:false},null,2));console.log('Passed '+count+' tests; game files untouched.');
