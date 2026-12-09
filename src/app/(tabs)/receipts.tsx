import { useInfiniteQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import {
  Button, Card, Choice, DateField, ErrorCard, Field, Loading, Row, Txt,
} from "@/ui/components";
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
const NO_FILTERS: Filters = { from: "", to: "", status: null, category: null, source: null };

export default function Receipts() {
  const t = useTheme();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [open, setOpen] = useState(false);
  const active = Object.values(filters).filter(Boolean).length;
  const change = (patch: Partial<Filters>) => setFilters((old) => ({ ...old, ...patch }));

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
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: 16, gap: 10 }}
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
          <Field label="Cerca" value={search} onChangeText={setSearch} maxLength={100} />
          <Button
            kind="secondary"
            title={`${open ? "Chiudi" : "Apri"} i filtri${active ? ` (${active})` : ""}`}
            onPress={() => setOpen(!open)}
          />
          {open ? (
            <Card>
              <Row>
                <DateField
                  label="Dal" value={filters.from} clearable
                  onChange={(from) => change({ from })}
                />
                <DateField
                  label="Al" value={filters.to} clearable onChange={(to) => change({ to })}
                />
              </Row>
              <Choice
                label="Stato" none="Tutti" value={filters.status} labels={STATUS_LABEL}
                options={["pending_upload", "uploaded", "processing", "extracted", "failed"]}
                onChange={(status) => change({ status })}
              />
              <Choice
                label="Categoria" none="Tutte" options={CATEGORIES} value={filters.category}
                onChange={(category) => change({ category })}
              />
              <Choice
                label="Sorgente" none="Tutte" options={["camera", "file", "manual"]}
                labels={SOURCE_LABEL} value={filters.source}
                onChange={(source) => change({ source })}
              />
              {active ? (
                <Button
                  kind="secondary" title="Togli i filtri" onPress={() => setFilters(NO_FILTERS)}
                />
              ) : null}
            </Card>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        list.isPending ? (
          <Loading />
        ) : list.isError ? (
          <ErrorCard error={list.error} retry={list.refetch} />
        ) : (
          <Card title="Nessuno scontrino">
            <Txt tone="muted">
              {q || active ? "Prova a cambiare ricerca o filtri." : "Aggiungi il primo scontrino."}
            </Txt>
            {q || active ? null : (
              <Button title="Aggiungi scontrino" onPress={() => router.push("/add")} />
            )}
          </Card>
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
            flexDirection: "row", gap: 12, alignItems: "center", padding: 12, borderRadius: 14,
            borderWidth: 1, borderColor: t.border, backgroundColor: t.card,
          }}
        >
          {r.thumbnailUrl ? (
            // L'URL firmato cambia ogni volta: la cache usa l'id e resta solo in memoria.
            <Image
              source={{ uri: r.thumbnailUrl, cacheKey: r.id }}
              cachePolicy="memory"
              contentFit="cover"
              style={{ width: 48, height: 64, borderRadius: 8 }}
            />
          ) : null}
          <View style={{ flex: 1, gap: 2 }}>
            <Txt bold>{r.merchantName ?? "Senza negozio"}</Txt>
            <Txt size={13} tone="muted">
              {[
                formatDate(r.purchasedAt ?? r.createdAt),
                r.category && capitalize(r.category),
                SOURCE_LABEL[r.source],
              ]
                .filter(Boolean)
                .join(" · ")}
            </Txt>
            {r.status !== "extracted" ? (
              <Txt size={13} tone={r.status === "failed" ? "danger" : "warn"}>
                {STATUS_LABEL[r.status]}
              </Txt>
            ) : null}
          </View>
          <Txt bold>{money(r.total, r.currency ?? "EUR")}</Txt>
        </Pressable>
      )}
    />
  );
}
