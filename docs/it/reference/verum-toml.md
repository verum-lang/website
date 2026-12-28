---
sidebar_position: 6
title: Verum.toml
description: "Documentazione di Verum: Verum.toml."
locale: "it"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/it/docs/reference/verum-toml"
---

# `Verum.toml` — Riferimento del manifesto {#verum-toml-manifest-reference}

Il manifesto canonico del progetto è `Verum.toml`. La CLI legge anche la
grafia legacy `verum.toml`, preferendo il file canonico quando esistono
entrambi. Lo scaffolding di progetto scrive ancora la grafia minuscola.
Mantieni un solo manifesto per progetto.

Questa pagina descrive lo schema della CLI host. L'[API `core.cog.manifest`](/it/docs/stdlib/cog#manifest)
lato Verum ha uno schema separato e non è il parser utilizzato dalla CLI host.

## Avvio rapido {#quick-start}

Modella le impostazioni dei profili dev e release in codice Verum accanto al
manifesto `Verum.toml` del tuo progetto:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## Esempio minimale {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — identità del pacchetto {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # obbligatorio
version     = "0.1.0"                # obbligatorio
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

La sezione `[cog]` serve esclusivamente per i metadati. `edition`, `profile`,
`rust-min`, `readme`, `documentation` e `verification` **non** sono campi
riconosciuti — i concetti corrispondenti risiedono nelle sezioni sottostanti.

## `[language]` — profilo linguistico {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Profilo | Unsafe | Tipi dipendenti | Pubblico di destinazione |
|---------|--------|-----------------|--------------------------|
| `application` (predefinito) | ✗ | opt-in | ~80 % degli utenti — niente `unsafe`, raffinamenti + controlli a runtime |
| `systems`                   | ✓ | ✓ | allocatori, driver, codice di sistema operativo |
| `research`                  | ✗ | ✓ + verifica richiesta | codice ad alta intensità di prove (prove formali, niente `unsafe`) |

## `[dependencies]`, `[dev_dependencies]`, `[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

Nota la grafia con il **trattino basso**: `dev_dependencies`, non
`dev-dependencies`.

Campi dettagliati delle dipendenze: `version`, `path`, `git`, `branch`, `tag`,
`rev`, `features`, `optional` e `default-features` (alias `default_features`).
I campi sconosciuti vengono rifiutati, inclusi `ipfs`, `registry`, `package` e
`workspace`.

