import { useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addDays, addMonths } from "@/lib/analytics";
import { formatDayRange, formatPeriodKey } from "@/lib/shared/format";
import { Button, DateField, Field, Select, Txt } from "./components";
import { Icon } from "./icons";
import { useTheme } from "./theme";
import { alpha, tokens } from "./tokens";

// ---------------------------------------------------------------- periodo (come la web: PeriodBar)

type Range = { from: string; to: string };
const QUICK = [1, 3, 6, 12] as const;
const QUICK_LABEL: Record<number, string> = { 1: "1 mese", 3: "3 mesi", 6: "6 mesi", 12: "1 anno" };

const monthEnd = (month: string) => addDays(`${addMonths(month, 1)}-01`, -1);
const monthIndex = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
const isWhole = ({ from, to }: Range) => from.endsWith("-01") && to === monthEnd(to.slice(0, 7));
const spanned = (r: Range) => Math.max(1, monthIndex(r.to) - monthIndex(r.from) + 1);
const valid = (r: Range) => Boolean(r.from && r.to && r.from <= r.to);

/** Ultimi `count` mesi fino a quello in corso compreso. */
export function quickRange(count: number, today: string): Range {
  const month = today.slice(0, 7);
  return { from: `${addMonths(month, 1 - count)}-01`, to: monthEnd(month) };
}

/** Di quanti mesi spostano le frecce: la durata del periodo; avanti si ferma al mese in corso (0 = non si può). */
export function stepMonths(r: Range, direction: -1 | 1, today: string): number {
  if (!valid(r)) return 0;
  const size = spanned(r);
  return direction === -1 ? -size : Math.min(size, monthIndex(today) - monthIndex(r.to));
}

/** Intervallo spostato di `delta` mesi: mesi interi restano interi, altrimenti i giorni si limitano al mese. */
export function shiftRange(r: Range, delta: number): Range {
  if (isWhole(r)) return { from: `${addMonths(r.from.slice(0, 7), delta)}-01`, to: monthEnd(addMonths(r.to.slice(0, 7), delta)) };
  const move = (day: string) => {
    const key = addMonths(day.slice(0, 7), delta);
    return `${key}-${String(Math.min(Number(day.slice(8)), Number(monthEnd(key).slice(8)))).padStart(2, "0")}`;
  };
  return { from: move(r.from), to: move(r.to) };
}

const shortMonth = (key: string) => {
  const text = formatPeriodKey(key, "short").replace(/\s?\d{2}$/, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** "Dicembre 2026", "Ott – Dic 2026", "5 – 20 dic 2026"; "Date personalizzate" senza date valide. */
export function periodTitle(r: Range): string {
  if (!valid(r)) return "Date personalizzate";
  if (isWhole(r)) {
    const [from, to] = [r.from.slice(0, 7), r.to.slice(0, 7)];
    if (from === to) {
      const text = formatPeriodKey(to);
      return text.charAt(0).toUpperCase() + text.slice(1);
    }
    return from.slice(0, 4) === to.slice(0, 4)
      ? `${shortMonth(from)} – ${shortMonth(to)} ${to.slice(0, 4)}`
      : `${shortMonth(from)} ${from.slice(0, 4)} – ${shortMonth(to)} ${to.slice(0, 4)}`;
  }
  return formatDayRange(r.from, r.to).replace(/\s*–\s*/, " – ");
}

// ---------------------------------------------------------------- barra e pannello

type Draft = { from: string; to: string; store: string | null; category: string | null };

/** Tre linee decrescenti, 18px (icona "filtri" della web). */
function FilterIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 18, height: 18, justifyContent: "center", gap: 3 }}>
      {[16, 11, 6].map((w) => <View key={w} style={{ width: w, height: 2, borderRadius: 1, backgroundColor: color, alignSelf: "center" }} />)}
    </View>
  );
}

/**
 * Barra del periodo (frecce + titolo) e pulsante "Filtri" con il pannello sotto la barra, sopra i
 * contenuti. Le scelte sono una bozza finché non si preme "Applica"; indietro o un tocco fuori la
 * scartano. Il pannello è in un Modal: su Android un figlio assoluto fuori dai bordi non riceve i tocchi.
 */
