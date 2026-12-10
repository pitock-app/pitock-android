// SET_TAB = nome del tab (role=tab) da aprire; SET_TABS = "A,B,C" per percorrerli (video).
export default async (page) => {
  const tabs = (process.env.SET_TABS || process.env.SET_TAB || '').split(',').filter(Boolean);
  for (const n of tabs) { await page.getByRole('tab', { name: n }).click(); await page.waitForTimeout(900); }
};
