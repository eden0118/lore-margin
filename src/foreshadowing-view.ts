import {Notice,TFile,parseLinktext} from 'obsidian';
import type {NativeVault} from './native-vault';
import {linkText} from './native-model';
import type {Thread,ThreadState} from './foreshadowing';
import {element,button} from './workspace';
import {t} from './i18n';

const labels:Record<ThreadState,string>={pending:'等待索引',review:'需檢查',plan:'待規劃',open:'未收斂',partial:'收斂中',closed:'已收斂'};
const size=60;
function status(row:Thread):string{
 return t(labels[row.state])+(row.total?' · '+row.done+'/'+row.total:'');
}
export function threadSelection(){return {folder:'',query:'',all:false,page:0,path:''};}
export type ThreadSelection=ReturnType<typeof threadSelection>;

function open(action:()=>Promise<void>){void action().catch(error=>new Notice(String(error)));}

// Render text and verified chapter links only. No interactive tasks, transclusions or missing-file creation.
async function preview(service:NativeVault,path:string,target:HTMLElement,active:()=>boolean){
 const file=service.app.vault.getAbstractFileByPath(path);
 if(!(file instanceof TFile)||!service.index.threads.rows.has(path))throw new Error(t('找不到筆記，可能已改名或刪除。'));
 if(file.stat.size>512*1024){target.append(t('此筆記較大，請開原始筆記閱讀。側欄不預載完整內容。'));return;}
 const source=await service.app.vault.cachedRead(file);
 if(!active()||file.path!==path||!service.index.threads.rows.has(path))return;
 const cache=service.app.metadataCache.getFileCache(file);
 const end=Math.min(source.length,65536);
 const chapters=service.index.data.notes.filter(n=>n.kind==='chapter');
 const counts=new Map<string,number>();
 for(const note of chapters){
  const name=note.title.toLowerCase();
  counts.set(name,(counts.get(name)??0)+1);
 }
 const headings=(cache?.headings??[]).filter(h=>h.level===2);
 const links=cache?.links??[];
 let cursor=cache?.frontmatterPosition?.end.offset??0,hi=0,li=0,items=0;
 const body=element('div','nd-thread-body');
 // Keep inline links inside the surrounding text, including multiple references on one line.
 while(items++<300){
  const h=headings[hi],l=links[li];
  if(!h&&!l)break;
  const heading=!!h&&(!l||h.position.start.offset<l.position.start.offset);
  const item=heading?headings[hi++]!:links[li++]!;
  const from=item.position.start.offset,to=item.position.end.offset;
  if(from>=end||to>end)break;
  if(from<cursor)continue;
  body.append(source.slice(cursor,from));
  cursor=to;
  if(heading){body.append(element('h4','',h!.heading));continue;}
  const raw=source.slice(from,to);
  if(!l||raw!==l.original||!raw.startsWith('[[')){body.append(raw);continue;}
  const ref=service.reference(raw,path,'chapter');
  const name=parseLinktext(linkText(raw)).path.replace(/\.md$/i,'').toLowerCase();
  const ambiguous=name.includes('/')
   ? chapters.some(n=>n.path!==ref.file?.path&&n.path.toLowerCase().endsWith('/'+name+'.md'))&&!service.app.vault.getAbstractFileByPath(parseLinktext(linkText(raw)).path.replace(/\.md$/i,'')+'.md')
   : (counts.get(name)??0)>1;
  if(!ref.file||ambiguous){
   const warning=element('span','nd-native-warning',raw+' ('+t('請確認章節路徑')+')');
   body.append(warning);continue;
  }
  const destination=ref.file.path;
  body.append(button(ref.label,()=>open(async()=>{
   const current=service.reference(raw,path,'chapter');
   if(!active()||current.file?.path!==destination)throw new Error(t('請確認章節路徑'));
   await service.open(destination,true,ref.subpath);
  }),'nd-native-link'));
 }
 body.append(source.slice(cursor,end));target.append(body);
 if(source.length>end)target.append(element('p','nd-native-muted',t('側欄只預覽前 64 Ki 字元，全文請開原始筆記。')));
}

