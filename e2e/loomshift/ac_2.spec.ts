import { test, expect } from '@playwright/test';

for (const vp of [{ width: 360, height: 640 }, { width: 414, height: 800 }]) {
  test(`ac_2 grid cells are square and at least the theme tap size at ${vp.width}x${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await page.goto('/');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    const cell = page.getByRole('button', { name: 'Cell 1', exact: true });
    await expect(cell).toBeVisible();
    const tap = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.width = 'var(--tap-target)';
      document.body.appendChild(probe);
      const w = probe.getBoundingClientRect().width;
      probe.remove();
      return w;
    });
    const box = await cell.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box!.width - box!.height)).toBeLessThanOrEqual(1);
    expect(box!.width).toBeGreaterThanOrEqual(tap - 0.5);
    expect(box!.height).toBeGreaterThanOrEqual(tap - 0.5);
  });
}
