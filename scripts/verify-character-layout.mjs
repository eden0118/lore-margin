// Real editor and card DOM with public-host shims. Does not drive native Obsidian.
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
const evidence=await fs.mkdtemp(path.join(os.tmpdir(),'lore-margin-character-layout-'));
const shim=`
class Host {constructor(leaf){this.app=leaf?.app;this.leaf=leaf;}}
export class FuzzySuggestModal {constructor(){this.inputEl=document.createElement('input');}setPlaceholder(value){this.inputEl.placeholder=value;}open(){window.lastPropertyPicker=this;}close(){}}
export class Setting {
 constructor(host){this.settingEl=document.createElement('div');this.settingEl.className='setting-item';this.info=document.createElement('div');this.info.className='setting-item-info';this.control=document.createElement('div');this.control.className='setting-item-control';this.settingEl.append(this.info,this.control);host.append(this.settingEl);}
 setName(value){const el=document.createElement('div');el.textContent=value;this.info.append(el);return this;}
 setDesc(value){const el=document.createElement('small');el.textContent=value;this.info.append(el);return this;}
 addText(fn){const input=document.createElement('input');input.type='text';this.control.append(input);const api={inputEl:input,setValue(value){input.value=value;return api;},setPlaceholder(value){input.placeholder=value;return api;},onChange(change){input.addEventListener('input',()=>change(input.value));return api;}};fn(api);return this;}
 addDropdown(fn){const select=document.createElement('select');this.control.append(select);const api={selectEl:select,addOption(value,text){select.add(new Option(text,value));return api;},setValue(value){select.value=value;return api;},onChange(change){select.addEventListener('change',()=>change(select.value));return api;}};fn(api);return this;}
}
export {Host as Component,Host as ItemView,Host as Menu,Host as Modal,Host as TFile,Host as TFolder,Host as Notice,Host as DropdownComponent,Host as ColorComponent};
export const setIcon=()=>{};export const MarkdownRenderer={};export const getLanguage=()=> 'en';export const normalizePath=x=>x;export const parseLinktext=x=>({path:x,subpath:''});`;
const entry=`
import {CharacterLayoutEditor} from './src/character-layout-settings';
import {NativeContextView} from './src/native-views';
import {parseNativeNote} from './src/native-model';
import {setLanguage} from './src/i18n';
setLanguage('zh-TW','zh-TW');
const make=(path,fm)=>parseNativeNote(path,'.',fm).note;
const family=make('Faction/Family/家族.md',{'nd-type':'world-setting','nd-setting-kind':'family'}),country=make('Faction/Country/國家.md',{'nd-type':'world-setting','nd-setting-kind':'country'}),parent=make('Character/親人.md',{'nd-type':'character'});
const person=make('Character/角色.md',{'nd-type':'character','nd-sex':'女','nd-ao':'Omega','nd-level':'A','nd-location':['海港'],'nd-role':['侍女'],'nd-specialty':'箭術','nd-families':['[[Faction/Family/家族.md]]'],'nd-parents':['[[Character/親人.md]]'],'nd-countries':['[[Faction/Country/國家.md]]'],'nd-serves':['[[Faction/Family/家族.md]]']});
const notes=[person,family,country,parent];
const service={app:{},prefs:{},async ensure(){window.ensureCalls=(window.ensureCalls||0)+1;},index:{data:{notes}},resolveRelation(value){return {path:value.slice(2,-2)};},reference(){return {};},async setCharacterLayout(layout){if(window.failSave)throw new Error('Intentional disk failure');this.prefs.characterLayout=structuredClone(layout);window.saveCount++;window.drawCard();}};
window.service=service;window.saveCount=0;
const view=new NativeContextView({app:{}},service,{});
window.drawCard=()=>{const card=document.querySelector('#card');card.replaceChildren();view.renderCharacterFields(card,person,notes);};
const editor=new CharacterLayoutEditor(service);window.editor=editor;window.remount=()=>editor.mount(document.querySelector('#settings'));window.english=()=>{setLanguage('en','en');window.remount();window.drawCard();};window.remount();window.drawCard();
`;
await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,format:'iife',platform:'browser',outfile:path.join(evidence,'fixture.js'),loader:{'.md':'text'},plugins:[{name:'public-host',setup(b){b.onResolve({filter:/^obsidian$/},()=>({path:'host',namespace:'shim'}));b.onLoad({filter:/.*/,namespace:'shim'},()=>({contents:shim,loader:'js'}));}}]});
await fs.copyFile('styles.css',path.join(evidence,'styles.css'));
await fs.writeFile(path.join(evidence,'index.html'),`<!doctype html><html lang="zh-TW"><meta charset="utf-8"><link rel="stylesheet" href="styles.css"><style>body{font:16px system-ui;background:#242424;color:#ddd;--text-muted:#aaa;--text-normal:#ddd;--background-modifier-border:#555;--interactive-accent:#b49aef;--font-ui-small:14px;margin:24px}.setting-item{display:flex;gap:16px;padding:12px 0}.setting-item-info{flex:1}.setting-item-control{display:flex;min-width:0}input,select,button{font:inherit;max-width:100%;box-sizing:border-box}input,select{background:#333;color:#eee;padding:8px;border:1px solid #666}button{background:#333;color:#eee;border:1px solid #666;padding:8px}#card{padding:16px;border:1px solid #666;margin-block:20px}h4{margin-block:8px}summary{cursor:pointer}.nd-character-layout-group{margin-block:12px}main{max-width:880px;margin:auto}</style><main><p>Public API shim — synthetic data; native Obsidian rendering not tested.</p><section id="card" class="nd-native"></section><section id="settings"></section></main><script src="fixture.js"></script></html>`);
const index=process.argv.indexOf('--chromium'),executablePath=index>=0?process.argv[index+1]:undefined;
const browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
const page=await browser.newPage({viewport:{width:1300,height:1100}}),errors=[],checks=[];page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(String(e)));const pass=name=>{checks.push(name);console.log('PASS '+name);};
try{
 await page.goto('file://'+path.join(evidence,'index.html'));await page.getByRole('heading',{name:'角色卡屬性與分類'}).waitFor();
 assert.deepEqual(await page.locator('#card>details>summary').allTextContents(),['基本資料','親屬關係','隸屬資料']);assert.match(await page.locator('#card [data-category="basic"]').innerText(),/AO/);assert.match(await page.locator('#card [data-category="relations"]').innerText(),/所屬家族/);assert.equal(await page.locator('#card [data-property="nd-serves"] button').count(),1);pass('actual card groups typed links and basic facts without a generic custom section');
 await page.locator('#card [data-category="basic"]>summary').click();await page.evaluate(()=>drawCard());assert.equal(await page.locator('#card [data-category="basic"]').evaluate(el=>el.open),false);pass('card category collapse survives redraw of the same character');
 await page.getByRole('textbox',{name:'分類名稱 1',exact:true}).fill('個人資訊');assert.equal(await page.evaluate(()=>saveCount),0);await page.getByRole('button',{name:'放棄變更',exact:true}).click();assert.equal(await page.getByRole('textbox',{name:'分類名稱 1',exact:true}).inputValue(),'');pass('draft changes do not publish before save and can be discarded');
 await page.getByRole('button',{name:'加入既有屬性',exact:true}).click();await page.waitForFunction(()=>window.lastPropertyPicker);assert((await page.evaluate(()=>lastPropertyPicker.getItems())).includes('nd-specialty'));assert.equal(await page.evaluate(()=>window.ensureCalls),1);pass('existing-property picker ensures shared metadata and includes unconfigured native fields');
 await page.getByRole('button',{name:'新增分類',exact:true}).click();await page.getByRole('textbox',{name:'分類名稱 4',exact:true}).fill('外貌與能力');
 await page.locator('.nd-character-property-definition').filter({has:page.locator('summary',{hasText:'性別 · nd-sex'})}).locator('summary').click();
 const customGroup=await page.getByLabel('所屬分類 1',{exact:true}).locator('option').last().getAttribute('value');await page.getByLabel('所屬分類 1',{exact:true}).selectOption(customGroup);
 await page.getByRole('button',{name:'新增屬性定義',exact:true}).click();await page.getByRole('button',{name:'儲存角色卡設定',exact:true}).click();assert.match(await page.locator('.nd-character-layout-feedback').innerText(),/不合法/);assert.equal(await page.evaluate(()=>saveCount),0);pass('invalid definition shows a focused error and preserves the draft');
 await page.getByRole('textbox',{name:'YAML 屬性名稱 15',exact:true}).fill('nd-specialty');await page.getByRole('textbox',{name:'顯示名稱 15',exact:true}).fill('專長');await page.getByLabel('所屬分類 15',{exact:true}).selectOption(customGroup);
 await page.evaluate(()=>window.failSave=true);await page.getByRole('button',{name:'儲存角色卡設定',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.nd-character-layout-feedback').textContent.includes('草稿保留'));assert.equal(await page.evaluate(()=>saveCount),0);pass('failed save retains definitions for retry without publishing');
 await page.evaluate(()=>window.failSave=false);await page.getByRole('button',{name:'儲存角色卡設定',exact:true}).click();await page.waitForFunction(()=>window.saveCount===1);assert.match(await page.locator('#card [data-category="'+customGroup+'"]').innerText(),/專長/);assert.equal(await page.locator('#card [data-category="basic"] [data-property="nd-specialty"]').count(),0);pass('successful save updates card categories and display labels without duplicate fields');
 await page.locator('.nd-character-layout-group').last().getByRole('button',{name:'分類上移',exact:true}).click();await page.getByRole('button',{name:'儲存角色卡設定',exact:true}).click();await page.waitForFunction(()=>window.saveCount===2);assert.deepEqual(await page.locator('#card>details>summary').allTextContents(),['基本資料','親屬關係','外貌與能力','隸屬資料']);pass('category ordering is persisted and applied to actual card DOM');
 await page.locator('.nd-character-layout-group').filter({has:page.getByRole('heading',{name:'外貌與能力',exact:true})}).getByRole('button',{name:'刪除分類',exact:true}).click();await page.getByRole('button',{name:'放棄變更',exact:true}).click();assert.equal(await page.getByRole('heading',{name:'外貌與能力',exact:true}).count(),1);pass('category deletion affects only draft definitions and can be discarded');
 await page.evaluate(()=>english());assert(await page.getByRole('heading',{name:'Character properties and categories'}).isVisible());assert((await page.locator('#card>details>summary').allTextContents()).includes('Basic info'));assert((await page.locator('#card>details>summary').allTextContents()).includes('外貌與能力'));pass('interface language changes preserve author category and property labels');
 await page.screenshot({path:path.join(evidence,'desktop.png'),fullPage:true});await page.setViewportSize({width:420,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));await page.screenshot({path:path.join(evidence,'narrow.png'),fullPage:true});pass('settings fit a narrow viewport without horizontal overflow');
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(evidence,'result.json'),JSON.stringify({status:'passed',checks,errors,nativeObsidianTested:false,syntheticData:true},null,2));console.log('EVIDENCE '+evidence);
}finally{await browser.close();}
