
// Disposable desktop smoke test. Never opens an existing Vault.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {NATIVE_DEMO_FILES} from './native-fixture.mjs';
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const fromBuild=process.argv.includes('--from-build');
const root=await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()),'lore-margin-obsidian-'));
const vault=path.join(root,'Demo');
const profile=path.join(root,'Profile');
const executable=process.env.OBSIDIAN_EXECUTABLE || '/Applications/Obsidian.app/Contents/MacOS/Obsidian';
const passed=[],failed=[],errors=[],extra={};
let browser,page,host,exit,log;

const threadPath='Foreshadowing/Second bell.md';
const threadBody='## 已提及內容\n\n- [[Chapter/001_碼頭來信|Letter]] Heard a bell.\n- [[Missing Chapter]] Second sound.\n\n## 預計發展\n\n- [x] First clue\n- [ ] Reveal the source\n\n```md\n- [ ] Example only\n```\n';
const fixtures={
 [threadPath]:threadBody,
 'Foreshadowing/Empty plan.md':'## Mentions\n\n## Planned developments\n',
 'Foreshadowing/Custom task.md':'## Mentions\n\n## Planned developments\n- [-] Custom\n',
 'Character/Fixture Captain.md':'---\nnd-type: character\nnd-image: "[[Attachments/fixture-portrait.png]]"\nnd-families: ["[[Fixture House]]"]\nnd-units: ["[[Fixture Watch]]"]\n---\n\n## Captain profile\n',
 'Character/Missing Portrait.md':'---\nnd-type: character\nnd-image: "[[Attachments/does-not-exist.png]]"\n---\n\n## Missing image biography\n',
 'Character/No Portrait.md':'---\nnd-type: character\n---\n\n## No image biography\n',
 'Faction/Family/Fixture House.md':'---\nnd-type: world-setting\nnd-setting-kind: family\n---\n\n## Fixture family\n',
 'Faction/Unit/Fixture Watch.md':'---\nnd-type: world-setting\nnd-setting-kind: unit\nnd-info: Fixture overview\nnd-leaders: ["[[Fixture Captain]]"]\nnd-countries: ["[[Fixture Polity]]"]\n---\n\n## Fixture duties\n\nA paragraph below a heading.\n\n- Distinct list item\n',
 'Faction/Country/Fixture Polity.md':'---\nnd-type: world-setting\nnd-setting-kind: polity\n---\n\n## Fixture polity\n',
 'Faction/Country/Legacy Polity.md':'---\nnd-type: world-setting\nnd-setting-kind: country\n---\n\n## Legacy kind\n',
 'StoryLine/Reorder Fixture Alpha.md':'---\nnd-type: event\nnd-composition-order: 1000\nnd-year: 44\n---\n\nFixture alpha body.\n',
 'StoryLine/Reorder Fixture Beta.md':'---\nnd-type: event\nnd-composition-order: 1010\nnd-label: "Fixture subplot"\n---\n\nFixture beta body.\n'
};
async function prepare(){
 await fs.access(executable);
 if(!fromBuild)await fs.cp(path.join(project,'dist/lore-margin-demo-vault'),vault,{recursive:true});
 const config=path.join(vault,'.obsidian'),installed=path.join(config,'plugins/lore-margin');
 await fs.mkdir(installed,{recursive:true});
 const assets=fromBuild?project:path.join(project,'dist/lore-margin');
 for(const f of ['main.js','styles.css','manifest.json'])await fs.copyFile(path.join(assets,f),path.join(installed,f));
 await fs.writeFile(path.join(config,'community-plugins.json'),'["lore-margin"]');
 const demo=fromBuild?NATIVE_DEMO_FILES:{};
 for(const [name,source] of Object.entries({...demo,...fixtures})){
  const target=path.join(vault,name);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,source);
 }
 await fs.mkdir(path.join(vault,'Attachments'),{recursive:true});
 await fs.writeFile(path.join(vault,'Attachments/fixture-portrait.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXf8AAAAASUVORK5CYII=','base64'));
 await fs.mkdir(profile);
 await fs.writeFile(path.join(profile,'obsidian.json'),JSON.stringify({vaults:{'6e6f76656c646573':{path:vault,ts:Date.now(),open:true}}}));
 log=await fs.open(path.join(root,'host.log'),'w');
 host=spawn(executable,['--user-data-dir='+profile,'--remote-debugging-port=0'],{stdio:['ignore',log.fd,log.fd]});
 exit=new Promise(resolve=>{host.once('exit',resolve);host.once('error',resolve);});
 await new Promise((resolve,reject)=>{host.once('spawn',resolve);host.once('error',reject);});
 for(let i=0;i<60;i++){
  if(host.exitCode!==null)break;
  try{
   const [port,endpoint]= (await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).trim().split('\n');
   if(!/^\d+$/.test(port)||!endpoint?.startsWith('/devtools/browser/'))throw new Error('Debug endpoint not ready');
   return await chromium.connectOverCDP('ws://127.0.0.1:'+port+endpoint,{timeout:1200});
  }catch{await pause(300);}
 }
 throw new Error('Obsidian did not expose an isolated debugging endpoint. See host.log.');
}

