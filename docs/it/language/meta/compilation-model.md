---
sidebar_position: 2
title: Modello di compilazione
description: "Come il compilatore di Verum pianifica la metaprogrammazione: architettura multi-pass, sandbox meta, garanzie di determinismo e limiti di risorse."
locale: "it"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/it/docs/language/meta/compilation-model"
---

# Il modello di compilazione della metaprogrammazione {#the-metaprogramming-compilation-model}

La metaprogrammazione è integrata nella pipeline di compilazione di Verum anziché
essere applicata come preprocessore testuale. Questa pagina spiega **quando** viene
eseguito il codice a tempo di compilazione, **cosa** consente e vieta la sandbox e
**quali** limiti di risorse proteggono ogni valutazione.

## Avvio rapido {#quick-start}

Calcola una costante di layout allineato durante la valutazione a tempo di
compilazione e riutilizza la stessa funzione `@const` a runtime:

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## Il problema dell'uovo e della gallina {#the-chicken-and-egg-problem}

In una pipeline ingenua a singolo passaggio, la risoluzione dei nomi richiede che ogni
elemento generato esista già prima dell'esecuzione, mentre l'espansione delle macro
richiede che i tipi dichiarati e gli elementi tra file diversi siano visibili prima
dell'espansione.

Verum evita questo conflitto con un **modello di compilazione multi-pass** che
registra le dichiarazioni in tutti i moduli prima di eseguire l'espansione o il
controllo semantico.

### Passaggio 1 — Parsing + Registrazione {#pass-1-parse-register}

I file sorgente del cog vengono analizzati in AST e la fase di meta-registrazione
(`crates/verum_compiler/src/phases/meta_registry_phase.rs`) esamina le dichiarazioni
di primo livello prima dell'esecuzione di qualsiasi espansione di macro:

- Registra le dichiarazioni `meta fn`, i gestori `@derive_macro("Name")`, i gestori
  `@tagged_literal("tag")`, i gestori `@interpolation_handler("name")` e le
  dichiarazioni `@differentiable` in `MetaRegistry` e `LiteralRegistry`.
- Registra le dichiarazioni FFI `extern` in modo che la sandbox meta possa bloccare
  le chiamate a funzioni esterne a tempo di compilazione.
- Verifica l'eventuale presenza di dipendenze circolari tra meta-funzioni (`M005`).

Al termine del Passaggio 1, il compilatore dispone di una visione trasversale ai file
di tutti i gestori registrati, indipendentemente dall'ordine dei file o delle
dichiarazioni.

### Passaggio 2 — Espansione delle macro {#pass-2-expand-macros}

Utilizzando i registri del Passaggio 1, `MacroExpansionPhase`
(`crates/verum_compiler/src/phases/macro_expansion.rs`, collegata in
`verum_compiler::api::compile_with_config`) espande i costrutti a tempo
di compilazione:

1. I derive integrati generano normali blocchi `implement`
   (`verum_compiler::api::compile_with_config` esegue `expand_source_derives`
   per `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow` e `MysqlTypedRow` prima del
   Passaggio 1; `MacroExpansionPhase` utilizza `DeriveRegistry::new()` coprendo
   `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`,
   `ShellRender` e `Command` oltre a quei sei, mentre `Ord` viene iniettato sul
   percorso di parsing del progetto in `pipeline/derive_inject.rs`).
2. I letterali con tag (`LiteralKind::Tagged`) vengono analizzati e validati
   tramite `LiteralRegistry`.
3. `MetaLinter` analizza le meta-funzioni per rilevare schemi non sicuri (`@safe`/`@unsafe`).
4. Gli splice di quote vengono espansi sotto il sistema di igiene, seguiti da un
   controllo di igiene post-splice per intercettare eventuali catture accidentali.

:::note{title="Pipeline CLI predefinita vs MacroExpansionPhase"}

La `CompilationPipeline` CLI predefinita (`verum check`, `verum run`,
`verum build`) non invoca `LiteralRegistry::parse_literal` sui letterali con
tag: `verum_fast_parser` verifica la struttura di base per `json#` e `sh#`,
`verum_types` assegna i tipi nominali dei tag e `verum_vbc` abbassa `sh#`
direttamente a `ShellCommand.new(...)`. Consulta
**[Letterali con tag](/it/docs/language/tagged-literals)** e
**[Gestori di letterali](./literal-handlers)** per il confine esatto della
pipeline.

