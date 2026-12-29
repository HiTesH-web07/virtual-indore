import { expect, test, type Browser, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const shot = (name: string) => path.join(process.cwd(), 'screenshots', name);


async function capture(page: Page, name: string) {
  const client = await page.context().newCDPSession(page);
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.mkdirSync(path.join(process.cwd(), 'screenshots'), { recursive: true });
  fs.writeFileSync(shot(name), Buffer.from(result.data, 'base64'));
  await client.detach();
}

type LocalMovement = {
  position: [number, number, number];
  rotation: number;
  moving: boolean;
  speed: number;
  district: string;
};

async function localMovement(page: Page): Promise<LocalMovement> {
  return page.evaluate(() => (window as unknown as { __virtualIndoreLocal: LocalMovement }).__virtualIndoreLocal);
}

async function enterGuest(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Explore as guest/i }).click();
  await expect(page.locator('.world-shell')).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForFunction(() => Boolean((window as unknown as { __virtualIndoreLocal?: unknown }).__virtualIndoreLocal));
  await page.waitForTimeout(1200);
}

async function register(page: Page, name: string, email: string) {
  await page.goto('/');
  await page.getByRole('button', { name: /Create your profile/i }).click();
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('VirtualIndore123!');
  await page.getByRole('button', { name: /Create account/i }).click();
  await expect(page.getByRole('heading', { name: /Build your Virtual Indore identity/i })).toBeVisible();
  await page.getByLabel('Professional headline').fill('Software Engineer · React and Node.js');
  await page.getByLabel('Role').fill('Software Engineer');
  await page.getByLabel('Company / status').fill('NovaStack');
  await page.getByLabel('Skills').fill('React, Node.js, TypeScript');
  await page.getByRole('button', { name: /Save and enter city/i }).click();
  await expect(page.locator('.world-shell')).toBeVisible();
  await page.waitForFunction(() => Boolean((window as unknown as { __virtualIndoreLocal?: unknown }).__virtualIndoreLocal));
  await page.waitForTimeout(1000);
}

async function openPeople(page: Page) {
  await page.locator('.hud-actions').getByRole('button', { name: /People/i }).click();
  await expect(page.getByRole('heading', { name: 'People in Indore' })).toBeVisible();
}

async function findPerson(page: Page, name: string) {
  await openPeople(page);
  await page.getByPlaceholder('Search name, company or skill').fill(name);
  const card = page.locator('.person-card').filter({ hasText: name }).first();
  await expect(card).toBeVisible();
  return card;
}

test('guest enters Rajwada, W moves away from camera, stop is emitted, screenshots and renderer stats are captured', async ({ page }) => {
  await enterGuest(page);
  const start = await localMovement(page);
  expect(start.district).toBe('rajwada');
  expect(Math.hypot(start.position[0], start.position[2] - 18)).toBeGreaterThan(5.35);

  await capture(page, 'rajwada-spawn.png');
  const beforeD = await localMovement(page);
  await page.keyboard.down('d');
  await page.waitForTimeout(700);
  await page.keyboard.up('d');
  const afterD = await localMovement(page);
  expect(afterD.position[0]).toBeGreaterThan(beforeD.position[0] + 1);
  await page.keyboard.down('a');
  await page.waitForTimeout(700);
  await page.keyboard.up('a');
  await page.keyboard.down('w');
  await page.waitForTimeout(900);
  const moving = await localMovement(page);
  await page.keyboard.up('w');
  await page.waitForTimeout(350);
  const stopped = await localMovement(page);

  expect(moving.moving).toBe(true);
  expect(moving.position[2]).toBeGreaterThan(start.position[2] + 2);
  expect(stopped.moving).toBe(false);
  expect(stopped.speed).toBe(0);

  await capture(page, 'rajwada-after-walk.png');
  const stats = await page.evaluate(() => {
    const renderer = (window as unknown as {
      __virtualIndoreRenderer?: { info: { render: { calls: number; triangles: number }; memory: { geometries: number; textures: number } } };
    }).__virtualIndoreRenderer;
    return renderer ? {
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
    } : null;
  });
  console.log('RAJWADA_RENDERER_STATS', JSON.stringify(stats));
  expect(stats).not.toBeNull();
  expect(stats!.drawCalls).toBeLessThan(300);
});

