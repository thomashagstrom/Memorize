import { test, expect } from '@playwright/test';

test('ac_1 start screen, game screen and leaderboard all load with their main controls', async ({ page }) => {
  await page.goto('/');
  const play = page.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeVisible();
  await play.click();
  await expect(page.getByText('Round 1')).toBeVisible();
  await page.goto('/leaderboard');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
