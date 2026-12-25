---
sidebar_position: 7
title: Estensione per VS Code
description: "Verum per VS Code — evidenziazione della sintassi, LSP, suggerimenti inline, debugger, dashboard di profilazione."
locale: "it"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
slug: "/it/docs/tooling/vscode-extension"
---

# Estensione per VS Code {#vs-code-extension}

L'estensione **Verum for VS Code** è l'integrazione IDE principale per Verum.
È un wrapper leggero per VS Code attorno a `verum lsp` e `verum dap`: il
lavoro pesante (parsing, type-checking, validazione dei raffinamenti, analisi
CBGR, verifica basata su SMT) avviene nel binario `verum`. L'estensione fornisce
la superficie dell'editor: evidenziazione, snippet, comandi, suggerimenti inline
(inlay hints), azioni di codice, la dashboard di profilazione e l'integrazione
con il debugger.

## Installazione {#install}

### Dal Marketplace {#from-the-marketplace}

Installa [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) dal Marketplace oppure esegui il comando seguente in un terminale. L'estensione richiede VS Code 1.150 o successivo.

```bash
code --install-extension MaximSereda.verum-vscode
```

### Da un file `.vsix` {#from-a-vsix-file}

Nella vista Estensioni, apri il menu **…**, scegli **Install from VSIX…** e seleziona il file `verum-vscode-<version>.vsix` scaricato.

L'estensione richiede il binario `verum` in `$PATH` (oppure l'impostazione di
`verum.lsp.serverPath` su un percorso assoluto). Installa la toolchain seguendo
[Installazione](/it/docs/getting-started/installation).

## Cosa include {#what-ships-inside}

