---
sidebar_position: 1
title: CLI
description: "Documentazione di Verum: CLI."
locale: "it"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/it/docs/tooling/cli"
---

# `verum` — Interfaccia a riga di comando {#verum-command-line-interface}

Il binario `verum` è autonomo: compilatore, interprete, linker,
gestore di pacchetti, server LSP e formattatore in un unico eseguibile. Espone
i seguenti sottocomandi.

## Avvio rapido — dall'obiettivo al comando {#task-to-command}

| Obiettivo | Comando |
|---|---|
| Creare un nuovo progetto | `verum new my_app` (o `--template cli-app` / `web-api` / `library`) |
| Eseguire rapidamente un singolo file `.vr` (interprete Livello 0) | `verum run --interp src/main.vr` |
| Eseguire il type-checking senza compilare un binario | `verum check` |
| Scaricare raffinamenti e contratti con SMT | `verum verify` (`--mode proof` predefinito) |
| Eseguire unit test e property test sotto `tests/` | `verum test` (o `verum test --interp --filter <substr>`) |
| Compilare un binario AOT nativo ottimizzato (Livello 1) | `verum build --release` |
| Formattare ed eseguire il lint del codice in CI | `verum fmt --check && verum lint --deny-warnings` |
| Avviare l'IDE visuale Studio | `verum studio` |

### Target CLI eseguibile {#runnable-cli-target}

