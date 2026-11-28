import {ChapterNavigation} from '../src/navigation';
import {StorySidebar} from '../src/sidebar';
import {NovelRepository} from '../src/repository';
import {element, type WorkspaceHost} from '../src/workspace';
export async function startStoryPreview(root: HTMLElement, repo: NovelRepository, host: WorkspaceHost): Promise<void> {
  const shell = element('div', 'story-preview-shell');
  const nav = element('aside', 'story-preview-nav'); nav.setAttribute('aria-label', '小說章節');
  const main = element('main', 'story-preview-editor'); main.setAttribute('aria-label', '正文編輯器示意');
  const title = element('div', 'story-preview-file', '選擇左側章節');
  const content = element('article', 'story-preview-prose'); main.append(title, content);
  const side = element('aside', 'story-preview-side'); side.setAttribute('aria-label', '故事側欄');
  shell.append(nav, main, side); root.append(shell);
  const story = new StorySidebar(side, repo, {...host, openChapter: path => openChapter(path)});
  const navigation = new ChapterNavigation(nav, repo, {...host, openChapter: path => openChapter(path)});
  async function openChapter(path: string): Promise<void> {
    const source = await repo.port.read(path); title.textContent = path.split('/').at(-1) ?? path; content.replaceChildren();
    await host.renderMarkdown(source, content, path); navigation.setActiveFile(path); await story.syncToFile(path);
  }
  await navigation.start(); await story.start();
  const book = repo.novels.find(n => n.path === repo.data.selectedBook) ?? repo.novels[0];
  const chapter = book?.chapters[0]; if (chapter) await openChapter(chapter.path);
}
