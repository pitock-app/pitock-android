import type { Session } from "@supabase/supabase-js";
import { QueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useChat } from "./chat-store";
import { ApiError } from "./errors";
import { supabase } from "./supabase";
import { uploadQueue } from "./upload-queue";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, err) =>
        count < 2 && (!(err instanceof ApiError) || err.status === 0 || err.status >= 500),
    },
  },
});

uploadQueue.setOnUploaded(() => void queryClient.invalidateQueries());

const SessionContext = createContext<{ session: Session | null; ready: boolean }>({
  session: null,
  ready: false,
});
export const useSession = () => useContext(SessionContext);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ session: Session | null; ready: boolean }>({
    session: null,
    ready: false,
  });
  const userId = useRef<string | null>(null);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null;
      if (userId.current !== next) {
        // Cambio di utente o uscita: niente dati dell'utente precedente in memoria.
        userId.current = next;
        queryClient.clear();
        uploadQueue.clear();
        useChat.clear();
      }
      setState({ session, ready: true });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <SessionContext value={state}>{children}</SessionContext>;
}
