---
sidebar_position: 2
title: Sistema di build
description: "Documentazione di Verum: Sistema di build."
locale: "it"
canonicalId: "tooling/build-system"
canonicalSha256: "f5e0b6fc763e98c9"
slug: "/it/docs/tooling/build-system"
---

# Sistema di build {#build-system}

`verum build` esegue l'intera pipeline di compilazione (vedi
[architettura](/it/docs/architecture/compilation-pipeline)) con esecuzione
incrementale e parallela.

## Avvio rapido {#quick-start}

Verifica un modulo autonomo minimale con costanti a tempo di compilazione
(`const`) e metadati del sorgente (`@file()`) tramite `verum run --interp` o
`verum build`:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Profili {#profiles}

Tre profili predefiniti:

- **`dev`** (predefinito) — compilazione rapida, informazioni di debug, CBGR attivo, `@verify(runtime)`.
- **`release`** — LLVM `-O3`, LTO, promozione CBGR aggressiva (`cbgr_checks = "optimized"`).
- **`bench`** — ottimizzazioni di release con i simboli di debug mantenuti per il profiling.

### Confronto tra profili {#profile-comparison}

| Profilo | Invocazione | Ottimizzazioni | Info di debug | Impostazioni predefinite CBGR e verifica |
|---|---|---|---|---|
| `dev` | `verum build` | Compilazione rapida (`opt_level = 0`) | Abilitate | Controlli CBGR completi, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` + LTO | Disabilitate | CBGR promosso tramite escape (`optimized`) |
| `bench` | `verum bench` | `-O3` | Abilitate (per i profiler) | Ottimizzazioni di release con tabelle dei simboli |

Per lo schema completo del manifest (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`), consulta il **[riferimento a `verum.toml`](/it/docs/reference/verum-toml)**.

Personalizzazione in `verum.toml` (campi di `[profile.<name>]` da `Profile`):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
lto           = true           # true | false
codegen_units = 1              # fewer = better optimisation, slower compile
debug         = false
incremental   = false          # force clean build per change
cbgr_checks   = "optimized"    # all | optimized | proven | audit-points

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

## Compilazione incrementale {#incremental-compilation}

Impronte per singola funzione indicizzate sugli hash del sorgente e delle
dipendenze. Una modifica a `src/lib.vr` invalida soltanto le funzioni
effettivamente cambiate e i relativi dipendenti transitivi. Memorizzato in
`target/.verum-cache/`.

Ricostruzione tipica dopo la modifica di una sola riga: ~200 ms per un
progetto da 50 K-LOC.

## Parallelismo {#parallelism}

- **Inferenza**: parallela per modulo tramite `rayon`.
- **Ottimizzazione MIR**: parallela per funzione.
- **Generazione del codice**: parallela per unità di traduzione,
  configurabile tramite `codegen-units`.
- **Verifica SMT**: parallela per obbligo, cache condivisa.

`verum build -j 16` imposta esplicitamente il livello di parallelismo.

## Cross-compilazione {#cross-compilation}

`--target <triple>` seleziona la destinazione per la generazione del codice e ha la precedenza su `[llvm].target_triple` in `Verum.toml`. Il solo `[linker].target` non modifica la destinazione della generazione del codice. Il valore predefinito è la piattaforma host. Per produrre un eseguibile serve anche un linker compatibile. Per esaminare il codice o usare il linker del produttore della scheda, termina la compilazione prima del linking.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

Per produrre un’immagine firmware ELF statica con `verum build --target thumbv7em-none-eabi`, specifica entrambi i file della scheda in `Verum.toml`. I percorsi relativi partono dalla directory del manifest.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` descrive la mappa della memoria. L’oggetto rilocabile `startup.o` deve essere compatibile con la destinazione, esportare il gestore di reset e fare riferimento a `verum_main` da una sezione eseguibile. Indica il gestore in `entry_point` o usa `ENTRY(Reset_Handler)` nello script. Per Thumb, il bit 0 dell’indirizzo di ingresso deve valere 1.

Usa il linker ELF LLD integrato e rimuovi la variabile d’ambiente `VERUM_USE_SYSTEM_LINKER`. Ometti librerie, percorsi di ricerca, simboli esportati, `extra_flags`, LTO in fase di linking e `--strip`. Il linking verifica la struttura ELF. Prova l’avvio e l’inizializzazione della memoria sulla scheda.

[Installazione → Cross-compilazione di programmi Verum](/it/docs/getting-started/installation#cross-compiling-verum-programs)

## Script di build — non esistono, per scelta {#build-scripts-there-are-none-on-purpose}

Verum non ha alcun `build.vr` né alcuna fase di script di build. Uno
script di build è un secondo programma invisibile al type checker, che
comunica con la build attraverso convenzioni su stdout; le due cose per
cui viene normalmente usato sono invece costrutti di prima classe del
linguaggio.

**Le librerie native** vengono dichiarate nel punto in cui vengono usate,
e la riga di link segue dalla dichiarazione:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**La lettura degli asset e la generazione di codice a tempo di compilazione**
sono funzioni `meta`, che vengono eseguite durante la compilazione e sono
sottoposte a type checking come qualsiasi altra funzione. `BuildAssets` è
in sola lettura e confinato alla directory del progetto; `CompileDiag`
trasforma un input mancante in una diagnostica reale anziché in un
processo fallito:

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

Vedi [meta/staging](/it/docs/language/meta/staging) per sapere quando viene
eseguita una funzione `meta`, e [meta/token-api](/it/docs/language/meta/token-api)
per generare codice anziché leggere dati.

## Funzionalità (feature) {#features}

Flag delle feature in stile Cargo:

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Linking {#linking}

I flag della CLI gestiscono i casi comuni; la sezione `[linker]` del
manifesto copre gli override per piattaforma.

**Opzioni rapide** (mappate 1-a-1 sui flag della CLI):

```bash
verum build --lto thin            # link-time optimisation
verum build --lto full            # max wins, longer link
verum build --static-link         # request static linking; inspect the output
verum build --strip               # strip all symbols
verum build --strip-debug         # strip only debug info, keep names
```

**Sezione del manifesto**:

```toml
[linker]
# Valori predefiniti globali
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Override per piattaforma — uniti ai valori predefiniti globali sul
# target corrispondente.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Le librerie esterne richieste esplicitamente rimangono dipendenze del
programma. Né `--static-link` né l'inclusione statica di una libreria
esterna dimostrano la [conformità senza libc](/it/docs/architecture/no-libc-architecture).

