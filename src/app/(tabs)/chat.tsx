import { useState } from "react";
import { Button, Card, ErrorText, Field, Loading, PageHeader, Screen, Txt } from "@/ui/components";
import { Bars, LineChart, Pie } from "@/ui/charts";
import type { Schemas } from "@/lib/api";
import { MAX_CHARS, useChat } from "@/lib/chat-store";

const EXAMPLES = [
  "Quanto ho speso questo mese?",
  "In quale negozio spendo di più?",
  "Come è cambiata la spesa alimentare?",
];

function Chart({ chart }: { chart: Schemas["ChatChart"] }) {
  const points = chart.points.map((p, i) => ({ key: String(i), label: p.label, value: p.value }));
  return (
    <>
      <Txt bold>{chart.title}</Txt>
      {chart.type === "pie" ? (
        <Pie points={points} />
      ) : (
        <>
          {chart.type === "line" && points.length ? (
            <LineChart label={chart.title} values={points.map((p) => p.value)} />
          ) : null}
          <Bars points={points} />
        </>
      )}
    </>
  );
}

export default function Chat() {
  const { messages, busy, error } = useChat();
  const [text, setText] = useState("");
  const send = () => {
    if (!text.trim() || busy) return;
    useChat.ask(text);
    setText("");
  };
  return (
    <Screen>
      <PageHeader
        title="Chiedi a Pitock"
        description="Domande sulle tue spese. I numeri vengono dai tuoi scontrini."
      />
      {messages.length === 0 ? (
        <Card title="Prova a chiedere:">
          {EXAMPLES.map((q) => (
            <Button key={q} kind="secondary" title={q} onPress={() => useChat.ask(q)} />
          ))}
        </Card>
      ) : null}
      {messages.map((m, i) => (
        <Card key={i} title={m.role === "user" ? "Tu" : "Pitock"}>
          <Txt selectable>{m.content}</Txt>
          {m.grounded === false ? (
            <Txt size={13} tone="warn">Risposta di ripiego: i numeri non erano verificabili.</Txt>
          ) : null}
          {m.charts?.map((chart, c) => <Chart key={c} chart={chart} />)}
        </Card>
      ))}
      {busy ? <Loading label="Pitock sta controllando i tuoi dati…" /> : null}
      {error ? (
        <>
          <ErrorText error={error} />
          <Button kind="secondary" title="Riprova" onPress={useChat.retry} />
        </>
      ) : null}
      <Field
        label="La tua domanda" value={text} onChangeText={setText} maxLength={MAX_CHARS} multiline
      />
      <Button kind="brand" title="Invia" disabled={busy || !text.trim()} onPress={send} />
      {messages.length ? (
        <Button kind="secondary" title="Nuova conversazione" onPress={useChat.clear} />
      ) : null}
    </Screen>
  );
}
