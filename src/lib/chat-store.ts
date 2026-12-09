import { useSyncExternalStore } from "react";
import { api, type Schemas } from "./api";
import { unwrap } from "./client";
import { errorMessage } from "./errors";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  grounded?: boolean;
  charts?: Schemas["ChatChart"][];
}
interface ChatState {
  messages: ChatMessage[];
  busy: boolean;
  error: string | null;
}

export const MAX_CHARS = 2000;
const MAX_MESSAGES = 20;
const EMPTY: ChatState = { messages: [], busy: false, error: null };

let state = EMPTY;
/** Cambia a ogni azzeramento: una risposta arrivata dopo l'uscita viene scartata. */
let conversation = 0;
const listeners = new Set<() => void>();
function set(next: ChatState) {
  state = next;
  listeners.forEach((listener) => listener());
}

async function send(messages: ChatMessage[]) {
  const current = conversation;
  set({ messages, busy: true, error: null });
  try {
    const res = await unwrap(
      api.POST("/v1/chat", {
        body: {
          messages: messages.slice(-MAX_MESSAGES).map(({ role, content }) => ({
            role,
            content: content.slice(0, MAX_CHARS),
          })),
        },
      }),
    );
    if (current !== conversation) return;
    const { answer, grounded, charts } = res;
    set({
      messages: [...messages, { role: "assistant", content: answer, grounded, charts }],
      busy: false,
      error: null,
    });
  } catch (err) {
    if (current === conversation) set({ messages, busy: false, error: errorMessage(err) });
  }
}

export const useChat = Object.assign(
  () =>
    useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => state,
    ),
  {
    ask: (text: string) => {
      const content = text.trim();
      if (content && !state.busy) void send([...state.messages, { role: "user", content }]);
    },
    retry: () => {
      if (!state.busy && state.messages.at(-1)?.role === "user") void send(state.messages);
    },
    clear: () => {
      conversation += 1;
      set(EMPTY);
    },
  },
);
