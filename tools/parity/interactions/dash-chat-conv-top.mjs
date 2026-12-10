import { mockChat, open, ask, scrollPanel } from './dash-chat-lib.mjs';
export default async (page) => { await mockChat(page); await open(page); await ask(page, 'Quanto ho speso a dicembre?'); await page.waitForTimeout(2500); await scrollPanel(page, 'top'); await page.waitForTimeout(500); };
