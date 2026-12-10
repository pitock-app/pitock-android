# Stato parità (condiviso)

Fase corrente: 3 — gap analysis (fondamenta APPROVATE).

## Fondamenta
| Passo | Esito |
|---|---|
| Estrazione web (fase 1) | ok — inventory.md |
| Token, icone, motion, componenti base, shell, blur, toast, menu, chat-dialog | 54c8412, 721aed2 |
| Review 1 | CORREZIONI (16 punti) → applicate 5a24747 |
| Review 2 | CORREZIONI (A-E) → applicate 7920fff |
| Review 3 | 1 correzione bassa (Tabs flexGrow) + rischio crash useRoute → applicate 3c221cd. Fondamenta APPROVATE |

## Eccezioni proposte (da approvare dall'utente)
- Toast sotto i Modal RN (100ms in chiusura dialog, o toast con chat aperta): sulla web il toaster sta sopra tutto.
- Link footer Privacy/Cookie/Termini aprono il browser (nessuna schermata legale nell'app).
- Back Android con dialog aperto chiude il dialog (nella TWA tornerebbe alla pagina precedente).

## Gap per schermata
| Schermata | Stato | Differenze | Causa | Priorità | Esito |
|---|---|---|---|---|---|
| tutte | — | `elevation` invece di boxShadow (add.tsx:56, dash.tsx:931, receipts.tsx:206); `overScrollMode` mancante (settings-shell, index, flow, chat-panel, dash, accounts, receipts) | schermate non migrate | media | aperto |
| receipts | tutti | SiteFooter assente: FlatList usa useContentInsets senza Screen (receipts.tsx:39) | schermata non migrata | alta | aperto |
| schermate con Card (21 usi) | tutti | figli attaccati dopo rimozione gap Card | servono space-y/gap della web | media | aperto |
