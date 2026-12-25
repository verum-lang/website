---
id: "page:/it/studio"
slug: "/it/studio"
title: "Verum Studio"
description: "Uno spazio di lavoro grafico basato su browser per la modifica di codice Verum in locale e su nodi remoti, diagnostica LSP in tempo reale, debug interattivo VBC, Proof Infoview, promozione CBGR, checkpoint e collaborazione revisionata con agenti."
locale: "it"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio** è lo spazio di lavoro grafico basato su browser integrato direttamente nella piattaforma Verum (`verum_workbench`), progettato sia per workstation locali sia per nodi remoti di sviluppo o build. Riunisce in un'unica superficie coerente l'editing multi-scheda dei sorgenti, la diagnostica del language server in tempo reale, la ricerca e il linting sull'intero progetto, i checkpoint, il debug interattivo VBC (bytecode Verum) di Livello 0, l'esecuzione nativa dei test, Proof Infoview e la promozione CBGR, il replay delle prove vincolato ai sorgenti, l'ispezione dell'architettura ATS-V e le sessioni con agenti sottoposte a revisione — con temi completi **Dark** e **Light** e zero dipendenze da CDN.

<StudioGallery hydrate="load" locale="it" />

## Perché esiste Studio {#why-studio-exists}

Verum abbraccia programmazione di sistema, verifica graduale, tipi architetturali e flussi di lavoro locali basati su agenti. Leggere un errore del compilatore, eseguire uno script, rieseguire il replay di un certificato di teorema tramite `verum-source-replay` e revisionare il diff proposto da un agente dipendono tutti dalla corrispondenza esatta con la revisione del sorgente.

Studio mantiene il buffer dell'editor, l'analisi del compilatore, la ricevuta di esecuzione e le evidenze di prova vincolati allo stesso digest SHA-256 del sorgente e alla stessa revisione del progetto. Modificare una riga invalida i piani obsoleti e contrassegna esplicitamente le ricevute precedenti, evitando che verifiche superate possano passare per evidenze attuali.

## Funzionalità principali {#core-capabilities}

