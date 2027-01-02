---
sidebar_position: 5
title: Comandi CLI
description: "Documentazione di Verum: Comandi CLI."
locale: "it"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/it/docs/reference/cli-commands"
---

# Comandi CLI {#cli-commands}

Riferimento completo dei comandi `verum`. Per una panoramica orientata all'uso, consulta
**[Strumenti → CLI](/it/docs/tooling/cli)**.

## Progetto {#project}

### `verum new <name>` {#verum-new}

Crea un nuovo progetto Verum.

Flag:
- `-p, --profile <application|systems|research>` — profilo linguistico che controlla le funzionalità disponibili.
- `-t, --template <binary|library|web-api|cli-app>` — modello di progetto da generare (predefinito `binary`).
- `--lib` — crea un progetto di libreria (abbreviazione di `--template library`).
- `--vcs <git|none>` — sistema di controllo versione da inizializzare (predefinito `git`).
- `--path <DIR>` — crea il progetto in una directory personalizzata anziché `./<name>`.

### `verum init --profile <PROFILE>` {#verum-init-profile}

Inizializza un progetto Verum nella directory corrente.

Flag:
- `-p, --profile <application|systems|research>` (obbligatorio) — profilo linguistico che controlla le funzionalità disponibili.
- `-t, --template <binary|library|web-api|cli-app>` — modello di progetto da generare (predefinito `binary`).
- `--lib` — crea un progetto di libreria (abbreviazione di `--template library`).
- `--force` — sovrascrive un file `verum.toml` esistente.
- `--name <NAME>` — sovrascrive il nome del progetto (predefinito: nome della directory corrente).

### `verum deps add <name>` {#verum-deps-add}

Aggiunge una dipendenza. Flag:
- `--version <version>` — fissa la versione.
- `--dev` — dipendenza solo per lo sviluppo.
- `--build` — dipendenza solo per la compilazione.

### `verum deps remove <name>` {#verum-deps-remove}

Rimuove una dipendenza.

Flag: `--dev`, `--build` — rimuove dalla sezione dev/build.

### `verum deps update [<package>]` {#verum-deps-update}

Aggiorna le dipendenze (tutte, o una specifica).

### `verum deps list` {#verum-deps-list}

Flag:
- `--tree` — visualizza come albero.

## Compilazione ed esecuzione {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` compila un progetto o un singolo file `.vr`. Ometti `PATH` per compilare il progetto corrente.

Flag:
- `--profile <NAME>` — nome del profilo di compilazione.
- `--refs <managed|checked|mixed>` — modalità di sicurezza dei riferimenti (`managed`, `checked` o `mixed`).
- `--release` — seleziona lo stesso profilo di `--profile release`. Il profilo predefinito per i progetti è `dev`.
- `--target <triple>` — cross-compilazione.
- `--target-cpu <CPU>` — Seleziona il modello di CPU di destinazione. Per una scheda AVR, scegli il modello di microcontrollore installato, ad esempio `atmega328p`.
- `--target-features <FEATURES>` — Separa le funzionalità con virgole senza spazi e anteponi `+` o `-` per attivarle o disattivarle. Usa `=` se il valore inizia con un segno meno. Le due opzioni sovrascrivono `[llvm].target_cpu` e `[llvm].target_features` in modo indipendente.
- `--features <list>` — abilita funzionalità.
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — processi paralleli.
- `--timings` — report dei tempi per fase.
- `--verify <strategy>` — sovrascrive la strategia di verifica
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — stampa la telemetria di instradamento della verifica dopo la compilazione.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — Genera un file oggetto rilocabile (`.o`) senza linking. Incompatibile con `--emit-asm`, `--emit-llvm`, `--emit-bc` e `--emit-vbc`.
- `--emit-asm` — Genera codice assembly (`.s`) per la destinazione scelta senza linking.
- `-o <FILE>` / `--output <FILE>` — Specifica il file di uscita solo con `--emit-obj` o `--emit-asm`. Usa un percorso diverso da quello del file di ingresso. I percorsi relativi partono dalla directory da cui esegui il comando.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — sottosistema PE di Windows (`console` predefinito o `gui`; ignorato su target non Windows).
- `--keep-temps` — conserva gli artefatti intermedi.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

Per richiedere la documentazione delle API pubbliche e rilevare le incoerenze prima di generare il codice, compila il progetto o un singolo file `.vr` con queste opzioni.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| Codice | Regola di compilazione | Predefinita | Correzione |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | Aggiungi una descrizione `///` sopra la dichiarazione pubblica. |
| `DOC002` | `doc_integrity` | `-W` | Un collegamento come `[Type](#Type)` deve indicare una sola dichiarazione visibile nello stesso modulo. |
| `DOC003` | `doc_integrity` | `-W` | Dopo `@param`, indica il nome del parametro come dichiarato e la descrizione sulla stessa riga. Usa una sola voce per parametro. |
| `DOC004` | `missing_param_docs` | `-A` | Aggiungi `@param value descrizione` per ogni parametro con nome usando il nome della firma. |
| `DOC005` | `doc_integrity` | `-W` | Correggi la sintassi nel blocco `verum,check`. Il parser ignora i normali esempi `verum`. |
| `DOC006` | `doc_integrity` | `-W` | Assegna a ogni dichiarazione pubblica un’ancora univoca nella documentazione. |

`-A` disattiva la regola, `-W` emette un avviso e `-D` o `-F` interrompono la compilazione in caso di violazione. Prevale l’opzione più severa. `-D warnings` trasforma gli avvisi in errori senza riattivare le regole disabilitate con `-A`.

### `verum run [FILE]` {#verum-run-file}

Esegue un singolo file `.vr` (interprete predefinito), una directory di progetto (`[codegen].tier` configurato, valore predefinito `aot`), oppure `-` per eseguire uno script dallo standard input.

Flag:
- `-e, --eval <EXPR>` — valuta codice Verum inline o un'espressione direttamente
  in memoria (le espressioni pure vengono stampate automaticamente; gli script multi-istruzione vengono eseguiti così come sono).
- `--interp` — esegue tramite l'interprete VBC di Livello 0 (sovrascrive il livello del progetto).
- `--aot` — compila in codice nativo tramite LLVM AOT ed esegue; mutuamente esclusivo con `--interp`.
- `--tier <interpret|aot>` — selettore esplicito del livello di esecuzione che sovrascrive `[codegen].tier`.
- `-r, --release` — applica le impostazioni di `release` senza cambiare il livello di esecuzione selezionato. Il valore esplicito di `[profile].opt-level` nello script ha la precedenza.
- `--timings` — mostra su `stderr` la modalità di esecuzione effettiva e la durata, anche quando si usa la cache. Con AOT la misura termina prima dell’avvio del programma nativo.
  Esegui di nuovo `verum run --interp --timings .` nella directory principale del progetto.
  `ProjectCachedVbc` indica che l’interprete ha riutilizzato il bytecode nella cache.
  `ProjectInterpreter` indica che Verum ha ricompilato il progetto.
  Nella macchina virtuale, `stderr` mostra anche `Baseline JIT` seguito da JSON, anche con bytecode in cache. `policy` indica il permesso, `code_bytes` conta i byte generati e `returned` conta i ritorni logici alla macchina virtuale, comprese le normali uscite dai cicli.
