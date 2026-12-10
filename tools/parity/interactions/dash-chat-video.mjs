// Apri, domanda mockata, risposta, chiudi con Escape (la conversazione resta solo in memoria).
import { mockChat, open, ask, scrollPanel } from './dash-chat-lib.mjs';
export default async (page) => {
  await mockChat(page); await page.waitForTimeout(800); await open(page); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /^Quanto ho speso di carne/ }).click(); await page.waitForTimeout(2500);
  await scrollPanel(page, 'end'); await page.waitForTimeout(1000);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
};
