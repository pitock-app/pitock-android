import { useInfiniteQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, TextInput, View } from "react-native";
import {
  Badge, Button, DateField, EmptyState, ErrorCard, Loading, PageHeader, Row, Txt, useContentInsets, useScrollToTopOnTabPress, type Scrollable,
} from "@/ui/components";
import { SelectField } from "@/ui/dash";
import { resolvePeriod, type DateRange } from "@/lib/shared/period";
import { Icon } from "@/ui/icons";
import { useTheme } from "@/ui/theme";
import { api, type Schemas } from "@/lib/api";
import { unwrap } from "@/lib/client";
import {
  capitalize, CATEGORIES, formatDate, money, SOURCE_LABEL, STATUS_LABEL,
} from "@/lib/format";

type Filters = {
  from: string;
  to: string;
  status: Schemas["ReceiptStatus"] | null;
  category: Schemas["Category"] | null;
  source: Schemas["ReceiptSource"] | null;
};
const SOURCE_ICON = { camera: "camera", file: "file", manual: "pencil" } as const;
const NO_FILTERS: Filters = { from: "", to: "", status: null, category: null, source: null };
const PERIODS = [
  { value: "this-month", label: "Questo mese" },
  { value: "last-month", label: "Mese scorso" },
  { value: "last-12-months", label: "Ultimi 12 mesi" },
  { value: "this-year", label: "Quest'anno" },
  { value: "custom", label: "Personalizzato" },
] as const;
type Preset = (typeof PERIODS)[number]["value"];