Per la pubblicazione dei sorgenti, ogni voce in `[dependencies]` richiede un
requisito di versione valido ed esplicito. Le voci dettagliate preservano
l'elenco delle funzionalità ed entrambe le opzioni booleane. I campi di origine
(`path`, `git`, `branch`, `tag`, `rev`) vengono rifiutati anche quando è
presente una versione; la pubblicazione non li riscrive. Un `"*"` esplicito è
accettato, mentre una versione mancante costituisce un errore. Vedi
[Pacchetti Cog](/it/docs/tooling/cog-packages#dependencies).

### Requisiti di versione {#version-requirements}

La pubblicazione accetta requisiti di versione compatibili con Cargo.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — esattamente 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — intervallo esplicito.
- `0` e `^0` accettano versioni `0.x` stabili. `^0.0` accetta versioni `0.0.x` stabili.

Specifica un singolo carattere jolly (`*`, `x` o `X`) oppure fino a 32
confronti separati da virgole. Tutti i confronti devono essere soddisfatti.
Sono ammessi spazi ASCII attorno agli operatori e alle virgole. Stringhe vuote,
`||` e `>=1.4 <2.0` non sono validi. Vedi
[corrispondenza delle prerelease](/it/docs/stdlib/base#version-requirements).

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

La CLI accetta `verum build --features gpu` e `--all-features`. La pubblicazione
preserva le dichiarazioni delle funzionalità e le opzioni delle dipendenze.
L'attivazione lato consumer delle dipendenze opzionali, delle funzionalità
predefinite e dell'unificazione transitiva delle funzionalità non è ancora
completamente integrata; dichiarare questi campi non garantisce che tutti gli
archi di dipendenza vengano selezionati correttamente.

## `[build]` — impostazioni di compilazione di base {#build-basic-build-settings}

```toml
[build]
# Impostazioni attive
windows_subsystem = "console"        # console | gui (solo PE Windows; --windows-subsystem da CLI ha la precedenza)
strict_codegen    = false            # promuove gli skip permissivi di classe bug a errori fatali (--strict-codegen ha la precedenza)

# Impostazioni prospettiche (analizzate e validate, non ancora collegate alla pipeline di build)
target            = "native"         # controllo attivo: [llvm].target_triple o --target da CLI
opt_level         = 2                # controllo attivo: [profile.<dev|release>].opt_level
incremental       = true             # prospettico
lto               = false            # controllo attivo: [linker].lto o --lto da CLI
codegen_units     = 16               # prospettico
panic             = "unwind"         # prospettico (unwind | abort)
```

:::note{title="Campi [build] attivi rispetto a quelli prospettici"}
Solo `windows_subsystem` e `strict_codegen` sotto `[build]` sono collegati
alla pipeline di build. I restanti campi (`target`, `opt_level`, `incremental`,
`lto`, `codegen_units` e `panic`) vengono analizzati e validati dal caricatore
del manifesto, che emette una diagnostica di debug quando sono impostati su
valori non predefiniti, ma non influiscono ancora sulla generazione del codice.
Usa `[llvm].target_triple` / `--target`, `[profile.<dev|release>].opt_level` e `[linker].lto` / `--lto` per il controllo attivo.
:::

`windows_subsystem` controlla se gli eseguibili PE di Windows allocano una
finestra di console all'avvio (`/SUBSYSTEM:CONSOLE` rispetto a
`/SUBSYSTEM:WINDOWS`) e viene ignorato sui target non Windows. L'ordine di
precedenza è `--windows-subsystem`, poi `[build].windows_subsystem`, poi
l'attributo a livello di sorgente `@gui` / `@console` su `fn main`, quindi
`console`.

`strict_codegen = true` promuove gli skip permissivi di classe bug durante
l'abbassamento VBC a errori fatali di compilazione, continuando a tollerare
gli skip irriducibili. L'ordine di precedenza è `VERUM_STRICT_CODEGEN=1`, poi
`--strict-codegen`, poi `[build].strict_codegen`, quindi `false`.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Override per profilo. Esistono quattro sottotabelle — `[profile.dev]`,
`[profile.release]`, `[profile.test]` e `[profile.bench]` — ciascuna dotata
delle stesse dieci chiavi opzionali:

```toml
[profile.release]
tier             = "1"               # "0" interprete | "1" aot (alias accettati)
verification     = "certified"       # vedi la tabella "Livelli di verifica" qui sotto
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # ometti per lasciare la scelta al compilatore
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` accetta le stringhe `"0"`, `"interpreter"`, `"interp"` per la modalità
interprete e `"1"`, `"aot"`, `"release"`, `"native"` per AOT.
`cbgr_checks` è in kebab-case, in linea con [il modello di riferimenti a tre livelli](/it/docs/language/cbgr):
`optimized` consente all'analisi di escape di elidere i controlli che può
dimostrare sicuri, `proven` controlla solo ciò che non è stato possibile
dimostrare e `audit-points` limita i controlli ai punti di confine. Ogni
chiave e ogni sottotabella è opzionale; un `[profile.release]` assente
ricade sui valori predefiniti di release del compilatore.

### Livelli di verifica — scala a tredici strategie {#verification-levels-fourteen-strategy-ladder}

Il campo `verification` di ogni sottotabella `[profile.*]` accetta una tra
quattordici stringhe minuscole: le tredici strategie di verifica ammesse dalla
grammatica più il valore sentinella `none` riservato al solo tooling. Le
strategie sono ordinate su una scala strettamente monotona di ordinali ν, in
modo che le promozioni siano sempre verificate in un'unica direzione
(permissivo → rigoroso).

Poiché `VerificationLevel` effettua la deserializzazione con nomi di variante
minuscoli (senza trattini bassi), `[profile.*].verification` scrive le tre
strategie multi-parola senza trattini bassi (`complexitytyped`,
`coherentstatic`, `coherentruntime`), mentre gli attributi a livello di
sorgente `@verify(...)` utilizzano le grafie con trattino basso della
grammatica (`complexity_typed`, `coherent_static`, `coherent_runtime`).
`[verify].default_strategy` convalida rispetto alle nove strategie di
risoluzione/verifica (`runtime`, `static`, `formal`, `proof`, `fast`,
`thorough`, `reliable`, `certified`, `synthesize`) e rifiuta
`complexity_typed`, `coherent_static`, `coherent_runtime` e `coherent`.

| `[profile.*].verification` | Grafia `@verify(...)` | Ordinale ν | Strategia | Quando sceglierla |
|----------------------------|-----------------------|:----------:|-----------|-------------------|
| `none` | *(solo tooling)* | — | Non verificato (sentinella solo tooling — non corrisponde a un attributo `@verify(...)`) | Mai selezionata automaticamente; solo tramite override esplicito. |
| `runtime` | `runtime` | 0 | Asserzioni a runtime; nessuna prova formale | Predefinita per il profilo `application`. |
| `static` | `static` | 1 | Analisi del flusso di dati + CBGR | Raffinamenti banalmente decidibili senza SMT. |
| `fast` | `fast` | 2 | Router di capability con timeout ridotto (≤ 100 ms / obiettivo) | Tollerante a UNKNOWN; sviluppo iterativo. |
| `complexitytyped` | `complexity_typed` | < ω (n) | Verifica in aritmetica limitata (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); tempo polinomiale; CI ≤ 30 s | Protocolli crittografici, tempo reale, embedded. |
| `formal` | `formal` | ω | Verifica SMT completa (strategia predefinita) | `dev` predefinita per il profilo `research`. |
| `proof` | `proof` | ω + 1 | Blocco di tattiche utente + riverifica del kernel (domina SMT; ammette l'induzione) | Teoremi / lemmi fondazionali. |
| `thorough` | `thorough` | ω · 2 | Gara portfolio con timeout esteso; `decreases` / `invariant` / `frame` obbligatori | Individua specifiche mancanti. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + concordanza tra solutori: due adapter devono entrambi restituire UNSAT | UNKNOWN in caso di disaccordo. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + materializzazione del certificato + esportazione multi-formato | `release` predefinita per il profilo `research`; richiesta per l'esportazione `.verum-cert` (Coq / Lean / Dedukti / Metamath). |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | Coerenza operazionale debole — certificato α + asserzione ε simbolica; polinomiale in `\|P\|·\|φ\|`; CI ≤ 60 s | Fallback di produzione per codice che richiede coerenza. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | Coerenza operazionale ibrida — certificato α + monitor ε a runtime; limitata sulla traccia; CI ≤ 5 min | Coerenza ibrida; monitoraggio a runtime accettabile. |
| `coherent` | `coherent` | ω · 2 + 5 | Coerenza operazionale rigorosa — controllo bidirezionale α/ε; singola esponenziale; CI ≤ 30 min | Codice critico per la sicurezza che richiede piena coerenza operazionale. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | Ricerca inversa di prove (sintesi); lacune colmate da adapter SyGuS instradato dal router di capability | Il costo non è limitato — solo opt-in. |

**Direzione** — `@verify(proof)` su una funzione compilata sotto
`@verify(runtime)` è sempre accettato (permissivo → rigoroso, monotono
nell'ordinale ν). L'inverso richiede una nuova dimostrazione ed è
rifiutato dal passo di inferenza del livello.

Vedi [Verifica graduale](/it/docs/verification/gradual-verification)
per l'ordinamento completo delle coordinate ν, la tabella di instradamento
del router di capability e il compromesso costo / completezza per ciascuna
strategia.

## `[verify]` — verifica formale {#verify-formal-verification}

```toml
[verify]
# Comportamento di base
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # scrive .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # prospettico: analizzato e validato, non ancora collegato

# Parametri di budget / profilatura — vedi `docs/verification/performance.md` e
# `docs/verification/cli-workflow.md` per il flusso di lavoro.
total_budget            = "120s"          # fa fallire la compilazione oltre questo tempo reale
slow_threshold          = "5s"            # segnala le funzioni più lente di questa soglia
profile_slow_functions  = true            # abilita il profiler quando è passato --profile
profile_threshold       = "1s"            # profila solo le funzioni oltre questa soglia

# Cache su disco
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # rimuove le voci più vecchie di questa durata

# Cache CI condivisa — S3 o Redis, legge e scrive prove tra le esecuzioni.
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# Override per modulo prospettico (analizzato e validato, non ancora collegato al dispatch).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Profili con nome — selezionati tramite `verum verify --verify-profile <name>`.
# Ereditarietà attiva: flag CLI > profilo > [verify] > predefinito.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="Campi [verify] prospettici"}
`[verify.modules."<path>"]` e `[verify].fail_on_divergence` vengono
analizzati e validati dal caricatore del manifesto (emettendo una traccia
di debug quando sono impostati), ma non sono ancora collegati alla pipeline
di dispatch della verifica. I profili con nome sotto
`[verify.profiles.<name>]`, `default_strategy`, `solver_timeout_ms`,
`enable_telemetry`, `persist_stats` e `[verify.solver.*]` sono attivi.
:::

Moltiplicatori di timeout specifici per strategia: `fast 0.3×`,
`thorough 2×`, `certified 3×`, `synthesize 5×`.

Precedenza attiva (dal più alto al più basso):

1. Flag CLI (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. `[verify.profiles.<name>]` attivo se è impostato `--verify-profile <name>`.
3. `[verify]` di primo livello.
4. Valore predefinito integrato.

*(Le tabelle riservate `[verify.modules."module.path"]` vengono analizzate ma
non ancora consultate durante il dispatch.)*

Durate leggibili dall'uomo: suffissi `s`, `m`, `h`, `d` (oppure un intero
semplice = secondi).

### `[verify.solver]` — messa a punto del motore di verifica {#verify-solver-verification-engine-tuning}

Tabelle di configurazione agnostiche rispetto al solutore per i sottosistemi di
verifica formale di Verum (eliminazione dei quantificatori, interpolazione,
eliminazione statica dei limiti, bisimulazione, logica di separazione,
estrazione di unsat-core, ottimizzazione, portfolio parallelo e cache di
verifica tra compilazioni). Vedi
[Architettura → Integrazione SMT → Parametri di configurazione](/it/docs/architecture/smt-integration#configuration-knobs)
per la matrice completa e gli ambiti dei parametri. I motori di risoluzione
sottostanti sono dettagli interni del compilatore e non vengono configurati
tramite sezioni del manifesto specifiche del fornitore.

:::info{title="Una chiave scritta male qui è un ERRORE, non viene ignorata"}
`[verify.solver]` e le relative sottotabelle effettuano la deserializzazione
con `deny_unknown_fields`. Scrivere `[verify.solver.sep-logic]` (con il
trattino) o `max_unfoldng_depth` fa fallire l'analisi del manifesto e segnala
la chiave non valida, anziché scartarla silenziosamente.

Due conseguenze utili da sapere:

* **Una tabella parziale va bene.** Ogni campo ha un valore predefinito,
  quindi `[verify.solver.qe] simplify_level = 0` lascia le altre sei chiavi
  di quella tabella — e le tabelle sorelle — esattamente com'erano.
* **I valori vengono letti una sola volta, all'inizio.** `verum build` e
  `verum verify` installano questo blocco prima che inizi qualsiasi lavoro di
  verifica; lo strato di verifica rifiuta un'installazione successiva
  piuttosto che lasciare che un componente giri sul manifesto e un altro sui
  valori predefiniti.
:::

```toml
[verify.solver]
# Modalità di instradamento della strategia
backend                 = "auto"          # auto | portfolio | capability (alias: capability-based, smart)

# Eliminazione dei quantificatori
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Interpolazione
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # se false, project_onto_shared restituisce l'input invariato
max_projection_vars     = 100             # MBI interrompe quando l'insieme di eliminazione supera questa soglia

# Verifica statica (eliminazione dei limiti)
[verify.solver.static]
timeout_ms              = 30_000          # globale
constraint_timeout_ms   = 100             # per vincolo
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Bisimulazione
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# Logica di separazione
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # imposta false per saltare il calcolo del residuo (~30% di riduzione dell'encoder)

# Estrazione di unsat-core
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Ottimizzatore (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # se false, push/pop non hanno effetto
max_solutions           = 100             # limite del fronte di Pareto; il campo è
                                          # `Maybe<usize>`, quindi un valore sentinella
                                          # negativo non può essere analizzato — ometti la
                                          # chiave per il predefinito, che è 100
                                          # (`unwrap_or(100)`), NON illimitato
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# Portfolio parallelo
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # gate più ampio rispetto a enable_lemma_exchange
enable_lemma_exchange   = true            # efficace solo quando anche enable_sharing è true
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Cache di verifica (riuso dei risultati di verifica tra compilazioni)
[verify.solver.cache]
max_size                = 2_000           # voci
max_size_bytes          = 524_288_000     # byte interi (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # tabella std::time::Duration (30 giorni)
statistics_driven       = true            # memorizza nella cache solo le query costose
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Disciplina dell'ambito dei parametri di verifica"}
Ogni parametro regolabile in questa sezione è collegato a un ambito specifico
all'interno dello strato di verifica (globale di processo, per contesto o per
query). La mappatura non è intercambiabile — assegnare un parametro all'ambito
sbagliato può renderlo silenziosamente privo di effetto. Il verificatore
sceglie l'ambito corretto per ciascuna chiave e il manuale dell'operatore in
[Verifica → Messa a punto del solutore → Disciplina dell'ambito dei parametri](/it/docs/verification/solver-tuning#parameter-scope-discipline)
documenta ogni parametro esposto dal manifesto.
:::

### Riepilogo: come il manifesto raggiunge il verificatore {#recap-how-the-manifest-reaches-the-verifier}

La catena completa quando imposti un valore in `verum.toml`:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← una volta, prima di qualsiasi lavoro di verifica
    ↓ (verum_smt::config::effective)
Costruttori dei sottosistemi (QuantifierEliminator::new, StaticVerifier,
                              SeparationLogic::new, SepLogicEncoder::new)
    ↓ (consultato dal metodo del verificatore)
Configurazione interna del motore di verifica
    ↓ (collegamento per chiamata su ogni nuovo contesto di query)
Parametri del verificatore per singola query
```

`Default::default()` NON viene deliberatamente reindirizzato attraverso la
configurazione installata — solo i costruttori `new()` la consultano. Un test
o un chiamante che richiede i valori predefiniti letterali li ottiene comunque,
indipendentemente da ciò che afferma un manifesto altrove.

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

Fornisci l'URL di base del tuo registro senza `/api/v1`; i comandi dei
pacchetti aggiungono il percorso dell'API. `publish`, `search` e `install`
leggono questa impostazione dal manifesto attivo. Impostala esplicitamente
perché i valori predefiniti in assenza di progetto e con manifesto differiscono.
Un manifesto non valido viene segnalato invece di selezionare un registro di
ripiego. Vedi [Pacchetti Cog](/it/docs/tooling/cog-packages#configure-a-registry)
per il flusso di pubblicazione e i relativi limiti.

## Sezioni delle funzionalità del linguaggio {#language-feature-sections}

Nove sezioni ortogonali regolano ciascuna un sottosistema. Ogni campo ha un
valore predefinito sensato; includi solo quelli che desideri modificare.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # opt-in; raro e costoso
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = conteggio delle CPU logiche
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = predefinito del sistema operativo
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # percorso MLIR per codice @device(GPU)
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

Nelle compilazioni native, `debug_info` in `[codegen]` ha la precedenza su `debug` nel profilo scelto. Se si omette `debug_info`, per impostazione predefinita `dev` abilita le informazioni di debug e `release` le disabilita. `none` le disabilita esplicitamente. `line` e `full` abilitano le stesse informazioni di debug di LLVM. `debug_assertions` è indipendente.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=runtime, 1=meta fn, 2+=multi-stage
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

I comandi sui file (`check`, `build`, `run` e `verify`) utilizzano il
manifesto che possiede il file sorgente, quindi applicano gli override
espliciti da CLI. Utilizzano lo stesso confine di progetto del caricamento dei
moduli: la directory del manifesto, le sue sottodirectory immediate e il suo
albero `src`. Un file autonomo non correlato utilizza le impostazioni
predefinite anche quando il comando viene avviato da una directory di progetto.

`unsafe_allowed = false` si applica anche all'interno di closure, lavoro
differito e dichiarazioni annidate. `ffi = false` rifiuta le dichiarazioni
esterne; `ffi_boundary = "strict"` emette un avviso per una dichiarazione
esterna priva di `unsafe`, mentre `"lenient"` omette tale avviso.

Un `mls_level` elevato abilita controlli di classificazione sulle
dichiarazioni e sui confini di contesto configurati. Ciò non costituisce una
prova della sicurezza del flusso informativo lungo il grafo delle chiamate;
vedi i [limiti di classificazione](/it/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC e LLVM AOT devono concordare
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # seme esadecimale a 64 bit opzionale per il replay (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

Configurazione del Debug Adapter Protocol (DAP) per l'integrazione IDE.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = selezione automatica; usato quando --transport socket
show_erased_proofs = false
```

`verum dap` rifiuta di avviarsi quando `dap_enabled = false`.

## `[linker]` — linking nativo {#linker-native-linking}

Controllo completo del linker (analizzato da `verum_compiler`):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # predefinito true su tutte le piattaforme
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

Override nell'ambito del profilo:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

Configurazione del backend LLVM e sezioni prospettiche per la compilazione
nativa. Solo `[llvm]` viene consumato attivamente dalla generazione di codice;
`[optimization]`, `[lto]`, `[pgo]` e `[cross_compile]` vengono analizzati e
validati dal caricatore del manifesto ma non sono ancora collegati alla
pipeline di build.

```toml
# Attivo: consumato dal backend LLVM
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # tripla di target per la generazione di codice LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # separati da virgola, con prefisso `+`/`-`

# Prospettico: analizzato e validato, non ancora collegato alla generazione di codice
[optimization]
level    = 3           # controllo attivo: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # controllo attivo: [linker].lto = "thin" | "full" o --lto
mode    = "thin"

[pgo]
enabled      = true    # non ancora collegato al backend LLVM/MLIR
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # controllo attivo: [llvm].target_triple o --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # non ancora collegato
linker  = "clang"                               # non ancora collegato
```

:::warning{title="Sezioni prospettiche: [optimization], [lto], [pgo] e [cross_compile]"}
Il caricatore del manifesto analizza e valida `[optimization]`, `[lto]`,
`[pgo]` e `[cross_compile]` (registrando una diagnostica quando sono presenti
valori non predefiniti), ma nessuna di queste quattro sezioni alimenta
attualmente la pipeline di build o del linker. Usa invece i controlli attivi:

- **Tripla di target / cross-compilazione:** `[llvm].target_triple` oppure
  `--target <TRIPLE>` (vedi
  [Installazione → Cross-compilazione di programmi Verum](/it/docs/getting-started/installation#cross-compiling-verum-programs)).
- **Livello di ottimizzazione:** `[profile.<dev|release>].opt_level`. Il valore predefinito è `0` per `dev` e `3` per `release`. Se `debug_assertions` è omesso, le asserzioni di debug sono attive solo al livello `0`.
- **LTO:** `[linker].lto = "thin" | "full"` (oppure
  `[profile.release.linker].lto`) oppure `--lto thin|full`.
- **PGO, sysroot personalizzato e driver linker personalizzato:** passa i flag
  di piattaforma tramite `[linker].extra_flags` o direttamente al tuo linker
  di sistema.
:::

Controlli attivi del manifesto e relativi equivalenti CLI (in fase di compilazione):

| Campo TOML attivo | Flag CLI |
|-------------------|----------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` seleziona questo profilo e conserva il valore esplicito di `opt_level`, incluso `0`. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| emissione di artefatti | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

I flag CLI **hanno sempre la precedenza** sui controlli attivi del manifesto
per la compilazione corrente; i valori di `Verum.toml` descrivono la
baseline del progetto.

## `[lint]` — criteri del linter {#lint-linter-policy}

La sezione `[lint]` guida `verum lint`. Supporta severità per singola regola,
profili, override per singolo file, layer architetturali con nome,
applicazione delle convenzioni di denominazione, oltre a criteri per
raffinamento / capability / contesto / livello CBGR / verifica che sono unici
di Verum.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Schema completo, ogni parametro, ogni preset e la pila delle precedenze:
**[Riferimento → Configurazione del linter](/it/docs/reference/lint-configuration)**.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # mostra inline i costi di livello CBGR / raffinamento
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Generato automaticamente. Fissa le versioni esatte di tutte le dipendenze
transitive. Eseguine il commit per i progetti binari; facoltativo per le
librerie.

## Override da CLI (`-Z`) {#cli-overrides-z}

Qualsiasi valore del manifesto può essere sovrascritto da riga di comando
senza modificare il file:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Precedenza (bassa → alta):

1. Valori predefiniti integrati
2. Valori di `verum.toml`
3. Flag CLI di alto livello (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. Override `-Z KEY=VALUE`

Chiavi non valide producono un errore descrittivo che elenca tutti i prefissi
validi. Errori di battitura attivano suggerimenti «forse intendevi» tramite
distanza di modifica.

## Ispezione e validazione {#inspecting-validating}

```bash
verum config show              # insieme risolto delle funzionalità leggibile dall'uomo
verum config show --json       # JSON leggibile dalle macchine
verum config validate          # esce con 0 se valido, diverso da zero con diagnostica
```

`verum config show` convalida `verum.toml` dopo aver applicato le opzioni della riga di comando. Mostra il valore esplicito di `debug_info` tenendo conto di `-Z codegen.debug_info=<MODE>`. Se il valore è assente, usa `[profile.dev].debug` e mostra `line` per `true` e `none` per `false`. Il campo JSON è `features.codegen.debug_info`.

## Vedi anche {#see-also}

- **[Pacchetti Cog](/it/docs/tooling/cog-packages)** — quadro completo della distribuzione.
- **[Sistema di compilazione](/it/docs/tooling/build-system)** — come il manifesto
  guida il compilatore.
- **[Comandi CLI](/it/docs/reference/cli-commands)** — sottocomandi `verum`
  che consumano queste impostazioni.
