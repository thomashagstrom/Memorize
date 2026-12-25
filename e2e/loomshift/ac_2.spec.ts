import { test, expect } from '@playwright/test';

test('ac_2 the Play button is visible on the start screen as the large primary button', async ({ page }) => {
  await page.goto('/');
  const play = page.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeVisible();
  await expect(play).toHaveClass(/btn-primary/);
  await expect(play).toHaveClass(/btn-lg/);
});
