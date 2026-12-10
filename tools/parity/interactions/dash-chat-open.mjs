import { mockChat, open } from './dash-chat-lib.mjs';
export default async (page) => { await mockChat(page); await open(page); };