- `--allow <SCOPE>` (ripetibile) — aggiunge una concessione di permessi per lo script (`<kind>[=<targets>]`,
  es. `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — concede incondizionatamente ogni tipo di permesso allo script; mutuamente esclusivo con `--deny-all`.
- `--deny-all` — revoca tutti i permessi dello script, incluse le concessioni nel frontmatter; mutuamente esclusivo con `--allow-all`.
- `--stdin-filepath PATH` — risolve lo stdin interpretato (`-`) come questo file di progetto
  senza scriverlo, inclusi i relativi import di progetto.
- `--stdin-mode source|script` — politica di parsing per tale ingresso stdin. `source`
  preserva le dichiarazioni di modulo e le intestazioni di script; `script` consente anche istruzioni
  top-level autonome. Richiede `--stdin-filepath`; se omesso, preserva l'impostazione
  predefinita della CLI per lo stdin in modalità script. I file importati mantengono la modalità dichiarata nel proprio sorgente.
- Gli argomenti dopo `--` vengono inoltrati al programma.
- `--runtime-report FILE` — scrive errori CBGR delimitati, misurazioni del dispatch dei metodi VBC
  ed esiti dei task asincroni; richiede `--interp` e un file sorgente,
  stdin (`-`) o un'espressione (`-e`), non un'esecuzione di progetto.
  Il file di output deve essere nuovo; file esistenti e symlink vengono rifiutati.
- `--runtime-run-id ID` — identità di invocazione opzionale per `--runtime-report`;
  in caso contrario viene generato un UUID. Accetta da 1 a 128 lettere ASCII, cifre, `-`, `_` o `.`.

Il report di runtime identifica separatamente i byte del sorgente inviato e il sorgente
preparato dalla CLI. Per `-e`, il sorgente inviato è l'istruzione `print` generata.
Il rifiuto del compilatore rende le osservazioni non disponibili; la terminazione del processo può
lasciare un report incompleto. I consumer devono verificare schema, identità dell'esecuzione e hash del sorgente
prima di utilizzarlo. Consulta [Osservazioni di runtime in Studio](../tooling/studio.md#inspect-runtime-diagnostics)
per i limiti di acquisizione e la navigazione del sorgente. Le osservazioni di runtime non dimostrano
la sicurezza della memoria per i percorsi non eseguiti.

### `verum check [PATH]` {#verum-check-path}

Solo controllo dei tipi.

Flag:
- `--workspace` — controlla ogni membro del workspace.
- `--parse-only` — si ferma esplicitamente dopo il controllo sintattico.
- `--script` — consente istruzioni top-level nel file di ingresso selezionato; non può
  essere usato per un progetto o con `--workspace`.

Il controllo ordinario esegue l'analisi dei tipi. I commenti del test runner come `@skip`,
`@test: parser` o `@expect` non alterano il controllo del compilatore.

I controlli di progetto puliti (`0` errori) vengono memorizzati nella cache su disco in
`target/.verum-check-cache/v1.bin` (`CheckCache`), indicizzati da un'impronta BLAKE3 del progetto
che copre l'identità del binario del compilatore, l'identità della stdlib risolta e
gli override, le opzioni target/cfg/verify/linguaggio, i byte del manifest e ogni
`(module_path, physical_path, content_blake3)` ordinato tra il progetto e i cog di dipendenza locali
tramite percorso. Le esecuzioni non riuscite non vengono mai memorizzate in cache; le esecuzioni pulite con warning riproducono
esattamente la diagnostica serializzata in caso di cache hit. Imposta `VERUM_NO_CHECK_CACHE=1` per aggirare la
cache.

### `verum test` {#verum-test}

Individua le funzioni `@test`, `@property` e `@test_case` in `tests/` e `core-tests/`
ed esegue i test rispetto all'archivio precompilato della libreria standard incorporato
nel binario (`runtime.vbca` e `runtime.core_metadata`), senza richiedere una directory
sorgente `core/` adiacente. Il livello è controllato da `--interp` / `--aot` (predefinito:
AOT; i test basati su proprietà passano sempre attraverso l'interprete indipendentemente
— consulta **[Strumenti → Property testing](/it/docs/tooling/property-testing)**).

Solo per un pacchetto chiamato `core` nella directory `core/` contenente `mod.vr` la ricerca include anche `../core-tests/`.

Filtro:
- `--filter <STR>` — corrispondenza per sottostringa sul nome del test.
- `--exact` — richiede corrispondenza esatta anziché per sottostringa.
- `--skip <PATTERN>` — esclude i test il cui nome contiene `PATTERN`; ripetibile.
- `--include-ignored` — esegue tutti i test, inclusi quelli con `@ignore`.
- `--ignored` — esegue SOLO i test con `@ignore`.
- `--list` — stampa i test individuati ed esce senza eseguirli.

Livello:
- `--interp` — interprete di Livello 0. Se si selezionano più file di test, Verum di norma avvia un processo per ciascun file.
- `--aot` — binario nativo di Livello 1 per ciascun test (predefinito).
- `--tier interpret|aot` — lo stesso, in forma estesa.

Runtime:
- `--release`.
- `--nocapture` — non sopprime stdout/stderr.
- `--test-threads <N>` — Le esecuzioni con la stessa directory di stato condividono due posti tra `--interp` e `--aot`. Usa `--test-threads 1` per eseguire la suite in serie.
- `--coverage` — abilita la strumentazione di copertura basata su contatori di ingresso per funzione sui binari di test AOT (senza esportazione esterna del profilo).

Output:
- `--format pretty|terse|json|junit|tap|sarif` (predefinito `pretty`).
  `json` è NDJSON (un evento per test più un riepilogo). `junit`, `tap`
  e `sarif` sopprimono il preambolo ed emettono un unico documento analizzabile
  per l'integrazione in CI.

### `verum bench` {#verum-bench}

Individua le funzioni `@bench` e misura i tempi per funzione utilizzando
un campionamento guidato dal budget temporale (convenzione Criterion).

Filtro:
- `--filter <STR>`.

Livello:
- `--interp` / `--aot` / `--tier interpret|aot` — predefinito AOT.
  L'interprete è in-process (non serve `fn main()`); AOT sintetizza
  un binario driver per ciascuna funzione `@bench`.

Campionamento:
- `--warm-up-time <SECS>` (predefinito `3.0`).
- `--measurement-time <SECS>` (predefinito `5.0`).
- `--min-samples <N>` (predefinito `10`).
- `--max-samples <N>` (predefinito `100`).
- `--sample-size <N>` — numero fisso di iterazioni (sovrascrive il budget temporale).

Output:
- `--format table|json|csv|markdown` (predefinito `table`).
  Statistiche riportate: mediana, media, deviazione standard, MAD, IC bootstrap al 95 %,
  conteggio outlier Tukey 1,5×IQR.

Baseline:
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — confronta l'esecuzione corrente rispetto alla baseline salvata.
- `--noise-threshold <PCT>` (predefinito `2.0`) — percentuale al di sotto della quale
  una regressione viene classificata come rumore.

### `verum fmt` {#verum-fmt}

Flag:
- `--check` — errore se non formattato (modalità CI).
- `--stdin` — legge il sorgente dallo standard input e scrive l'output formattato su stdout.
- `--stdin-filename <PATH>` — nome file usato per la diagnostica durante la lettura da `--stdin`.
- `--threads <N>` — numero di thread worker per la formattazione multi-file.
- `--on-parse-error <MODE>` — comportamento quando il parsing di un file fallisce (`fallback`, `skip` o `error`; predefinito `fallback`).
- `--verbose`.

### `verum lint` {#verum-lint}

La suite di analisi statica di Verum. Configurabile tramite il blocco `[lint]`
in `verum.toml`; consulta **[Riferimento → Configurazione di lint](/it/docs/reference/lint-configuration)**
per lo schema completo (gravità per regola, profili, override per file,
stratificazione architetturale, convenzioni di denominazione, oltre ai blocchi di policy per
raffinamento / capability / contesti / livelli CBGR / verifica esclusivi di Verum).

Flag (che estendono gli esistenti `--fix` / `--deny-warnings`):

- `--fix` — applica le correzioni automatiche dove disponibili.
- `--deny-warnings` — ogni warning diventa un errore (gate CI).
- `--profile <NAME>` — applica `[lint.profiles.<NAME>]`. Selezionabile
  anche tramite la variabile d'ambiente `VERUM_LINT_PROFILE`.
- `--explain <RULE>` — stampa la documentazione della regola, esempi di
  violazioni e la correzione consigliata.
- `--open` — apre la pagina di documentazione online della regola nel browser
  di sistema (richiede `--explain <RULE>`).
- `--inspect` — ispeziona i sorgenti salvati del workspace ed emette un report
  JSON vincolato alla revisione con modifiche revisionate (mutualmente
  esclusivo con i flag standard di lint).
- `--list-rules` — elenca ogni regola nota con relativa categoria e gravità
  predefinita.
- `--validate-config` — esegue solo il validatore del caricatore di configurazione;
  esce con 0 / diverso da zero. Utile negli hook pre-commit.
- `--since <GIT_REF>` — esegue il lint solo sui file modificati a partire dal ref
  (`HEAD~1`, `origin/main`, `abc123`, …).
- `--severity <LEVEL>` — segnala a questo livello o superiore
  (`error | warn | info | hint`).
- `--format <FMT>` — `pretty` (predefinito) | `human` | `json` | `sarif` |
  `github-actions` (`gha`) | `tap`.
- `--watch` — riesegue il lint alle modifiche dei file. Esegue la scansione iniziale, poi
  il watcher applica il debounce agli eventi FS (300 ms) e riesegue la
  pipeline. Le righe di banner (`Watching for changes`, `change detected`)
  vanno su stderr.
- `--watch-clear` — come `--watch`, ma pulisce lo schermo prima di
  ogni riesecuzione (ANSI `2J` + cursore all'inizio).
- `--threads <N>` — numero di worker rayon per la fase per file.
  `0` = sequenziale (ausilio al debug). Predefinito al numero di CPU logiche.
- `--no-cache` — aggira la cache dei digest per file per questa esecuzione
  (anche `VERUM_LINT_NO_CACHE=1`).
- `--clean-cache` — svuota `target/lint-cache/` ed esce. Idempotente.
- `--baseline <FILE>` — legge un set di soppressioni preregistrato; i problemi
  attivi che corrispondono a una voce vengono silenziati (con una riga di conteggio).
- `--write-baseline` — salva uno snapshot dell'insieme di problemi dell'esecuzione corrente in
  `.verum/lint-baseline.json` (o nel percorso passato tramite `--baseline`)
  ed esce con 0 indipendentemente dal numero di problemi.
- `--no-baseline` — disabilita il percorso di lettura della baseline anche quando esiste un
  file nel percorso predefinito.
- `--max-warnings <N>` — fa fallire l'esecuzione se i warning superano `N`
  (prevale su `--deny-warnings` quando entrambi sono impostati; `N=0` è
  identico a `--deny-warnings`).
- `--new-only-since <GIT_REF>` — come `--since`, ma filtra ulteriormente
  i problemi che erano già presenti in `<GIT_REF>` —
  fa emergere solo i problemi introdotti dal branch corrente (mutualmente
  esclusivo con `--since`).
- `--list-groups` — elenca ogni gruppo di lint (`verum::correctness`,
  `verum::strict`, `verum::pedantic`, `verum::nursery`,
  `verum::deprecated`) e le regole contenute in ciascuno.

Le sovrascritture di gravità per singola regola in `verum lint` si configurano
in `[lint.severity]` dentro `verum.toml` oppure tramite gli attributi sorgente
`@allow` / `@warn` / `@deny`; i flag `-D` / `-W` / `-A` / `-F` si applicano ai
lint di compilazione di `verum build` anziché a `verum lint`.

#### Ordinamento dell'output con `--format json` {#output-ordering-with-format-json}

Quando `--format json` è attivo E nessuno tra `--baseline` /
`--write-baseline` / `--fix` è impostato, `verum lint` viene eseguito in
**modalità streaming**: la diagnostica di ciascun file viene inviata su stdout
non appena la fase per file di quel file viene completata. L'ordine è
non deterministico (completamento dei thread worker). L'identità stabile rispetto allo schema
è `(rule, file, line, column)`; i consumer che necessitano di un elenco
ordinato ordinano a posteriori su tali chiavi. Gli altri formati (pretty /
human / sarif / tap / gha) e i percorsi baseline / fix accumulano nel buffer
in un unico blocco nell'ordine già ordinato.

### `verum doc` {#verum-doc}

Esegui il comando dalla radice del progetto. Il generatore legge la panoramica del modulo da `//!` e le descrizioni da `///` o `@doc` nei file `src/**/*.vr`. Ignora i file `.md` separati.

- `--format <html|markdown|md|json>` — L’indice delle API pubbliche e le pagine dei moduli finiscono in `target/doc`. Il nome predefinito è `index.html`, con entrambe le varianti Markdown è `index.md` e con JSON è `index.json`.
- `--document-private-items` — Include le dichiarazioni private e salva il risultato separatamente in `target/doc-private`. Pubblica solo la directory delle API pubbliche.
- `--open` — Apre l’indice al termine della generazione se il comando ha avuto successo.
- `--no-deps` — Limita l’esportazione al progetto corrente, come previsto per impostazione predefinita.

I problemi di documentazione generano messaggi diagnostici. Un errore di sintassi nel sorgente lascia pagine parziali (`"partial": true` in JSON) e restituisce un codice di uscita diverso da zero. Il generatore non controlla i tipi degli esempi e non li esegue. Le annotazioni indicano le verifiche richieste. I risultati delle dimostrazioni si ottengono separatamente.

### `verum doc-render` {#verum-doc-render}

Il generatore di documentazione auto-paper — trasforma un corpus di
documenti `.vr` con riferimenti incrociati (teoremi, citazioni) in un unico
artefatto pubblicabile. Sottocomandi:

- `render` — produce il corpus come un unico documento.
- `graph` — esporta il grafo delle citazioni (citante → citato).
- `check-refs` — verifica i riferimenti incrociati interrotti ed **esce con codice diverso da zero** su
  qualsiasi citazione pendente (adatto alla CI).

Flag comuni: `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean` {#verum-clean}

Flag:
- `--all` — svuota anche le cache, non solo `target/`.

### `verum watch [COMMAND]` {#verum-watch-command}

Osserva le modifiche ai sorgenti e ricompila un progetto (`build`, `test`, `run`) o
riesegue uno script `.vr` autonomo. `COMMAND` è predefinito a `build`. Gli argomenti
dopo `--` vengono inoltrati allo script osservato.

Flag:
- `--clear` — pulisce il terminale prima di ogni esecuzione.
- `--aot` — compila ed esegue uno script osservato con AOT di Livello 1 anziché con l'interprete.

## Verifica {#verification}

### `verum verify [FILE]` {#verum-verify-file}

Esegue la pipeline di verifica formale sul file specificato (o sull'intero
progetto, quando `FILE` è omesso). Consulta anche
**[Verifica → Flusso di lavoro CLI](/it/docs/verification/cli-workflow)**.

**Strategia**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **Predefinito `proof`**.
  (`runtime` esegue solo controlli a runtime; `thorough` impone invarianti di ciclo e
  misure di terminazione; `certified` ricontrolla la formazione nel kernel di prova
  prima dell'SMT; `compare` confronta il costo runtime rispetto alla prova; `cubical`
  e `dependent` abilitano pipeline di tattiche dedicate.)
- `--solver <auto|portfolio|capability>` — predefinito `auto`.
  Seleziona la modalità di dispatch della verifica (`auto`, `portfolio` parallelo o
  instradamento `capability`). Valori sconosciuti generano un errore con l'elenco dei valori accettati.
- `--timeout <SECONDS>` — timeout base del solver (predefinito `120`).
  Si applicano moltiplicatori specifici della strategia: `fast 0.3×`, `thorough 2×`,
  `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — formato preferito del certificato di prova quando
  la strategia `Certified` esporta tracce di prova (`verum-native | canonical |
  alethe`). Predefinito `verum-native`. Influisce solo sull'esportazione dei certificati; non
  modifica quale motore interno chiude un obbligo.

**Ambito**:
- `--function <NAME>` — verifica una singola funzione.
- `--diff <GIT_REF>` — verifica solo le funzioni il cui sorgente è cambiato
  a partire dal ref specificato (`HEAD~1`, `main`, `origin/main`, `abc123`, …).
  Ideale per la CI: `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — applica un profilo `[verify.profiles.<NAME>]`
  con nome da `verum.toml`. I flag CLI prevalgono comunque sul profilo; il
  profilo prevale sul blocco `[verify]` di livello superiore.

**Budget e cache**:
- `--budget <DURATION>` — imposta il budget temporale del progetto (`120s`, `2m`, `1h` o un numero di secondi). Con `FILE`, la CLI avvisa e ignora il budget.
- `--cache` — popola e legge la cache delle prove su disco (predefinita in
  `.verum/verify-cache`).
- `--closure-cache` — abilita la cache di verifica incrementale per teorema basata su hash di chiusura
  (radice predefinita `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — sovrascrive la directory radice della closure-cache
  (implica `--closure-cache`).
- `--distributed-cache <URL>` — dichiara una cache condivisa, ad es.
  `s3://bucket/path` o `redis://host/`. Collegata per il riutilizzo delle prove in CI
  tra più esecuzioni.
- `--ladder` — instrada gli obblighi `@verify(strategy)` attraverso il dispatcher tipizzato
  della scala di verifica ed emette verdetti per teorema (`Closed`,
  `Open`, `DispatchPending`, `Timeout`).
  Un teorema in sospeso conta una sola volta in `pending_strict` se almeno una delle strategie dichiarate è `thorough` o `certified`. In `totals`, `dispatch_pending` include `pending_strict`. Un valore positivo di `hard_failures` produce il codice di uscita `105`. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — formato di output per `--ladder` (predefinito `plain`).

**Profilazione**:
- `--profile` — mostra quanto tempo richiedono rispettivamente l'analisi, la preparazione della prova e la verifica.
- `--profile-obligation` — abilita `--profile` ed elenca fino a dieci dei controlli più lenti, inclusi i tentativi falliti.
- `--export <PATH>` — abilita `--profile` e salva un report JSON. Per un singolo file, usa `verum verify src/main.vr --export report.json`.
  Il rapporto del progetto indica l’esito di ogni file in `files[].status`. La strategia di dimostrazione si trova in `mode`. Quando `mode` vale `compare`, la strategia si trova in `comparison_strategy`. Quando si verifica un progetto con `--mode runtime` senza confronto, la CLI produce testo semplice e ignora `--budget` e `--export`.
  Per un teorema, leggi `status` prima di usare `counterexample`. `timeout` significa che il budget temporale è scaduto, `interrupted` significa che il solver è stato arrestato e `inconclusive` significa che il controllo non ha potuto decidere il goal. Se `failed` non ha controesempio, leggi `diagnostic` per capire perché la prova resta aperta. Solo un modello riportato fornisce input da controllare.

**Debug**:
- `--dump-smt <DIR>` — salva ogni query SMT-LIB generata, un file per
  obbligo (`<function>-<idx>.smt2`). Il verificatore viene comunque eseguito; il salvataggio è un
  effetto collaterale. Riproduci una query salvata con `--check-smt-formula`.
- `--check-smt-formula <SMT_FILE>` — aggira il verificatore, invia un
  file SMT-LIB 2 grezzo al solver configurato e stampa
  `sat | unsat | unknown`. Incompatibile con l'argomento posizionale `FILE`.
- `--solver-protocol` — registra su stderr ogni invio/ricezione del solver (con prefisso
  `[→]` / `[←]`). Utile per diagnosticare anomalie tra solver diversi.
- `--show-cost` — stampa il modello di costo dell'obbligo SMT.
- Per un progetto, `--compare-modes` confronta la verifica con dimostrazione rispetto al solo controllo.

**Interattivo / integrazione**:
- `--interactive` — avanza tra gli obblighi uno alla volta.
- `--interactive-tactic` — REPL di tattiche in stile Ltac2, stampa il goal e
  accetta tattiche una riga alla volta.
- `--lsp-mode` — emette la diagnostica come LSP `Diagnostic` in JSON delimitati da newline
  su stdout (sopprime il report leggibile dall'utente). Per integrazioni IDE
  che inoltrano `verum verify` tramite JSON-RPC.

### `verum analyze` {#verum-analyze}

Esegue una suite di analisi statica.

Flag:
- `--escape` — analisi di escape CBGR.
- `--context` — analisi del contesto di capability.
- `--refinement` — analisi dei tipi di raffinamento.
- `--all` — le esegue tutte.

### `verum audit` {#verum-audit}

Auditor multi-modale dei confini di fiducia — un unico comando, molti audit
ortogonali attivati da flag espliciti. La modalità predefinita (nessun flag) esegue
**avvisi sulle dipendenze** + **audit delle coordinate per teorema**.

Flag (modalità di audit specifiche; scegline una):
- `--framework-axioms` — enumera ogni marcatore `@framework(name, "citation")`
  raggruppato per framework. Esce con codice diverso da zero in caso di marcatori malformati.
- `--kernel-rules` — stampa le 38 regole di inferenza del kernel implementate
  da `verum_kernel` (enumerazione TCB rivolta all'auditor: 9 Structural,
  6 Cubical, 4 Refinement, 3 Quotient, 3 Inductive, 2 SMT/Axiom,
  11 Diakrisis).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  ricontrolla gli artefatti di prova, ispeziona la copertura di solidità del kernel e segnala
  le estensioni di fiducia registrate.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — riesegue
  gli artefatti esportati sui dimostratori esterni configurati.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  confronta i verdetti dei certificati tra implementazioni indipendenti di checker.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  ispeziona l'attestazione del pass di codegen, i livelli della reflection-tower, gli scarichi
  architetturali ATS-V, gli scarichi bridge cross-framework oppure emette il bundle di audit combinato.
- `--dependent-theorems <AXIOM>` — elenca ogni teorema la cui prova transitiva
  dipende da `<AXIOM>`.
- `--epsilon` — ogni marcatore `@enact(epsilon = …)` raggruppato per
  primitiva ε (duale di `--framework-axioms`).
- `--coord` — coordinata MSFS `(Framework, ν, τ)` per teorema
  (attiva per impostazione predefinita; `--no-coord` esclude il pass predefinito sulle coordinate del semplice `audit`).
- `--accessibility` — marcatori `@enact` / `EpsilonOf` privi di
  annotazione `@accessibility(λ)` (controllo di chiusura Diakrisis Axi-4).
- `--hygiene` — controllo informativo che individua ogni forma superficiale autoreferenziale
  riconosciuta.
- `--hygiene-strict` — applicazione rigorosa che analizza il corpo di ogni funzione libera
  top-level alla ricerca di `self` grezzo; le funzioni non-metodo non possono legare
  legalmente `self`. Uscita diversa da zero in caso di violazioni `E_HYGIENE_UNFACTORED_SELF`.
- `--owl2-classify` — audit di classificazione OWL 2 (chiusura delle sottoclassi +
  violazioni di cicli / disgiunzione).
- `--framework-conflicts` — coppie di framework notoriamente incompatibili
  (uip ⊥ univalence ecc.) — uscita diversa da zero su qualsiasi conflitto.
- `--round-trip` — stato di round-trip 108.T per teorema
  (Decidable / SemiDecidable / Undecidable).
- `--coherent` — stato di corrispondenza α-cert ⟺ ε-cert per teorema `@verify(coherent*)`.
- `--proof-honesty` — [inventario dei corpi di prova](../verification/proof-honesty.md).
  Riporta forme delle dichiarazioni, target a singola applicazione e diagnostica dei file.
  Usa `--format json` per il report leggibile da macchina. Il comando termina
  con un errore se il parsing o i controlli sui sorgenti rifiutano un file.
- `--framework-soundness` — classificazione K-FwAx per assioma
  (`sound` / `trivial-placeholder`). Rispecchia il gate lato kernel
  `SubsingletonRegime.ClosedPropositionOnly` in fase di audit.
- `--coord-consistency` — invariante del supremum `(Fw, ν, τ)` per teorema
  (`consistent` / `verify-lift` / `missing-framework`).
  Rispecchia il controllo lato kernel `check_coord_cite` in fase di audit ed esce
  con codice diverso da zero su qualsiasi violazione `missing-framework`.

Flag comuni:
- `--details` — dettagli completi per singolo avviso.
- `--direct-only` — salta le dipendenze transitive.
- `--no-coord` — disabilita l'audit predefinito delle coordinate per teorema.
- `--format <plain|json>` — predefinito `plain`. `json` produce un output con schema stabile
  per l'applicazione in CI (ad es. far fallire la build se una PR aggiunge una nuova
  dipendenza da un assioma di framework).

Ciascuna modalità di audit emette uno tra:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`
quando viene invocata con `--format json`.

Per i dettagli sui singoli audit:
- [Audit di onestà delle prove](/it/docs/verification/proof-honesty)
- [Coerenza delle coordinate + solidità del framework](/it/docs/verification/coord-consistency-audit)
- [Coordinata MSFS](/it/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

Diagnostica la toolchain di verifica — backend collegati, matrice delle
funzionalità avanzate (interpolazione, sintesi, abduzione) e attivazioni
di funzionalità suggerite. Non modifica il codice utente.

Flag: `--json`.

### `verum smt-stats` {#verum-smt-stats}

Legge le statistiche di instradamento dalla sessione di verifica più recente.

Flag:
- `--json`.
- `--reset` — azzera le statistiche dopo la stampa.

## Strumenti per le prove {#proof-tooling}

I comandi della corsia di prova operano su certificati verificabili dal kernel
(`.vproof`), script di tattiche e sulla cache di verifica. Tutti
accettano i flag globali `--verbose` / `--quiet` / `--color <auto|always|never>`,
omessi dagli elenchi per comando sottostanti.

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

Elabora i teoremi da un file sorgente `.vr` in certificati `.vproof`
verificabili dal kernel.

Flag:
- `--output-dir <DIR>` — directory di output per i file `.vproof` emessi
  (predefinita: `<source-dir>/elaborated/`).
- `--allow-empty` — esce con 0 anche quando vengono prodotti zero certificati
  (tutti i teoremi saltati). Senza questo flag, un'esecuzione in cui tutto è saltato è un
  errore: un successo vuoto è indistinguibile da un gate non collegato
  e viene letto come superato in CI.

### `verum check-proof <FILE>` {#verum-check-proof}

Ri-verifica un certificato di prova `.vproof` tramite il kernel.

Flag:
- `--meta-mode` — ricontrollo con sollevamento di universo: riesegue il kernel con ogni
  `Universe(n)` interpretato come `Universe(n + 1)`, ovvero la prova viene
  rieseguita in un universo strettamente più forte. Un certificato chiuso deve
  essere accettato al lift 0 se e solo se è accettato a qualsiasi lift superiore
  (cumulatività degli universi); una discrepanza indica o un
  bug nell'implementazione dello shift o una dipendenza non valida dall'identità dell'universo
  nella struttura della prova. Utile come controllo di coerenza prima della pubblicazione.
- `--meta-lift <LIFT>` — livello di lift esplicito (`--meta-mode` equivale a
  `--meta-lift 1`; `--meta-lift 0` è identico all'esecuzione predefinita).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

Elabora suggerimenti di obblighi di prova per un goal focalizzato.

Flag:
- `--theorem <THEOREM>` — nome del teorema (usato per l'etichettatura diagnostica
  e l'attribuzione della cronologia).
- `--goal <GOAL>` — rappresentazione della proposizione del goal focalizzato; invia tramite
  stdin con `--goal -` per goal su più righe.
- `--lemma <NAME:::SIGNATURE>` — un lemma nello scope (ripetibile).
- `--max <MAX>` — numero massimo di suggerimenti (predefinito 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

Suggerisce correzioni per una prova non riuscita, indicizzate per tipo di fallimento.

Flag:
- `--kind <KIND>` — tag del tipo di fallimento.
- `--field <KEY=VALUE>` — campi strutturati per tipo (ripetibile);
  le chiavi richieste variano per tipo e una chiave richiesta mancante emerge
  come un errore `InvalidArgument` che indica la chiave.
- `--max <MAX>` (predefinito 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

REPL di prova interattivo con feedback passo-passo sulle tattiche. Sottocomandi:

- `batch` — esegue comandi REPL in modo non interattivo, da un file
  (`--commands`) e/o da flag `--cmd` ripetuti, concatenati nell'ordine della
  CLI.
- `tree` — applica una sequenza di tattiche ed emette l'albero di prova risultante
  come Graphviz DOT (adatto per `dot -Tsvg`); uscita diversa da zero su
  qualsiasi rifiuto del kernel.

### `verum tactic <COMMAND>` {#verum-tactic}

Superficie del catalogo dei combinatori di tattiche. Sottocomandi:

- `list` — ogni combinatore nel catalogo canonico con un riepilogo semantico
  di una riga.
- `explain` — la documentazione strutturata completa per un singolo combinatore.
- `laws` — l'inventario canonico delle leggi algebriche.

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

Propositore di tattiche LLM fail-closed in stile LCF — le proposte vengono
ammesse esclusivamente tramite verifica del kernel, mai considerate affidabili direttamente. Sottocomandi:
`propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

Ispezione dei certificati SMT e report degli adapter. L'ispezione strutturale non è
replay logico delle prove; consulta [comportamento supportato](/it/docs/tooling/cert-replay).
Sottocomandi: `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

Cache di verifica incrementale basata su hash di chiusura. Sottocomandi:

- `stat` — statistiche riepilogative: voci, dimensione, rapporto di hit.
- `list` — ogni nome di teorema memorizzato in cache.
- `get` — un singolo record (impronta + verdetto).
- `clear` — rimuove ogni voce della cache (idempotente).
- `decide` — interroga la cache: segnala Skip / Recheck per l'impronta
  data.

### `verum cubical <COMMAND>` {#verum-cubical}

Catalogo delle primitive cubiche / HoTT. Sottocomandi:

- `primitives` — ogni primitiva con un riepilogo semantico di una riga;
  `--category` filtra su uno tra `identity` / `path_ops` / `induction`
  / `transport` / `composition` / `glue` / `universe`.
- `explain` — documentazione strutturata completa per una singola primitiva.
- `rules` — ogni regola di computazione / riduzione.
- `face` — analizza e valida una formula di faccia (es. `i = 0 ∧ j = 1`).

## Profilazione {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

Controlla un file sorgente o il cog corrente e segnala il lavoro svolto dal compilatore.
Senza flag di sezione, il comando include tutte le sezioni disponibili.

| Opzione | Evidenza nel report |
| --- | --- |
| `--cpu`, `--compilation` | Tempo trascorso (wall-clock) per il controllo e per le singole fasi del compilatore che hanno registrato i tempi. |
| `--memory` | Livelli dei riferimenti registrati dal compilatore e stime dei costi CBGR per funzione ricavate dal sorgente. Il report JSON include le ipotesi del modello. |
| `--cache` | Numero di voci conservate nella cache di analisi CBGR del compilatore. |
| `--all` | Tutte e tre le sezioni da un singolo controllo. |
| `--functions a,b` | Filtra le stime delle funzioni per nome esatto semplice o qualificato. I tempi del compilatore e i conteggi dei livelli coprono l'intero controllo. |
| `--hot-threshold PCT`, `--suggest` | Segnala le funzioni il cui overhead CBGR modellato raggiunge la soglia. Il valore predefinito è il cinque percento. |
| `--precision us`, `--precision ns` | Visualizza il tempo trascorso in microsecondi o nanosecondi. |
| `--json`, `-o PATH` | Emette un documento JSON su stdout oppure scrive il report nel file specificato. Le opzioni possono essere combinate. |

La modalità progetto controlla gli import e le dipendenze installate come parte dell'ordinario controllo del progetto. Un errore di controllo termina con esito negativo. Usa un benchmark per misurare l'esecuzione del programma.

## Documentazione e diagnostica {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

Stampa la spiegazione estesa per un codice di errore (es. `E0312`, oppure
`0312` senza il prefisso).

Flag: `--no-color`.

### `verum info` {#verum-info}

Informazioni sul compilatore.

Flag:
- `--features` — funzionalità di compilazione abilitate.
- `--llvm` — versione / funzionalità di LLVM.
- `--all`.

### `verum diagnose` {#verum-diagnose}

Ispeziona ed esporta i report di crash acquisiti dal crash reporter di `verum`
(panic + segnali fatali, salvati in `~/.verum/crashes/`). Consulta
**[Strumenti → Diagnostica dei crash](/it/docs/tooling/diagnostics)** per il
formato completo, la politica di oscuramento dei dati e le regole di conservazione.

Tutti i sottocomandi leggono da `~/.verum/crashes/` a meno che
`VERUM_HOME` non lo sovrascriva.

#### `verum diagnose list` {#verum-diagnose-list}

Elenca i report recenti, dal più recente al meno recente.

Flag:
- `--limit <N>` (predefinito 20) — limita il numero di voci mostrate.

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

Stampa un singolo report su stdout. Predefinito al più recente.

Flag:
- `REPORT` — percorso di un file `.log` o `.json`.
- `--json` — stampa la forma strutturata anziché il log leggibile dall'utente.
- `--scrub-paths` — sostituisce `$HOME` con `~` e il nome utente
  corrente con `<user>` nell'output stampato. Il report su disco
  non viene modificato.

#### `verum diagnose bundle` {#verum-diagnose-bundle}

Impacchetta i report recenti (coppie `.log` + `.json`) in un unico
`.tar.gz` adatto per essere allegato a una segnalazione.

Flag:
- `-o, --output <path>` (predefinito `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>` (predefinito 5).
- `--scrub-paths` — sanifica ogni file inserito nell'archivio.
  Gli originali in `~/.verum/crashes/` restano intatti.

#### `verum diagnose submit` {#verum-diagnose-submit}

Apre una nuova issue GitHub con i report più recenti tramite la CLI
`gh`. I percorsi vengono sempre oscurati prima del caricamento; il percorso del bundle
viene stampato in modo che l'utente possa allegarlo manualmente (la CLI `gh` non
accetta allegati al momento della creazione della issue).

Flag:
- `--repo <owner/name>` (predefinito `verum-lang/verum`).
- `--recent <N>` (predefinito 3).
- `--dry-run` — stampa il comando `gh` senza eseguirlo.

Richiede `gh auth login`. Termina con un errore chiaro se `gh` non è
installato.

#### `verum diagnose env` {#verum-diagnose-env}

Stampa l'istantanea dell'ambiente di build/host acquisita dal reporter al momento
dell'installazione — versione di `verum`, SHA git, profilo di build, target
triple, `rustc --version`, sistema operativo, architettura, numero di core CPU.

Flag: `--json`.

#### `verum diagnose clean` {#verum-diagnose-clean}

Elimina ogni report nella directory dei crash.

Flag:
- `--yes` — salta la conferma.

## Servizi {#services}

### `verum lsp` {#verum-lsp}

Server di linguaggio.

Flag:
- `--transport <stdio|socket>` (predefinito `stdio`).
- `--port <N>` (richiesto per `socket`).
- Override delle funzionalità del linguaggio.

Il client può impostare `initializationOptions.verumStdlibSource` su `true`. Se l’SDK include i sorgenti corrispondenti e il server annuncia `capabilities.experimental.verumStdlibSource`, il passaggio alla definizione e l’anteprima Peek possono aprire un documento `verum-stdlib://<id>/core/…` in sola lettura. Per ottenere il testo con `verum/stdlibSource` usa l’URI esatto restituito dal server.

### `verum dap` {#verum-dap}

Adapter di debug.

Flag: stessa forma di `lsp`.

## Interattivo {#interactive}

### `verum repl` {#verum-repl}

Flag:
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (alias `verum playground`) {#verum-studio-workspace-alias-verum-playground}

Apre il workspace grafico localmente o su un nodo remoto di sviluppo, compilazione o GPU.
`WORKSPACE` è predefinito alla directory corrente (`.`).

Flag:
- `--host <IP_OR_HOST>` — IP dell'interfaccia o hostname su cui fare il bind (predefinito `127.0.0.1`;
  anche `VERUM_STUDIO_HOST`). Usa `0.0.0.0`, `::` oppure uno specifico IP LAN / WireGuard
  / Tailscale per l'hosting su nodo remoto.
- `--port <PORT>` — porta TCP di ascolto (`0` seleziona una porta effimera disponibile).
- `--public-origin <ORIGIN>` (ripetibile) — origini pubbliche esplicite per
  l'hosting dietro reverse proxy (ad es. `https://studio.node1.example.com`; anche
  `VERUM_STUDIO_PUBLIC_ORIGIN` separato da virgole). Fissa le intestazioni `Host` e
  `Origin` consentite.
- `--token <TOKEN>` — token di sessione Bearer precondiviso opzionale (`>= 24`
  caratteri stampabili non di spaziatura; anche `VERUM_STUDIO_TOKEN`). Se omesso,
  Studio genera un nuovo token CSPRNG a 256 bit all'avvio.
- `--codex <PATH>` / `--agy <PATH>` — seleziona gli eseguibili locali della CLI Codex o Antigravity.
- `--proof <PATH>` — seleziona il worker delle prove sorgente `verum-source-replay`.

Quando è associato a un indirizzo wildcard (`0.0.0.0` o `::`) senza `--public-origin`,
Studio richiede che l'host e la porta di `Origin` del browser corrispondano a `Host`. Studio
serve HTTP in chiaro sul listener associato; termina TLS tramite un reverse proxy HTTPS,
WireGuard/Tailscale o port forwarding SSH quando esponi Studio oltre il
loopback.

Consulta **[Verum Studio](/it/studio)** e **[Manuale di riferimento di Studio](../tooling/studio.md#local-and-remote-node-hosting)**.

### `verum cache <COMMAND>` {#verum-cache}

Consente di consultare e gestire la cache persistente di VBC. Gli script e i progetti locali usano
voci separate nella stessa directory, per impostazione predefinita `$HOME/.verum/script-cache`.
Ogni sottocomando accetta `--root <DIR>` per scegliere un’altra directory.

Per i progetti locali senza dipendenze esterne né impostazioni sovrascritte tramite variabili
d’ambiente, l’interprete può riutilizzare il bytecode se la verifica precedente si è conclusa senza
errori o avvisi. Prima di riutilizzarlo, Verum controlla che il manifesto, l’elenco dei file
sorgente e il loro contenuto siano invariati.

Sottocomandi:
- `path` — stampa la directory radice della cache risolta.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — visualizza le voci memorizzate in cache (`--limit 0` per nessun limite; `--json` emette NDJSON).
- `clear [-y|--yes]` — elimina ogni voce nella cache (`--yes` salta la conferma).
- `gc [--max-size BYTES] [--dry-run]` — rimuove le voci usate meno di recente finché la dimensione totale non è al massimo `--max-size` (supporta i suffissi binari `K`/`M`/`G`; predefinito `256M`).
- `show <KEY>` — visualizza i metadati di una voce tramite chiave esadecimale BLAKE3 a 64 caratteri o qualsiasi prefisso univoco (almeno 4 caratteri esadecimali).

### `verum serve --agent` {#verum-serve-agent}

Espone il protocollo Agent orientato alle macchine su stdio utilizzando JSON-RPC con
framing `Content-Length` (`stdout` emette solo frame di protocollo).

### `verum hooks <COMMAND>` {#verum-hooks}

Gestisce gli hook git di proprietà di Verum per il repository corrente.

Sottocomandi:
- `install` — installa `.git/hooks/pre-commit` eseguendo `verum lint --since HEAD --severity error` e `verum fmt --check`.
- `uninstall` — rimuove l'hook pre-commit gestito da Verum (rifiuta di eliminare hook non gestiti).
- `status` — segnala se un hook è installato e gestito da Verum.

## Diagnostica, parità e architettura {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

Esegue un controllo sullo stato dell'installazione della toolchain.

Flag:
- `--json` — emette un oggetto NDJSON per controllo anziché output leggibile dall'utente.
- `--strict` — esce con codice diverso da zero sia sui warning sia sui fallimenti.

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

Esegue il file `.vr` con l’interprete VBC e poi con LLVM AOT. Il codice `3` segnala un errore, una modalità di esecuzione non confermata o una differenza tra i byte di `stdout`.

Flag:
- `--json` — emette un report di parità leggibile da macchina.

### `verum inspect <BINARY>` {#verum-inspect}

Legge il manifest `Shape` ATS-V incorporato in un binario AOT di Verum compilato senza
richiedere i file sorgente.

Flag:
- `--json` — stampa il JSON grezzo del manifest.

### `verum arch <COMMAND>` {#verum-arch}

Operazioni del sistema di tipi architetturali ATS-V.

Sottocomandi:
- `query` — ispeziona la superficie delle capability transitive inferita, il pin `@arch_module` e il giudizio bidirezionale (`--json` emette il contratto macchina).
- `explain` — produce dati `Shape` strutturati, rilevamenti di anti-pattern e suggerimenti per un cog.
- `catalog` — elenca i codici canonici di anti-pattern (`ATS-V-AP-NNN`).
- `check` — esegue il parsing di un file `.vr`, estrae gli attributi `@arch_module(...)`, applica il catalogo di anti-pattern e segnala le violazioni.

### `verum benchmark <COMMAND>` {#verum-benchmark}

Esegue e confronta suite di benchmark di verifica formale tra sistemi di prova.

Sottocomandi:
- `run` — esegue la suite su un singolo sistema ed emette i risultati grezzi.
- `compare` — esegue su più sistemi (`--system` filtra i target) ed emette una matrice di confronto.
- `metrics` — elenca le metriche supportate e le relative direzioni `higher_is_better`.

## Pacchettizzazione {#packaging}

### `verum package publish` {#verum-package-publish}

Pubblica sul registry.

Flag:
- `--dry-run`.
- `--allow-dirty` — pubblica con modifiche non committate.

### `verum package search <query>` {#verum-package-search}

Flag: `--limit <N>` (predefinito 10).

### `verum package install <name>` {#verum-package-install}

Flag: `--version <version>`.

### `verum cog precompile` {#verum-cog-precompile}

Precompila un cog locale in un archivio `.vbca` — la stessa
pipeline di registrazione globale con cui viene preparata la stdlib stessa, applicata
al tuo cog. Legge `Verum.toml` per il nome e la versione del cog, attraversa l'albero dei
sorgenti e scrive l'archivio nel percorso canonico del registry
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`. Distribuire un
cog precompilato consente ai consumer di saltare la ricompilazione del suo sorgente quando il formato
e i metadati delle dichiarazioni sono compatibili con la toolchain di consumo.

Se il compilatore segnala una visibilità sconosciuta di un campo archiviato, un'identità di stringa
ambigua o un'autorità mancante per la dichiarazione chiamabile, ricompila il cog dichiarante
con `verum cog precompile --cog-dir <DIR>` utilizzando la toolchain corrente. La
directory dei sorgenti deve contenere `Verum.toml`. La ricompilazione rigenera inoltre le
cache dei metadati del compilatore per lo schema corrente. La modifica delle intestazioni di versione
non può recuperare policy dei campi mancanti, equazioni di tipo sorgente o proprietà di
cattura. Consulta [compatibilità degli archivi](/it/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility).

Flag:
- `--cog-dir <DIR>` — directory del cog contenente `Verum.toml` (predefinita:
  directory corrente).
- `--out <FILE>` — sovrascrive il percorso `.vbca` di output.
- `--target <TRIPLE>` — target triple per cui compilare (predefinito: host).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

Verifica che un archivio `.vbca` distribuito dal registry sia **identico byte per byte** a una nuova
precompilazione locale del relativo sorgente — un controllo di riproducibilità e integrità contro le manomissioni. Tre
modalità:

- **Locale:** `--source-dir <DIR> --reference-vbca <FILE>`.
- **Tarball:** `--source-tar <PATH> --reference-vbca <FILE>`.
- **Remoto:** `<name>@<version> [--registry <URL>]` — scarica dal registry sia il
  tarball dei sorgenti sia l'archivio di riferimento, precompila
  localmente e confronta byte per byte.

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Operazioni del registry di distribuzione dei cog.

Sottocomandi: `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>` {#verum-stdlib}

Gestione dell'archivio `.vbca` della libreria standard e dei sorgenti SDK locali. I comandi ordinari
`verum build`, `verum run` e `verum test` usano direttamente l'archivio precompilato incorporato
nel binario senza richiedere un albero sorgente `core/` adiacente;
l'albero sorgente SDK locale è necessario solo per gli strumenti che ispezionano i sorgenti (`verum audit`,
go-to-definition LSP, esecuzione passo-passo nel debugger).

Sottocomandi:
- `check` — esegue il controllo dei tipi sui moduli della libreria standard indicati rispetto alle dichiarazioni del target selezionato.
- `precompile` — precompila `core/` in un archivio `.vbca` (predefinito `target/precompiled-stdlib/runtime.vbca`; sovrascrivi il sorgente con `--stdlib-path`).
- `install` — installa l'albero sorgente SDK della stdlib corrispondente in `~/.verum/sdk-<blake3-prefix>/core/` per gli strumenti che ispezionano i sorgenti (`verum audit`, LSP, debugger).
- `verify` — ricalcola il digest blake3 dell'SDK su disco rispetto al prefisso dell'archivio incorporato nel compilatore in esecuzione ed esce con codice diverso da zero in caso di mancata corrispondenza.
- `list` — elenca gli alberi SDK di Verum installati sotto `~/.verum/`, contrassegnando quello corrispondente al binario in esecuzione.

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

Ispeziona l'intestazione o il payload bytecode di un archivio `.vbc` / `.vbca`.

Flag:
- `--raw` — emette un output su riga singola `key=value` per lo scripting.
- `--dump-fn <SUBSTRING>` — stampa il bytecode di ogni funzione il cui nome contiene `<SUBSTRING>`.
- `--string <ID>` — risolve un identificatore della tabella delle stringhe (come un selettore di metodo `CallM`) nel suo nome.

### `verum tree` {#verum-tree}

Albero delle dipendenze.

Flag:
- `--duplicates`.
- `--depth <N>`.

## Workspace {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

Esegue un comando in ogni membro del workspace.

## Configurazione {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` convalida `verum.toml` dopo aver applicato le opzioni della riga di comando. Mostra il valore esplicito di `debug_info` tenendo conto di `-Z codegen.debug_info=<MODE>`. Se il valore è assente, usa `[profile.dev].debug` e mostra `line` per `true` e `none` per `false`. Il campo JSON è `features.codegen.debug_info`.

Flag:
- `--json` — output leggibile da macchina (schema stabile tra le versioni).
- `-Z key=val` — sovrascrive un’impostazione supportata delle funzionalità del linguaggio.
- `--tier interpret|aot` — anteprima dell'effetto della sovrascrittura del livello.
- Tutti gli altri override delle funzionalità del linguaggio (`--cbgr MODE`, `--scheduler`,
  `--no-cubical`, `--no-refinement`, …) vengono rispettati.

### `verum config validate` {#verum-config-validate}

Valida `verum.toml` senza compilare. Esce con 0 in caso di successo, diverso da zero
con diagnostica in caso di valori non validi (inclusi suggerimenti «intendevi»
per errori di battitura negli enum).

Flag:
- `-Z key=val` e override delle funzionalità del linguaggio — la validazione viene eseguita
  sulla configurazione effettiva unita, quindi vengono intercettate anche combinazioni
  non supportate provenienti dai flag della CLI.

## Esportazione delle prove {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

Esporta IR tipizzato versionato (`typed-ir`) per un singolo file sorgente oppure un'ontologia
in sintassi funzionale OWL 2 (`owl2-fs`) per un progetto. I target di assistenti alla prova
esterni (`dedukti`, `coq`, `lean`, `agda`, `metamath`) vengono riconosciuti e
rifiutati prima di creare o sostituire i file di output, poiché non è disponibile
una traduzione esatta delle prove che preservi gli enunciati.

`verum export-proofs` è un alias per `verum export` con le stesse restrizioni
sui formati e lo stesso rifiuto dei target di prova — consulta
[Esportazione delle prove](../verification/proof-export.md) e
[Flusso di lavoro CLI della verifica](../verification/cli-workflow.md).

Flag:
- `--to <FORMAT>` — `typed-ir` (AST tipizzato versionato) o `owl2-fs` (ontologia).
- `[FILE]` — file sorgente richiesto per `typed-ir`; inutilizzato da `owl2-fs`.
- `-o <PATH>` / `--output <PATH>` — percorso del file di output (predefinito: `<source>.vtir`
  per `typed-ir`, `certificates/owl2-fs/export.ofn` per `owl2-fs`).
- `--with-provenance` — emette un file sidecar di provenienza dell'ontologia in
  `<output>.provenance.json` (registra l'attribuzione dei sorgenti, non un teorema
  verificato; inutilizzato da `typed-ir`).

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

La controparte in ingresso di `verum export` — importa enunciati di teoremi
*da* un altro sistema di prova in Verum. Analizza un file sorgente da
`coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle` o
`hol`, e genera le dichiarazioni trovate.

Flag:
- `--from <SYSTEM>` — il sistema sorgente (vedi l'elenco sopra).
- `--out <PATH>` — scrive l'output generato su un file anziché su stdout.
- `--format <FORMAT>` — `skeleton` (predefinito — emette sorgente `.vr`),
  `json` (payload strutturato per gli strumenti) o `summary` (elenco leggibile
  dall'utente).

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

Importa un formato di base di conoscenza nei tipi di Verum. Il formato
sorgente supportato è la sintassi funzionale **OWL 2** (`--from owl2-fs`, scritta anche
`ofn`); l'importatore emette un file `.vr` (predefinito `<input>.vr`, sovrascrivibile
con `-o/--output`) che modella le classi e le relazioni dell'ontologia come
dichiarazioni Verum.

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

Attraversa i marcatori `@extract` / `@extract_witness` / `@extract_contract`
nell'intero progetto ed emette file di programma per target (Verum, OCaml,
Lean o Coq) in `<DIR>/<decl>.<ext>` (predefinito `extracted/`).

Si tratta di estrazione di *programmi* (il contenuto computazionale secondo
Curry-Howard), distinta da `verum export` che emette *certificati di
prova* per dimostratori esterni.

Flag:
- `[FILE]` — input `.vr` esplicito opzionale. Senza di esso, tutti i file `.vr`
  nella directory del manifest vengono scansionati.
- `--output <DIR>` — directory di output (predefinita `extracted/`).

Comportamento:
- Ogni marcatore emette un file per target. Una dichiarazione che porta
  più attributi `@extract(<target>)` produce un file per
  target.
- La parola chiave `realize="<fn_name>"` su qualsiasi attributo `@extract*`
  cortocircuita la sintesi del corpo ed emette un wrapper sottile che
  delega alla funzione nativa indicata — utile per collegare una
  superficie verificata a una intrinseca di runtime.

Consulta **[Verifica → Estrazione di programmi](/it/docs/verification/program-extraction)**
per la guida completa.

### `verum completions <SHELL>` {#verum-completions}

Genera script di completamento della shell.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

Shell: `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## Versione {#version}

### `verum version` {#verum-version}

Flag: `--verbose`.

L'output dettagliato include la revisione Git incorporata e lo stato dirty, il timestamp di compilazione
in secondi Unix, la versione effettiva del compilatore Rust e il target triple.
Sono gli stessi valori gestiti dall'applicazione usati nei report di crash. Le build da sorgenti prive di Git
riportano `unknown` per la revisione e lo stato dirty.

## Override delle funzionalità del linguaggio {#language-feature-overrides}

Tutti i comandi che compilano o controllano il codice (`build`, `run`, `check`,
`test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`,
`config show`, `config validate`) accettano lo stesso insieme di
override delle funzionalità del linguaggio:

:::caution{title="verum verify non è tra questi"}
`verum verify` non accetta i flag di override delle funzionalità di compilazione —
`verum verify --tier interpret file.vr` termina con `error: unexpected
argument '--tier' found`. Dispone invece del proprio asse di verifica (`--mode`,
`--solver`, `--timeout`, `--budget`); consulta
[Verifica → Flusso di lavoro CLI](../verification/cli-workflow.md).
:::

**Flag di alto livello:**

| Flag | Equivalente in verum.toml |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**Via di uscita generica:**

```
-Z <section>.<field>=<value>
```

Qualsiasi percorso puntato nel manifest (ad es., `-Z types.cubical=false`,
`-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**Precedenza** (bassa → alta): valori predefiniti < `verum.toml` < flag di alto livello
< override `-Z`.

Chiavi `-Z` non valide producono un errore descrittivo che elenca tutti i prefissi
validi. Errori di battitura attivano suggerimenti «intendevi».

## Variabili d'ambiente {#environment-variables}

```
VERUM_HOME                  # radice della toolchain (predefinita ~/.verum)
VERUM_LOG                   # livello di log (trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # token bearer per la pubblicazione di pacchetti
VERUM_NO_CHECK_CACHE        # imposta a 1 per aggirare la CheckCache persistente di verum check
VERUM_STUDIO_HOST           # --host predefinito per verum studio / verum-studio
VERUM_STUDIO_PUBLIC_ORIGIN  # elenco --public-origin separato da virgole per reverse proxy di Studio
VERUM_STUDIO_TOKEN          # token di sessione Studio precondiviso (>= 24 caratteri)
```

La telemetria di instradamento SMT si configura tramite `verum build --smt-stats`
oppure `[verify].enable_telemetry` / `[verify].persist_stats` in `verum.toml`
anziché tramite una variabile d'ambiente.

`verum package publish` legge `VERUM_REGISTRY_TOKEN` prima del proprio file delle credenziali.
Consulta [Pacchetti cog](/it/docs/tooling/cog-packages#publishing) per i requisiti di autenticazione
e pubblicazione.

## Vedi anche {#see-also}

- **[Strumenti → CLI](/it/docs/tooling/cli)** — panoramica orientata all'uso.
- **[Verifica → verifica graduale](/it/docs/verification/gradual-verification)** — strategie `--mode` di verify.
- **[Architettura → integrazione SMT](/it/docs/architecture/smt-integration)** — dettagli interni di `smt-info` / `smt-stats`.
