import { mockChat, open, ask } from './dash-chat-lib.mjs';
export default async (page) => { await mockChat(page, 'error'); await open(page); await ask(page, 'Quanto ho speso a dicembre?'); await page.waitForTimeout(1500); };
