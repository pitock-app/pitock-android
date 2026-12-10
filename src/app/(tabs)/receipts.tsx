import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import Animated from "react-native-reanimated";
import { api, type Schemas } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { config } from "@/lib/config";
import { categories, receiptSources, receiptStatuses } from "@/lib/shared/enums";
import { formatCurrency, formatDate } from "@/lib/shared/format";
import { resolvePeriod, type PeriodPreset } from "@/lib/shared/period";
import { ReceiptStatusBadge, SourceBadge } from "@/ui/badges";
import {
  Button, DateField, EmptyState, ErrorState, Field, Input, PageHeader, Row, Screen, Select, Skeleton,
  Spinner, Txt,
} from "@/ui/components";
import { Icon } from "@/ui/icons";
import { CATEGORY_LABEL, RECEIPT_SOURCE_LABEL, RECEIPT_STATUS_LABEL } from "@/ui/labels";
import { TRANSITION } from "@/ui/motion";
import { useTheme } from "@/ui/theme";
import { tokens } from "@/ui/tokens";

type Item = Schemas["ReceiptListItem"];
const SOURCE_ICON = { camera: "camera", file: "file-text", manual: "pen-line" } as const;
const PERIODS: { value: PeriodPreset; label: string }[] = [
  { value: "all", label: "Tutto" },
  { value: "this-month", label: "Questo mese" },
  { value: "last-month", label: "Mese scorso" },
  { value: "last-12-months", label: "Ultimi 12 mesi" },
  { value: "this-year", label: "Quest'anno" },
  { value: "custom", label: "Personalizzato" },
];
const withAll = <T extends string>(label: string, values: readonly T[], names: Record<T, string>) => [
  { value: "", label },
  ...values.map((value) => ({ value: value as string, label: names[value] })),
];

type Filters = {
  period: PeriodPreset;
  from: string;
  to: string;
  category: string;
  status: string;
  source: string;
};
const NO_FILTERS: Filters = { period: "all", from: "", to: "", category: "", status: "", source: "" };

/** safeFileUrl della web: solo URL firmati del bucket `receipts` del nostro Supabase. */
function safeFileUrl(url: string | null | undefined) {
  try {
    const u = new URL(url ?? "");
    const ok = u.origin === new URL(config.supabaseUrl).origin && u.pathname.startsWith("/storage/v1/object/sign/receipts/") && !u.username && !u.password;
    return ok ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** ReceiptThumbnail: 48 r10 con bordo, miniatura o icona della sorgente. */
function Thumbnail({ item }: { item: Item }) {
  const t = useTheme();
  const [failed, setFailed] = useState(false);
  const url = safeFileUrl(item.thumbnailUrl);
  return (
    <View
      style={{
        width: 48, height: 48, borderRadius: tokens.radius.lg, borderWidth: 1, borderColor: t.border,
        backgroundColor: t.soft, alignItems: "center", justifyContent: "center", overflow: "hidden",
      }}
    >
      {url && !failed ? (
        // L'URL firmato cambia ogni volta: la cache usa l'id e resta solo in memoria.
        <Image
          source={{ uri: url, cacheKey: item.id }}
          cachePolicy="memory"
          contentFit="cover"
          onError={() => setFailed(true)}
          style={{ width: "100%", height: "100%" }}
        />
      ) : (
        <Icon name={SOURCE_ICON[item.source]} size={20} color={t.mutedForeground} />
      )}
    </View>
  );
}

function ReceiptRow({ item }: { item: Item }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push({ pathname: "/receipt/[id]", params: { id: item.id } })}
      style={{
        flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: tokens.radius.xl,
        borderWidth: 1, borderColor: t.border, backgroundColor: t.card,
      }}
    >
      <Thumbnail item={item} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <Txt weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>
            {item.merchantName?.trim() || "Esercente non indicato"}
          </Txt>
          <Txt weight="semibold" style={{ flexShrink: 0, fontVariant: ["tabular-nums"] }}>
            {item.total === null ? "—" : formatCurrency(item.total, item.currency ?? "EUR")}
          </Txt>
        </View>
        <Txt size="xs" tone="muted">
          {formatDate(item.purchasedAt ?? item.createdAt)} · {item.category ? CATEGORY_LABEL[item.category] : "—"}
        </Txt>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <SourceBadge source={item.source} />
          <ReceiptStatusBadge status={item.status} />
        </View>
      </View>
      <Icon name="chevron-right" size={16} color={t.mutedForeground} />
    </Pressable>
  );
}