| Componente | Cosa fa | Basato su |
|------------|---------|-----------|
| **Grammatica TextMate** | Evidenziazione della sintassi offline completa rispetto alla [specifica EBNF](../reference/grammar-ebnf.md) — parole chiave, predicati di raffinamento, stringhe grezze multilinea, letterali con tag, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Evidenziazione semantica** | Aggiunte guidate da LSP sopra TextMate: tipi di raffinamento vs. tipi regolari, livelli di riferimento CBGR, identificatori di prova, provider / consumer di contesto. | `verum lsp` → `textDocument/semanticTokens` |
| **Snippet** | Modelli basati su prefisso per `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, forme di raffinamento, letterali con tag, blocchi di prova. | `snippets/verum.json` |
| **Diagnostica** | Diagnostica del compilatore con versione per i buffer aperti; i risultati espliciti di raffinamento al cursore hanno uno stato di prova separato. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Azioni di codice** | Promozione `&T` → `&checked T`, inserimento di fallback con controllo a runtime, indebolimento del raffinamento, conversione a tipo sigma. | `textDocument/codeAction` |
| **Suggerimenti inline** | Tipi di raffinamento inferiti, parametri generici inferiti, suggerimenti sui livelli CBGR. | `textDocument/inlayHint` |
| **Dashboard di profilazione** | Webview che mostra metriche di verifica / CBGR / compilazione e navigazione degli hot-spot. | richiesta personalizzata `verum/getProfile` |
| **Adattatore di debug** | Avvio / esecuzione passo-passo / breakpoint tramite `verum dap` con protocollo DAP su stdio. | `verum dap --transport stdio` |
| **Provider di attività** | `build` / `run` / `test` / `check` collegati a `verum` con il problem matcher `$verum`. | API delle attività di VS Code |
| **Collegamenti da terminale** | `file.vr:42:10` in qualsiasi terminale diventa un collegamento cliccabile. | API terminal-link di VS Code |

## Attivazione {#activation}

L'estensione si attiva in uno qualsiasi di questi casi:

- Apertura di un file `.vr` (`onLanguage:verum`).
- Apertura di un workspace che contiene `verum.toml` o un qualsiasi file `.vr`.
- Avvio di una sessione di debug di `type: verum`.

All'attivazione l'estensione avvia:

```
${verum.lsp.serverPath} lsp --transport stdio
```

e mantiene attivo il client per tutta la durata della finestra. Il primo `.vr`
aperto viene analizzato come modulo. Le modifiche successive producono analisi
con versione; i tipi importati e i contratti dell'intero progetto richiedono una
verifica di progetto.

## Esplorazione dell'architettura {#explore-architecture}

Apri **Verum: Show Architecture** per ispezionare le dichiarazioni, i requisiti
espliciti di contesto, le importazioni e la diagnostica del file attivo.
L'albero utilizza la stessa risposta `verum/documentSnapshot` di
[Studio](./studio.md), senza un secondo parser nell'estensione. Selezionando
una voce si passa al relativo intervallo nel sorgente.

Uno snapshot deve corrispondere all'URI, alla versione e all'hash del sorgente
del buffer aperto. Modificare, chiudere o cambiare documento cancella le voci
obsolete; risposte tardive non possono ripristinarle. Questa è una vista a
livello di sorgente di «Architecture as Type», non una prova del comportamento a
runtime né un'analisi completa tra moduli. Aggiorna il binario `verum` insieme
all'estensione per disporre di questo protocollo.

Le azioni di raffinamento al cursore sono esplicite e richiedono il sorgente
salvato. I risultati e le modifiche suggerite vengono verificati rispetto alla
revisione del documento prima della visualizzazione o dell'applicazione. I
quattro esiti di validazione sono **valid**, **invalid**, **unknown** e
**not applicable**; un elenco vuoto di diagnostica non viene mai etichettato
come verificato. Vedi [esiti della verifica](./lsp.md#analysis-revisions-and-verification-outcomes)
per il confine preciso.

## Comandi {#commands}

Tutti i comandi si trovano nella categoria **`Verum`** (Ctrl/Cmd-Shift-P):

| Comando | Scorciatoia predefinita | Effetto |
|---------|--------------------------|---------|
| `Verum: Run Current File` | `Cmd+Shift+R` | `verum run <file>` in un terminale dell'editor. |
| `Verum: Run Test` | — | `verum test <file> --filter <fn>` al cursore. |
| `Verum: Verify Function Contracts` | — | La verifica dei contratti sull'intera funzione non è esposta dal server di linguaggio; usa il workflow di prova del compilatore. |
| `Verum: Show Escape Analysis` | — | Mostra il report di analisi di escape CBGR per il simbolo `&` al cursore. Reindirizza a `editor.action.showHover`; il riquadro hover contiene già il markdown strutturato (livello, mutabilità, verdetto di escape, disponibilità alla promozione). Emesso dall'azione di codice LSP «View escape analysis details». |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | Chiede al server di promuovere `&T` → `&checked T` con commento di prova. |
| `Verum: Add Runtime Check (Result<T, E>)` | — | Avvolge in un fallback a runtime quando l'analisi di escape fallisce. |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | Chiede al server un suggerimento di raffinamento per il simbolo al cursore. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | Validazione SMT one-shot del raffinamento al cursore. |
| `Verum: Profile Current File` | — | Esegue la profilazione; i risultati popolano la dashboard. |
| `Verum: Open Profile Dashboard` | — | Porta il focus sulla webview del pannello Explorer. |
| `Verum: Restart Language Server` | — | Termina e riavvia `verum lsp`. |
| `Verum: Show Language Server Status` | — | Stato corrente + conteggio dei crash. |
| `Verum: Format Document` | `Cmd+Shift+F` | Delega al formattatore LSP. |

I metodi JSON-RPC `verum/*` supportati alla base dell'ispezione del linguaggio
sono condivisi con Studio; il server li instrada tramite
`LspService.build(...).custom_method(...)`. Il livello SMT è isolato dietro un
thread OS dedicato `verum-smt-worker` affinché i future dei gestori siano
`Send` — vedi
[LSP → Metodi JSON-RPC personalizzati `verum/*` — architettura](/it/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)
per il percorso di chiamata completo.

## Configurazione {#configuration}

L'estensione legge le impostazioni sotto `verum.*`. I valori predefiniti
corrispondono alle raccomandazioni in [CLI](/it/docs/tooling/cli) e
[LSP](/it/docs/tooling/lsp).

### LSP {#lsp}

| Impostazione | Predefinito | Significato |
|--------------|-------------|-------------|
| `verum.lsp.enable` | `true` | Interruttore principale. |
| `verum.lsp.serverPath` | `"verum"` | Percorso del binario `verum`. |
| `verum.lsp.validationMode` | `"quick"` | `quick` (scadenza 100 ms) / `thorough` (1 s) / `complete` (timeout configurato). |
| `verum.lsp.enableRefinementValidation` | `true` | Abilita la validazione esplicita dei raffinamenti al cursore; la diagnostica standard del compilatore resta indipendente. |
| `verum.lsp.showCounterexamples` | `true` | Allega valori testimone concreti agli errori di raffinamento. |
| `verum.lsp.showInlayHints` | `true` | Mostra inline i tipi inferiti e i livelli CBGR. |
| `verum.lsp.diagnosticDelay` | `200` ms | Ritardo di debounce per aggiornare la vista architettura dopo una modifica. |
| `verum.lsp.verificationEngine` | `"auto"` | Modalità di verifica indipendente dal solutore (`auto` / `fast` / `balanced` / `thorough` / `disabled`). I motori di verifica sottostanti sono componenti interni del compilatore. |
| `verum.lsp.verificationTimeout` | `50` ms | Timeout di verifica per singolo obbligo nella validazione interattiva al cursore (il timeout in fase di build è separato; vedi `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Memorizza nella cache i risultati al cursore per contenuto sorgente, posizione, modalità e configurazione. |
| `verum.lsp.cacheTtlSeconds` | `300` | TTL delle voci in cache. Il server aggiorna capacità/TTL a caldo su `workspace/didChangeConfiguration` — senza riavvio. |
| `verum.lsp.cacheMaxEntries` | `1000` | Capacità della cache. In caso di riduzione, vengono rimosse le voci più vecchie. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Numero massimo di passi di traccia di esecuzione allegati a un controesempio. |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose` registra il traffico LSP nel canale di output. |

### CBGR {#cbgr}

| Impostazione | Predefinito | Significato |
|--------------|-------------|-------------|
| `verum.cbgr.enableProfiling` | `false` | Abilita la profilazione CBGR per singolo dereferenziamento (obiettivo `< 15 ns` per controllo). |
| `verum.cbgr.showOptimizationHints` | `false` | Suggerimenti inline opzionali su ogni riferimento `&` — badge compatti (`0ns` per quelli promuovibili, `~1.5ns` per CBGR Livello 0, nulla su `&checked` / `&unsafe`). Omessi nelle posizioni di tipo (`fn f(p: &T)`). Disattivati per impostazione predefinita; il riquadro hover mostra già queste informazioni su richiesta. |

### Verifica {#verification}

| Impostazione | Predefinito | Significato |
|--------------|-------------|-------------|
| `verum.verification.showCostWarnings` | `true` | Avvisa quando un singolo obbligo supera la soglia di lentezza. |
| `verum.verification.slowThresholdMs` | `5000` | Soglia per la verifica lenta. |

### Integrazione con lint e formattazione {#lint-and-formatting-integration}

| Impostazione | Predefinito | Significato |
|--------------|-------------|-------------|
| `verum.lint.enabled` | `true` | Esegue `verum lint` alla pubblicazione della diagnostica per i buffer salvati. |
| `verum.lint.profile` | `null` | `--profile NAME` opzionale inoltrato a `verum lint`. |
| `verum.lint.binary` | `null` | Percorso del binario `verum` usato per il lint (`null` risolve da `PATH`). |
| `verum.fmt.enabled` | `true` | Usa `verum fmt` come fonte autorevole per `textDocument/formatting` (`false` ripiega sul formattatore interno all'LSP). |
| `verum.fmt.binary` | `null` | Percorso del binario `verum` usato per la formattazione (`null` risolve da `PATH`). |

### Code lens / formattazione / debug {#code-lens-formatting-debug}

| Impostazione | Predefinito | Significato |
|--------------|-------------|-------------|
| `verum.codeLens.enable` | `true` | Attiva/disattiva tutti i code lens. |
| `verum.codeLens.showRunButton` | `true` | «▶ Run» sopra `fn main`. |
| `verum.codeLens.showTestButton` | `true` | «▶ Test» sopra `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Conteggio dei riferimenti sopra ogni simbolo di livello superiore. |
| `verum.formatting.enable` | `true` | Formatta al salvataggio. |
| `verum.semanticHighlighting.enable` | `true` | Usa i token semantici LSP sopra TextMate. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC, supporto completo a step/breakpoint) o `aot` (LLVM, ridotto). |
| `verum.debug.dapServerPath` | `""` | Sostituisce il percorso del server DAP; se vuoto ripiega su `verum.lsp.serverPath`. |

Le modifiche alle impostazioni vengono inoltrate in tempo reale tramite
`workspace/didChangeConfiguration` — non è necessario alcun riavvio per
nessuna di esse.

## Modello di evidenziazione della sintassi {#syntax-highlighting-model}

La grammatica è **guidata dalla grammatica formale**: ogni parola chiave, forma
letterale e struttura di attributo nella [specifica EBNF](../reference/grammar-ebnf.md)
ha un corrispondente pattern TextMate. Punti chiave:

- **Parole chiave**. Tutti e quattro i livelli — riservate (`let` / `fn` / `is`),
  primarie (`type` / `where` / `using`), controllo di flusso, async, prove —
  sono riconosciuti in modo esaustivo. Parole in stile Rust come `struct` /
  `enum` / `trait` / `impl` / `ref` / `move` / `drop` **non** sono sintassi
  Verum e non vengono evidenziate.
- **Stringhe**. Con triple virgolette `"""..."""` (sempre grezze, sempre
  multilinea), stringhe di byte `b"..."`, interpolate `f"..."` / `f"""..."""`
  (con scope interno di specifica di formato `{expr:format}`), letterali di
  carattere `'x'`.
- **Letterali con tag**. `sql#"""..."""` e i suoi circa 40 tag di formato
  affini (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`, `rx`, `url`,
  `d`, `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`, `asm`, …) con scope
  incorporati specifici del linguaggio ove opportuno, oltre all'interpolazione
  `${expr}`.
- **Predicati di raffinamento**. La forma `{ self > 0 && self <= 100 }` dopo un
  riferimento a tipo viene rilevata euristicamente e assegnata allo scope
  `meta.refinement.verum`, con `self` evidenziato come variabile del linguaggio.
- **Attributi**. `@derive(A, B)` evidenzia ciascun elemento derivato;
  `@verify(formal)` valida rispetto alle 13 strategie presenti nella grammatica;
  `@name(args)` riceve scope generici di parametro/valore.
- **Nessun `#[...]`**. Verum usa esclusivamente `@`; non esistono attributi
  con cancelletto in stile Rust.
- **Nessuna macro `name!`**. Verum non ha la sintassi macro con punto
  esclamativo — tutti i costrutti a tempo di compilazione usano `@` (`@derive`,
  `@const`, `@cfg`, `@sql_query`, nonché `@my_macro` definiti dall'utente).

## Riepilogo degli snippet {#snippets-cheatsheet}

I prefissi più comuni:

| Prefisso | Si espande in |
|----------|---------------|
| `fn` | Definizione di funzione |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Funzione con confine di errore tipizzato |
| `fn-using` | Funzione con clausola `using [Context]` |
| `type` | Alias di tipo |
| `type-refined` | Tipo di raffinamento (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Tipo record / tipo somma |
| `type-newtype` | Wrapper opaco (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | Forme `implement [Proto] for Type` |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Importazioni di moduli |
| `match-maybe` / `match-result` | Pattern matching su `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Blocchi di gestione degli errori |
| `defer` / `errdefer` | Pulizia legata allo scope |
| `async-fn` / `spawn` / `nursery` / `select` | Async / concorrenza strutturata |
| `ref-checked` / `ref-unsafe` | Sigilli dei livelli CBGR |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Costrutti di prova |
| `sql` / `rx` / `json` / `html` / `url` / `date` | Modelli per letterali con tag |
| `fstring` / `fstring-multi` / `raw-string` | Forme per letterali stringa |

## Debug {#debugging}

L'estensione include un tipo di configurazione di debug VS Code `verum`.
Premi F5 all'interno di qualsiasi file `.vr` per avviare la configurazione
predefinita:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` esegue il programma tramite l'interprete VBC con supporto
DAP completo (step-into, step-over, breakpoint, ispezione delle variabili).
`tier: "aot"` effettua il link nativo ed espone un insieme ridotto di
breakpoint. La palette di configurazione iniziale offre tre modelli: *Debug
Current File*, *Debug with Arguments*, *Debug (Stop on Entry)*.

## Attività (Tasks) {#tasks}

L'estensione registra un tipo di attività `verum`. In `.vscode/tasks.json`:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

Il problem matcher `$verum` analizza gli output `error[V####]: …` /
`--> file.vr:L:C` e li mostra come diagnostica nel pannello Problemi.

## Risoluzione dei problemi {#troubleshooting}

### La barra di stato mostra `Verum: Error` {#status-bar-shows-verum-error}

L'avvio del server LSP non è riuscito. Controlla il canale di output *Verum
Language Server* per leggere lo stderr effettivo. Cause più probabili:

- `verum` non è in `$PATH` — correggi `verum.lsp.serverPath`.
- Versione di `verum` troppo datata per la grammatica nel file — scarica
  nuovamente il binario da [GitHub Releases](https://github.com/verum-lang/verum/releases)
  e sostituisci `/usr/local/bin/verum`.
- La VPN aziendale riscrive i certificati — non influisce; LSP usa stdio.

### `verum.lsp.verificationEngine` impostato su `fast` o `disabled` salta i raffinamenti complessi {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

Comportamento atteso: `fast` utilizza un budget di verifica ridotto per la
latenza interattiva, mentre `disabled` disattiva le interrogazioni sui
raffinamenti al cursore (restituendo `unknown`). Usa `auto` o `balanced` per il
controllo quotidiano dei raffinamenti, oppure `thorough` quando stai provando
attivamente obblighi più complessi. Vedi
[Verifica / Instradamento SMT](/it/docs/verification/smt-routing).

### Gli obblighi `@verify(formal)` vanno in timeout durante la digitazione {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` è predefinito su `quick` (budget ≤ 100 ms). Per i
file critici su cui stai lavorando attivamente alle prove, passa a `thorough`:
accetta un tetto di 1 s e ritenta con una tattica diversa. Per budget completi
del solutore, verifica in fase di build tramite `verum check` invece che
durante la digitazione.

### "Cannot promote: escape analysis could not prove safety" {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` chiede al compilatore di promuovere un
riferimento CBGR al livello a costo zero. Se l'analisi di escape non riesce a
dimostrare che il riferimento è locale allo stack, la promozione viene rifiutata.
Usa invece `Verum: Add Runtime Check (Result<T, E>)`, che avvolge il
dereferenziamento in un risultato fallibile.

## Vedi anche {#see-also}

- **[LSP](/it/docs/tooling/lsp)** — l'insieme di funzionalità a livello di
  protocollo esposte dall'estensione.
- **[CLI](/it/docs/tooling/cli)** — i comandi invocati dalle azioni task / run
  / test / debug.
- **[Installazione](/it/docs/getting-started/installation)** — installa il
  binario `verum` pilotato dall'estensione.
- **[Studio](/it/docs/tooling/studio)** — workspace grafico che utilizza il
  servizio linguistico condiviso.
