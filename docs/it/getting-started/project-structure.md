---
sidebar_position: 6
title: Struttura del progetto
description: "Anatomia di un progetto Verum: file, moduli, visibilità e workspace."
locale: "it"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/it/docs/getting-started/project-structure"
---

# Struttura del progetto {#project-structure}

Un progetto Verum è chiamato **cog**. Questa pagina tratta il layout, il
manifest, il sistema di moduli e come tutti questi elementi interagiscono.

## Anatomia di un cog {#anatomy-of-a-cog}

Dopo `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # manifest del pacchetto (accetta anche Verum.toml)
├── README.md             # generato nello scaffold
├── .gitignore            # generato nello scaffold
├── src/
│   └── main.vr           # punto di ingresso
├── tests/
│   └── main_test.vr      # test di integrazione
├── benches/              # benchmark integrati (verum bench)
└── examples/             # esempi eseguibili
```

Man mano che il progetto cresce organizzi `src/` in moduli — file `.vr` e
directory con `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # radice opzionale della libreria
├── config.vr             # modulo: my_project.config
├── handlers/             # modulo directory: my_project.handlers
│   ├── mod.vr            #   la radice del modulo
│   ├── user.vr           #   sottomodulo: my_project.handlers.user
│   └── order.vr          #   sottomodulo: my_project.handlers.order
└── protocols.vr          # modulo: my_project.protocols
```

Sottoalberi opzionali a livello di progetto rilevati dal sistema di compilazione:

