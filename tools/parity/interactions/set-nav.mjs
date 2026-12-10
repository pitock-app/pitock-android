// SET_NAVS = "AI,Consumi,Account" link della SettingsNav da percorrere (solo navigazione).
export default async (page) => {
  for (const n of (process.env.SET_NAVS || '').split(',').filter(Boolean)) {
    await page.locator('nav[aria-label] a', { hasText: n }).first().click();
    await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(900);
  }
};
