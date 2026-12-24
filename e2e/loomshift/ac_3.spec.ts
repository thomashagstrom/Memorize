import { test, expect } from '@playwright/test';

test('ac_3 level and score stay visible at the top during a round', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByTestId('status-bar')).toContainText('Round 1');
  await expect(page.getByTestId('current-score')).toBeVisible();
  await expect(page.getByTestId('current-score')).toContainText('Score:');
  await expect(page.getByTestId('status-bar')).toBeInViewport();
  await expect(page.getByTestId('current-score')).toBeInViewport();
});