const name='novel-desk-native-context';
const run=async(label,fn)=>{try{await fn();passed.push(label);console.log('PASS '+label)}catch(err){failed.push({label,error:String(err)});console.log('FAIL '+label+' '+String(err));await page.screenshot({path:path.join(root,'fail-'+failed.length+'.png')}).catch(()=>{});await page.keyboard.press('Escape').catch(()=>{});}};
const right=()=>page.locator('[data-type="'+name+'"] .nd-native');
const evaluate=(fn,arg)=>page.evaluate(fn,arg);
const mode=async(tool)=>{await evaluate(t=>app.plugins.plugins['lore-margin'].openContext(t),tool);await right().locator('[data-tool="'+tool+'"][aria-pressed=true]').waitFor()};
// CDP can leave Obsidian's modal host associated with a detached window.
const focusHost=async()=>{await page.bringToFront();await evaluate(()=>{window.focus();window.dispatchEvent(new Event('focus'));});};
const choose=async title=>{
 const input=page.getByRole('textbox',{name:'Sidebar reference',exact:true});
 await focusHost();
 await right().locator('.nd-native-picker').click();
 await input.fill(title);await input.press('Enter');await input.waitFor({state:'detached'});
};
const initial=new Map();
try{
 browser=await prepare();
 for(let i=0;i<50&&!page;i++){
  page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().startsWith('app://obsidian.md/'));
  if(!page)await pause(200);
 }
 assert(page,'No Obsidian window');
 await page.waitForFunction(expected=>globalThis.app?.vault?.adapter?.basePath===expected,vault,{timeout:15000});
 const ready=page.waitForFunction(()=>globalThis.app?.plugins?.plugins?.['lore-margin']?.native&&globalThis.app?.workspace?.layoutReady,undefined,{timeout:20000});
 const trust=page.getByRole('button',{name:'Trust author and enable plugins',exact:true});
 // Proceed only in the fresh fixture above, whose only installed community plugin is our build.
 const choice=await Promise.race([ready.then(()=>false),trust.waitFor({state:'visible',timeout:20000}).then(()=>true)]);
 if(choice){assert.equal(await page.evaluate(()=>app.vault.adapter.basePath),vault);await trust.click();}
 await ready;
 page.setDefaultTimeout(3700);page.on('pageerror',err=>errors.push(String(err)));
 const srcs=(await fs.readdir(path.join(vault,'Chapter'))).filter(p=>p.endsWith('.md'));
 for(const f of srcs)initial.set(f,await fs.readFile(path.join(vault,'Chapter',f),'utf8'));
 const chapter='Chapter/'+srcs[0];
 extra.host=await evaluate(()=>globalThis.app?.getVersion?.()??navigator.userAgent);
 await evaluate(async p=>{const x=app.plugins.plugins['lore-margin'];await x.native.setLanguage('en');await x.native.open(p);await x.openContext('world')},chapter);
 const unit='Faction/Unit/Fixture Watch.md';
 const editorID=await evaluate(p=>app.workspace.getLeavesOfType('markdown').find(l=>l.view.file?.path===p)?.id,chapter);
 await run('LoreMargin installs with its new ID and opens the right dock without replacing the manuscript',async()=>{
  const brand=await evaluate(()=>{const plugin=app.plugins.plugins['lore-margin'];return [plugin.manifest.id,plugin.manifest.name,document.querySelector('.nd-ribbon-entry')?.getAttribute('aria-label')];});
  assert.deepEqual(brand,['lore-margin','LoreMargin','Open LoreMargin']);
  await page.waitForFunction(()=>{const index=app.plugins.plugins['lore-margin'].native.index;return index.ready&&index.data.notes.some(n=>n.title==='Fixture Watch');});
  assert(await evaluate(()=>app.plugins.plugins['lore-margin'].native.singleVault));assert.equal(await evaluate(()=>app.workspace.getLeavesOfType('novel-desk-native-chapters').length),0);
  assert(await evaluate(p=>app.workspace.getLeavesOfType('markdown').some(l=>l.view.file?.path===p),chapter));
 });
 await run('Worldbuilding dropdown merges polity and legacy country without Other',async()=>{
  await mode('world');
  const c=right().getByRole('combobox',{name:'Worldbuilding category',exact:true});
  await c.selectOption('polity');
  assert.equal(await c.locator('option[value=country]').count(),0);
  await choose('Legacy Polity');
  await right().locator('.nd-native-preview').getByText('Legacy kind',{exact:true}).waitFor();
 });
 await run('Unit direct Properties, no reverse members, native heading keyboard folding',async()=>{
  await mode('world');await right().getByRole('combobox',{name:'Worldbuilding category',exact:true}).selectOption('unit');
  await choose('Fixture Watch');
  const view=right().locator('.nd-native-preview');await view.getByRole('heading',{name:'Fixture duties'}).waitFor();
  const facts=right().locator('.nd-native-unit-facts');assert.match(await facts.innerText(),/Fixture overview/);assert.equal(await facts.getByRole('button',{name:'Fixture Captain'}).count(),1);
  assert.equal(await right().locator('.nd-native-relations').count(),0);
  const fold=view.getByRole('button',{name:/Collapse/});await fold.focus();await fold.press('Enter');assert.equal(await view.getByText('Distinct list item',{exact:true}).isVisible(),false);
  await view.getByRole('button',{name:/Expand/}).click();assert(await view.getByText('Distinct list item',{exact:true}).isVisible());
  await page.screenshot({path:path.join(root,'unit.png')});
 });
 await run('Character picker and layout modal resolve with real native host',async()=>{
  await mode('characters');await choose('Fixture Captain');
  await right().locator('.nd-native-preview').getByRole('heading',{name:'Captain profile'}).waitFor();
  assert.match(await right().innerText(),/Fixture House/);
  await right().locator('.nd-native-configure-properties').click();
  await page.locator('.nd-native-character-settings').waitFor();await page.keyboard.press('Escape');
 });
 await run('Portrait loads through the Vault; missing and empty images keep the character readable',async()=>{
  await mode('characters');await choose('Fixture Captain');
  const portrait=right().getByRole('img',{name:'Portrait of Fixture Captain',exact:true});
  await portrait.waitFor();await page.waitForFunction(()=>document.querySelector('.nd-native-portrait')?.naturalWidth>0);
  assert.equal(await right().locator('.nd-native-portrait').count(),1);
  await choose('Missing Portrait');await right().locator('.nd-native-portrait-warning').waitFor();
  assert.equal(await portrait.count(),0);await right().getByRole('heading',{name:'Missing image biography'}).waitFor();
  await choose('No Portrait');await right().getByRole('heading',{name:'No image biography'}).waitFor();
  assert.equal(await right().locator('.nd-native-portrait,.nd-native-portrait-warning').count(),0);
 });
 await run('Displayed portrait updates after attachment changes without reselecting the note',async()=>{
  await mode('characters');await choose('Fixture Captain');
  const image=right().getByRole('img',{name:'Portrait of Fixture Captain',exact:true});
  const file='Attachments/fixture-portrait.png';
  const loaded=()=>page.waitForFunction(()=>document.querySelector('.nd-native-portrait')?.naturalWidth>0,undefined,{timeout:5500});
  await loaded();
  const src=await image.getAttribute('src');
  await evaluate(async path=>{const file=app.vault.getAbstractFileByPath(path);window.__portraitBytes=await app.vault.readBinary(file);await app.vault.modifyBinary(file,new Uint8Array([1,2,3]).buffer);},file);
  await right().locator('.nd-native-portrait-warning').waitFor();
  await evaluate(async path=>app.vault.modifyBinary(app.vault.getAbstractFileByPath(path),window.__portraitBytes),file);
  await loaded();assert.notEqual(await image.getAttribute('src'),src);
  const moved='Attachments/renamed-portrait.png';
  await evaluate(async({file,moved})=>app.vault.rename(app.vault.getAbstractFileByPath(file),moved),{file,moved});
  await right().locator('.nd-native-portrait-warning').waitFor();
  await evaluate(async moved=>app.fileManager.processFrontMatter(app.vault.getAbstractFileByPath('Character/Fixture Captain.md'),data=>{data['nd-image']='[['+moved+']]';}),moved);
  await loaded();assert.match(await image.getAttribute('src'),/renamed-portrait\.png/);
  await evaluate(async path=>app.vault.delete(app.vault.getAbstractFileByPath(path)),moved);
  await right().locator('.nd-native-portrait-warning').waitFor();
  await evaluate(async path=>{await app.vault.createBinary(path,window.__portraitBytes);delete window.__portraitBytes;},moved);
  await loaded();
  assert.match(await right().locator('.nd-native-picker').getAttribute('aria-label'),/Fixture Captain/);
 });
 await run('Ribbon and sidebar share the brand icon; explicit move keeps one leaf, selection and saved side',async()=>{
  const mark=await evaluate(()=>{
   const leaf=app.workspace.getLeavesOfType('novel-desk-native-context')[0];
   const ribbon=document.querySelector('.nd-ribbon-entry g path');
   const tab=leaf.getRoot().containerEl.querySelector('.workspace-tab-header[aria-label="Story reference"] g path');
   return {view:leaf.view.getIcon(),ribbon:ribbon?.getAttribute('d'),tab:tab?.getAttribute('d')};
  });
  assert.equal(mark.view,'lore-margin-mark');assert(mark.ribbon);
  assert.equal(mark.tab,mark.ribbon);
  await mode('characters');await choose('Fixture Captain');
  const onSide=async side=>page.waitForFunction(side=>{
   const w=app.workspace,leaves=w.getLeavesOfType('novel-desk-native-context');
   const p=app.plugins.plugins['lore-margin'].native.prefs;
   return leaves.length===1&&leaves[0].getRoot()===(side==='left'?w.leftSplit:w.rightSplit)&&p.sidebarSide===side;
  },side);
  await right().getByRole('button',{name:'Move to left sidebar',exact:true}).click();
  await onSide('left');
  assert.match(await right().locator('.nd-native-picker').getAttribute('aria-label'),/Fixture Captain/);
  assert(await evaluate(({editorID,chapter})=>app.workspace.getLeavesOfType('markdown').some(l=>l.id===editorID&&l.view.file?.path===chapter),{editorID,chapter}));
  await evaluate(()=>app.workspace.getLeavesOfType('novel-desk-native-context')[0].detach());
  await page.locator('.nd-ribbon-entry').click();await onSide('left');
  await right().getByRole('button',{name:'Move to right sidebar',exact:true}).click();await onSide('right');
 });
 await run('X010 reads native task metadata, links only existing chapters and tracks changes',async()=>{
  await mode('foreshadowing');
  const row=right().locator('[data-thread="'+threadPath+'"]');
  await row.filter({hasText:'1/2'}).waitFor();
  await right().locator('[data-thread]').filter({hasText:'Unplanned'}).waitFor();
  await right().locator('[data-thread]').filter({hasText:'Needs review'}).waitFor();
  await row.click();
  const body=right().locator('.nd-thread-body');
  await body.getByRole('button',{name:'Letter',exact:true}).waitFor();
  assert.equal(await body.locator('button').count(),1);
  assert.match(await body.innerText(),/Missing Chapter/);
  assert.equal(await fs.readFile(path.join(vault,threadPath),'utf8'),threadBody);
  await right().locator('.nd-thread-back').click();
  const write=text=>evaluate(async({file,text})=>app.vault.modify(app.vault.getAbstractFileByPath(file),text),{file:threadPath,text});
  await write(threadBody.replace('[ ] Reveal','[x] Reveal'));
  await row.waitFor({state:'detached'});
  await right().getByRole('button',{name:'Show all',exact:true}).click();
  await row.filter({hasText:'2/2'}).waitFor();
  await write(threadBody);
  await row.filter({hasText:'1/2'}).waitFor();
  await mode('characters');
 });
 await run('X010 creates a template note, detects nested plans, reopens and follows a move',async()=>{
  const file='Foreshadowing/Beacon.md',renamed='Foreshadowing/Beacon renamed.md';
  const template=await fs.readFile(path.join(project,fromBuild?'templates':'dist/lore-margin/templates','Foreshadowing.md'),'utf8');
  const row=p=>right().locator('[data-thread="'+p+'"]');
  const write=text=>evaluate(({file,text})=>app.vault.modify(app.vault.getAbstractFileByPath(file),text),{file,text});
  await mode('foreshadowing');
  await evaluate(async({file,template})=>{await app.vault.create(file,template);},{file,template});
  await row(file).filter({hasText:'Unplanned'}).waitFor();
  const history=template.replace('## 已提及內容','## 已提及內容\n- Chapter 01: A lantern\n- Chapter 07: Smoke');
  const body=history+'\n- [ ] Reveal\n  - [ ] Discovery\n';
  await write(body);await row(file).filter({hasText:'0/2'}).waitFor();
  await write(body.replace('[ ] Reveal','[x] Reveal'));
  await row(file).filter({hasText:'1/2'}).waitFor();
  await mode('world');await mode('foreshadowing');
  await row(file).filter({hasText:'1/2'}).click();
  const preview=right().locator('.nd-thread-body');
  await preview.waitFor();assert.match(await preview.innerText(),/Chapter 01[\s\S]*Chapter 07[\s\S]*Discovery/);
  await right().locator('.nd-thread-back').click();
  const move=(src,dest)=>evaluate(({src,dest})=>app.vault.rename(app.vault.getAbstractFileByPath(src),dest),{src,dest});
  await move(file,renamed);await row(renamed).waitFor();assert.equal(await row(file).count(),0);
  await move(renamed,'Outside.md');await row(renamed).waitFor({state:'detached'});
  await move('Outside.md',file);await row(file).filter({hasText:'1/2'}).waitFor();
  await mode('characters');
 });
 await run('X010 recovers from a preview read failure without rewriting the note',async()=>{
  await mode('foreshadowing');
  await evaluate(file=>{
   const original=app.vault.cachedRead;
   window.restoreThreadRead=()=>{app.vault.cachedRead=original;delete window.restoreThreadRead;};
   app.vault.cachedRead=function(note,...args){
    if(note.path===file)return Promise.reject(new Error('Fixture read failure'));
    return original.call(this,note,...args);
   };
  },threadPath);
  try{
   await right().locator('[data-thread="'+threadPath+'"]').click();
   await right().locator('.nd-native-preview').getByText(/Fixture read failure/).waitFor();
  }finally{await evaluate(()=>window.restoreThreadRead());}
  await right().locator('.nd-native-preview button').click();
  await right().locator('.nd-thread-body').waitFor();
  assert.equal(await fs.readFile(path.join(vault,threadPath),'utf8'),threadBody);
  await right().locator('.nd-thread-back').click();
  await mode('characters');
 });
 await run('Source configuration rejects out-of-vault folder and retains input',async()=>{
  await focusHost();
  await right().getByText('Sidebar options',{exact:true}).click();
  await right().getByRole('button',{name:'Source folders',exact:true}).click();
  const form=page.locator('.nd-native-source-modal');
  const input=form.getByRole('textbox',{name:'Chapter source'});
  await input.fill('../bad');await form.getByRole('button',{name:'Save',exact:true}).click();
  await form.locator('[role=alert]').waitFor();assert.equal(await input.inputValue(),'../bad');
  await form.getByRole('button',{name:'Cancel',exact:true}).click();
 });
 await run('Reference mode blocks creation; writing mode creates root chapter and rejects overwrite',async()=>{
  assert.equal(await evaluate(async()=>{const x=app.plugins.plugins['lore-margin'].native;await x.setWriting(false);try{await x.create('chapter','Fixture Unwritten','Chapter');return false}catch{return true}}),true);
  const title='999 Fixture Written '+Date.now();
  const result=await evaluate(async title=>{const x=app.plugins.plugins['lore-margin'].native;await x.setWriting(true);const p=await x.create('chapter',title,'Chapter');let duplicate=false;try{await x.create('chapter',title,'Chapter')}catch{duplicate=true}return {p,duplicate}},title);
  assert.deepEqual(result,{p:'Chapter/'+title+'.md',duplicate:true});
  assert.match(await fs.readFile(path.join(vault,result.p),'utf8'),/^---\nnd-type: chapter\n---/);
  assert(!await evaluate(()=>app.vault.getAbstractFileByPath('Chapter/Fixture Unwritten.md')));
 });
 await run('Native event ordering view renders StoryLine entries',async()=>{
  await evaluate(()=>app.plugins.plugins['lore-margin'].openLibrary('timeline'));
  await page.locator('.nd-native-event').first().waitFor();
  assert((await page.locator('.nd-native-event').count())>1);
 });
 await run('StoryLine drag and keyboard reorder save to fixture notes without changing dates or body',async()=>{
  const docks=await evaluate(()=>{
   const {leftSplit,rightSplit}=app.workspace;
   const collapsed=[leftSplit.collapsed,rightSplit.collapsed];
   leftSplit.collapse();rightSplit.collapse();return collapsed;
  });
  try{
  const library=page.locator('[data-type="novel-desk-native-library"] .nd-native');
  const alpha='StoryLine/Reorder Fixture Alpha.md',beta='StoryLine/Reorder Fixture Beta.md';
  const card=path=>library.locator('.nd-native-event[data-path="'+path+'"]');
  const writing=value=>evaluate(value=>app.plugins.plugins['lore-margin'].native.setWriting(value),value);
  const original=await fs.readFile(path.join(vault,beta),'utf8');
  const search=library.getByRole('searchbox',{name:'Search notes in this work'});
  const expectFirst=path=>page.waitForFunction(path=>document.querySelector('.nd-native-timeline > li')?.dataset.path===path,path);
  await writing(false);
  await search.fill('Reorder Fixture');
  await library.getByText('Enable writing mode in Sidebar options to drag cards or use the reorder buttons.').waitFor();
  const request={path:beta,anchor:alpha,side:'before'};
  assert.equal(await evaluate(request=>app.plugins.plugins['lore-margin'].native.moveEvent(request,new AbortController().signal),request),false);
  assert.equal(await fs.readFile(path.join(vault,beta),'utf8'),original);
  await writing(true);
  await focusHost();
  const grip=card(beta).locator('.nd-event-grip');
  await grip.waitFor();
  await library.locator('.nd-native-timeline.is-packed').waitFor();
  await expectFirst(alpha);
  const drag=async cancel=>{
   await grip.scrollIntoViewIfNeeded();
   const source=await grip.boundingBox(),target=await card(alpha).boundingBox();
   assert(source&&target);
   await page.mouse.move(source.x+source.width/2,source.y+source.height/2);
   await page.mouse.down();
   try{
    await page.mouse.move(target.x+target.width/2,target.y+target.height/4,{steps:8});
    await card(alpha).locator('xpath=self::*[@data-drop-side="before"]').waitFor();
    if(cancel)await page.keyboard.press('Escape');
   }finally{await page.mouse.up();}
  };
  await drag(true);
  assert.equal(await fs.readFile(path.join(vault,beta),'utf8'),original);
  await expectFirst(alpha);
  await drag(false);
  await expectFirst(beta);
  const saved=await fs.readFile(path.join(vault,beta),'utf8');
  assert.match(saved,/nd-composition-order: \d+/);
  assert.match(saved,/nd-label: .*Fixture subplot/);
  assert.match(saved,/\n---\n\nFixture beta body\.\n$/);
  assert.equal(await fs.readFile(path.join(vault,alpha),'utf8'),fixtures[alpha]);
  await evaluate(async()=>{
   app.workspace.getLeavesOfType('novel-desk-native-library')[0].detach();
   await app.plugins.plugins['lore-margin'].openLibrary('timeline');
  });
  await search.fill('Reorder Fixture');
  await expectFirst(beta);
  await card(alpha).getByRole('button',{name:'Move “Reorder Fixture Alpha” up'}).press('Enter');
  await expectFirst(alpha);
  const dated=await fs.readFile(path.join(vault,alpha),'utf8');
  assert.match(dated,/nd-year: 44\b/);
  assert.match(dated,/\n---\n\nFixture alpha body\.\n$/);
  }finally{await evaluate(([left,right])=>{if(!left)app.workspace.leftSplit.expand();if(!right)app.workspace.rightSplit.expand();},docks);}
 });
 await run('StoryLine multi-note sort rolls back on a native write failure and can be retried',async()=>{
  const prefix='StoryLine/Order Rollback Fixture ';
  const paths=['A','B','C'].map(letter=>prefix+letter+'.md');
  const source=order=>'---\nnd-type: event\nnd-composition-order: '+order+'\nnd-year: 44\n---\n\nRollback fixture.\n';
  await evaluate(async notes=>{for(const [path,body] of notes)await app.vault.create(path,body);},paths.map((path,i)=>[path,source(3000+i)]));
  const order=paths=>page.evaluate(paths=>app.plugins.plugins['lore-margin'].native.events.filter(note=>paths.includes(note.path)).map(note=>note.path),paths);
  await page.waitForFunction(paths=>app.plugins.plugins['lore-margin'].native.events.filter(note=>paths.includes(note.path)).length===paths.length,paths);
  const request={path:paths[2],anchor:paths[1],side:'before'};
  const failed=await evaluate(async request=>{
   const manager=app.fileManager,original=manager.processFrontMatter;
   let calls=0;
   manager.processFrontMatter=function(...args){
    if(++calls===2)return Promise.reject(new Error('Injected sort write failure'));
    return original.apply(this,args);
   };
   try{
    await app.plugins.plugins['lore-margin'].native.moveEvent(request,new AbortController().signal);
    return {calls,error:null};
   }catch(error){return {calls,error:error.message};}
   finally{manager.processFrontMatter=original;}
  },request);
  assert.deepEqual(failed,{calls:3,error:'Injected sort write failure'});
  assert.deepEqual(await order(paths),paths);
  for(const [i,file] of paths.entries()){
   const body=await fs.readFile(path.join(vault,file),'utf8');
   assert.match(body,new RegExp('nd-composition-order: '+(3000+i)+'\\b'));
   assert.match(body,/nd-year: 44\b/);
   assert.match(body,/\n---\n\nRollback fixture\.\n$/);
  }
  assert.equal(await evaluate(request=>app.plugins.plugins['lore-margin'].native.moveEvent(request,new AbortController().signal),request),true);
  assert.deepEqual(await order(paths),[paths[0],paths[2],paths[1]]);
  const conflict=await evaluate(async request=>{
   const manager=app.fileManager,original=manager.processFrontMatter;
   manager.processFrontMatter=async function(file,write){
    assertFixturePath(file.path);
    await original.call(this,file,frontmatter=>{frontmatter['nd-composition-order']=3020;});
    return original.call(this,file,write);
   };
   function assertFixturePath(path){if(path!==request.path)throw new Error('Unexpected external-change fixture path');}
   try{
    await app.plugins.plugins['lore-margin'].native.moveEvent(request,new AbortController().signal);
    return null;
   }catch(error){return error.message;}
   finally{manager.processFrontMatter=original;}
  },{...request,side:'after'});
  assert.equal(conflict,'The event or its source changed. Refresh and try again.');
  assert.match(await fs.readFile(path.join(vault,paths[2]),'utf8'),/nd-composition-order: 3020\b/);
 });
 await run('StoryLine cross-page drag works in a narrow layout and keeps the view on the moved card',async()=>{
  const prefix='StoryLine/Page Drag Fixture ';
  const paths=Array.from({length:61},(_,i)=>prefix+String(i+1).padStart(2,'0')+'.md');
  await evaluate(async paths=>{
   for(const [i,path] of paths.entries())await app.vault.create(path,'---\nnd-type: event\nnd-composition-order: '+(4000+i*10)+'\n---\n\nPage drag fixture.\n');
  },paths);
  await page.waitForFunction(paths=>app.plugins.plugins['lore-margin'].native.events.filter(note=>paths.includes(note.path)).length===paths.length,paths);
  const library=page.locator('[data-type="novel-desk-native-library"] .nd-native');
  const search=library.getByRole('searchbox',{name:'Search notes in this work'});
  const card=path=>library.locator('.nd-native-event[data-path="'+path+'"]');
  const narrow=await library.evaluate(node=>{const old=node.style.maxWidth;node.style.maxWidth='380px';return old;});
  try{
   await search.fill('Page Drag Fixture');
   await library.getByRole('button',{name:'Next page',exact:true}).click();
   await library.locator('.nd-native-timeline:not(.is-packed)').waitFor();
   const dragToPage=async(edge,side)=>{
    const {from,to}=await library.evaluate((view,{edge,path})=>{
     const target=view.querySelector('.nd-event-page-drop[data-edge='+edge+']');
     const grip=[...view.querySelectorAll('.nd-native-event')].find(card=>card.dataset.path===path)?.querySelector('.nd-event-grip');
     target.scrollIntoView({block:'center',behavior:'instant'});
     const point=element=>{const rect=element.getBoundingClientRect();return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};};
     const from=point(grip),to=point(target);
     if(!grip.contains(document.elementFromPoint(from.x,from.y))||!target.contains(document.elementFromPoint(to.x,to.y)))throw new Error('Fixture drag endpoints are outside the exposed narrow view');
     return {from,to};
    },{edge,path:paths[60]});
    await page.mouse.move(from.x,from.y);
    await page.mouse.down();
    try{
     // A refresh between press and first movement must not unmount the capture owner.
     await evaluate(()=>app.workspace.getLeavesOfType('novel-desk-native-library')[0].view.refresh());
     await page.mouse.move(to.x,to.y,{steps:8});
     await library.locator('[data-edge='+edge+'][data-drop-side='+side+']').waitFor();
    }
    finally{await page.mouse.up();}
   };
   await dragToPage('previous','before');
   await library.getByText('61 notes · page 1 / 2',{exact:true}).waitFor();
   assert.equal(await card(paths[60]).evaluate(node=>node.previousElementSibling?.dataset.path),paths[58]);
   assert.equal(await library.locator('.nd-event-page-drop[data-edge=next]').getAttribute('data-event-drop'),paths[59]);
   assert(await card(paths[60]).evaluate(node=>{const bounds=node.getBoundingClientRect(),view=node.closest('.nd-native').getBoundingClientRect();return bounds.top>=view.top-1&&bounds.bottom<=view.bottom+1;}));
   await dragToPage('next','after');
   await library.getByText('61 notes · page 2 / 2',{exact:true}).waitFor();
   assert.equal(await library.locator('.nd-event-page-drop[data-edge=previous]').getAttribute('data-event-drop'),paths[59]);
   await card(paths[60]).waitFor();
  }finally{await library.evaluate((node,width)=>{node.style.maxWidth=width;},narrow);}
 });
 await run('Actual View in native graph opens fixture Unit as center without pinning',async()=>{
  await evaluate(id=>{const w=app.workspace,editor=w.getLeavesOfType('markdown').find(l=>l.id===id);w.setActiveLeaf(editor,{focus:true});},editorID);
  assert.equal(await evaluate(()=>app.workspace.getActiveFile()?.path),chapter);
  await mode('world');await right().getByRole('combobox',{name:'Worldbuilding category',exact:true}).selectOption('unit');await choose('Fixture Watch');
  if(await evaluate(()=>!app.internalPlugins.getPluginById('graph')?.enabled))await evaluate(async()=>app.internalPlugins.getPluginById('graph').enable(false));
  await right().getByRole('button',{name:'View in native graph',exact:true}).click();
  await page.waitForFunction(p=>app.workspace.getLeavesOfType('localgraph').some(l=>l.view.getState()?.file===p),unit,{timeout:5500});
  const graph=await evaluate(()=>app.workspace.getLeavesOfType('localgraph').map(l=>({state:l.view.getState(),pinned:l.getViewState().pinned})));
  assert.equal(graph.length,1);assert(!graph[0].pinned);assert.equal(graph[0].state.options.localJumps,1);
  assert(await evaluate(({editorID,chapter})=>app.workspace.getLeavesOfType('markdown').some(l=>l.id===editorID&&l.view.file?.path===chapter),{editorID,chapter}));
  assert.match(graph[0].state.options.search,/Fixture Watch/);
  await page.screenshot({path:path.join(root,'graph.png')});
 });
 await run('Background retarget reuses the graph and preserves focus and manual pin',async()=>{
  const family='Faction/Family/Fixture House.md';
  const r=await evaluate(async({chapter,family,unit})=>{
   const w=app.workspace,g=w.getLeavesOfType('localgraph')[0],id=g.id;
   const editor=w.getLeavesOfType('markdown').find(l=>l.view.file?.path===chapter);
   const native=app.plugins.plugins['lore-margin'].native;
   w.setActiveLeaf(editor,{focus:false});
   await native.openRelationshipGraph(family,family,'#42a5a0',false);
   const unpinned={center:g.view.getState()?.file,pinned:g.getViewState().pinned??false};
   g.setPinned(true);
   await native.openRelationshipGraph(unit,'','#42a5a0',false);
   const now=w.getLeavesOfType('localgraph');
   return {id,gotID:now[0].id,count:now.length,unpinned,center:g.view.getState()?.file,pinned:g.getViewState().pinned,focus:w.activeLeaf?.id,editorID:editor.id};
  },{chapter,family,unit});
  assert.deepEqual(r.unpinned,{center:family,pinned:false});
  assert.equal(r.count,1);assert.equal(r.gotID,r.id);assert.equal(r.center,unit);assert.equal(r.pinned,true);assert.equal(r.focus,r.editorID);
 });
 await run('Moving with an active graph preserves it on success and after a failed save',async()=>{
  const state=()=>evaluate(()=>{
   const w=app.workspace,p=app.plugins.plugins['lore-margin'];
   const leaves=w.getLeavesOfType('novel-desk-native-context'),g=w.getLeavesOfType('localgraph')[0];
   return {count:leaves.length,left:leaves[0]?.getRoot()===w.leftSplit,side:p.native.prefs.sidebarSide,id:g?.id,file:g?.view.getState()?.file,pinned:g?.getViewState().pinned,connected:p.native.graphConnected,active:w.activeLeaf?.id};
  });
  const before=await state();assert(before.connected);assert.equal(before.count,1);
  const move=label=>right().getByRole('button',{name:label,exact:true}).click();
  await move('Move to left sidebar');
  await page.waitForFunction(()=>app.plugins.plugins['lore-margin'].native.prefs.sidebarSide==='left'&&app.workspace.getLeavesOfType('novel-desk-native-context').length===1,undefined,{timeout:5500});
  const left=await state();assert.deepEqual(left,{...before,left:true,side:'left',active:left.active});
  await evaluate(()=>{const p=app.plugins.plugins['lore-margin'].repository.port;window.__saveData=p.saveData;p.saveData=async()=>{throw new Error('Fixture persistence failure');};});
  try{
   await move('Move to right sidebar');
   await page.getByText('Error: Fixture persistence failure',{exact:true}).waitFor();
   const rollback=await state();assert.deepEqual(rollback,{...left,active:rollback.active});
   assert.match(await right().locator('.nd-native-picker').getAttribute('aria-label'),/Fixture Watch/);
  }finally{
   await evaluate(()=>{app.plugins.plugins['lore-margin'].repository.port.saveData=window.__saveData;delete window.__saveData;});
  }
 });
 await run('X010 ambiguous links stay inert and explicit paths open the intended chapter',async()=>{
  const file='Foreshadowing/Two ports.md';
  await evaluate(async file=>{
   for(const dir of ['East','West']){
    await app.vault.createFolder('Chapter/'+dir);
    await app.vault.create('Chapter/'+dir+'/Port.md','Fixture '+dir);
   }
   await app.vault.create(file,'## Mentions\n- [[Port]]\n- [[Chapter/East/Port|East port]]\n## Planned developments\n- [ ] Reveal');
  },file);
  await page.waitForFunction(()=>['East','West'].every(dir=>app.plugins.plugins['lore-margin'].native.index.note('Chapter/'+dir+'/Port.md')?.kind==='chapter'));
  await mode('foreshadowing');
  await right().locator('[data-thread="'+file+'"]').click();
  const body=right().locator('.nd-thread-body');
  await body.getByRole('button',{name:'East port',exact:true}).waitFor();
  assert.equal(await body.locator('button').count(),1);
  assert.match(await body.innerText(),/\[\[Port\]\] \(Check chapter path\)/);
  await body.getByRole('button',{name:'East port',exact:true}).click();
  await page.waitForFunction(()=>app.workspace.getActiveFile()?.path==='Chapter/East/Port.md');
 });
 await run('X010 template notes stay readable and editable after fixture plugin unload',async()=>{
  const updated=threadBody+'\nFixture edit after unload.\n';
  await evaluate(async({file,updated})=>{
   await app.plugins.disablePlugin('lore-margin');
   if(app.plugins.plugins['lore-margin'])throw new Error('Plugin still loaded');
   const note=app.vault.getAbstractFileByPath(file);
   await app.vault.modify(note,updated);
  },{file:threadPath,updated});
  assert.equal(await fs.readFile(path.join(vault,threadPath),'utf8'),updated);
 });
 await run('Original demo chapter files unchanged and no renderer errors',async()=>{
  for(const [f,original] of initial)assert.equal(await fs.readFile(path.join(vault,'Chapter',f),'utf8'),original);
  assert.deepEqual(errors,[]);
 });
}catch(err){
 failed.push({label:'Host startup/fixture',error:err.stack});console.error(err);
 if(page)await page.screenshot({path:path.join(root,'startup.png')}).catch(()=>{});
}finally{
 if(browser)await browser.close().catch(()=>{});
 if(host&&host.exitCode===null){host.kill();await Promise.race([exit,pause(1500)]);}
 await log?.close();
 await fs.writeFile(path.join(root,'result.json'),JSON.stringify({passed,failed,errors,extra},null,2));
 console.log('Desktop: '+passed.length+' passed, '+failed.length+' failed. Evidence: '+root);
 if(failed.length)process.exitCode=1;
}

