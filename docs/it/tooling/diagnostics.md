---
sidebar_position: 8
title: Diagnostica dei crash
description: Come la toolchain Verum cattura panic e segnali fatali e come ispezionare i report strutturati dei crash generati.
locale: "it"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/it/docs/tooling/diagnostics"
---

# Diagnostica dei crash {#crash-diagnostics}

Il binario `verum` installa un crash reporter all'avvio del processo. Ogni
panic e ogni segnale fatale (`SIGSEGV`, `SIGBUS`, `SIGILL`, `SIGFPE`,
`SIGABRT` su Unix; `SetUnhandledExceptionFilter` su Windows) produce
su disco un report strutturato contenente:

- il comando eseguito dall'utente, la sua directory di lavoro corrente (`cwd`) e una vista filtrata
  dell'ambiente del processo (con le chiavi che sembrano segreti oscurate);
- l'identità congelata della build — versione di `verum`, SHA Git,
  profilo di compilazione, tripla target, `rustc --version`;
- la fase del compilatore in cui si è verificato l'errore, tramite una
  **traccia di breadcrumb** RAII mantenuta dalla pipeline;
- un backtrace Rust, che viene risolto a `file:line` quando il binario
  include le tabelle delle righe DWARF (si vedano i [profili](#debug-info-profile)).

I metadati di build provengono dall'eseguibile che installa il reporter. La
CLI `verum` e il suo comando `lsp` utilizzano la stessa identità incorporata,
inclusi la revisione Git e lo stato dirty, le triple target e dell'host di build,
la versione del compilatore, il profilo di compilazione e il timestamp. Un archivio sorgente
privo di metadati Git riporta `unknown` per la revisione e lo stato dirty.

I report risiedono in `~/.verum/crashes/` come coppia corrispondente `.log`
(leggibile dall'utente) e `.json` (con versione dello schema). Per impostazione predefinita
il reporter conserva gli ultimi 50 report ed elimina a rotazione quelli più vecchi.

Il sottocomando `verum diagnose` è l'interfaccia rivolta all'utente per
l'archivio dei report — elencare, mostrare, sanificare, impacchettare e inviare.

## Avvio rapido {#quick-start}

Assembla un `PanicReport` strutturato con `Location` e metadati del thread da
`core.diagnostics` e ispeziona il suo contesto formattato `file:line:column`:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## Struttura dei report {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← leggibile dall'utente
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← strutturato (schema v1)
```

I nomi dei file sono ordinati cronologicamente (data ISO-8601 con `-` al posto di
`:` per portabilità tra filesystem).

### Esempio `.log` {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### Esempio `.json` {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## Breadcrumb {#breadcrumbs}

La pipeline strumenta le proprie fasi principali con breadcrumb RAII — la
sequenza dei nomi delle fasi e dei dettagli per fase che precedono il crash.
Fasi tipiche:

| Fase | Quando |
|-------|------|
| `compiler.run_native_compilation` | Driver di compilazione AOT |
| `compiler.phase.stdlib_loading` | stdlib incorporata |
| `compiler.phase.project_modules` | moduli fratelli |
| `compiler.phase.load_source` / `.parse` | front-end |
| `compiler.phase.type_check` | inferenza dei tipi |
| `compiler.phase.verify` | raffinamento / SMT |
| `compiler.phase.cbgr_analysis` | analisi dei livelli CBGR (riferimenti generazionali basati su capability) |
| `compiler.phase.ffi_validation` | controlli ai confini FFI |
| `compiler.phase.rayon_fence` | attesa dei worker rayon prima di LLVM |
| `compiler.phase.generate_native` | generazione codice LLVM |
| `compiler.codegen.vbc_to_llvm` | abbassamento interno VBC → LLVM |
| `compiler.phase.interpret` | Livello 0 (interprete VBC (bytecode Verum)) |

Codice di terze parti che incorpora `verum_compiler` / `verum_vbc` può
inserire i propri breadcrumb acquisendo una guardia scoped da
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (API del crate Rust del compilatore). La
guardia viene automaticamente rimossa all'uscita dallo scope, così un breadcrumb
non può sopravvivere al lavoro circostante.

La traccia è limitata (64 voci) e duplicata in uno snapshot
cross-thread in modo che il signal handler possa includerla anche
quando il TLS del thread responsabile non è raggiungibile.

## Dati sensibili {#sensitive-data}

Il reporter è conservativo su ciò che acquisisce:

- `argv`, `cwd` e i dettagli dei breadcrumb vengono **preservati alla lettera**
  nel report su disco. Sono destinati allo sviluppatore che ha eseguito
  la build — il report è locale e non viene caricato in rete.
- Le variabili d'ambiente vengono filtrate. Sopravvivono soltanto `VERUM_*`, `RUST*`,
  `CARGO*` e una whitelist curata (`HOME`, `USER`, `LANG`,
  `TERM`, `TMPDIR`, `LLVM_*`, ecc.). Tutto ciò il cui nome
  contiene `PASSWORD`, `SECRET`, `TOKEN`, `APIKEY`, `PRIVATE`,
  `SESSION`, `COOKIE`, `CREDENTIAL`, `AUTH` o `PASSPHRASE` viene
  sostituito con `<redacted>` anche se il nome stesso è nella whitelist.

Quando si condivide un report all'esterno, usare `--scrub-paths` per sostituire
`$HOME` con `~` e il nome utente corrente con `<user>` nell'output
emesso. I file originali su disco non vengono modificati.

## Il comando `verum diagnose` {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

Elenca i report recenti in `~/.verum/crashes/`, dai più recenti ai più vecchi, con
un riepilogo su una riga per ciascuno (tipo, messaggio, build, ultima fase nota).

```bash
verum diagnose list                # ultimi 20
verum diagnose list --limit 50     # amplia la finestra
```

### `show` {#show}

Stampa il report completo su stdout. Per impostazione predefinita mostra il più recente.

```bash
verum diagnose show                                # .log più recente
verum diagnose show path/to/report.log
verum diagnose show --json                         # formato strutturato
verum diagnose show --scrub-paths                  # visualizzazione sicura da condividere
```

### `bundle` {#bundle}

Impacchetta i report recenti (sia `.log` sia `.json`) in un singolo
`.tar.gz` adatto per essere allegato a una segnalazione. Un file README all'interno
dell'archivio spiega dove caricarlo.

```bash
verum diagnose bundle                              # ultimi 5 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # sanifica ogni file nell'archivio
```

`--scrub-paths` riscrive ogni file impacchettato — gli originali in
`~/.verum/crashes` restano intatti.

### `submit` {#submit}

Apre una nuova issue su GitHub tramite la CLI `gh`. I percorsi vengono sempre
sanificati prima del caricamento; il percorso del `.tar.gz` viene stampato perché
l'utente lo alleghi manualmente (la CLI `gh` non accetta allegati al momento
della creazione della issue).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # stampa l'invocazione di gh
```

Richiede `gh auth login`.

### `env` {#env}

Stampa lo snapshot dell'ambiente di build/host acquisito dal reporter al momento
dell'installazione — utile per diagnosticare domande del tipo «quale `verum` sto
eseguendo» senza dover provocare un crash.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

Elimina tutti i report in `~/.verum/crashes/`.

```bash
verum diagnose clean          # chiede conferma
verum diagnose clean --yes    # non interattivo
```

## Profilo con informazioni di debug {#debug-info-profile}

Il profilo principale `[profile.release]` rimane privo di simboli di debug (stripped) per ridurre
le dimensioni del binario e mantenere la stabilità a runtime (conservare DWARF in release reintroduce
una race condition nella registrazione dei passaggi LLVM su macOS — si veda la nota sotto). Un profilo
dedicato mantiene le tabelle delle righe in modo che i backtrace dei crash report si risolvano a
`file:line`:

```bash
cargo build --profile release-debug-tables --bin verum
```

Questo produce `target/release-debug-tables/verum` più un bundle esterno
`.dSYM` (macOS) o `.dwp` (Linux) accanto al binario. La dimensione del binario
principale rimane invariata; i dati aggiuntivi risiedono nel bundle, che
il crate `backtrace` consulta automaticamente durante la risoluzione dei frame.

Distribuire la build debug-tables agli utenti che stanno analizzando un bug
segnalato; mantenere la build `release` principale sui percorsi di produzione. Non
integrare `debug = "line-tables-only"` in `[profile.release]` — i passaggi
aggiuntivi dell'emettitore DWARF ampliano la superficie di inizializzazione lazy
che entra in race condition con i percorsi di risveglio dei worker rayon, reintroducendo
un tasso di ~70 % di `SIGSEGV` nel passaggio di codegen `phase_generate_native`.

## Concatenare il proprio hook di panic {#chaining-your-own-panic-hook}

`crash.install` si concatena a qualsiasi hook impostato in precedenza. Se
servono metriche di panic personalizzate in aggiunta al crash report,
installare prima il proprio hook e poi chiamare
`verum_error.crash.install(...)` — il crash reporter cederà il controllo
all'hook installato in precedenza prima di svolgere il proprio lavoro.

La CLI Verum stessa **non** installa per impostazione predefinita il `PanicLogger`
predefinito di `verum_error.panic_handler`. I benchmark hanno mostrato che
l'hook aggiuntivo destabilizzava in modo misurabile le build release sul percorso
della race condition del codegen; il report strutturato prodotto dal crash
reporter contiene già tutto ciò che registrerebbe `PanicLogger`, oltre alla
traccia di breadcrumb e allo snapshot dell'ambiente.

## Precauzioni sulla signal-safety {#signal-safety-caveats}

Il reporter è async-signal-safe su base best-effort, non in senso stretto. Esso:

- si installa su uno stack di segnali alternativo (`sigaltstack`) in modo che
  un overflow dello stack raggiunga comunque l'handler;
- pre-crea la directory dei report al momento dell'installazione;
- utilizza il crate `backtrace` per catturare i frame dal percorso del segnale
  (scelta pragmatica — non strettamente sig-safe ma funzionale in pratica per
  strumenti di sviluppo);
- rilancia il segnale originale dopo aver scritto il report affinché il
  kernel produca comunque un core dump se `ulimit -c` lo consente.

Un errore grave può lasciare l'allocatore globale in stato poisoned; in tal caso
la scrittura del JSON può fallire e sopravvive soltanto il breve avviso su stderr.
Tale avviso include comunque l'ID del report in modo che un'esecuzione successiva
possa correlare i due eventi.

## Configurazione {#configuration}

Tutto quanto descritto sopra è controllato da
`verum_error.crash.CrashReporterConfig`:

| Campo | Predefinito | Cosa controlla |
|-------|---------|------------------|
| `app_name` | `"verum"` | Stringa di brand letterale mostrata in cinque punti: l'intestazione del log `=== {Titlecased} crash report ===` (prima lettera automaticamente in maiuscolo), la riga `Build: {app_name} {ver} (...)` del report leggibile dall'utente, il campo `app_name` del blocco `environment` dell'envelope JSON, il prefisso stderr `{app_name}: internal compiler error...` e il suggerimento `` run `{app_name} diagnose bundle` `` mostrato dopo un crash. Gli embedder sovrascrivono questo campo per personalizzare ogni superficie in un unico punto. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | Replicato in `EnvSnapshot.verum_version` (mantenuto con questo nome per stabilità dello schema) e mostrato nella riga Build del report leggibile dall'utente. |
| `build` | `BuildIdentity::default()` | Profilo, target, host di compilazione, versione del compilatore, revisione Git, stato dirty e timestamp dell'eseguibile incorporante. I campi non specificati riportano `not supplied`; la CLI passa la propria identità incorporata. |
| `report_dir` | `None` | Se non impostato, equivale a `default_report_dir()`: `~/.verum/crashes/` quando `HOME` (o `USERPROFILE`) si risolve, e `$TMPDIR/verum-crashes` altrimenti — un container CI headless ricade nel secondo caso. Creato al momento dell'installazione affinché non debba farlo il signal handler. |
| `retention` | `50` | I report più vecchi vengono rimossi a rotazione dopo ogni scrittura riuscita — il meccanismo di rotazione elimina prima i più vecchi in base a mtime. |
| `capture_backtrace` | `true` | Forza inoltre `RUST_BACKTRACE=1` affinché il symbolizer catturi i frame anche se l'utente non ha impostato la variabile d'ambiente. |
| `install_signal_handlers` | `true` | Unix: `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT` su uno stack di segnali alternativo tramite `sigaltstack`. Windows: `SetUnhandledExceptionFilter`. Impostare a `false` se un processo host gestisce il proprio handler. |
| `redact_sensitive_env` | `true` | Quando è true, le variabili d'ambiente il cui nome corrisponde a `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE` (sottostringa case-insensitive) vengono rese come `<redacted>` anche se superano la lista di inclusione. Impostare a `false` soltanto in ambienti di sviluppo dove serve l'ambiente grezzo. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | Mostrato alla lettera sotto la riga «Please file an issue at:» in caso di crash. Gli embedder lo puntano al proprio tracker. |

Gli strumenti downstream che incorporano il compilatore devono installare il reporter con un
`app_name` e un `issue_tracker_url` appropriati affinché le proprie superfici
di crash indirizzino gli utenti al bug tracker corretto. `app_name` confluisce in
ogni superficie di rendering rivolta all'utente — intestazione del log, riga build,
envelope JSON, branding su stderr, suggerimento diagnose-bundle — quindi una singola
sovrascrittura personalizza l'intero reporter senza toccare alcun codice
di rendering:

In pratica un embedder costruisce un `CrashReporterConfig`,
imposta `app_name` e `issue_tracker_url` sui propri identificatori, fornisce
la propria `BuildIdentity` incorporata tramite `build` e chiama
`verum_error.crash.install(cfg)`. La libreria di gestione degli errori non ricava
l'identità dell'applicazione dalla propria compilazione né da variabili
d'ambiente a runtime.

L'intestazione rende maiuscola la prima lettera, quindi `myapp` viene reso come
`Myapp`. L'`app_name` in minuscolo viene usato alla lettera nel prefisso
stderr e nel suggerimento `diagnose bundle`, seguendo la convenzione
shell dei nomi degli strumenti in minuscolo.

## Opzioni di configurazione del renderer {#render-configuration-knobs}

Gli embedder che pilotano direttamente `verum_diagnostics::Renderer`
controllano la forma dell'output tramite `RenderConfig`. Ogni campo documentato
è rispettato dal consumer (nessuna opzione inerte):

| Campo                | Predefinito | Cosa controlla                                          |
|----------------------|---------|--------------------------------------------------------|
| `colors`             | `true`  | Codici di escape ANSI attorno a severità / span. |
| `context_lines`      | `2`     | Righe mostrate sopra / sotto ciascuna riga etichettata. |
| `show_line_numbers`  | `true`  | Quando è `false`, il margine laterale riempie con spazi della stessa larghezza così che l'allineamento dei pipe resti coerente per i parser downstream. |
| `max_line_width`     | `120`   | Limita il rendering delle righe sorgente. Le righe più lunghe del limite vengono rese con un suffisso di ellissi (slicing basato sul conteggio di caratteri sicuro per UTF-8). `0` disabilita il troncamento. Limita la dimensione diagnostica su carichi con sorgenti minificati. |
| `show_source`        | `true`  | Interruttore principale per il blocco dello snippet di file. |
| `show_suggestions`   | `true`  | Attiva o disattiva i suggerimenti di correzione inline. |
| `show_doc_urls`      | `true`  | Attiva o disattiva i piè di pagina URL `verum-lang.org/errors/<code>`. |
| `unicode_output`     | `true`  | Glifi box-drawing e frecce rispetto al fallback ASCII. |
| `terminal_width`     | `80`    | Mirror in lettura tramite `Renderer::terminal_width()`. Il renderer stesso non applica il soft-wrap (i terminali lo fanno gratuitamente); il valore è esposto affinché compositori esterni (server LSP che incapsulano in JSON-RPC, pretty-printer CI) possano consultare l'impostazione configurata. |
| `relative_paths`     | `false` | Quando è `true`, l'intestazione dello snippet di file rimuove il prefisso CWD dai percorsi assoluti. Ripiega sul percorso originale in caso di qualsiasi errore (errore di lookup CWD, mount di filesystem diverso, percorso non figlio della CWD). |

## Vedi anche {#see-also}

- **[Riferimento → Comandi CLI — `verum diagnose`](/it/docs/reference/cli-commands#verum-diagnose)** — riferimento completo dei flag.
- **[Guide → Risoluzione dei problemi](/it/docs/guides/troubleshooting)** — ricette per errori comuni.
- **[Comunità → Contribuire](/it/docs/community/contributing)** — come segnalare un bug del compilatore.