Override per singolo profilo (le ottimizzazioni di produzione si attivano
solo in `release`):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Precedenza per una determinata build: `flag CLI > [profile.<active>.linker] >
[linker.<os>] > [linker] > predefinito`.

## Emissione di artefatti intermedi {#emitting-intermediate-artefacts}

Quando occorre ispezionare passo per passo l'output del compilatore:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (LLVM IR, human-readable)
verum build --emit-bc       # → *.bc    (LLVM bitcode, for external LTO)
verum build --emit-types    # → source-adjacent *.vtyp (restricted type snapshot)
verum build --emit-vbc      # → *.vbc.txt (VBC disassembly)
verum build --keep-temps    # don't delete scratch files after build
```

Senza `-o` o `--output`, il file `.o` o `.s` viene creato accanto al singolo file sorgente. Per i progetti, `--emit-obj` genera `target/debug/<cog>.o` o `target/release/<cog>.o`, mentre `--emit-asm` crea `src.s` accanto alla directory `src/`.

`--emit-obj` e `--emit-asm` terminano la compilazione prima del linking. Usa `--emit-obj` separatamente da `--emit-asm`, `--emit-llvm`, `--emit-bc` e `--emit-vbc`. Con `--emit-llvm` o `--emit-bc` la compilazione può proseguire fino al linking.

`--emit-types` esporta uno snapshot opzionale `.vtyp` accanto al sorgente
di input. Il suo estrattore di sorgenti supporta un insieme ristretto di
annotazioni di tipo esplicite. Segnala un errore per i contratti che non
può preservare, incluse dichiarazioni generiche o dipendenti dal contesto,
tipi di ritorno inferiti e identità di dichiarazioni importate. Anche il
preludio implicito è un import, quindi i moduli ordinari che lo usano non
sono ancora supportati da questo esportatore. Un errore di esportazione
non deve essere trattato come uno snapshot riuscito. Gli archivi VBC
della libreria standard e i relativi metadati di typechecking utilizzano
formati separati.

## Il degrado è un errore di build {#degradation-is-a-build-error}

Quando il compilatore non riesce a eseguire correttamente un'operazione si
ferma, anziché produrre qualcosa che si linka e poi si comporta in modo
anomalo. Due esempi: una monomorfizzazione che fallisce lascia i siti di
chiamata generici risolti sul corpo cancellato, e una collisione di firme
lascia una funzione dichiarata senza il suo corpo — il binario si linka,
ma la chiamata trova spazzatura. Entrambi i casi fanno fallire la build e
il messaggio nomina il punto interessato.

Se si necessita del vecchio comportamento permissivo — per bisecare una
modifica a monte, o per distribuire una build in cui un caso degradato è
noto e accettabile — occorre richiederlo esplicitamente:

```bash
verum build --lenient          # degraded sites warn instead of failing
```

Il flag si applica all'intero processo ed è intenzionale: è preferibile
correggere il punto segnalato e riservare `--lenient` al caso in cui si è
deciso che il degrado è accettabile per questa volta.

## Output {#output}

```
target/
├── debug/
│   ├── myprog            # eseguibile (oppure myprog.cog per una libreria)
│   ├── myprog.vbc        # bytecode
│   └── deps/             # artefatti delle dipendenze
├── release/
│   └── myprog            # ottimizzato con LTO, senza simboli
├── bench/drivers/        # driver sintetizzati da `verum bench --aot`
├── test/                 # binari per singolo test + coverage profraw
│   ├── pbt-regressions.json  # database delle regressioni PBT
│   └── coverage/
└── .verum-cache/         # impronte incrementali
```

## Workspace in stile \`cargo\` {#cargo-like-workspace}

```toml
# verum.toml nella radice del workspace
[workspace]
members = ["core", "api", "cli", "tools/*"]
default-members = ["api", "cli"]

[workspace.dependencies]
serde = "1.4"
```

I membri del workspace condividono un lockfile; le dipendenze comuni
condividono le versioni.

## Vedi anche {#see-also}

- **[Pacchetti cog](/it/docs/tooling/cog-packages)** — distribuzione.
- **[Riferimento di verum.toml](/it/docs/reference/verum-toml)** — schema
  del manifesto.
- **[Architettura → pipeline di compilazione](/it/docs/architecture/compilation-pipeline)**
  — ciò che `verum build` esegue effettivamente.
