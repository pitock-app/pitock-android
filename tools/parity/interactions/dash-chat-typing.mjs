import { mockChat, open } from './dash-chat-lib.mjs';
export default async (page) => { await mockChat(page); await open(page); await page.fill('#chat-input', 'Quanto ho speso a dicembre?'); await page.waitForTimeout(400); };