test('two browsers see each other move and stop, connect, message, then block hides presence', async ({ browser }: { browser: Browser }) => {
  const suffix = Date.now();
  const contextA = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  const contextB = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  const nameA = `Asha Tester ${suffix}`;
  const nameB = `Rohan Tester ${suffix}`;

  await register(pageA, nameA, `asha-${suffix}@example.test`);
  await register(pageB, nameB, `rohan-${suffix}@example.test`);

  // B should see A in the directory as online; A walks and then stops.
  const cardForA = await findPerson(pageB, nameA);
  await expect(cardForA).toContainText('In city now');
  await pageB.keyboard.press('Escape');

  const before = await localMovement(pageA);
  await pageA.keyboard.down('w');
  await pageA.waitForTimeout(800);
  await pageA.keyboard.up('w');
  await pageA.waitForTimeout(500);
  const after = await localMovement(pageA);
  expect(after.position[2]).toBeGreaterThan(before.position[2] + 1.5);
  expect(after.moving).toBe(false);

  // Connect A -> B, accept on B.
  const cardForB = await findPerson(pageA, nameB);
  await cardForB.getByRole('button', { name: /^Connect$/i }).click();
  await expect(pageA.getByText(`Connection request sent to ${nameB}.`)).toBeVisible();

  await openPeople(pageB);
  await expect(pageB.getByText('Connection requests')).toBeVisible();
  await pageB.locator('.person-card').filter({ hasText: nameA }).getByRole('button', { name: /Accept/i }).click();
  await expect(pageB.getByText('Connection accepted.')).toBeVisible();

  // Message B -> A and verify A receives it.
  const connectedCard = await findPerson(pageB, nameA);
  await connectedCard.getByRole('button', { name: /Message/i }).click();
  await pageB.getByPlaceholder('Write a professional message...').fill('Hello from the Playwright two-browser test.');
  await pageB.getByRole('button', { name: 'Send message' }).click();
  await expect(pageB.getByText('Hello from the Playwright two-browser test.')).toBeVisible();

  await pageA.locator('.hud-actions').getByRole('button', { name: /Messages/i }).click();
  await pageA.locator('.conversation-list-item').filter({ hasText: nameB }).click();
  await expect(pageA.getByText('Hello from the Playwright two-browser test.')).toBeVisible();
  await capture(pageA, 'two-browser-message.png');

  // Block B from A; B must disappear from A's directory/presence.
  pageA.once('dialog', (dialog) => dialog.accept());
  const blockCard = await findPerson(pageA, nameB);
  await blockCard.getByRole('button', { name: /View profile/i }).click();
  await pageA.getByRole('button', { name: /Block/i }).click();
  await expect(pageA.getByText(`${nameB} has been blocked.`)).toBeVisible();
  await openPeople(pageA);
  await pageA.getByPlaceholder('Search name, company or skill').fill(nameB);
  await expect(pageA.getByText('No professionals found')).toBeVisible();
  await capture(pageA, 'after-block.png');

  await contextA.close();
  await contextB.close();
});

test('2D list mode exposes networking without a canvas and Referral Hour is reachable', async ({ page }) => {
  await enterGuest(page);
  await page.getByRole('button', { name: /2D list/i }).click();
  await expect(page.locator('.list-shell')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.locator('.list-header').getByRole('button', { name: /Referral Hour/i }).click();
  await expect(page.getByRole('heading', { name: 'Referral Hour' })).toBeVisible();
  await expect(page.getByText(/Vijay Nagar corporate district/i)).toBeVisible();
  await capture(page, 'list-mode-referral-hour.png');
});