Salva questo file come `src/main.vr` (oppure passalo direttamente a `verum run --interp`) per effettuare uno smoke-test di `verum check`, `verum run --interp`, `verum build` e `verum test`:

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Ciclo di vita del progetto {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Compilazione, esecuzione, test {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` usa in modo predefinito l'interprete. L'esecuzione di un progetto con
`verum run` o `verum run ./my-project` utilizza `[codegen].tier` dal relativo
manifesto, il cui valore predefinito è `"aot"`. Passa `--interp` o `--aot` per selezionare
esplicitamente il backend; `--tier interpret` e `--tier aot` sono selettori nominali
equivalenti. `--release` modifica le impostazioni di compilazione senza sovrascrivere
il backend selezionato. Consulta [modalità di esecuzione](/it/docs/architecture/runtime-tiers#selecting-the-execution-mode)
per precedenza e configurazione.

Un file interpretato esplicitamente seleziona il proprio punto di ingresso, anche
quando il compilatore riutilizza il bytecode memorizzato nella cache. Se più moduli in un
progetto dichiarano `main`, specifica il file che contiene quello da eseguire.
Consulta [punti di ingresso](/it/docs/getting-started/project-structure#entry-points).

### Invocazione degli script {#script-invocation}

Gli **script a file singolo** utilizzano una riga shebang `#!` oppure un blocco di metadati
inline `// /// script` per abilitare istruzioni di primo livello senza una funzione `fn main()`
che le racchiuda. L'invocazione semplice `verum file.vr` (senza sottocomando `run`) e
l'esecuzione diretta `./file.vr` richiedono uno shebang `#!` al byte 0 e usano in modo
predefinito l'interprete. Per compilare uno script in codice nativo, usa `verum run --aot file.vr`
(oppure imposta `[profile] tier = 1` nel frontmatter `// /// script`); l'intestazione dello script
abilita comunque il parsing in modalità script. Per comandi rapidi su una sola riga e pipeline
shell, usa `verum -e '<code_or_expr>'` oppure invia il sorgente tramite pipe a `verum -`.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # esecuzione shebang a livello di OS (prima chmod +x)
$ verum hello.vr                # invocazione semplice, senza `run` (richiede #!)
$ verum -e '21 * 2'             # espressione inline (stampa automaticamente 42)
$ echo 'print(42);' | verum -   # script dallo standard input
```

Un file `.vr` privo di shebang deve usare la forma esplicita `verum
run` — la forma abbreviata mostra un avviso operativo che rimanda a
`verum run`. Il contratto completo, lo schema del frontmatter e la propagazione
del codice di uscita si trovano in **[Per iniziare → Modalità
script](/it/docs/getting-started/script-mode)**.

#### Flag dei permessi {#permission-flags}

Usa la forma esplicita `verum run` per impostare i flag dei permessi per uno
script. Questi flag integrano le dichiarazioni del frontmatter:

```bash
verum run --allow=<scope>[=<target>] script.vr  # aggiunge una singola concessione
verum run --allow-all script.vr               # insieme universale di concessioni
verum run --deny-all script.vr                # insieme vuoto di concessioni
```

`--allow` è ripetibile: `--allow=net=api.example.com:443
--allow=fs:read=./data` li installa entrambi. `--allow-all` e
`--deny-all` si escludono a vicenda e prevalgono sui flag `--allow`
ripetuti.

Gli argomenti successivi al file nelle invocazioni semplici `verum script.vr ...`
vengono passati allo script. Usa `verum run` quando imposti i flag del runner.

Flag di permesso espliciti installano una politica anche senza frontmatter. Array di
permessi esplicitamente vuoti e `--deny-all` selezionano concessioni vuote applicate;
l'omissione sia delle dichiarazioni sia dei flag mantiene la precedente esecuzione senza
restrizioni. Modalità dei permessi e concessioni contribuiscono alle identità della cache VBC e AOT.

Le concessioni di filesystem `fs:read` e `fs:write` sono applicate separatamente con
normalizzazione lessicale dei percorsi, le concessioni `env` regolano letture, scritture ed
enumerazione `env.vars()`, e le concessioni `net` supportano sottodomini jolly `*.domain`.
I simboli FFI grezzi non classificati al di fuori della tabella di confine del runtime aggirano
tuttora il gate FFI, e questi controlli a runtime non sostituiscono l'isolamento a livello di OS
per codice non fidato. Consulta
[Permessi degli script e limiti di applicazione](/it/docs/getting-started/script-mode#enforcement-limits).

`verum test` e `verum bench` costituiscono la superficie di test rivolta agli sviluppatori —
test basati su proprietà (property-based testing) con shrinking integrato,
test parametrizzati, replay deterministico del seed, formati di output CI
(JUnit / TAP / SARIF) e benchmark a budget temporale in stile Criterion.
Guida completa in **[Strumenti → Testing](/it/docs/tooling/testing)**;
approfondimento su PBT in **[Strumenti → Property testing](/it/docs/tooling/property-testing)**.

## Compilazione della libreria standard {#standard-library-compilation}

Per verificare singoli moduli durante lo sviluppo, passa i rispettivi nomi qualificati di file-modulo. Il compilatore risolve gli import rispetto all'intero albero dei sorgenti selezionato per il target ed esegue il type-checking dei corpi dei moduli indicati.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

In modo predefinito, la verifica utilizza la piattaforma host. Usa `--target` per selezionare le dichiarazioni e i corpi di funzione abilitati da `@cfg` per una piattaforma diversa. Ad esempio, puoi verificare sorgenti Linux su macOS.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

Un modulo escluso dal target non supera la verifica. Le verifiche dei sorgenti non pubblicano un archivio né eseguono codice del target.

Per verificare ogni modulo e produrre l'archivio e i relativi metadati, esegui la compilazione completa.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` limita il numero di worker indipendenti per l'ammissione dei sorgenti.
Usa `1` per l'ammissione sequenziale; ometti l'opzione per usare il valore
predefinito di parallelismo disponibile del compilatore. Conteggi nulli e non interi vengono rifiutati.
Il budget dei worker non parallelizza ogni fase di compilazione. Ciascun worker
possiede il proprio stato di inferenza, mentre le dichiarazioni sono condivise tramite uno
snapshot immutabile del progetto. La diagnostica dei sorgenti mantiene il proprio ordine originale e punta
ai file nell'albero dei sorgenti selezionato. Quando un metodo fallisce, il compilatore
continua a verificare gli altri metodi attivi nella stessa implementazione.
Ogni diagnostica punta al metodo che l'ha causata.

Quando più moduli segnalano lo stesso intervallo sorgente correlato, il riepilogo
degli errori elenca il file, la riga, il codice diagnostico quando disponibile e il
numero di moduli interessati. Ad esempio, diversi errori di accesso ai campi possono
ricondurre alla stessa dichiarazione di visibilità. Ogni singolo errore identifica
comunque l'uso che il compilatore ha rifiutato.

Qualsiasi errore di ammissione dei sorgenti impedisce la pubblicazione dell'archivio. Una chiamata di
produzione riuscita scrive l'archivio, i metadati dei tipi, il grafo dei simboli e la relativa
ricevuta di validazione. `--target`, quando fornito, deve corrispondere al target di build
del produttore dell'archivio.

`Modules with unavailable operations` conta i moduli sorgente distinti in cui
il compilatore ha rilevato un'operazione intrinseca o una meta-funzione non disponibile. Un membro
dell'archivio può contenere diversi moduli sorgente. La compilazione può pubblicare l'archivio
con un conteggio diverso da zero. Raggiungere un'operazione segnalata provoca un panic.

Con `--verbose`, `verum stdlib precompile` scrive una riga di report sullo standard
error dopo la pubblicazione. Rimuovi il prefisso `[stdlib-unavailable] `, incluso
lo spazio finale, e analizza il resto della riga come JSON. Il campo
`affected_modules` fornisce il conteggio indicato sopra. Ogni voce in `operations`
identifica il `module` sorgente, l'`offset` in byte a base zero nel relativo file
sorgente, la `function` che lo racchiude (o `<top-level>`) e l'`operation`.
Un array vuoto indica che il compilatore non ha rilevato tali siti in questa build.
Esegui il progetto per verificare i percorsi di codice che utilizza.

Quando compili la toolchain Rust, imposta `VERUM_PRECOMPILE_THREADS` allo stesso
conteggio positivo di worker per controllare la compilazione automatica della stdlib. Questa impostazione di
pianificazione non rende valido un archivio obsoleto né disabilita alcun controllo semantico.

## Query architetturali e identità dei livelli {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # che cosa può fare questo codice?
verum diff-tiers FILE [--json]        # entrambi i livelli concordano al riguardo?
```

**`verum arch query`** risponde alla domanda rivolta alle macchine della
disciplina inference-first di ATS-V-2: la superficie di capability *inferita*
del modulo (risolta per righe e transitiva — un `Network` di un helper
raggiunge la superficie del modulo attraverso il grafo delle chiamate, e i chiamati
montati risolvono oltre i confini del modulo), il *pin* `@arch_module`
se dichiarato, e il giudizio bidirezionale tra i due —
**escalation** (il codice supera il pin) e **diritti morti** (fissati nel pin,
mai esercitati). I riepiloghi per funzione portano le relative variabili di riga
aperte (parametri dotati di capability con nome), e le chiamate locali non risolte
vengono *fatte emergere, mai indovinate*. `--json` emette lo schema macchina append-only
che gli agenti di coding consumano nel ciclo chiedi → patch → diff;
ogni atomo porta la propria provenienza (`computed`, oppure la fonte di citazione
per i pin extern e le dichiarazioni `@max_shape` dei protocolli).

**`verum diff-tiers`** esegue il programma due volte. Usa gli stessi dati in ingresso e isola le operazioni di scrittura. Il risultato è `identical` solo se entrambe le modalità di esecuzione sono confermate, i due processi terminano con codice `0` e `stdout` coincide byte per byte. In caso contrario il comando restituisce `DIVERGENT` ed esce con codice `3`. Il rapporto `--json` indica il motivo in `reason` e la modalità effettiva di ogni esecuzione in `route`. Se le uscite differiscono, riporta la prima riga interessata e lo scostamento in byte.

## Manifesti della forma dei binari {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # che cosa dichiara di fare questo binario?
```

Ogni binario AOT incorpora un **manifesto della forma** (*shape manifest*): un blocco JSON
contrassegnato da magic che contiene la versione dello schema, la toolchain di compilazione e la
superficie di capability del programma (fissata tramite pin e inferita) così come il compilatore
l'ha giudicata. `verum inspect` lo rilegge **senza il compilatore** —
da qualsiasi binario Verum, ovunque — così un artefatto distribuito può rispondere alla domanda
"che cosa puoi fare?" anni dopo la sua compilazione. Un binario non Verum viene
rifiutato con una diagnosi (uscita 1), mai interpretato per tentativi.

## Verifica e analisi {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` esegue due motori cooperanti: un percorso rapido a scansione testuale
(20 regole — costrutti in stile Rust, dichiarazioni di contesto mancanti, percorsi critici CBGR, …)
e un percorso guidato dall'AST (regole sui tipi di raffinamento e altre regole esclusive di Verum
la cui evidenza è strutturale). Consulta **[Riferimento →
Regole del linter](/it/docs/reference/lint-rules)** per l'insieme di regole predefinito,
**[Architettura → Motore di lint](/it/docs/architecture/lint-engine)**
per la progettazione, e **[Ricettario → Ricette per il linter](/it/docs/cookbook/linter-recipes)**
per ricette pre-commit / CI / migrazione.

Le modalità di verifica corrispondono alle strategie documentate in **[Verifica →
verifica graduale](/it/docs/verification/gradual-verification)**.

### Sottocomandi di audit — `verum audit` {#audit-subcommands}

`verum audit` è lo strumento per il confine di fiducia sull'intero progetto. Espone
**52 gate** (51 gate individuali organizzati in nove fasce più l'aggregatore
`--bundle`), insieme ai modificatori di gate (`--no-coord`, `--docker`,
`--backend` e `--strict`).
Ciascun gate emette sia output leggibile dall'uomo sia JSON strutturato
(in `target/audit-reports/*.json`); il JSON è ancorato a `schema_version`
per uso archivistico. Per la formalizzazione a livello di predicati consulta
[Verifica → gate di solidità](../verification/soundness-gates.md);
per il flusso di lavoro consulta
[ATS-V → protocollo di audit](../architecture-types/audit-protocol.md).

#### Fascia di solidità del kernel (13 gate) {#kernel-soundness-band-13-gates}

| Flag | Verifica |
|------|----------|
| `--kernel-rules` | L'elenco delle regole di inferenza della base fidata (una riga per regola con citazione) |
| `--kernel-recheck` | Riverifica ogni teorema del progetto rispetto alla base fidata |
| `--kernel-soundness` | Verifica l'inventario astratto delle regole ed emette file di schema Lean e Coq. Il report elenca operazioni non supportate e giudizi del modello mancanti. L'esecuzione di strumenti esterni e la corrispondenza Rust hanno evidenze separate. |
| `--trust-extension-report` | Elenca lo stato dello schema di ciascuna regola, riferimenti a framework non verificati, ammissioni esplicite, rifiuti eseguibili o giudizi del modello mancanti. [Assiomi dei framework](/it/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Esegue Lean, Coq e Isabelle sui rispettivi export. Lean e Coq verificano gli schemi delle regole supportati. Isabelle copre il frammento strutturale. Un risultato `SchemaElaborated` significa che lo strumento ha accettato lo schema generato. `--backend` seleziona il prover e `--strict` richiede che ciascun prover selezionato sia disponibile. [Verifica con prover esterni](/it/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Esegue la batteria canonica di certificati attraverso Rust e l'eseguibile Lean e confronta le decisioni di accettazione/rifiuto per ciascun input. [Verificatore differenziale Lean](/it/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | Il manifesto kernel_v0 ospitato autonomamente in Verum rispetto al filesystem |
| `--kernel-intrinsics` | Registro delle primitive intrinseche del kernel — ogni voce di dispatch `kernel_*` |
| `--kernel-discharged-axioms` | Inventario delle evidenze delle primitive intrinseche; `structural_only`, zero risoluzioni di prove, diverso da zero per obblighi non verificati |
| `--differential-kernel` | Gate di accordo N-vie sulla batteria canonica da 24 certificati. Esegue ogni certificato attraverso il registro predefinito del kernel — Slot A (bidirezionale + WHNF), Slot B (Normalizzazione per valutazione con closure + quote indicizzato per livello), Slot C (verificatore di meta-solidità guidato da manifesto) — e asserisce accettazione/rifiuto unanime. Complementare a `--differential-lean-checker`: quel gate confronta il kernel della base fidata con una reimplementazione Lean indipendente tra linguaggi diversi; questo gate confronta tre algoritmi strutturalmente distinti nello stesso processo sulla stessa batteria. Consulta [differenziale a tre kernel](/it/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Fuzzing per mutazione basato su proprietà sul roster di seed della batteria canonica. Ogni iterazione sceglie un seed, campiona una catena di mutazioni (lunghezza 1–3 da una grammatica a 11 varianti — sollevamenti di universo, scambi di sottotermini, riscritture del dominio dei binder, iniezioni di applicazione, sostituzioni di variabili libere), la applica ed esegue il mutante attraverso il registro predefinito del kernel (Slot A / B / C). Le discordanze vengono ridotte automaticamente (auto-shrunk) a un caso minimo di fallimento tramite rimozione greedy di 1 elemento. Il report di audit riporta i conteggi di hit per mutazione + conteggi di hit per seed + distribuzione delle lunghezze di catena, così che il bias di campionamento sia osservabile quando il gate supera la verifica. Consulta [property fuzz](/it/docs/architecture/property-fuzz). |
| `--reflection-tower` | Impronte dichiarate e campioni finiti di riflessione; diagnostica strutturale, non prove di teoremi |
| `--codegen-attestation` | Stato della risoluzione tramite kernel per singolo passo di codegen |

#### Fascia ATS-V (tipi architetturali) (6 gate) {#ats-v-architectural-types-band-6-gates}

| Flag | Verifica |
|------|----------|
| `--arch-discharges` | Il catalogo da 46 schemi di anti-pattern (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Densità di annotazioni + report sugli `Shape` mancanti |
| `--arch-corpus` | Inventario per ciclo di vita dei `cog` annotati |
| `--counterfactual` | Batteria di scenari non distruttiva sugli `Shape` |
| `--adjunctions` | Rilevamento delle aggiunzioni architetturali (4 coppie canoniche) |
| `--yoneda` | Verificatore di equivalenza di Yoneda secondo la specifica ATS-V §20.7 |

#### Fascia framework + citazioni (10 gate) {#framework-citation-band-10-gates}

| Flag | Verifica |
|------|----------|
| `--framework-axioms` | ogni marcatore `@framework(name, "citation")`, raggruppato |
| `--framework-conflicts` | coppie di framework note come incompatibili |
| `--framework-soundness` | classificazione K-FwAx per assioma (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | Inventario dei fondamenti per `cog` |
| `--accessibility` | `enact` / `EpsilonOf` senza `@accessibility(λ)` |
| `--soundness-iou` | Elenca le regole non risolte per categoria, distinguendo ammissioni esplicite, riferimenti non verificati, operazioni non supportate e controlli nativi esterni al modello. |
| `--dependent-theorems <axiom>` | esploratore del grafo delle applicazioni per l'impatto a valle |
| `--apply-graph` | Risoluzione delle dipendenze e inventario dei teoremi non verificati; la risoluzione non dimostra le applicazioni |
| `--bridge-discharge` | Attraversa le chiamate `apply kernel_*_strict(args)` nei corpi delle prove e riesegue le chiamate con argomenti letterali tramite `verum_kernel::dispatch_intrinsic` |
| `--bridge-admits` | ammissioni dei marcatori bridge + relativi IOU di citazione |

#### Fascia igiene + coerenza (7 gate) {#hygiene-coherence-band-7-gates}

| Flag | Verifica |
|------|----------|
| `--hygiene` | classificazione delle forme superficiali autoreferenziali (report di fattorizzazione) |
| `--hygiene-strict` | rifiuta `self` grezzo nelle funzioni libere (gate CI) |
| `--coord` | coordinata MSFS `(Framework, ν, τ)` per teorema (modalità solo coordinate, saltando l'audit delle dipendenze) |
| `--coord-consistency` | gate del supremum delle coordinate citate per teorema |
| `--coherent` | stato α-cert ⟺ ε-cert di `@verify(coherent*)` per teorema |
| `--epsilon` | ogni marcatore `@enact(epsilon = …)` raggruppato per primitiva ε |
| `--proof-honesty` | classificazione della forma del corpo della prova per teorema |

#### Fascia cross-formato + esportazione (3 gate) {#cross-format-export-band-3-gates}

| Flag | Verifica |
|------|----------|
| `--round-trip` | stato di round-trip 108.T per teorema (Decidable / SemiDecidable / Undecidable) |
| `--cross-format` | matrice di copertura cross-formato (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | chiusura delle sottoclassi OWL 2 + violazioni di ciclo / disgiunzione |

#### Fascia meccanizzazione + copertura (6 gate) {#mechanisation-coverage-band-6-gates}

| Flag | Verifica |
|------|----------|
| `--htt-roadmap` | stato della copertura di meccanizzazione Lurie HTT |
| `--ar-roadmap` | stato della copertura di meccanizzazione Adámek-Rosický |
| `--manifest-coverage` | Verifica ogni campo del manifesto `verum.toml` e segnala il relativo stato di cablaggio nel compilatore (`load-bearing` / `partial` / `forward-looking`) |
| `--mls-coverage` | Verifica la copertura Multi-Level Security nei sorgenti `.vr` (confini `@declassify`, funzioni e parametri classificati e consumatori di contesto sink) |
| `--verify-ladder` | enumerazione della scala delle strategie di verifica per `cog` |
| `--ladder-monotonicity` | il controllo di monotonicità dell'ordinale ν sulla scala di verifica |

#### Fascia strumenti (2 gate) {#tooling-band-2-gates}

| Flag | Verifica |
|------|----------|
| `--proof-term-library` | inventario degli esempi canonici di termini di prova |
| `--signatures` | audit delle firme per round-trip cross-formato |

#### Flag modificatori dei gate {#gate-modifier-flags}

Questi flag modificano una specifica modalità di audit anziché fungere da gate di audit autonomi:

| Flag | Modifica | Effetto |
|------|----------|---------|
| `--no-coord` | `verum audit` semplice | Salta il passaggio predefinito sulle coordinate per singolo teorema che `verum audit` semplice esegue insieme all'audit delle dipendenze; ignorato quando è impostato un qualsiasi flag di gate di audit specifico. |
| `--docker` | `--cross-format-roundtrip` | Esegue gli strumenti di prova esterni all'interno di immagini container anziché tramite i binari del `PATH` host (equivalente a `VERUM_FOREIGN_TOOL_BACKEND=docker`). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Seleziona quali backend di dimostrazione invocare (ripetibile; predefinito `all`). |
| `--strict` | `--external-prover-replay` | Fa fallire il gate sia sui prover non disponibili sia sugli errori gravi. |

#### Fascia stdlib precompilata + registro (4 gate) {#precompiled-stdlib-registry-band-4-gates}

| Flag | Verifica |
|------|----------|
| `--stdlib-layers` | classificazione dei livelli runtime / proof / meta sull'archivio stdlib incorporato |
| `--proof-archive` | decodifica la tabella `theorems` dell'archivio incorporato e riverifica ciascuna ricevuta di risoluzione |
| `--cross-format-roundtrip` | esportazione Coq / Lean 4 per teorema e controllo di round-trip con strumento esterno |
| `--attribute-registry` | esporta ogni attributo riconosciuto dal compilatore con i relativi target e arità |

#### Fascia dispatcher specifici per dominio {#domain-specific-dispatcher-band}

Dispatcher mirati instradano specifiche forme di predicati attraverso l'infrastruttura
esistente del router delle capability (nessuna nuova superficie FFI) e producono esiti
strutturati mappati sui verdetti di verifica. Questi dispatcher vengono eseguiti
automaticamente anziché tramite un flag CLI separato di `verum audit` (non esiste
alcuna opzione `--count-o-dispatch` su `verum audit`):

| Dispatcher | Instrada |
|------------|----------|
| `verum_smt::count_o_dispatch` | Predicati OWL 2 `count_o_unbounded` all'interno di contesti limitati da raffinamento → SMT Finite Model Finding (consulta [Verifica → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Aggregatore (1 gate) {#aggregator-1-gate}

| Flag | Verifica |
|------|----------|
| `--bundle` | Aggrega gli audit configurati; un riepilogo non costituisce un certificato di ogni teorema del corpus |

`--format plain` (predefinito) emette output leggibile dall'uomo. `--format json`
emette uno schema stabile analizzabile da macchina, adatto alle dashboard CI
e all'archiviazione in `audit-reports/*.json`. Ogni sottocomando può essere passato
singolarmente (ad es. `verum audit --framework-axioms`); ispeziona il report del bundle
per i gate effettivamente inclusi.

I gate delle prove per primitive intrinseche, riflessione e grafo delle applicazioni segnalano
le evidenze strutturali separatamente dallo stato delle prove. Restituiscono un valore diverso da zero
quando rimangono obblighi non verificati. Né una diagnostica positiva né una voce bibliografica
forniscono un termine di prova nativo. Consulta [Audit sull'onestà delle prove](../verification/proof-honesty.md).

### Profilazione della verifica e budget — `verum verify` {#verification-profiling--budgets}

L'impostazione predefinita è `--mode proof`. Usa `thorough` o `certified` per selezionare la strategia corrispondente. Per un file, anche `compare`, `cubical` e `dependent` selezionano il percorso di prova. La modalità `runtime` del progetto esegue una verifica senza dimostrare i contratti. Consulta il [flusso di lavoro di verifica](../verification/cli-workflow.md) per i report sui file e i codici di uscita.

| Flag | Scopo |
|------|-------|
| `--profile` | Mostra quanto tempo richiedono ciascuna analisi, preparazione della prova e verifica. |
| `--profile-obligation` | Abilita `--profile` ed elenca fino a dieci dei controlli più lenti, inclusi i tentativi falliti. |
| `--budget DURATION` | Imposta il budget temporale del progetto (`120s`, `2m`, `1h` o un numero di secondi). Con `FILE`, la CLI avvisa e ignora il budget. Quando si verifica un progetto con `--mode runtime` senza confronto, la CLI produce testo semplice e ignora `--budget` e `--export`. |
| `--export PATH` | Abilita `--profile` e salva un report JSON. Per un singolo file, usa `verum verify src/main.vr --export report.json`. Il rapporto del progetto indica l’esito di ogni file in `files[].status`. La strategia di dimostrazione si trova in `mode`. Quando `mode` vale `compare`, la strategia si trova in `comparison_strategy`. |
| `--distributed-cache URL` | Cache delle prove condivisa su S3 / Redis (ad es. `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | Per il progetto, seleziona un profilo da `[verify.profiles]` in `verum.toml`. |
| `--diff GIT_REF` | Un elenco di file modificati da `--diff` non garantisce che verranno verificati solo quei file. Fornisci al comando un percorso specifico quando l'isolamento è importante. |
| `--dump-smt DIR` | Scarica ogni query SMT-LIB in `DIR/<function>-<idx>.smt2`. |
| `--check-smt-formula FILE` | Invia un file `.smt2` grezzo al risolutore configurato; stampa `sat/unsat/unknown`. Ignora l'argomento `FILE`. |
| `--solver-protocol` | Registra ogni invio/ricezione del risolutore su stderr, con prefisso `[→]` / `[←]`. |
| `--lsp-mode` | `--lsp-mode` o `VERUM_LSP_MODE` emette una diagnostica JSON per riga. Restano validi `--export` e i consueti codici di uscita. |
| `--interactive-tactic` | Apre la stessa sessione di progetto di `--interactive`. Ometti `FILE`. |
| `--smt-proof-preference FORMAT` | Valida il formato selezionato (`verum-native` in modo predefinito, `canonical` o `alethe`). Non scrive alcun certificato. |
| `--closure-cache` | In modalità progetto, `--closure-cache` richiede la memorizzazione nella cache dei teoremi. `--closure-cache-root PATH` seleziona la directory e richiede anch'esso la memorizzazione nella cache. Confronta le esecuzioni con gli stessi [input](../tooling/incremental-cache.md) e verifica i hit effettivi della cache prima di attribuire un'accelerazione al riutilizzo. |
| `--closure-cache-root PATH` | Richiede una directory per la cache dei teoremi del progetto e implica `--closure-cache`. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) esegue separatamente il dispatcher del progetto. Leggi `theorems[].verdict`. `open` e `timeout` fanno fallire l'esecuzione. `dispatch_pending` è un fallimento per `thorough` e `certified` e un avviso consultivo negli altri casi. Solo `closed` indica che il dispatcher ha chiuso l'obbligo. Un teorema in sospeso conta una sola volta in `pending_strict` se almeno una delle strategie dichiarate è `thorough` o `certified`. In `totals`, `dispatch_pending` include `pending_strict`. Un valore positivo di `hard_failures` produce il codice di uscita `105`. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | Formato di output per `--ladder`. JSON adatto al consumo da parte di CI / IDE. |

Equivalenti nel manifesto in `[verify]`: `total_budget`, `slow_threshold`,
`distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`,
`profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`.
I flag CLI prevalgono sempre sul manifesto.

## Catalogo delle tattiche {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Espone il catalogo canonico da 15 combinatori + 12 leggi algebriche.
Utilizzato dal completamento IDE, dal generatore della documentazione e dal pinning delle forme in CI.
Guida completa in **[Strumenti → Catalogo delle tattiche](/it/docs/tooling/tactic-catalogue)**.

## Bozza delle prove {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Suggerimenti ordinati per il passo successivo della tattica su uno stato di prova focalizzato.
Alimenta i pannelli hover di LSP / REPL.
Guida completa in **[Strumenti → Bozza delle prove](/it/docs/tooling/proof-drafting)**.

## Riparazione delle prove {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Dove `<K>` è uno tra: `refine-depth`, `positivity`, `universe`,
`fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`,
`apply-mismatch`, `tactic-open`.

Motore strutturato di suggerimenti per la riparazione di fallimenti tipizzati di prova / kernel.
Guida completa in **[Strumenti → Riparazione delle prove](/it/docs/tooling/proof-repair)**.

## Cache incrementale con hash di chiusura {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Superficie di ispezione / controllo per la cache degli hash di chiusura per singolo teorema
(`target/.verum_cache/closure-hashes/`). Il flag `verum verify
--closure-cache` è il lettore/scrittore di produzione; questo sottocomando
serve per l'ispezione ad-hoc + script CI. Guida completa in
**[Strumenti → Cache incrementale](/it/docs/tooling/incremental-cache)**.

## Importazione di teoremi da sistemi esterni {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Legge un file sorgente Coq / Lean 4 / Mizar / Isabelle ed emette uno scheletro
Verum `.vr` con una dichiarazione ammessa tramite `proof by axiom;` per ciascun
teorema importato, attribuito alla fonte tramite
`@framework(<system>, "<source>:<line>")`. Nota che `verum export` attualmente
rifiuta i target di prova esterni (`coq`, `lean`, `dedukti`, `agda`, `metamath`);
consulta **[Strumenti → Importazione da sistemi esterni](/it/docs/tooling/foreign-import)**
per il flusso di lavoro completo e la nota sugli scheletri `axiom`.

## Protocollo tattico LLM {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

Propositore di prove LLM fail-closed in stile LCF. Un LLM può proporre
sequenze di tattiche per un goal focalizzato, ma il kernel riverifica ogni
passo prima del commit — qualsiasi rifiuto scarta la proposta.
Ogni invocazione viene registrata in un registro di audit append-only con chiave
ID del modello + hash del prompt + hash del completamento, così che la prova sia
riproducibile dal log. Guida completa in **[Strumenti → Protocollo tattico
LLM](/it/docs/tooling/llm-tactic)**.

## REPL delle prove {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Driver batch non interattivo per la macchina a stati del REPL delle prove.
Applica tattiche, naviga con `undo` / `redo`, richiedi suggerimenti ed
emetti l'albero della prova in formato Graphviz DOT — tutto dalla shell, con
riscontro completo a livello di kernel a ogni passo. Uscita diversa da zero su qualsiasi
rifiuto del kernel (adatta alla CI). Guida completa in **[Strumenti →
REPL delle prove](/it/docs/tooling/proof-repl)**.

## Registro di distribuzione dei cog {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

Questi comandi mantengono un catalogo locale di manifesti JSON di verifica.
`publish` e `verify` ricalcolano l'hash della catena dalle stringhe di hash
memorizzate nella busta. Non calcolano l'hash dei file sorgente o degli output di build,
non autenticano le attestazioni né stabiliscono la riproducibilità.

Per un nome e una versione già esistenti, un hash della catena registrato differente viene rifiutato.
Lo stesso hash della catena viene accettato come operazione nulla (no-op), lasciando invariato
il manifesto memorizzato anche se la descrizione, i tag o le attestazioni inviate differiscono.
`consensus` confronta gli hash della catena registrati tra radici del filesystem.

Consulta il [registro locale dei manifesti dei cog](/it/docs/tooling/cog-registry) per questi
comandi e i relativi limiti. La pubblicazione degli archivi sorgente utilizza il distinto
[flusso di lavoro dei pacchetti cog](/it/docs/tooling/cog-packages).

## Replay dei certificati SMT {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

Ispezione dei certificati SMT e report degli adattatori. L'adattatore solo-kernel verifica
integrità e struttura; non stabilisce la validità logica né rimuove i risolutori
dalla base di calcolo fidata. Gli adattatori esterni di replay delle inferenze non sono
supportati. Entrambi i comandi di replay emettono i rispettivi report e falliscono quando
manca l'autorità di prova, inclusi i controlli incrociati senza `--require-consensus`. Consulta
[Ispezione dei certificati SMT](/it/docs/tooling/cert-replay) per il significato e i limiti dei risultati.

## Benchmarking continuo {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Superficie di confronto diretto rispetto a Coq / Lean4 / Isabelle / Agda
su nove metriche canoniche (LOC del kernel, velocità di compilazione,
picco di memoria, copertura di esportazione cross-formato, copertura della libreria
di tattiche, diversificazione della fiducia, accettazione di tattiche LLM, ecc.).
L'output Markdown evidenzia la cella migliore per ciascuna metrica.
Guida completa in **[Strumenti → Benchmarking continuo](/it/docs/tooling/benchmarking)**.

## Documentazione auto-paper {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Attraversa ogni dichiarazione `theorem`, `lemma`, `corollary` e `axiom` nel
progetto (oppure solo le dichiarazioni `public` quando viene passato `--public`)
ed effettua il rendering in Markdown / LaTeX / HTML direttamente dal corpus.
Elimina il problema della doppia sorgente (`paper.tex` + corpus Verum): il
corpus È la bozza dell'articolo. Guida completa in
**[Strumenti → Generatore auto-paper](/it/docs/tooling/auto-paper)**.

## Profilazione — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

Il primo comando cronometra una verifica del `cog` corrente. Il secondo verifica un
file e salva lo stesso report che stampa. L'ultimo restringe il modello statico
dei costi alla funzione indicata. Un report di progetto qualifica i nomi delle
funzioni con i rispettivi moduli in modo che due funzioni con lo stesso nome restino
distinguibili.

Usa i tempi del compilatore per indagare sulle verifiche lente. Usa il modello CBGR per
ispezionare i riferimenti e scegliere che cosa sottoporre a benchmark. L'esecuzione a runtime e
la verifica delle prove hanno le proprie misurazioni.

## Documentazione e diagnostica {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # ad es. verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # backend di verifica
verum smt-stats [--json] [--reset]     # telemetria di instradamento dell'ultima sessione
```

`verum explain` accetta il codice esattamente come lo stampa la diagnostica — il
codice `E400` in `error<E400>: type mismatch`. La `E` iniziale è facoltativa, quindi
funziona anche `verum explain 400`. I codici sono suddivisi in fasce in base a cosa è andato storto:

| Fascia | Significato | Esempio |
|--------|-------------|---------|
| `E0xx` | parsing | `E001` unexpected token |
| `E1xx` | risoluzione dei nomi | `E100` undefined variable, `E102` wrong arity |
| `E2xx` | moduli | `E201` circular import |
| `E3xx` | memoria e lifetime | `E305` uninitialized value, `E310` use after move |
| `E4xx` | tipi | `E400` type mismatch, `E404` unknown member, tipo non risolto o implementazione di protocollo mancante |
| `E5xx` | verifica | `E502` refinement predicate false |
| `E6xx` | contesti | `E600` context not provided |
| `E8xx` | FFI | `E800` foreign call convention |
| `E9xx` | interno | `E900` internal compiler error |

Esegui `verum explain E404` per vedere come correggere un campo di record e come
assegnare un tipo di elemento a una lista vuota. Per un campo di record scritto in modo errato, la
diagnostica punta all'etichetta. Il compilatore considera i campi visibili sul
tipo selezionato e omette la modifica suggerita quando più nomi sono ugualmente vicini.

Quando esegui una bozza dallo standard input con `--stdin-filepath`, la
diagnostica mostra il testo che il compilatore ha verificato. Il file su disco resta
invariato. Se una posizione può riferirsi a più revisioni diverse nella
stessa sessione, il compilatore stampa la posizione senza un estratto del sorgente.

Una verifica di progetto fallita stampa un unico riepilogo. Due errori su righe diverse
hanno comunque posizioni separate, anche quando i loro messaggi coincidono.

Un messaggio come `source dependencies changed while loading` nomina una
dichiarazione il cui precedente type check dipendeva da un diverso registro dei
moduli. Cerca la lookup modificata, l'alias del modulo o il catalogo nel
messaggio. Una dichiarazione in conflitto significa che due definizioni sono state presentate
sotto un unico nome qualificato. Le dichiarazioni chiamabili in conflitto segnalano entrambe
le posizioni fisiche `file:line:column` nel sorgente sia con `--interp` (Livello 0) sia con
`--aot` (Livello 1) attraverso l'output diagnostico leggibile dall'uomo (`pretty`) e strutturato
(`--format json`), citando il nome chiamabile in conflitto una sola volta
senza esporre identificatori interni di funzione. Il compilatore rifiuta di riutilizzare
entrambi i risultati incoerenti. Se ciò accade in un progetto pulito, includi gli
import, il target, la versione CLI e la diagnostica esatta nella segnalazione del bug.

Mantieni eventuali zeri iniziali. `verum explain E0801` spiega un fallimento durante la
specializzazione di codice generico per una build nativa. Controlla il primo messaggio per il
tipo concreto e qualsiasi protocollo richiesto. Se segnala un intervallo di bytecode non
valido, ricompila la libreria interessata con il compilatore corrente. `E801` si riferisce
a una mancata corrispondenza ABI, ed `E613` identifica un requisito di contesto non dichiarato.

Se la compilazione nativa fallisce durante la verifica di un tipo a runtime o il drop di un
valore, il messaggio può identificare una funzione, un'istruzione VBC e un
registro. L'indice dell'istruzione parte da zero all'interno di quella funzione. Per
esempio, `IsType` verifica l'identità di un valore a runtime. Un'identità mancante
indica che il compilatore non è riuscito a determinare come eseguire tale
verifica sul target. Includi l'intero messaggio e il target nella tua
segnalazione. Usa la posizione nel sorgente per navigare quando è disponibile.

Per una callback tipizzata, `CallClosureTyped` identifica il sito di chiamata e il
registro che contiene la callback. Se il compilatore ha selezionato una funzione specifica
per quella chiamata, il messaggio può anche nominarla come produttore. Una firma non
risolta significa che il compilatore non ha potuto stabilire il tipo completo della
callback per il codice nativo. Includi la dichiarazione della callback e i tipi usati
al sito di chiamata quando segnali questo errore.

## Report di crash {#crash-reports}

La toolchain acquisisce panic e segnali fatali in report strutturati
in `~/.verum/crashes/`. Consulta
**[Strumenti → Diagnostica dei crash](/it/docs/tooling/diagnostics)** per il
flusso di lavoro completo; i comandi stessi sono:

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Interattivo {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (alias `verum playground`) usa in modo predefinito `--host 127.0.0.1` e
`--port 0` (porta effimera). Per l'hosting su nodo remoto, LAN/VPN o tramite reverse proxy
HTTPS, configura `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin`
(`VERUM_STUDIO_PUBLIC_ORIGIN`) e un `--token` precondiviso opzionale
(`VERUM_STUDIO_TOKEN`, almeno 24 caratteri stampabili senza spazi bianchi). L'autenticazione
con token Bearer è sempre richiesta; termina TLS tramite un reverse proxy HTTPS,
WireGuard/Tailscale o port forwarding SSH quando effettui il binding oltre il loopback.
Consulta **[Verum Studio — Hosting locale e su nodo remoto](./studio.md#local-and-remote-node-hosting)**.

## Pacchettizzazione {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Precompilazione e riproducibilità dei cog (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` compila l'albero sorgente di un cog locale (da
`--cog-dir` oppure da `Verum.toml` nella directory corrente) in un archivio
`.vbca` in `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`,
salvo diversa indicazione tramite `--out`.

`verum cog reproduce` verifica che un archivio `.vbca` di riferimento sia
identico al byte rispetto alla precompilazione locale del relativo sorgente.
Opera in tre modalità: un albero sorgente locale (`--source-dir` +
`--reference-vbca`), un tarball sorgente locale (`--source-tar` +
`--reference-vbca`) oppure una specifica di registro remoto
(`<name>@<version> [--registry URL]`). Passa `--keep-workdir` per conservare
la directory di build temporanea al termine del confronto.

## Workspace {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Sistema di tipi architetturali (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

Questi comandi forniscono superfici strutturate leggibili da macchina per gli
agenti di coding insieme a un output CLI intuitivo per gli esseri umani (design
a doppio pubblico):

| Sottocomando | Che cosa espone |
|---|---|
| `query`   | "Che cosa può fare il codice a questo percorso?" — la superficie di capability inferita (risolta per righe, transitiva), il pin `@arch_module` e il giudizio tra i due. `--json` è il contratto macchina append-only. |
| `explain` | Informazioni strutturate sul tipo architetturale per un `cog`: `Shape` + violazioni di anti-pattern + suggerimenti. |
| `catalog` | Il catalogo degli anti-pattern con codici stabili `ATS-V-AP-NNN`. 46 voci (`ATS-V-AP-001`..`ATS-V-AP-046`). Equivalente a `verum audit --arch-discharges` filtrato alla tabella del catalogo. |
| `check`   | Invarianti ATS-V su un file `.vr`: ne esegue il parsing, attraversa ogni dichiarazione di modulo, legge `@arch_module(...)`, esegue il catalogo e segnala le violazioni. Un modulo privo dell'annotazione supera la verifica vacuamente. |

Per l'inventario delle regole di inferenza del kernel, usa `verum audit --kernel-rules`.
Per il catalogo stesso consulta
**[Architettura come tipi → panoramica degli anti-pattern](/it/docs/architecture-types/anti-patterns)**.

## Primitive cubiche / HoTT (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Inventario delle primitive cubiche / HoTT tipizzate (Path / Refl /
J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence + altre
7), il registro delle regole di computazione e il validatore di formule di faccia.
Base architetturale per una teoria dei tipi cubica neutrale rispetto ai fondamenti in Verum. Consulta
**[Strumenti → Cubica](/it/docs/tooling/cubical)**.

## Importazione di basi di conoscenza (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

Inverso di `verum export`. Legge un formato di base di conoscenza
esterno ed emette un file `.vr` con i corrispondenti attributi
tipizzati. Supporta la Functional-Style Syntax di OWL 2;
effettua round-trip con `verum export --to owl2-fs`.

Per l'importazione di teoremi Coq / Lean4 / Mizar / Isabelle consulta
`verum foreign-import` sopra.

## Estrazione di programmi (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

Attraversa il progetto alla ricerca di dichiarazioni contrassegnate con `@extract` /
`@extract_witness` / `@extract_contract`, instrada ciascuna alla
pipeline di estrazione di programmi presso l'`ExtractTarget` dell'attributo,
ed emette file per singolo target in `<output>/<decl>.{vr,ml,lean,v}`.
La directory di output predefinita è `extracted/`. Consulta
**[Verifica → estrazione di programmi](/it/docs/verification/program-extraction)**.

## Verifica dei termini di prova {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` riverifica un certificato JSON `.vproof`
(`{ term, claimed_type, metadata }`) tramite il verificatore nativo portatile
(`proof_checker`). Esce con 0 se e solo se il termine ha il tipo dichiarato.
Il verificatore implementa 17 regole di tipizzazione e conversione
(`T-Var`..`T-Conv`, più `T-Data`, `T-Construct`, `T-Induct` e `T-Let`, coprendo
Π, Σ, Id, tipi induttivi del primo ordine e definizioni locali trasparenti con
polimorfismo di universo). Passa `--meta-mode` (equivalente a `--meta-lift 1`)
o `--meta-lift N` per riverificare il certificato con ogni `Universe(n)`
spostato a `Universe(n + N)`.

`elaborate-proof` attraversa ogni `theorem`, `lemma` e `corollary` in
`<FILE>` ed emette un file `<theorem-name>.vproof` per dichiarazione elaborata
in `<output-dir>` (predefinito: `<source-dir>/elaborated/`). L'output è
consumabile da `check-proof`. Senza `--allow-empty`, un'esecuzione in cui tutto
viene saltato e che produce zero certificati termina con codice diverso da zero.

## Cache in modalità script (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # mostra la radice della cache
verum cache list                 # voci per hash
verum cache show <ENTRY>         # dettaglio della voce
verum cache gc [--max-size BYTES]  # rimuove LRU fino a scendere sotto la dimensione
verum cache clear                # cancella tutto
```

La cache VBC in modalità script risiede in `~/.verum/script-cache/`. La sua chiave
include i byte del sorgente, il digest del contenuto dell'eseguibile, l'identità della
libreria standard, la versione del compilatore e i flag di esecuzione. La ricerca in cache
convalida anche le dipendenze sorgente registrate. La modifica dei byte del compilatore
invalida le voci anche se la versione, la dimensione del file e il timestamp restano invariati;
la copia di un eseguibile identico ne preserva l'identità. L'eseguibile deve rimanere
invariato durante l'esecuzione. Se non è possibile leggerne l'identità del contenuto, l'esecuzione
dello script segnala un errore anziché riutilizzare una chiave basata solo sulla versione.

`gc` rimuove le voci usate meno di recente fino a rientrare in un budget; `clear`
rimuove tutto.

## Salute e diagnostica (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Indagine sullo stato di salute dell'installazione Verum. Verifica che la directory
home sia scrivibile, esamina la cache degli script e il content store,
analizza qualsiasi `verum.lock` nella cwd e sonda la superficie della
grammatica dei permessi. `--json` emette NDJSON per lo scripting;
`--strict` esce con codice diverso da zero sia sugli avvisi sia sui fallimenti.

Per i report di crash da panic / segnale fatale consulta la famiglia
[`verum diagnose`](#crash-reports) sopra.

## Ispezione degli archivi VBC (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

Per un singolo modulo `.vbc`, il comando predefinito legge l'intestazione fissa
e segnala magic, versione, offset delle sezioni, hash e compatibilità
con questa toolchain. Usa `--raw` per una riga di campi `key=value`.
Il controllo dell'intestazione non convalida i corpi delle funzioni.

Per un archivio `.vbca`, scegli una query. Ogni query legge i moduli
nell'ordine dell'archivio e supporta sia membri compressi sia non compressi.

- `--dump-fn` stampa i byte e le istruzioni decodificate di ogni funzione
  il cui nome contiene la sottostringa. Una dichiarazione senza bytecode viene
  contrassegnata con `EMPTY BODY`.
- `--string` cerca un ID numerico di stringa in ciascun modulo. Gli ID sono locali
  a un modulo. Quando leggi un ID di metodo da un disassemblaggio, usa la riga
  relativa al modulo che contiene quella funzione.
- `--find-strings` cerca una sottostringa sensibile alle maiuscole/minuscole in ogni tabella
  delle stringhe, inclusi letterali e messaggi diagnostici. Il report JSON
  contiene `is_stdlib`, `module_count`, `modules_scanned`, `string_count`,
  `match_count` e un array `matches`. Ogni corrispondenza ha `module`, `id` e
  `text`. Una ricerca riuscita senza corrispondenze restituisce un array vuoto
  in `matches`.
  Il campo `archive_blake3` identifica i byte esatti dell'intero archivio, inclusa l'eventuale compressione. Confrontalo con `archive=` nella ricevuta di cottura (bake receipt) del compilatore.

Le query sulle stringhe convalidano tutto il bytecode. `--dump-fn` verifica gli hash dei membri
e decodifica soltanto i corpi delle funzioni corrispondenti. Un controllo fallito fa sì che
il comando termini con un errore. Controlla lo stato di uscita prima di utilizzare qualsiasi
riga già stampata. Il report JSON viene scritto solo al termine della scansione.

## Hook Git (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Gestisce gli hook git per il progetto corrente. Il sottocomando `install`
collega
`verum lint --since HEAD --severity error` + `verum fmt --check`
in `.git/hooks/pre-commit`. Ogni hook generato porta un marcatore
di intestazione così `uninstall` tocca solo i file scritti da noi, e
`status` segnala se un hook è installato e se appartiene a noi.

## Completamenti shell (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Emette uno script di completamento shell per la shell indicata. Inseriscilo nel
percorso di completamento della shell (ad es. `~/.zsh/completions/_verum`)
per abilitare il completamento con Tab per ogni sottocomando e flag di `verum`.

## Servizi {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` espone l'Agent Protocol rivolto alle macchine su stdio
utilizzando JSON-RPC con framing `Content-Length` (`stdout` emette soltanto
frame di protocollo).

## Configurazione {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # verifica errori di battitura in verum.toml

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # alias

verum clean [--all]
verum version [--verbose]
```

`config show` risolve `verum.toml` + override CLI e stampa la
configurazione effettiva — la fonte di verità per "che cosa viene effettivamente
compilato". Consulta **[Riferimento → verum.toml](/it/docs/reference/verum-toml)**
per lo schema del manifesto.

`typed-ir` esporta un AST tipizzato versionato per un singolo file sorgente. `owl2-fs`
esporta l'ontologia del progetto; il suo sidecar opzionale di provenienza registra
l'attribuzione anziché la certificazione dei teoremi.

I formati di prova esterni `lean`, `coq`, `dedukti`, `agda` e `metamath` vengono
riconosciuti ma rifiutati prima di creare o sostituire file: i loro esportatori
non preservano l'enunciato sorgente e la prova esatti. `export-proofs` presenta
le stesse restrizioni. Consulta
**[Verifica → esportazione delle prove](/it/docs/verification/proof-export)** per il
distinto percorso di certificazione nativo.

## Flag di compilazione globali e condivisi {#global-and-shared-compilation-flags}

```
--verbose / -v          # output dettagliato (globale)
--quiet / -q            # sopprime l'output non essenziale (globale)
--color auto|always|never
--tier interpret|aot|check  # sovrascrive il livello di esecuzione
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # override del manifesto / funzionalità del linguaggio
-D <lint>               # rifiuta il lint (`verum build`)
-W <lint>               # avvisa sul lint (`verum build`)
-A <lint>               # consenti il lint (`verum build`)
-F <lint>               # vieta il lint (`verum build`)
```

`--tier`, `--cbgr` e `-Z` sono accettati dai sottocomandi di compilazione e
configurazione (`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`, `doc`,
`repl`, `lsp`, `dap`, `config show`, `config validate`). `-D`, `-W`, `-A`
e `-F` controllano i livelli di lint in `verum build`.

## Variabili d'ambiente {#environment-variables}

```
VERUM_HOME=~/.verum               # radice della toolchain
VERUM_LOG=debug                   # livello di log
VERUM_REGISTRY_TOKEN=...          # token Bearer per la pubblicazione di pacchetti
```

Le statistiche di instradamento SMT si abilitano tramite `verum build --smt-stats`
oppure tramite `[verify].enable_telemetry` / `[verify].persist_stats` in `verum.toml`
(salvate in `.verum/state/smt-stats.json`), anziché tramite una variabile
d'ambiente.

`verum package publish` legge `VERUM_REGISTRY_TOKEN` prima del proprio file delle
credenziali. Consulta [Pacchetti cog](/it/docs/tooling/cog-packages#publishing) per l'autenticazione
e i requisiti di pubblicazione.

## File di configurazione {#configuration-files}

- **`verum.toml`** — manifesto del progetto (consulta [verum.toml](/it/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — cache della stdlib core precompilata.
- **`target/.verum-check-cache/v1.bin`** — cache incrementale del type-checking.
- **`target/aot-object-cache/`** — cache dei file oggetto AOT.
- **`target/.verum_cache/closure-hashes/`** — cache di verifica degli hash delle closure.
- **`.verum/verify-cache`** — cache persistente della verifica SMT.

## Vedi anche {#see-also}

- **[Sistema di build](/it/docs/tooling/build-system)** — come le invocazioni
  alimentano la pipeline.
- **[Pacchetti cog](/it/docs/tooling/cog-packages)** — flussi di `verum package`.
- **[Riferimento → Comandi CLI](/it/docs/reference/cli-commands)** — riferimento completo
  per singolo comando con tutti i flag.