| Directory     | Scopo                                               |
|---------------|-----------------------------------------------------|
| `tests/`      | Test di integrazione — un file per binario          |
| `benches/`    | Benchmark statistici integrati eseguibili con `verum bench` |
| `examples/`   | Esempi eseguibili tramite `verum run examples/<name>.vr` |
| `proofs/`     | Directory opzionale per i certificati dei teoremi (`verum elaborate-proof` usa `<source-dir>/elaborated/*.vproof` come predefinito; sovrascrivibile con `--output-dir`; l'esportazione generica di prove verso progetti esterni non è disponibile) |
| `target/`     | Artefatti di compilazione (ignorati da git): `debug/`, `release/`, `doc/`, più `target/.verum_cache/closure-hashes/` quando è usato `--closure-cache`. La cache di verifica predefinita risiede in `.verum/verify-cache` (configurabile tramite `[verify].cache_dir`). |
| `verum.lock`  | File di lock delle dipendenze (è riconosciuto anche `Verum.lock`) |

Sono richiesti solo tre elementi: `verum.toml`, `src/` e uno tra `main.vr` o
`lib.vr` dentro `src/`.

## `verum.toml` — il manifest {#verum-toml-the-manifest}

Il manifest descrive l'identità e le dipendenze del cog. La CLI cerca prima
`Verum.toml` e ripiega su `verum.toml` (quello generato attualmente da
`verum new`). Mantieni un solo manifest per progetto.

:::info{title="Libreria standard core e dipendenze esterne"}
`core` (la libreria standard di Verum) è precompilata e inclusa all'interno della toolchain `verum` — puoi usare `mount core.*` senza scaricare pacchetti esterni. I template come `verum new` possono comunque registrare `stdlib = "0.1"` in `[dependencies]` come marcatore di compatibilità, mentre i cog di terze parti vengono risolti tramite versioni del registro, voci locali `path` o coordinate `git`.
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` e `windows_subsystem` sono attivi nella generazione di codice;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units` e `panic`
# sono predisposti per sviluppi futuri (controlli attivi: [llvm].target_triple / --target,
# [profile.*] e [linker].lto).
target       = "native"        # "native" = host
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = numero di CPU
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

Questo rispecchia un `verum.toml` rappresentativo dopo `verum new --profile
application`, sfrondato per leggibilità. Lo schema completo copre sezioni
aggiuntive per `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`,
`[test]`, `[debug]`, `[lsp]`, `[registry]` e `[verify.modules]`.

`[verify].default_strategy` accetta i nove valori `runtime`, `static`,
`formal`, `proof`, `fast`, `thorough`, `reliable`, `certified` e
`synthesize` (qualsiasi altro valore fa fallire la validazione del manifest).
`[profile.*].verification` accetta `none`, quegli stessi nove valori e le
grafie minuscole senza trattini bassi `complexitytyped`, `coherentstatic`,
`coherentruntime` e `coherent` (non esiste un livello di profilo `assume`).
Tutte e tredici le strategie — comprese le grafie con trattino basso
`complexity_typed`, `coherent_static`, `coherent_runtime` e `coherent` —
oltre alla via di fuga tracciata da audit `assume` sono disponibili sugli
attributi a livello di sorgente `@verify(...)` / `@assume(...)`. (Per la
politica CBGR, `[runtime].cbgr_mode` accetta `managed`, `checked`, `mixed`
o `unsafe`, mentre `[profile.*].cbgr_checks` accetta `all`, `optimized`,
`proven` o `audit-points`.) Consulta
[verifica graduale](/it/docs/verification/gradual-verification) per sapere
cosa fa ciascuna strategia.

Consulta [reference/verum-toml](/it/docs/reference/verum-toml) per lo schema
completo e ogni campo configurabile.

### Profili {#profiles}

`[language].profile` seleziona le capacità linguistiche predefinite e le
impostazioni di verifica del progetto:

| Profilo | Blocchi `unsafe` | Verifica predefinita (`dev` / `release`) | Uso tipico |
|---------|------------------|------------------------------------------|------------|
| `application` (predefinito) | Non consentiti | `runtime` / `runtime` | Servizi, CLI, API web (sicuro per impostazione predefinita). |
| `systems` | Consentiti | `runtime` / `runtime` | Allocatori, driver, FFI, codice OS e a basso livello. |
| `research` | Non consentiti | `formal` / `certified` | Tipi dipendenti, prove formali, lavoro intensivo con SMT. |

Sovrascrivi qualsiasi singola impostazione in `[verify]`, `[safety]`, `[llvm]`,
`[linker]` o `[profile.*]`.

## Il sistema di moduli {#the-module-system}

### File dei moduli {#module-files}

Il nome del cog nel manifest determina la prima parte di ciascun percorso di
modulo. Per un cog chiamato `my-project`, il compilatore registra `src/main.vr`
come `my_project.main` e `src/model.vr` come `my_project.model`. Rinominare la
directory di checkout lascia intatti entrambi i percorsi. Un file annidato
aggiunge un segmento per ogni directory. Ad esempio, `src/handlers/mod.vr`
possiede `my_project.handlers`.

Un cog annidato ha un proprio albero dei sorgenti. Quando compili o esegui un
progetto, il compilatore parte dal file di ingresso risolto e smette di
raccogliere moduli fratelli quando raggiunge una directory con un proprio
`verum.toml` o `Verum.toml`. Puoi tenere lì un secondo progetto senza aggiungere
le sue funzioni o il suo `main` al cog genitore.

### Montare i moduli {#mounting-modules}

Inizia con questo manifest in una directory vuota.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

In `src/model.vr`, dai agli altri moduli in questo cog accesso al valore della
lettura.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

In `src/main.vr`, monta la funzione. Il tipo di `reading` deriva dalla sua firma
di ritorno, quindi il chiamante può usare il campo senza montare separatamente
`Reading`.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Dalla directory contenente il manifest, esegui `verum check`, poi
`verum run --tier interpret`. Il programma stampa `42`. Rimuovi `public(cog)`
dalla dichiarazione del campo e controlla di nuovo. Il compilatore segnala
`E202` all'accesso al campo perché `value` è ora privato per `my_project.model`.

### Percorsi {#paths}

| Radice | Significato |
|--------|-------------|
| `cog` | Il modulo radice del cog corrente |
| `self` | Il modulo corrente |
| `super` | Il modulo genitore |

:::note{title="Anche crate viene attualmente analizzato"}
`crate` produce in fase lessicale lo stesso token di `cog`, quindi
`crate.types.User` e `public(crate)` sono accettati. `cog` è il nome canonico:
è così che viene chiamata l'unità, è ciò che stampa la diagnostica ed è ciò
che specifica la grammatica. Scrivi `cog`.
:::

### Visibilità {#visibility}

La visibilità appartiene a ciascuna dichiarazione. `public` è la parola chiave
canonica (`pub` è accettata come sinonimo); una dichiarazione non marcata è
privata.

Il verificatore di accesso ai moduli usa queste regole quando un elemento lo
raggiunge:

| Modificatore | Accessibile da |
|--------------|----------------|
| `public` | Qualsiasi modulo. |
| `public(cog)` | Moduli nello stesso cog. |
| `public(super)` | Solo il modulo genitore immediato. |
| `public(in net)` | Il modulo nominato e il suo sottoalbero. |
| `private` o nessun modificatore | Solo il modulo che lo definisce. |
| `internal` o `protected` | Solo il modulo che lo definisce nel verificatore attuale. |

`internal` è distinto da `public(cog)`. `protected` non concede accesso a tipi
implementanti o sottomoduli tramite questo controllo. L'estrazione delle
esportazioni dai sorgenti può rifiutare dichiarazioni ristrette prima di
verificarne lo scope; anche il caricamento del progetto e l'accesso qualificato
presentano limitazioni. Consulta
[Moduli → visibilità](/it/docs/language/modules#visibility) prima di affidarti
a un modificatore per stabilire un confine di importazione.

## Punti di ingresso {#entry-points}

Quando passi un file sorgente a `verum run --tier interpret`, l'interprete cerca
`main` nel modulo di quel file. Un modulo fratello può fornire dichiarazioni
per il programma senza assumerne il ruolo di punto di ingresso. Per un modulo
regolare senza `main`, il comando segnala un errore. Gli script eseguibili
possono comunque usare istruzioni di livello superiore.

- **Binari** (`verum new my-app`, valore predefinito `--template binary`):
  compila `src/main.vr` in un eseguibile. Il punto di ingresso è `fn main()`,
  che può essere `async`.
- **Librerie** (`verum new my-lib --lib` o `--template library`):
  compila `src/lib.vr` in un cog riutilizzabile.
- **Entrambi**: un cog può contenere sia `src/main.vr` che `src/lib.vr`.
- **Profilo linguistico** (`[language].profile`: `application`, `systems` o
  `research`) è ortogonale al layout binario vs libreria.

Un `main.vr` minimale:

```verum
fn main() {
    print("Hello, World!");
}
```

Un `lib.vr` minimale:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Test {#tests}

I test risiedono in `tests/`. Tre stili, tutti rilevati automaticamente:

```verum
// tests/arith.vr

// Semplice unit test — passa se e solo se non va in panic.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Test basato su proprietà — l'harness genera 256 input casuali List<Int>
// per impostazione predefinita e riduce qualsiasi fallimento a un controesempio minimale.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Test parametrico guidato da tabella — si espande in add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Ogni file viene compilato come programma separato di livello superiore;
condividono le dipendenze del progetto ma vengono eseguiti in modo indipendente.
Un file con `fn main()` e senza attributi è trattato come un singolo test
su intero file (uscita 0 significa superato).

Consulta **[Tooling → Testing](/it/docs/tooling/testing)** per la guida completa,
oppure **[Tooling → Property testing](/it/docs/tooling/property-testing)** per
approfondire l'harness `@property`.

Esegui i test:

```bash
verum test
verum test --filter "addition"             # corrispondenza per sottostringa sul nome
verum test --interp                        # Interprete di Livello 0 (--tier interpret)
verum test --aot                           # AOT nativo di Livello 1 (--tier aot, predefinito)
```

## Benchmark {#benchmarks}

Verum include un harness statistico integrato per i benchmark (`verum bench`)
con budget di warm-up, campionamento adattivo, segnalazione degli outlier e
baseline salvate. I benchmark risiedono in `benches/`:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` individua le funzioni `@bench` prive di argomenti e le
cronometra direttamente (in-process sul Livello 0 con `--interp`, oppure
tramite un driver binario sintetizzato sul Livello 1 AOT per impostazione
predefinita).

Esecuzione:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Livello 0 in-process (--tier interpret)
```

## Esempi {#examples}

Gli esempi eseguibili risiedono in `examples/`:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Ogni esempio è un programma Verum completo (ha la propria `fn main`).

## Workspace {#workspaces}

I workspace multi-cog condividono un file di lock e una directory target di
compilazione:

```
my-workspace/
├── verum.toml                 # radice del workspace
├── verum.lock                 # lock condiviso (riconosciuto anche Verum.lock)
├── target/                    # target di compilazione condiviso
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Manifest del workspace:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

I manifest dei singoli membri fanno riferimento ai cog fratelli locali tramite
`path` e dichiarano esplicitamente le versioni esterne:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

Consulta [tooling/build-system](/it/docs/tooling/build-system) per la semantica
di compilazione dei workspace e [tooling/cog-packages](/it/docs/tooling/cog-packages)
per la pubblicazione.

## Lavoro a tempo di compilazione — non esiste uno script di build {#compile-time-work-there-is-no-build-script}

Verum **non ha un `build.vr`**, e i due compiti che solitamente svolge uno
script di build sono invece gestiti nel normale codice sorgente. Questa è una
differenza deliberata rispetto a Cargo: uno script di build è un secondo
programma, in un secondo linguaggio fatto di convenzioni, il cui output non è
visibile al type checker. Entrambi i sostituti qui sotto sono verificati dallo
stesso compilatore che controlla il resto del cog.

**Collegare una libreria nativa** è dichiarativo — `@ffi` nomina la libreria,
`extern` ne dichiara i simboli e la riga del linker è derivata da ciò che il
modulo utilizza effettivamente:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Leggere una risorsa a tempo di compilazione** è una funzione `meta`. Viene
eseguita durante la compilazione con il contesto `BuildAssets`, che è in sola
lettura — `load`, `load_text`, `exists`, `list_dir`, `metadata`, `project_root`,
`asset_dirs` — e segnala tramite `CompileDiag`, quindi una risorsa mancante è un
errore di compilazione su uno span anziché un messaggio su stderr:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` non può scrivere e non può leggere fuori dai confini del progetto:
i percorsi contenenti `..` vengono rifiutati. Una funzione `meta` che deve
emettere codice restituisce un `TokenStream` — consulta
[meta/overview](/it/docs/language/meta/overview).

## La directory `target/` {#the-target-directory}

`target/` contiene tutti gli artefatti di compilazione. Il layout:

```
target/
├── debug/                      # output di `verum build`
│   ├── my-project              # binario compilato (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # file oggetto per singolo cog
├── release/                    # output di `verum build --release`
├── cog-vbca/                   # archivi di `verum cog precompile` (`.vbca`)
├── doc/                        # output di `verum doc` (documentazione HTML)
└── .verum_cache/
    └── closure-hashes/         # cache incrementale di `verum verify --closure-cache`
```

`target/` può essere eliminata in sicurezza; viene rigenerata da zero. La
cache di verifica predefinita su disco risiede al di fuori di `target/` in
`.verum/verify-cache` (configurabile tramite `[verify].cache_dir`) —
conservarla velocizza le verifiche successive.

## Pattern di esclusione {#ignore-patterns}

Un `.gitignore` minimale:

```
target/
verum.lock              # applicazioni: includi nel commit  |  librerie: non includere nel commit
```

Esegui il commit di `verum.lock` (o `Verum.lock`) per le applicazioni per
mantenere le build riproducibili; escludilo per le librerie in modo che chi le
utilizza risolva le proprie versioni delle dipendenze. La CLI cerca prima
`Verum.lock` e ripiega su `verum.lock`.

## verum.toml minimale {#verum-toml-minimum}

Il manifest minimale di progetto dichiara l'identità del cog e il profilo
linguistico:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

Non c'è `src/main.vr`? `verum new hello` genera entrambi.

## Prossimi passi {#next}

- **[Hello, World](/it/docs/getting-started/hello-world)** — compila un
  programma funzionante.
- **[Tour del linguaggio](/it/docs/getting-started/tour)** — esplora le
  funzionalità del linguaggio in 10 minuti.
- **[tooling/build-system](/it/docs/tooling/build-system)** — come funziona
  `verum build`, profili, target.
- **[tooling/cog-packages](/it/docs/tooling/cog-packages)** — pubblicare e
  consumare cog.
- **[reference/verum-toml](/it/docs/reference/verum-toml)** — ogni campo
  del manifest.
- **[language/modules](/it/docs/language/modules)** — la guida completa su
  moduli e visibilità.