:::

### Passaggio 3 — Analisi semantica {#pass-3-semantic-analysis}

Dopo l'espansione, sull'AST espanso vengono eseguiti l'inferenza di tipo, il controllo
dei tipi di raffinamento, l'analisi CBGR, il controllo dei contesti e la verifica. I
messaggi di errore e la diagnostica LSP operano sul codice espanso con span sorgente
che puntano alle posizioni originali.

### Risoluzione tra file nella pratica {#cross-file-resolution-in-practice}

```verum
// file: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// file: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

Poiché il Passaggio 1 registra le dichiarazioni in tutti i moduli prima che il
Passaggio 2 espanda gli attributi, i derive di `UserRecord` vedono `User` senza
ordinamento manuale dei file o dichiarazioni anticipate.

## La sandbox meta {#the-meta-sandbox}

Poiché una `meta fn` viene eseguita all'interno del compilatore, I/O illimitato,
orologi, casualità o sottoprocessi comprometterebbero la riproducibilità delle build e
la memorizzazione incrementale in cache. Verum applica una **sandbox** all'esecuzione
a tempo di compilazione lungo il parsing, il linting statico e la valutazione.

### Cosa consente la sandbox {#what-the-sandbox-allows}

| Categoria | Operazioni consentite |
|-----------|-----------------------|
| Calcolo puro | Tutta l'aritmetica, la logica, il flusso di controllo, il pattern matching |
| Collezioni | `List`, `Map`, `Set`, `Text` |
| Quoting | `quote { ... }`, `QuoteBuilder`, manipolazione di `TokenStream` |
| Riflessione | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| Diagnostica | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| Igiene | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| Risorse di build | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (sola lettura nell'ambito del progetto) |
| Caching | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| Lavoro meta parallelo | `meta async fn` per lavoro CPU-bound a tempo di compilazione |

### Cosa vieta la sandbox {#what-the-sandbox-forbids}

| Categoria | Operazioni vietate | Codice di errore |
|-----------|--------------------|------------------|
| I/O di rete | Socket, client HTTP, qualsiasi chiamata di rete | `M306` |
| I/O su file non confinato | Qualsiasi scrittura su filesystem, o qualsiasi lettura fuori da `BuildAssets` / radice del progetto (`..` o percorsi assoluti) | `M306`, `M308` |
| Orologio e casualità | Orologi di sistema, timer monotonici, RNG | `M301` |
| Avvio di processi e FFI | Esecuzione di sottoprocessi e chiamate FFI `extern` | `M301` |
| Blocchi `unsafe` | Puntatori grezzi / costrutti `unsafe` dentro il codice meta | `M307` |
| Variabili globali mutabili | Stato globale mutabile condiviso tra invocazioni | `M301` |

Le operazioni vietate vengono rifiutate staticamente o all'ingresso della valutazione
con una diagnostica di sandbox (`M301`–`M308`).

### Garanzie di determinismo {#determinism-guarantees}

1. **Output determinato dall'input.** A parità di token sorgente e input
   `BuildAssets`, una meta-funzione produce un output identico a ogni build.
2. **Memorizzabile in cache.** `MacroState.cache_get` / `cache_set` e la cache
   incrementale del compilatore indicizzano i risultati in base alle impronte degli
   input.
3. **Build riproducibili.** Compilare lo stesso cog su macchine diverse produce un
   output VBC e metadati di prova identici.
4. **Distribuzione sicura dei cog.** I consumatori possono verificare i cog corredati
   da prove senza fidarsi dell'host di build dell'autore.

### `BuildAssets` — file di sola lettura nell'ambito del progetto {#buildassets-project-scoped-read-only-files}

Il caricamento di file di versione, schemi o template statici utilizza il contesto
`BuildAssets`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

Regole applicate da `BuildAssets`:

- I percorsi vengono risolti relativamente alla radice del progetto o alle directory
  di risorse configurate; i percorsi assoluti e l'attraversamento con `..` sono
  bloccati (`M308`).
- I collegamenti simbolici che puntano all'esterno della radice del progetto vengono
  rifiutati prima della lettura.
- Non esiste alcuna API di scrittura; le meta-funzioni non possono modificare il
  filesystem.
- Le letture di risorse si integrano con il tracciamento delle dipendenze
  (`MacroState.depend_on_file`).

## Meta-funzioni asincrone {#meta-async-functions}

`meta async fn` supporta il lavoro parallelo CPU-bound a tempo di compilazione (ad
esempio l'elaborazione concorrente di tipi o schemi indipendenti):

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

Le regole della sandbox restano rigorosamente applicate dentro `meta async fn`: i
contesti di I/O a runtime (`Http`, `FileSystem`, `Database`) non sono mai nello scope
a tempo di compilazione.

## Il meta linter {#the-meta-linter}

Oltre ai controlli rigidi della sandbox, `MetaLinter`
(`crates/verum_compiler/src/meta/linter/`) analizza staticamente i corpi delle
`meta fn` per individuare rischi di sicurezza e affidabilità:

- **Schemi di sicurezza (errori):** SQL injection, command injection, path traversal,
  esecuzione dinamica di codice, accesso non sicuro alla memoria, I/O nascosto,
  mutazione globale ed esposizione di dati sensibili.
- **Avvisi di sicurezza e prestazioni:** concatenazione o formattazione di stringhe
  non sottoposte a escape con input esterni, cast non controllati, possibili panic a
  tempo di compilazione (`panic` / `unwrap`), ricorsione o cicli illimitati, accesso ad
  API di runtime, operazioni non deterministiche ed elevata complessità ciclomatica.
- **Annotazioni di sicurezza:** una `meta fn` annotata `@safe` fallisce il linting se
  viene rilevato qualsiasi schema non sicuro; una funzione non annotata con schemi non
  sicuri rilevati riceve un avviso e viene marcata automaticamente `@unsafe`.

Consulta [Diagnostica](./error-codes) per il catalogo completo della diagnostica.

## Limiti di risorse a tempo di compilazione {#compilation-time-resource-limits}

Ogni invocazione meta viene eseguita sotto limiti espliciti di risorse imposti da
`ResourceLimiter` (`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`):

| Risorsa | Predefinito sandbox | Profilo restrittivo | Profilo permissivo | Codice di errore |
|---------|---------------------|---------------------|--------------------|------------------|
| Iterazioni di ciclo | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| Profondità di ricorsione | `1_000` (`DEFAULT_RECURSION_LIMIT = 256` in `core.meta`) | `100` | `10_000` | `M303` |
| Allocazione di memoria | `100 MB` (`DEFAULT_MEMORY_LIMIT = 64 MB` in `core.meta`) | `10 MB` | `1 GB` | `M302` |
| Timeout di esecuzione | `30_000 ms` (30 s) | `5_000 ms` (5 s) | `300_000 ms` (5 min) | `M305` |

Una `meta fn` può ispezionare i propri limiti attivi a tempo di compilazione tramite
`MetaRuntime` (`MetaRuntime.recursion_limit()`, `iteration_limit()`,
`memory_limit()`, `timeout_ms()`) oppure per singolo stage tramite `StageInfo`
(`stage_recursion_limit()`, `stage_iteration_limit()`, `stage_memory_limit()`,
`stage_timeout_ms()`).

Quando una macro si avvicina al budget di risorse, memorizza in cache i sottocalcoli
ripetuti con `MacroState.memo` / `MacroState.cache_set` anziché fare affidamento su
limiti più alti.

## Osservabilità {#observability}

La diagnostica a tempo di compilazione emessa tramite `CompileDiag` appare
direttamente in `verum build`, `verum check` e nell'LSP, e `MetaBench` espone timer a
tempo di compilazione e contatori di memoria all'interno del codice meta. Un flag CLI
dedicato per stampare il sorgente espanso (come `--show-expansions`) non è attualmente
implementato su `verum build` o `verum check`.

## Vedi anche {#see-also}

- **[Tipi di macro](./macro-kinds)** — forme derive, ad attributo, simili a funzione e
  dichiarative.
- **[Quote e igiene](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder` e igiene
  a insiemi di scope.
- **[Staging](./staging)** — quoting a N stage, `lift` e riferimenti cross-stage.
- **[API del flusso di token](./token-api)** — `TokenStream`, `Token`, `Literal` e
  `MetaSpan`.
- **[Diagnostica](./error-codes)** — tutti i codici `M0xx`–`M6xx`, `E0410`,
  `E0441`–`E0446` e `W04xx` emessi dal sottosistema meta.
