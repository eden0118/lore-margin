import {expect, test} from '@playwright/test';
const KEY = 'novel-desk-preview-v1';
test.beforeEach(async ({page}) => {await page.goto('/?view=workspace'); await expect(page.getByRole('heading', {name: '最後一班渡輪', exact: true})).toBeVisible();});

test('desktop renders actual prose with chapter and character context; theme is usable', async ({page}, info) => {
  await expect(page.getByRole('complementary', {name: '章節列表'})).toBeVisible();
  await expect(page.getByRole('complementary', {name: '場景與人物設定'})).toBeVisible();
  await expect(page.getByLabel('摘要', {exact: true})).toHaveValue('一封沒有寄件人的信，讓沈禾重返離開十二年的島嶼。');
  await expect(page.getByLabel('沈禾', {exact: true})).toBeChecked();
  await page.screenshot({path: info.outputPath('desktop-light.png'), fullPage: true});
  await page.getByRole('button', {name: '切換深淺色'}).click();
  await page.screenshot({path: info.outputPath('desktop-dark.png'), fullPage: true});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('reference mode blocks prose editing; scene notes and characters persist without changing source', async ({page}) => {
  await page.getByLabel('目前小說').selectOption('Novel/沿海手記');
  await expect(page.getByRole('heading', {name: '潮聲', exact: true})).toBeVisible();
  await expect(page.getByRole('button', {name: '編輯正文'})).toBeDisabled();
  await expect(page.getByRole('button', {name: '新增章節'})).toBeDisabled();
  const before = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').files, KEY);
  await page.getByLabel('摘要', {exact: true}).fill('這是參考註記，原文不變。');
  await page.getByRole('button', {name: '儲存場景'}).click();
  await page.getByRole('button', {name: '人物', exact: true}).click();
  await page.getByRole('button', {name: '新增人物'}).click();
  await page.getByLabel('姓名', {exact: true}).fill('參考角色');
  await page.getByLabel('別名／稱呼').fill('小參');
  await page.getByRole('button', {name: '儲存人物'}).click();
  await expect(page.getByRole('heading', {name: '參考角色', exact: true})).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('摘要', {exact: true})).toHaveValue('這是參考註記，原文不變。');
  const after = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').files, KEY);
  expect(after).toEqual(before);
});
test('chapter movement persists and never renames markdown', async ({page}) => {
  const before = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').files, KEY);
  await page.getByRole('button', {name: '下移「最後一班渡輪」', exact: true}).click();
  await expect(page.locator('.nd-chapter-row').first()).toHaveAttribute('data-path', /第002章/);
  await page.reload();
  await expect(page.locator('.nd-chapter-row').first()).toHaveAttribute('data-path', /第002章/);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').files, KEY)).toEqual(before);
});
test('writing creates a new chapter and compile creates a download', async ({page}) => {
  await page.getByRole('button', {name: '新增章節'}).click();
  await page.getByRole('dialog').getByRole('textbox').fill('新的旅程');
  await page.getByRole('dialog').getByRole('button', {name: '確認'}).click();
  await expect(page.getByRole('heading', {name: '新的旅程', exact: true})).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name: '匯出全文'}).click();
  expect((await download).suggestedFilename()).toBe('霧港來信.md');
});
test('unsaved notes require confirmation before changing chapters', async ({page}) => {
  await page.getByLabel('摘要', {exact: true}).fill('未儲存的文字');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', {name: '下一章', exact: true}).click();
  await expect(page.getByLabel('摘要', {exact: true})).toHaveValue('未儲存的文字');
  await expect(page.getByRole('heading', {name: '最後一班渡輪', exact: true})).toBeVisible();
});
test('phone and iPad-width panes are switchable with no horizontal page overflow', async ({page}, info) => {
  for (const width of [390, 820]) {
    await page.setViewportSize({width, height: 1000});
    await expect(page.getByRole('navigation', {name: '工作台面板'})).toBeVisible();
    await page.getByRole('button', {name: '章節', exact: true}).click();
    await expect(page.getByRole('complementary', {name: '章節列表'})).toBeVisible();
    await page.getByRole('button', {name: '設定', exact: true}).click();
    await expect(page.getByLabel('摘要', {exact: true})).toBeVisible();
    await page.getByRole('button', {name: '正文', exact: true}).click();
    await expect(page.getByRole('heading', {name: '最後一班渡輪', exact: true})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path: info.outputPath(`tablet-${width}.png`), fullPage: true});
  }
});
