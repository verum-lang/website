---
sidebar_position: 6
title: Confronto
description: Come core.term si confronta con Ratatui, Textual, Ink e Bubble Tea.
locale: "it"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "496676282783c349"
slug: "/it/docs/stdlib/term/comparisons"
---

# Confronto con altri framework TUI {#comparison-with-other-tui-frameworks}

Lo stack TUI di Verum arriva tardi in un settore con opzioni già mature.
Prende liberamente spunto da tutte e si distingue per alcune scelte progettuali ben definite.

## Panoramica {#at-a-glance}

| Aspetto | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| Architettura | TEA — Elm | Immediata | Reattiva / CSS | React + hook | TEA — Elm |
| Rendering | Doppio buffer + diff + salto riga + output sincronizzato | Doppio buffer + diff | Diff + regioni sporche | Diff VDOM | Doppio buffer + diff |
| Layout | Constraint + **Flex** + **Grid** | Solo Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss manuale |
| Widget | 20 integrati | ~20 | ~40 | ~15 tramite Ink UI | Set Bubbles (~15) |
| Asincronia | `task(future)` nativo | `tokio` cablato manualmente | `async def`, nativo | async/await | `tea.Cmd` = `func() Msg` |
| Sottoscrizioni | `Subscription` di prima classe | Manuale | Osservatori CSS, reattivo | `useEffect` | `tea.Sub` (sostituito da `Cmd`) |
| Cancellazione | Strutturata, automatica | Manuale | Automatica | Manuale | Manuale |
| Unicode | Consapevole dei grafemi; emoji ZWJ, bandiere | Tramite `unicode-width` | Completo | Completo | `runewidth` |
| Mouse | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Grafica | Kitty + Sixel + iTerm2 + fallback Braille | Tramite terze parti | Limitata | No | No |
| Appunti | OSC 52 integrato | Tramite terze parti | Tramite `pyperclip` | `clipboardy` | `clipboard-go` |
| Accessibilità | Zone OSC 133 | No | Parziale | No | No |
| Profilo colore | Rilevamento automatico + riduzione CIELAB | Rilevamento automatico (ingenuo) | Variabili CSS | Solo Truecolor | Rilevamento automatico |
| Testing | `update` puro, snapshot `Buffer` | Terminale mock | Snapshot `pytest` | `ink-testing-library` | Testing del modello |

## Dove Verum fa meglio {#what-verum-does-better}

* **Grafica pronta all'uso.** Il fallback Kitty + Sixel + iTerm + Braille
  richiede una sola chiamata di funzione (`create_graphics_renderer(caps, writer)`).
* **Asincronia strutturata.** `task(future)` viene avviato sullo stesso
  runtime su cui si basa `core.async`; la cancellazione è cablata automaticamente.
* **Adattamento percettivo del colore.** La distanza CIELAB produce il fallback
  corretto sulle shell a 16 colori; la distanza RGB ingenua (Ratatui, Bubble Tea)
  non ci riesce.
* **Flex + Grid completi.** Ratatui offre solo `Constraint`; Verum dispone di CSS
  Flex Level 1 più CSS Grid Level 1 con unità `fr` e `minmax()`.
* **Tipizzazione forte end-to-end.** `Command<Msg>` di Verum è parametrizzato;
  quello di Bubble Tea è `func() tea.Msg` con payload `interface{}`.

## Dove Textual offre di più {#what-textual-does-better-today}

* **CSS dichiarativo.** TCSS di Textual è un linguaggio di stile dedicato al terminale.
  Il builder `Theme` + `Style` di Verum ne eguaglia la potenza espressiva con codice più
  esplicito per i temi statici — si veda la [guida ai temi](./guides/styling-theming.md).
* **Oltre 40 widget.** La libreria di widget di Textual è la più grande del
  settore. Verum include 20 widget pronti per la produzione; la maggior parte di quelli
  mancanti (`DataTable`, `Switch`, `TabbedContent`, `Markdown`, `DirectoryTree`)
  può essere assemblata dalle primitive esistenti in meno di 200 righe.
* **Distribuzione web.** Le app Textual possono girare nel browser tramite `textual serve`.
  La distribuzione nel browser per le TUI di Verum tramite WASM + xterm.js non è implementata.

## Cosa fa meglio lo stile Ink/React {#what-ink-react-style-does-better}

* **Riuso dei componenti.** Gli hook di React rendono banale la condivisione dello stato
  per singolo widget tra componenti. `StatefulWidget` di Verum con tipo associato `State`
  è equivalente, ma richiede più codice ripetitivo.

## Note di migrazione {#migration-notes}

* **Da Ratatui.** Il livello di rendering (`Buffer`, `Frame`, `Widget`) è
  quasi 1:1 — `Cell`, `set_string`, `set_style`, `get_mut` — quindi il porting
  dei widget è per lo più un esercizio di sintassi. Il livello `app` è diverso (TEA
  contro immediato), ma se la tua app Ratatui usava `tokio` + una macchina a stati
  sei già a metà strada verso TEA.
* **Da Bubble Tea.** L'architettura Elm si mappa direttamente.
  `tea.Cmd` ↔ `Command`; `tea.Sub` ↔ `Subscription`; `tea.Model.Update`
  ↔ `Model.update`; `tea.Model.View` ↔ `Model.view`. La differenza più
  grande: i comandi Verum sono tipizzati da `Msg`, non `interface{}`.
* **Da Textual.** Gli attributi reattivi diventano transizioni `Msg` esplicite
  in `update`. Le regole CSS diventano `Theme` + `Style` in fase di rendering. Gli
  osservatori temporizzati diventano `Subscription.interval`.
