import { test, expect } from '@playwright/test';

test('ac_4 rotating the phone keeps grid and controls visible without restarting the round', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cell 1', exact: true })).toBeVisible();

  await page.setViewportSize({ width: 640, height: 360 });
  await expect(page.getByTestId('status-bar')).toContainText('Round 1');
  await expect(page.getByTestId('current-score')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cell 1', exact: true })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.setViewportSize({ width: 360, height: 640 });
  await expect(page.getByTestId('status-bar')).toContainText('Round 1');
  await expect(page.getByRole('button', { name: 'Cell 1', exact: true })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