| Superficie dell'area di lavoro | Cosa ispeziona ed esegue | Riferimento |
| --- | --- | --- |
| **Explorer, Ricerca & Git** | Albero delle directory caricato su richiesta con operazioni CRUD sui file, filtro di percorso (`Cmd/Ctrl+P`), ricerca nell'area di lavoro ancorabile (`Cmd/Ctrl+Shift+F`, filtri per regex/parola intera/maiuscole-minuscole/percorso), badge Git (`M`, `A`, `D`, `R`, `??`), revisione dei diff, staging, unstaging e commit | [Navigare un progetto](/it/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Editor LSP condiviso** | Editor multi-scheda basato su `verum lsp` con code prioritarie veloci/lente, evidenziazione semantica (`&checked`/`&unsafe`/`deprecated`/`async`), folding, inlay hints, signature help, gerarchia di chiamate/tipi, simboli, riferimenti, correzioni rapide (`Cmd/Ctrl+.`) e rinomina atomica multi-file (`F2`) | [Analisi del linguaggio](/it/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Checkpoint e aggiornamenti live** | Checkpoint dell'area di lavoro (`.verum-studio/checkpoints/`) con anteprima del diff, ripristino multi-scheda e snapshot automatici prima dell'applicazione, affiancati da aggiornamenti live SSE autenticati (`GET /events`) | [Checkpoint e ricerca nell'area di lavoro](/it/docs/tooling/studio#checkpoints-and-workspace-search) |
| **Lint del progetto e test nativi** | Linter esteso all'intera area di lavoro con ricerca testuale, filtri per severità e anteprime di modifica annullabili con un solo comando, oltre a un Native Test Runner integrato | [Revisionare il lint del progetto](/it/docs/tooling/studio#review-project-lint) |
| **Proof Infoview e mappa termica CBGR** | Proof Infoview interattivo (`Alt+Shift+P`) con suggerimenti di tattiche indipendenti dal solver, REPL per tattiche in linea e avvisi su assiomi/dipendenze, più la mappa termica dei riferimenti CBGR (`Alt+Shift+E`) con promozione sicura in un clic (`&T → &checked T`, `Alt+Shift+C`) | [Proof Infoview e mappa termica CBGR](/it/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **Debugger VBC interattivo** | Debugger di Livello 0 con breakpoint sul margine (`F9`), esecuzione passo-passo (`F5`/`F10`/`F11`/`Shift+F11`), call stack in tempo reale, variabili e registri con badge dei riferimenti CBGR, valutatore di espressioni, console catturata e telemetria CBGR | [Debugger VBC interattivo](/it/docs/tooling/studio#interactive-vbc-debugger) |
| **Replay delle prove vincolato ai sorgenti** | Esegue `verum-source-replay` su teoremi logici (`verum-source-pi-id/1`) e contratti di funzioni finite, mostrando gli intervalli degli obblighi e i pacchetti del checker | [Ispezionare le evidenze di prova](/it/docs/tooling/studio#inspect-proof-evidence) |
| **Struttura e ATS-V** | Albero delle dichiarazioni AST con contesti `using`, clausole `requires`/`ensures`, interpretazioni e valori predefiniti del kernel `@arch_module`, gate di verifica sincrono e pacchetti di evidenza documentale leggibili dalle macchine | [Struttura del progetto](/it/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Esecuzione e diagnostica runtime** | Esegue script e moduli tramite la CLI con budget configurabili di tempo trascorso, modalità di autorizzazione, snapshot `verum.runtime-report/2` di dispatch dei metodi/CBGR/task e ricevute persistenti in `.verum-studio/runs/` | [Diagnostica runtime](/it/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Collaboratore agente revisionato** | Collega provider Codex o Antigravity (`agy acp`) con ruoli separati di Autore e Revisore, verifica sincrona delle proposte, ispezione esplicita del piano prima dell'invio, passaggi di consegne tramite mailbox e tracce verificate dell'ordine delle azioni | [Lavorare con un agente](/it/docs/tooling/studio#work-with-an-agent) |
| **Hosting locale e su nodi remoti** | Configurazione predefinita sicura in loopback `127.0.0.1` con tunneling SSH, binding diretto su LAN/Tailscale/WireGuard (`--host`, `--port`), pinning dell'origine dietro reverse proxy HTTPS (`--public-origin`) e autenticazione obbligatoria con token Bearer a tempo costante (`--token`) | [Hosting locale e su nodi remoti](/it/docs/tooling/studio#local-and-remote-node-hosting) |
| **Orientato alla tastiera e doppio tema** | Palette dei comandi (`Cmd/Ctrl+Shift+P`), registro delle scorciatoie rimappabili (`F1`), controlli per dimensione del font e legature, temi System / Light / Dark e cambio lingua istantaneo inglese / russo senza perdere le bozze | [Comandi da tastiera](/it/docs/tooling/studio#keyboard-commands) |

## Avvio rapido {#quick-start}

Compila l'host standalone di Studio e il worker nativo per le prove sui sorgenti dal repository Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Apri nel browser l'URL stampato. Per impostazione predefinita Studio si mette in ascolto su `127.0.0.1` con una credenziale di sessione CSPRNG a 256 bit generata al momento e verificata a ogni richiesta `/api` ed `/events`. Le build della CLI che includono Studio espongono anche `verum studio [WORKSPACE]` (alias `verum playground`).

Sia `verum studio` sia l'eseguibile standalone `verum-studio` supportano inoltre l'hosting su nodi remoti di sviluppo, build o GPU tramite `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) e `--token` (`VERUM_STUDIO_TOKEN`, almeno 24 caratteri):

```bash
# Dietro un reverse proxy HTTPS su un nodo remoto
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

Consulta [Hosting locale e su nodi remoti](/it/docs/tooling/studio#local-and-remote-node-hosting) per il port forwarding SSH, il binding diretto su WireGuard/Tailscale e la configurazione del reverse proxy.

:::note{title="Sicurezza e confini di esecuzione"}
Per impostazione predefinita Verum Studio si associa a `127.0.0.1` con protezione rigorosa contro il DNS rebinding e richiede l'autenticazione con token Bearer a tempo costante su ogni richiesta `/api` ed `/events`, respingendo richieste CSRF cross-origin. Quando ospiti Studio su un nodo remoto, termina TLS tramite un reverse proxy HTTPS, WireGuard, Tailscale o un tunnel SSH. I programmi Verum inviati vengono eseguiti con i permessi dell'account del sistema operativo host; i budget di tempo trascorso e degli stream rappresentano limiti di risorse e non una sandbox del sistema operativo. Apri ed esegui soltanto codice di cui ti fidi.
:::

## Parità tra i temi Light e Dark {#light-and-dark-theme-parity}

Ogni pannello di Verum Studio — Explorer, editor CodeMirror, Diagnostica, Evidenze di prova, Struttura, Revisione diff, Palette dei comandi e Impostazioni — è progettato su un'unica tabella semantica di token CSS che supporta le modalità **System**, **Light** e **Dark**. Usa il pulsante **Compare both** nella galleria delle acquisizioni dal vivo qui sopra per confrontare fianco a fianco la parità tra Light e Dark, oppure fai clic su qualsiasi acquisizione per esaminarla a schermo intero.

## Approfondimenti {#continue-reading}

- [Manuale di riferimento completo di Verum Studio](/it/docs/tooling/studio) — scorciatoie, contratti di replay delle prove, diagnostica runtime, ruoli degli agenti e confronti delle build della libreria standard
- [Replay nativo delle prove (`verum-native/1`)](/it/docs/tooling/native-proof-replay) — regole esatte del kernel di sostituzione duale + NbE utilizzate dal worker delle prove
- [Language Server Protocol (`verum lsp`)](/it/docs/tooling/lsp) — servizio condiviso di analisi del compilatore
- [CLI e strumenti](/it/docs/tooling/cli) — flussi di lavoro da riga di comando per build, controllo, verifica e parità tra livelli