export function renderThreads(host:HTMLElement,service:NativeVault,state:ThreadSelection,redraw:()=>void,active:()=>boolean){
 const index=service.index.threads;
 if(state.folder!==index.folder)Object.assign(state,threadSelection(),{folder:index.folder});
 const refresh=button(t('重新整理'),()=>{index.reload();redraw();});
 const hint=()=>{
  const help=element('details');
  help.append(element('summary','',t('如何新增伏筆？')),element('p','nd-native-muted',t('在「{0}」新增以伏筆命名的 Markdown，插入 Foreshadowing.md 模板。',[index.folder])),element('pre','',t('## 已提及內容\n- [[Chapter 01]] 聽見鐘聲。\n\n## 預計發展\n- [ ] 揭露鐘聲來源。')));
  help.open=!index.rows.size;
  host.append(help);
 };
 if(!index.folder){host.append(element('p','nd-native-warning',t('伏筆資料夾不能與其他來源重疊。')),button(t('來源資料夾'),()=>service.configure()));return;}
 if(index.loading){
  const progress=element('p','nd-native-muted',t('正在載入 {0} / {1} 筆 metadata',[index.progress,index.total]));
  progress.setAttribute('role','status');host.append(progress);return;
 }
 if(index.missing||!index.rows.size){
  host.append(element('p','nd-native-muted',index.missing?t('請先在檔案總管建立「{0}」。',[index.folder]):t('目前沒有伏筆。')),refresh);
  hint();return;
 }
 const {rows,names}=index.list;
 const current=index.rows.get(state.path);
 const back=()=>{
  const path=state.path;state.path='';redraw();
  const found=Array.from(host.querySelectorAll<HTMLButtonElement>('[data-thread]')).find(b=>b.dataset.thread===path);
  if(!found&&current?.state==='closed')new Notice(t('已收斂')+' · '+names.get(path));
  (found??host.querySelector<HTMLInputElement>('.nd-thread-search'))?.focus();
 };
 if(current){
  const actions=element('div','nd-native-actions');
  actions.append(button(t('返回伏筆清單'),back,'nd-thread-back'),button(t('開啟原始筆記'),()=>open(()=>service.open(current.path,true))));
  host.append(actions,element('h4','',names.get(current.path)),element('p','nd-native-muted',status(current)));
  if(current.state==='review')host.append(element('p','nd-native-warning',t('請檢查兩個區塊的標題、順序和勾選符號。')),refresh);
  const target=element('div','nd-native-preview');host.append(target);
  void preview(service,current.path,target,active).catch(error=>{
   if(active())target.append(element('p','nd-native-warning',String(error)),button(t('重新整理'),redraw));
  });
  return;
 }
 state.path='';
 const toolbar=element('div','nd-native-toolbar'),search=element('input','nd-thread-search');
 search.type='search';search.placeholder=t('搜尋伏筆');search.setAttribute('aria-label',search.placeholder);search.value=state.query;
 const toggle=button('',()=>{state.all=!state.all;state.page=0;list();});
 toolbar.append(search,toggle);
 const info=element('p','nd-native-muted');info.setAttribute('role','status');
 const results=element('div','nd-native-tools'),pages=element('div','nd-native-actions');
 host.append(info,toolbar,results,pages);
 const totals:Record<ThreadState,number>={pending:0,review:0,open:0,partial:0,closed:0,plan:0};
 for(const row of rows)totals[row.state]++;
 const count=(s:ThreadState)=>totals[s];
 const pending=count('pending');
 info.textContent=t('未收斂 {0} · 待規劃 {1} · 需檢查 {2}',[count('partial')+count('open'),count('plan'),count('review')])+(pending?' · '+t('等待索引')+' '+pending:'');
 if(pending)host.append(refresh);
 function list(){
  toggle.textContent=state.all?t('隱藏已收斂'):t('顯示全部');
  results.replaceChildren();pages.replaceChildren();
  const q=state.query.trim().toLowerCase();
  const matches=rows.filter(row=>(state.all||row.state!=='closed')&&row.path.split('/').at(-1)!.slice(0,-3).toLowerCase().includes(q));
  const last=Math.max(0,Math.ceil(matches.length/size)-1);
  state.page=Math.min(last,state.page);
  if(!matches.length)results.append(element('p','nd-native-muted',q?t('找不到符合的伏筆。'):t('目前沒有未收斂的伏筆。')));
  for(const row of matches.slice(state.page*size,(state.page+1)*size)){
   const b=button(names.get(row.path)!,()=>{state.path=row.path;redraw();host.scrollTop=0;host.querySelector<HTMLButtonElement>('.nd-thread-back')?.focus();},'nd-native-note');
   b.dataset.thread=row.path;b.append(element('small','nd-native-muted',status(row)));results.append(b);
  }
  if(last){
   const change=(delta:number)=>{state.page+=delta;list();results.querySelector('button')?.focus();};
   const prev=button(t('上一頁'),()=>change(-1)),next=button(t('下一頁'),()=>change(1));
   prev.disabled=!state.page;next.disabled=state.page===last;
   pages.append(prev,element('span','',String(state.page+1)+' / '+(last+1)),next);
  }
 }
 search.oninput=()=>{state.query=search.value;state.page=0;list();};
 list();hint();
}
