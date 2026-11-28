import {test, expect} from '@playwright/test';
const KEY = 'novel-desk-preview-v1';
test.beforeEach(async ({page}) => {await page.goto('/'); await expect(page.getByRole('tab', {name: '大綱', exact: true})).toBeVisible();});
test('native layout concept has one chapter navigator, plain manuscript and right story tabs', async ({page}, info) => {
  await expect(page.locator('.novel-navigation')).toHaveCount(1);
  await expect(page.locator('.novel-story-sidebar')).toHaveCount(1);
  await expect(page.locator('.nd-shell')).toHaveCount(0);
  await expect(page.getByRole('heading', {name: '讓沈禾開始懷疑陸遙', exact: true}).first()).toBeVisible();
  await page.screenshot({path: info.outputPath('story-outline.png'), fullPage: true});
  await page.getByRole('tab', {name: '大綱', exact: true}).focus(); await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', {name: '時間線', exact: true})).toBeFocused();
  await expect(page.getByRole('tab', {name: '時間線', exact: true})).toHaveAttribute('aria-selected', 'true');
});
test('timeline follows story order, supports flashback chapter links and persists event edits', async ({page}, info) => {
  await page.getByRole('tab', {name: '時間線', exact: true}).click();
  await expect(page.locator('.st-event').first()).toContainText('母親失蹤，沈禾離島');
  await expect(page.locator('.st-event').first()).toContainText('第 4 章');
  await page.screenshot({path: info.outputPath('story-timeline.png'), fullPage: true});
  await page.getByRole('button', {name: '新增事件', exact: false}).click();
  await page.getByLabel('事件名稱', {exact: true}).fill('回到燈塔');
  await page.getByLabel('時間標記', {exact: true}).fill('第三天・日落');
  await page.getByRole('button', {name: '儲存', exact: true}).click();
  await expect(page.locator('.st-event').last()).toContainText('回到燈塔');
  await page.reload(); await page.getByRole('tab', {name: '時間線', exact: true}).click();
  await expect(page.locator('.st-event').last()).toContainText('第三天・日落');
});
test('outline focus and notes are stored without modifying manuscript', async ({page}) => {
  const before = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').files, KEY);
  await page.getByRole('button', {name: '編輯這段大綱', exact: true}).click();
  await page.getByLabel('要推進的情節與目的').fill('先讓主角產生疑問，保留真相。');
  await page.getByRole('button', {name: '儲存', exact: true}).click();
  await page.reload();
  await expect(page.locator('.st-focus')).toContainText('先讓主角產生疑問，保留真相。');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').files, KEY)).toEqual(before);
});
test('character cards show past state only, with author concerns and condition-based warnings', async ({page}, info) => {
  await page.getByRole('tab', {name: '人物', exact: true}).click();
  await expect(page.locator('.st-person-state')).toContainText('不知道帳冊');
  await expect(page.locator('.st-person-state')).not.toContainText('知道日期重合');
  await page.getByLabel('對照的故事時間點').selectOption('event-past');
  await expect(page.locator('.st-person-state')).toContainText('不會使用未來事件的設定');
  await page.getByLabel('對照的故事時間點').selectOption('event-shop');
  await expect(page.locator('.st-person-state')).toContainText('知道日期重合');
  await expect(page.locator('.st-concerns')).toContainText('直接指控陸遙寄信');
  await page.screenshot({path: info.outputPath('story-characters.png'), fullPage: true});
  await page.getByRole('button', {name: '編輯此時點狀態'}).click();
  await page.getByRole('combobox', {name: '存活狀態', exact: true}).selectOption('dead');
  await page.getByRole('button', {name: '儲存', exact: true}).click();
  await expect(page.locator('.st-concerns')).toContainText('存活狀態需確認');
});
test('narrow story sidebar remains usable and never overflows the page', async ({page}, info) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.getByRole('tab', {name: '時間線', exact: true}).click();
  await expect(page.locator('.st-event').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path: info.outputPath('story-mobile.png'), fullPage: true});
});
