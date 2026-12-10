// Carica un PNG 1x1 in memoria nel dropzone: tutte le API sono mockate (nessun upload reale).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
export default async (page) => {
  await page.getByRole('tab', { name: 'File' }).click();
  await page.locator('[data-testid=file-input]').setInputFiles({ name: 'scontrino-test.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForTimeout(Number(process.env.SET_WAIT || 5000));
};
