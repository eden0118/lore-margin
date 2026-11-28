import '../styles.css';
import './host.css';
import {NovelWorkspace, type WorkspaceHost} from '../src/workspace';
import {NovelRepository, type StoragePort} from '../src/repository';
import {type DeskData} from '../src/model';
import {DEMO_FILES, DEMO_DATA} from '../src/demo';
import {startStoryPreview} from './story-preview';

const KEY = 'novel-desk-preview-v1';
interface PreviewState {data: DeskData; files: Record<string, string>; folders: string[]}
function initial(): PreviewState {return {data: structuredClone(DEMO_DATA), files: {...DEMO_FILES}, folders: ['Novel', ...Object.keys(DEMO_DATA.books)]};}
let state: PreviewState;
try {const saved = localStorage.getItem(KEY); state = saved ? JSON.parse(saved) as PreviewState : initial();} catch {state = initial();}
const persist = (): void => localStorage.setItem(KEY, JSON.stringify(state));
persist();
const port: StoragePort = {
  loadData: async () => state.data,
  saveData: async data => {const next = {...state, data}; localStorage.setItem(KEY, JSON.stringify(next)); state = next;},
  list: async () => ({folders: state.folders, files: Object.keys(state.files).filter(p => p.endsWith('.md')).map(path => ({path}))}),
  read: async path => {if (!(path in state.files)) throw new Error('找不到章節。'); return state.files[path] ?? '';},
  createFolder: async path => {if (state.folders.includes(path)) throw new Error('已有同名小說。'); state.folders.push(path); persist();},
  createFile: async (path, source) => {if (path in state.files) throw new Error('已有同名章節，不會覆寫。'); state.files[path] = source; persist();},
  exportFile: async (name, source) => {
    const blob = new Blob([source], {type: 'text/markdown;charset=utf-8'}); const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `${name}.md`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); return `${name}.md`;
  },
};
function requestText(title: string, value = '', multiline = false): Promise<string | null> {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    const heading = document.createElement('h2'); heading.textContent = title;
    const form = document.createElement('form'); form.method = 'dialog';
    const label = document.createElement('label'); label.textContent = title;
    const input = multiline ? document.createElement('textarea') : document.createElement('input'); input.value = value; input.required = true; label.append(input);
    const actions = document.createElement('div'); actions.className = 'dialog-actions';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = '取消'; cancel.onclick = () => dialog.close('cancel');
    const submit = document.createElement('button'); submit.type = 'submit'; submit.textContent = '確認'; actions.append(cancel, submit); form.append(label, actions); dialog.append(heading, form); document.body.append(dialog);
    form.addEventListener('submit', e => {e.preventDefault(); if (input.value.trim()) dialog.close('ok');});
    dialog.addEventListener('close', () => {resolve(dialog.returnValue === 'ok' ? input.value : null); dialog.remove();}, {once: true}); dialog.showModal(); input.focus();
  });
}
const host: WorkspaceHost = {
  renderMarkdown: async (source, target) => {
    for (const block of source.trim().split(/\n\s*\n/u)) {
      const heading = block.match(/^(#{1,6})\s+(.+)$/u);
      const el = document.createElement(heading ? `h${heading[1]?.length ?? 1}` : 'p');
      el.textContent = heading?.[2] ?? block; target.append(el);
    }
  },
  openEditor: async path => {
    const draft = await requestText('編輯正文（示範）', state.files[path] ?? '', true);
    if (draft !== null) {state.files[path] = draft; persist(); await workspace.start();}
  },
  prompt: requestText,
  confirm: async (title, message) => window.confirm(`${title}\n\n${message}`),
  notify: message => {console.info('[LoreMargin]', message);},
};
const root = document.querySelector<HTMLElement>('#app'); if (!root) throw new Error('Missing app root');
const repository = new NovelRepository(port);
const workspace = new NovelWorkspace(root, repository, host);
if (new URLSearchParams(location.search).get('view') === 'workspace') await workspace.start();
else await startStoryPreview(root, repository, host);
document.querySelector('#theme-toggle')?.addEventListener('click', () => {document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';});
// Only the isolated demo's synthetic content is ever persisted by this preview.
if (new URLSearchParams(location.search).has('reset')) {state = initial(); persist(); location.replace(location.pathname);}
