#!/bin/bash
# Esegue tutte le catture del gruppo dashboard/shell/chat. Uso: bash dash-run.sh
cd "$(dirname "$0")"
D="../../../pitock-web/src"
SRC_DASH="$D/features/dashboard/DashboardView.tsx,$D/features/dashboard/DashboardSections.tsx,$D/features/dashboard/DashboardSection.tsx,$D/features/dashboard/KpiCards.tsx,$D/features/dashboard/ChartCard.tsx,$D/features/dashboard/SortableCards.tsx,$D/features/dashboard/PeriodPicker.tsx,$D/features/dashboard/Highlights.tsx,$D/app/globals.css"
SRC_SHELL="$D/components/layout/AppShell.tsx,$D/components/layout/BottomNav.tsx,$D/components/layout/PageHeader.tsx,$D/components/layout/ThemeToggle.tsx,$D/components/layout/nav-items.ts,$D/features/auth/UserMenu.tsx"
SRC_CHAT="$D/features/chat/ChatPanel.tsx,$D/features/chat/ChatChart.tsx,$D/features/chat/store.ts,$D/features/chat/hooks/useAskChat.ts,$D/components/ui/dialog.tsx"
c(){ node capture.mjs --auth "$@" || echo "FAIL $*"; }
# shell: bottom nav con ogni tab attiva
for t in dashboard add receipts reconciliation; do
  c --route /$t --name shell --state nav-$t --source "$SRC_SHELL"
done
c --route /dashboard --name shell --state nav-dashboard-dark --scheme dark --source "$SRC_SHELL"
c --route /dashboard --name shell --state usermenu-aperto --interact interactions/dash-usermenu-open.mjs --source "$SRC_SHELL"
c --route /dashboard --name shell --state usermenu-aperto-dark --scheme dark --interact interactions/dash-usermenu-open.mjs --source "$SRC_SHELL"
c --route /dashboard --name shell --state usermenu --interact interactions/dash-usermenu-video.mjs --video shell__usermenu --source "$SRC_SHELL"
# dashboard
c --route /dashboard --name dashboard --state default --video dashboard__ingresso --source "$SRC_DASH"
c --route /dashboard --name dashboard --state dark --scheme dark --source "$SRC_DASH"
c --route /dashboard --name dashboard --state caricamento --mock mocks/dash-loading.json --video dashboard__caricamento --source "$SRC_DASH"
c --route /dashboard --name dashboard --state vuoto --mock mocks/dash-empty.json --source "$SRC_DASH"
c --route /dashboard --name dashboard --state errore --mock mocks/dash-error.json --source "$SRC_DASH"
c --route /dashboard --name dashboard --state periodo-3mesi --interact interactions/dash-period-3m.mjs --source "$SRC_DASH"
c --route /dashboard --name dashboard --state periodo --interact interactions/dash-period.mjs --video dashboard__periodo --source "$SRC_DASH"
c --route /dashboard --name dashboard --state tooltip --interact interactions/dash-tooltip.mjs --video dashboard__tooltip --source "$SRC_DASH"
c --route /dashboard --name dashboard --state card-chiusa --interact interactions/dash-collapsed.mjs --source "$SRC_DASH"
c --route /dashboard --name dashboard --state collassa --interact interactions/dash-collapse.mjs --video dashboard__collassa --source "$SRC_DASH"
c --route /dashboard --name dashboard --state drag --interact interactions/dash-drag.mjs --video dashboard__drag --source "$SRC_DASH"
c --route /dashboard --name dashboard --state scroll --interact interactions/dash-scroll.mjs --video dashboard__scroll --source "$SRC_DASH"
c --route /dashboard --name dashboard --state toast --interact interactions/dash-toast.mjs --video dashboard__toast --source "$SRC_DASH,$D/features/dashboard/EntryActions.tsx,$D/features/dashboard/LineDrill.tsx,$D/components/ui/sonner.tsx"
# chat
c --route /dashboard --name chat --state aperto-vuoto --interact interactions/dash-chat-open.mjs --source "$SRC_CHAT"
c --route /dashboard --name chat --state aperto-vuoto-dark --scheme dark --interact interactions/dash-chat-open.mjs --source "$SRC_CHAT"
c --route /dashboard --name chat --state scrittura --interact interactions/dash-chat-typing.mjs --source "$SRC_CHAT"
c --route /dashboard --name chat --state conversazione --interact interactions/dash-chat-conv-top.mjs --source "$SRC_CHAT"
c --route /dashboard --name chat --state conversazione-fine --interact interactions/dash-chat-conv-end.mjs --source "$SRC_CHAT"
c --route /dashboard --name chat --state conversazione-dark --scheme dark --interact interactions/dash-chat-conv-top.mjs --source "$SRC_CHAT"
c --route /dashboard --name chat --state caricamento --interact interactions/dash-chat-loading.mjs --source "$SRC_CHAT"
c --route /dashboard --name chat --state errore --interact interactions/dash-chat-error.mjs --source "$SRC_CHAT"
c --route /dashboard --name chat --state apri-chiudi --interact interactions/dash-chat-video.mjs --video chat__apri-chiudi --source "$SRC_CHAT"