export function PeriodBar({
  today, range, store, category, stores, categoryOptions, onApply,
}: {
  today: string;
  range: Range;
  store: string | null;
  category: string | null;
  stores: string[];
  categoryOptions: { value: string; label: string }[];
  onApply: (next: Draft) => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const barRef = useRef<ComponentRef<typeof View>>(null);
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const firstRef = useRef<ComponentRef<typeof Pressable>>(null);
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(0);
  const [draft, setDraft] = useState<Draft>({ ...range, store, category });
  const activeFilters = (store ? 1 : 0) + (category ? 1 : 0);
  const previous = stepMonths(range, -1, today);
  const next = stepMonths(range, 1, today);

  const focus = (ref: RefObject<object | null>) => {
    const tag = ref.current ? findNodeHandle(ref.current as never) : null;
    if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
  };
  const close = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) setTimeout(() => focus(triggerRef), 100);
  };
  const toggle = () => {
    if (open) return close(true);
    setDraft({ ...range, store, category });
    barRef.current?.measureInWindow((_x, y, _w, h) => {
      setTop(y + h + 8);
      setOpen(true);
    });
  };
  useEffect(() => {
    if (open) setTimeout(() => focus(firstRef), 150);
  }, [open]);

  const move = (direction: -1 | 1) => {
    const delta = stepMonths(range, direction, today);
    if (delta === 0) return;
    onApply({ ...shiftRange(range, delta), store, category });
  };

  const invalid = Boolean(draft.from && draft.to && draft.from > draft.to);
  const quick = QUICK.findIndex((n) => {
    const q = quickRange(n, today);
    return draft.from === q.from && draft.to === q.to;
  });
  const storeList = draft.store && !stores.includes(draft.store) ? [draft.store, ...stores] : stores;
  const apply = () => {
    if (invalid) return;
    onApply(draft);
    close(true);
  };
  const arrow = (dir: -1 | 1, disabled: boolean) => (
    <Pressable
      accessibilityRole="button" accessibilityLabel={dir === -1 ? "Mese precedente" : "Mese successivo"}
      accessibilityState={{ disabled }} disabled={disabled} onPress={() => move(dir)}
      style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : 1 }}
    >
      <Icon name={dir === -1 ? "chevron-left" : "chevron-right"} size={20} color={t.mutedForeground} />
    </Pressable>
  );
  const panelWidth = Math.min(600, width - 32);

  return (
    <View ref={barRef} collapsable={false} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1 }}>
        {arrow(-1, previous === 0)}
        <Txt size="xl" weight="bold" tracking="tight" accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1, fontSize: 21, lineHeight: 28 }}>
          {periodTitle(range)}
        </Txt>
        {arrow(1, next <= 0)}
      </View>
      <View ref={triggerRef} collapsable={false}>
        <Pressable
          accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={toggle}
          style={{
            height: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: t.border, backgroundColor: t.card,
            flexDirection: "row", alignItems: "center", gap: 8,
          }}
        >
          <FilterIcon color={t.foreground} />
          <Txt weight="medium" style={{ fontSize: 15 }}>{activeFilters > 0 ? `Filtri · ${activeFilters}` : "Filtri"}</Txt>
        </Pressable>
      </View>

      <Modal transparent visible={open} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close(true)}>
        {/* Un tocco fuori chiude e scarta la bozza. */}
        <Pressable accessibilityLabel="Chiudi i filtri" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => close(false)} />
        <View
          accessibilityViewIsModal accessibilityLabel="Filtri"
          style={{
            position: "absolute", top: Math.min(top, height - insets.bottom - 120), right: 16, width: panelWidth, padding: 20, gap: 16,
            backgroundColor: t.card, borderRadius: 20, borderWidth: 1, borderColor: t.border,
            boxShadow: "0 18px 48px rgba(30,41,59,0.22)",
          }}
        >
          <View
            accessibilityRole="radiogroup" accessibilityLabel="Scorciatoie del periodo"
            style={{ flexDirection: "row", gap: 4, padding: 4, borderRadius: 26, backgroundColor: t.soft }}
          >
            {QUICK.map((n, i) => (
              <Pressable
                key={n} ref={i === 0 ? firstRef : undefined} accessibilityRole="button"
                accessibilityState={{ selected: quick === i }}
                onPress={() => setDraft({ ...draft, ...quickRange(n, today) })}
                style={{
                  flex: 1, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
                  backgroundColor: quick === i ? t.background : "transparent",
                }}
              >
                <Txt size="sm" weight={quick === i ? "bold" : "normal"} numberOfLines={1}>{QUICK_LABEL[n]}</Txt>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <DateField label="Dal" value={draft.from} onChange={(from) => setDraft({ ...draft, from })} look="form" style={{ flex: 1 }} />
            <DateField
              label="Al" value={draft.to} onChange={(to) => setDraft({ ...draft, to })} look="form" style={{ flex: 1 }}
              error={invalid ? "La data finale è prima di quella iniziale." : null} invalid={invalid}
            />
          </View>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Field label="Negozio" style={{ flex: 1 }}>
              {(c) => (
                <Select
                  {...c} look="card" value={draft.store ?? ""}
                  options={[{ value: "", label: "Tutti i negozi" }, ...storeList.map((s) => ({ value: s, label: s }))]}
                  onChange={(v) => setDraft({ ...draft, store: v || null })}
                />
              )}
            </Field>
            <Field label="Categoria" style={{ flex: 1 }}>
              {(c) => (
                <Select
                  {...c} look="card" value={draft.category ?? ""}
                  options={[{ value: "", label: "Tutte le categorie" }, ...categoryOptions]}
                  onChange={(v) => setDraft({ ...draft, category: v || null })}
                />
              )}
            </Field>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <Pressable
              accessibilityRole="button" onPress={() => setDraft({ ...quickRange(1, today), store: null, category: null })}
              style={{ height: 44, justifyContent: "center", paddingHorizontal: 8 }}
            >
              <Txt size="sm" tone="muted">Togli i filtri</Txt>
            </Pressable>
            <Button px={24} radius={22} style={{ height: 44 }} disabled={invalid} onPress={apply}>Applica</Button>
          </View>
        </View>
      </Modal>
    </View>
  );
}