export default function Receipts() {
  const t = useTheme();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const set = (patch: Partial<Filters>) => setFilters((old) => ({ ...old, ...patch }));
  const filtered = Boolean(q || filters.period !== "all" || filters.category || filters.status || filters.source);
  const rangeInvalid = filters.period === "custom" && !!filters.from && !!filters.to && filters.from > filters.to;
  const range = rangeInvalid ? {} : resolvePeriod(filters.period, { from: filters.from, to: filters.to });

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const list = useInfiniteQuery({
    queryKey: ["receipts", q, range, filters.category, filters.status, filters.source],
    initialPageParam: undefined as string | undefined,
    placeholderData: keepPreviousData,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/receipts", {
          signal,
          params: {
            query: {
              limit: 20,
              cursor: pageParam,
              q: q || undefined,
              from: range.from,
              to: range.to,
              category: (filters.category || undefined) as Schemas["Category"] | undefined,
              status: (filters.status || undefined) as Schemas["ReceiptStatus"] | undefined,
              source: (filters.source || undefined) as Schemas["ReceiptSource"] | undefined,
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    // Finché una lettura è in corso l'elenco si aggiorna da solo.
    refetchInterval: (query) =>
      query.state.data?.pages.some((p) =>
        p.items.some((i) => i.status === "uploaded" || i.status === "processing"),
      )
        ? 3000
        : false,
  });

  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const reset = () => {
    setFilters(NO_FILTERS);
    setSearch("");
    setQ("");
  };

  let content;
  if (list.isPending) {
    content = (
      <View accessibilityRole="progressbar" accessibilityLabel="Caricamento…" style={{ gap: 8 }}>
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} height={64} radius={tokens.radius.xl} />)}
      </View>
    );
  } else if (list.isError && items.length === 0) {
    content = (
      <ErrorState description="Non è stato possibile caricare gli scontrini." onRetry={() => void list.refetch()} />
    );
  } else if (items.length === 0) {
    content = filtered ? (
      <EmptyState
        icon="search-x"
        title="Nessuno scontrino con questi filtri"
        description="Prova a cambiare i filtri o ad azzerarli."
        action={<Button variant="outline" style={{ height: 44 }} onPress={reset}>Azzera filtri</Button>}
      />
    ) : (
      <EmptyState
        icon="receipt"
        title="Nessuno scontrino"
        description="Aggiungi il primo scontrino con una foto, un file o a mano."
        action={
          <Button brand icon="plus" style={{ height: 44 }} onPress={() => router.push("/add")}>
            Aggiungi scontrino
          </Button>
        }
      />
    );
  } else {
    content = (
      <>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
          {list.isPlaceholderData ? (
            <>
              <Spinner size={16} color={t.mutedForeground} />
              <Txt size="sm" tone="muted">Caricamento…</Txt>
            </>
          ) : (
            <Txt size="sm" tone="muted">{items.length === 1 ? "1 scontrino" : `${items.length} scontrini`}</Txt>
          )}
        </View>
        <Animated.View style={[{ gap: 8, opacity: list.isPlaceholderData ? 0.6 : 1 }, TRANSITION.all]}>
          {items.map((item) => <ReceiptRow key={item.id} item={item} />)}
        </Animated.View>
        <View style={{ marginTop: 16, alignItems: "center", gap: 8 }}>
          {list.isFetchNextPageError ? (
            <Txt size="sm" tone="danger" accessibilityRole="alert">Non è stato possibile caricare altri scontrini.</Txt>
          ) : null}
          {list.hasNextPage ? (
            <Button
              variant="outline" style={{ height: 44 }} busy={list.isFetchingNextPage}
              onPress={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? "Caricamento…" : "Carica altri"}
            </Button>
          ) : null}
        </View>
      </>
    );
  }

  return (
    <Screen gap={0} onRefresh={() => list.refetch()}>
      <View style={{ marginBottom: 24 }}>
        <PageHeader title="Scontrini" description="Tutti i tuoi scontrini." />
      </View>
      <View accessibilityLabel="Filtri degli scontrini" style={{ marginBottom: 16, gap: 12 }}>
        <Field label="Cerca esercente">
          {(c) => (
            <View>
              <View pointerEvents="none" style={{ position: "absolute", left: 12, top: 14, zIndex: 1 }}>
                <Icon name="search" size={16} color={t.mutedForeground} />
              </View>
              <Input
                {...c} height={44} value={search} onChangeText={setSearch} maxLength={100}
                placeholder="Es. Esselunga" returnKeyType="search" autoComplete="off" autoCorrect={false}
                inputStyle={{ paddingLeft: 36, paddingRight: 26 }}
              />
              {search ? (
                <Pressable
                  accessibilityLabel="Cancella" hitSlop={12} onPress={() => setSearch("")}
                  style={{ position: "absolute", right: 11, top: 13.5 }}
                >
                  {/* pulsante di annullamento di input type=search in Chrome */}
                  <Icon name="x" size={17} strokeWidth={2.5} color="rgb(53, 89, 152)" />
                </Pressable>
              ) : null}
            </View>
          )}
        </Field>
        <Row>
          <Field label="Periodo">
            {(c) => (
              <Select
                {...c} value={filters.period} options={PERIODS}
                onChange={(period) => set({ period, from: "", to: "" })}
              />
            )}
          </Field>
          <Field label="Categoria">
            {(c) => (
              <Select
                {...c} value={filters.category} options={withAll("Tutte", categories, CATEGORY_LABEL)}
                onChange={(category) => set({ category })}
              />
            )}
          </Field>
        </Row>
        <Row>
          <Field label="Stato">
            {(c) => (
              <Select
                {...c} value={filters.status} options={withAll("Tutti", receiptStatuses, RECEIPT_STATUS_LABEL)}
                onChange={(status) => set({ status })}
              />
            )}
          </Field>
          <Field label="Sorgente">
            {(c) => (
              <Select
                {...c} value={filters.source} options={withAll("Tutte", receiptSources, RECEIPT_SOURCE_LABEL)}
                onChange={(source) => set({ source })}
              />
            )}
          </Field>
        </Row>
        {filters.period === "custom" ? (
          <Row>
            <DateField label="Dal" value={filters.from} onChange={(from) => set({ from })} />
            <DateField
              label="Al" value={filters.to} onChange={(to) => set({ to })}
              error={rangeInvalid ? "La data finale è precedente a quella iniziale." : undefined}
            />
          </Row>
        ) : null}
        {filtered ? (
          <Button variant="ghost" icon="x" style={{ height: 44, alignSelf: "flex-start" }} onPress={reset}>
            Azzera filtri
          </Button>
        ) : null}
      </View>
      {content}
    </Screen>
  );
}