export default function Receipts() {
  const t = useTheme();
  const contentInsets = useContentInsets();
  const listRef = useRef<Scrollable>(null);
  useScrollToTopOnTabPress(listRef);
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [preset, setPreset] = useState<Preset | null>(null);
  const active = Object.values(filters).filter(Boolean).length;
  const change = (patch: Partial<Filters>) => setFilters((old) => ({ ...old, ...patch }));
  const choosePreset = (value: string | null) => {
    const next = value as Preset | null;
    setPreset(next);
    if (next === "custom") return;
    const range: DateRange = next ? resolvePeriod(next) : {};
    change({ from: range.from ?? "", to: range.to ?? "" });
  };

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const list = useInfiniteQuery({
    queryKey: ["receipts", q, filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/receipts", {
          signal,
          params: {
            query: {
              limit: 30,
              cursor: pageParam,
              q: q || undefined,
              from: filters.from || undefined,
              to: filters.to || undefined,
              status: filters.status ?? undefined,
              category: filters.category ?? undefined,
              source: filters.source ?? undefined,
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
        ? 4000
        : false,
  });

  return (
    <FlatList
      ref={(list) => { listRef.current = list; }}
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ ...contentInsets, gap: 10 }}
      keyboardShouldPersistTaps="handled"
      data={list.data?.pages.flatMap((p) => p.items) ?? []}
      keyExtractor={(r) => r.id}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetching) void list.fetchNextPage();
      }}
      refreshControl={
        <RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />
      }
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <PageHeader title="Scontrini" description="Tutti i tuoi scontrini." />
          <View style={{ gap: 6 }}>
            <Txt size={14} bold>Cerca esercente</Txt>
            <View
              style={{
                minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: t.input, backgroundColor: t.card,
                flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14,
              }}
            >
              <Icon name="search" size={18} color={t.muted} />
              <TextInput
                accessibilityLabel="Cerca esercente" placeholder="Es. Esselunga" placeholderTextColor={t.muted}
                value={search} onChangeText={setSearch} maxLength={100}
                style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 10 }}
              />
            </View>
          </View>
          <Row>
            <View style={{ flex: 1 }}>
              <SelectField
                label="Periodo" allLabel="Tutto" value={preset} options={[...PERIODS]}
                onChange={choosePreset}
              />
            </View>
            <View style={{ flex: 1 }}>
              <SelectField
                label="Categoria" allLabel="Tutte" value={filters.category}
                options={CATEGORIES.map((c) => ({ value: c, label: capitalize(c) }))}
                onChange={(category) => change({ category: category as Filters["category"] })}
              />
            </View>
          </Row>
          {preset === "custom" ? (
            <Row>
              <DateField label="Dal" value={filters.from} clearable onChange={(from) => change({ from })} />
              <DateField label="Al" value={filters.to} clearable onChange={(to) => change({ to })} />
            </Row>
          ) : null}
          <Row>
            <View style={{ flex: 1 }}>
              <SelectField
                label="Stato" allLabel="Tutti" value={filters.status}
                options={(["pending_upload", "uploaded", "processing", "extracted", "failed"] as const).map((v) => ({ value: v, label: STATUS_LABEL[v] }))}
                onChange={(status) => change({ status: status as Filters["status"] })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <SelectField
                label="Sorgente" allLabel="Tutte" value={filters.source}
                options={(["camera", "file", "manual"] as const).map((v) => ({ value: v, label: SOURCE_LABEL[v] }))}
                onChange={(source) => change({ source: source as Filters["source"] })}
              />
            </View>
          </Row>
          {active ? (
            <Button kind="secondary" title="Azzera filtri" onPress={() => { setFilters(NO_FILTERS); setPreset(null); }} />
          ) : null}
          {list.data ? (
            <Txt size={14} tone="muted">
              {(() => {
                const n = list.data.pages.reduce((sum, p) => sum + p.items.length, 0);
                return `${n}${list.hasNextPage ? "+" : ""} ${n === 1 ? "scontrino" : "scontrini"}`;
              })()}
            </Txt>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        list.isPending ? (
          <Loading />
        ) : list.isError ? (
          <ErrorCard error={list.error} retry={list.refetch} />
        ) : (
          <EmptyState
            icon="receipt"
            title="Nessuno scontrino"
            description={
              q || active ? "Prova a cambiare ricerca o filtri." : "Aggiungi il primo scontrino."
            }
            action={
              q || active ? null : (
                <Button kind="brand" title="Aggiungi scontrino" onPress={() => router.push("/add")} />
              )
            }
          />
        )
      }
      ListFooterComponent={
        list.isFetchingNextPage ? (
          <Loading />
        ) : list.isFetchNextPageError ? (
          <ErrorCard error={list.error} retry={list.fetchNextPage} />
        ) : undefined
      }
      renderItem={({ item: r }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: "/receipt/[id]", params: { id: r.id } })}
          style={{
            flexDirection: "row", gap: 12, alignItems: "center", padding: 14, borderRadius: 14,
            borderWidth: 1, borderColor: t.border, backgroundColor: t.card, elevation: 1,
          }}
        >
          {r.thumbnailUrl ? (
            // L'URL firmato cambia ogni volta: la cache usa l'id e resta solo in memoria.
            <Image
              source={{ uri: r.thumbnailUrl, cacheKey: r.id }}
              cachePolicy="memory"
              contentFit="cover"
              style={{ width: 44, height: 44, borderRadius: 10 }}
            />
          ) : (
            <View
              style={{
                width: 44, height: 44, borderRadius: 10, backgroundColor: t.soft,
                alignItems: "center", justifyContent: "center",
              }}
            >
              <Icon name={SOURCE_ICON[r.source]} size={20} color={t.muted} />
            </View>
          )}
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Txt style={{ flex: 1, fontWeight: "500" }} numberOfLines={1}>
                {r.merchantName ?? "Esercente non indicato"}
              </Txt>
              <Txt bold>{r.total === null ? "—" : money(r.total, r.currency ?? "EUR")}</Txt>
            </View>
            <Txt size={13} tone="muted">
              {[formatDate(r.purchasedAt ?? r.createdAt), r.category && capitalize(r.category)]
                .filter(Boolean)
                .join(" · ")}
            </Txt>
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              <Badge label={SOURCE_LABEL[r.source]} icon={SOURCE_ICON[r.source]} />
              <Badge
                label={STATUS_LABEL[r.status]}
                kind={r.status === "extracted" ? "brand" : r.status === "failed" ? "danger" : "outline"}
                icon={r.status === "extracted" ? "check" : r.status === "failed" ? "alert" : "clock"}
              />
            </View>
          </View>
          <Icon name="chevron" size={18} color={t.muted} />
        </Pressable>
      )}
    />
  );
}
