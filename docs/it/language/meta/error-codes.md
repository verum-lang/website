---
sidebar_position: 9
title: Diagnostica Meta
description: "Riferimento completo dei codici di errore del sottosistema meta (M0xx–M6xx), errori delle meta-funzioni in posizione di espressione (E0410, E0441–E0446), avvisi sugli attributi (W0400–W0403), avvisi sugli stage (W1000–W1002) e segnalazioni del meta-linter."
locale: "it"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/it/docs/language/meta/error-codes"
---

# Diagnostica del sottosistema meta {#meta-subsystem-diagnostics}

Il sottosistema di metaprogrammazione emette diagnostica strutturata attraverso la
pipeline diagnostica standard del compilatore (`verum build`, `verum check` e
LSP).

Questa pagina documenta tutti i codici emessi da:

1. **Validazione delle meta-funzioni e degli attributi**
   (`crates/verum_error/src/registry.rs`, `verum_fast_parser::attr_validation`,
   `verum_types::infer`) — `E0410`, `E0441`–`E0446`, `W0400`–`W0403`, `W0507`,
   `W1000`–`W1002`.
2. **Valutatore meta, sandbox, quoting e igiene**
   (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **Meta linter** (`crates/verum_compiler/src/meta/linter/`) — controlli di
   sicurezza e affidabilità sui corpi delle `meta fn`.

## Avvio rapido {#quick-start}

Chiama meta-funzioni in posizione di espressione implementate (`@file()`,
`@stringify(...)`) le cui arità esatte sono validate dal registro del
compilatore:

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## Errori delle meta-funzioni in posizione di espressione (`E0410`, `E0441`–`E0446`) {#expression-position-meta-function-errors-e0410-e0441-e0446}

Validati rispetto all'unica autorità `verum_ast::meta_fn::REGISTRY` prima
dell'inferenza di tipo:

| Codice | Condizione |
|--------|------------|
| `E0410` | Meta-funzione sconosciuta: `@name(...)` non nomina né una meta-funzione registrata dal compilatore, né `@builtin_*`, né una dichiarazione `meta` nello scope. |
| `E0441` | `@name(...)` nomina una macro `meta` dichiarata nello scope, ma l'espansione delle macro a livello di espressione non è ancora implementata. |
| `E0442` | `@name(...)` è registrata con `Status::Unimplemented` (riservata dal linguaggio, nessuna implementazione esistente). |
| `E0443` | Meta-funzione chiamata con un numero errato di argomenti (violazione di `Arity`). |
| `E0444` | Un argomento della meta-funzione viola il suo `ArgKind` (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), oppure un marcatore di tipo cubico è usato in posizione di valore. |
| `E0445` | Errore a tempo di compilazione sollevato dalla chiamata `@error("...")` del programma stesso. |
| `E0446` | Meta-funzione con arità diversa da zero nominata senza parentesi (non può essere passata come valore; racchiudila in una lambda). |
| `E0000` / `W0000` | Diagnostica sollevata all'interno di una `meta fn` tramite i builtin `compile_error` / `compile_warning` (`using [CompileDiag]`); in posizione di espressione, usa `@error("...")` (`E0445`) o `@warning("...")`. |

## Avvisi su attributi di dichiarazione, derive e stage {#declaration-attribute-derive-and-stage-warnings}

| Codice | Categoria | Significato |
|--------|-----------|-------------|
| `W0400` | Attributo | Attributo sconosciuto (accettato come avviso senza effetto nella modalità di validazione predefinita). |
| `W0401` | Attributo | Attributo valido posizionato su una destinazione non supportata (nota: `@repr` su una funzione è un errore di compilazione incondizionato). |
| `W0402` | Attributo | Attributi in conflitto sullo stesso elemento (ad es. `@cold` + `@hot`), oppure attributo sconosciuto rifiutato in modalità rigorosa (`allow_unknown = false`). |
| `W0403` | Attributo | Attributo non ripetibile duplicato sullo stesso elemento (ad es. due attributi `@verify` o due `@inline`). |
| `W0507` | Derive | `@derive(...)` è stato accettato sintatticamente ma non genera alcuna implementazione per il protocollo richiesto su questo tipo. |
| `W1000` | Staging | Mancata corrispondenza di stage in un'espressione `quote`. |
| `W1001` | Staging | Stage meta inutilizzato. |
| `W1002` | Staging | Avviso di declassamento di stage. |

## Codici di errore del valutatore meta (`M0xx`–`M6xx`) {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError` (`crates/verum_compiler/src/meta/error.rs`) raggruppa gli errori di
valutazione a tempo di compilazione in sette famiglie numerate. Alcuni codici
selezionati recano anche un suffisso equivalente di codice standard `E` (indicato
tra parentesi) per compatibilità con gli strumenti.

### `M0xx` — Errori meta fondamentali {#m0xx-core-meta-errors}

| Codice | Variante | Significato |
|--------|----------|-------------|
| `M001` | `MetaFunctionNotFound` (`E100`) | Meta-funzione non trovata nello scope |
| `M002` | `MetaArityMismatch` | Numero errato di argomenti per una meta-funzione |
| `M003` | `TypeMismatch` (`E101`) | Mancata corrispondenza di tipo in un'espressione meta |
| `M004` | `MetaEvaluationFailed` | Fallimento generico della valutazione a tempo di compilazione |
| `M005` | `CircularDependency` | Dipendenza circolare di chiamata tra meta-funzioni |
| `M006` | `InvalidMetaStage` | Livello di stage non valido in `meta(N)` o `quote(M)` |
| `M007` | `MetaStageMismatch` | Violazione della coerenza di stage (`current` vs `target`) |
| `M008` | `MetaFunctionNotPure` | La meta-funzione ha effetti collaterali non consentiti a tempo di compilazione |

### `M1xx` — Errori dei builtin meta {#m1xx-meta-builtin-errors}

| Codice | Variante | Significato |
|--------|----------|-------------|
| `M101` | `UnknownBuiltin` | Nome di builtin meta sconosciuto |
| `M102` | `ArityMismatch` | Numero errato di argomenti per un builtin meta |
| `M103` | `TypeMismatchBuiltin` (`E101`) | Il tipo dell'argomento non corrisponde alla firma del builtin |
| `M104` | `BuiltinEvalError` | Esecuzione del builtin meta fallita |
| `M105` | `BuiltinNotAvailable` | Il builtin non è disponibile allo stage corrente |
| `M106` | `AssertionFailed` | Asserzione fallita durante l'esecuzione a tempo di compilazione |

### `M2xx` — Errori di contesto meta {#m2xx-meta-context-errors}

| Codice | Variante | Significato |
|--------|----------|-------------|
| `M201` | `MissingContext` (`E100/E101`) | Il builtin richiede un contesto non dichiarato in `using [...]` |
| `M202` | `UnknownContext` (`E100`) | Nome di contesto sconosciuto in una clausola `using` |
| `M203` | `ContextCapabilityDenied` | Operazione negata dalle capability del contesto attivo |
| `M204` | `ContextScopeViolation` | Contesto meta usato al di fuori del suo scope valido |
| `M205` | `DuplicateContext` | Lo stesso contesto è elencato più di una volta in `using [...]` |

### `M3xx` — Errori di sandbox e limiti di risorse {#m3xx-sandbox-and-resource-limit-errors}

| Codice | Variante | Significato |
|--------|----------|-------------|
| `M301` | `ForbiddenOperation` (`E103`) | Operazione vietata nella sandbox meta (orologio, RNG, avvio di processi, FFI, globale mutabile) |
| `M302` | `MemoryLimitExceeded` | Budget di memoria superato (predefinito sandbox: `100 MB`) |
| `M303` | `RecursionLimitExceeded` | Profondità di ricorsione superata (predefinito sandbox: `1_000`) |
| `M304` | `IterationLimitExceeded` | Budget di iterazioni di ciclo superato (predefinito sandbox: `1_000_000`) |
| `M305` | `TimeoutExceeded` | Budget di tempo di esecuzione superato (predefinito sandbox: `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | Tentativo di I/O su file o rete in contesto meta |
| `M307` | `UnsafeNotAllowed` (`E103`) | Tentativo di costrutto `unsafe` in contesto meta |
| `M308` | `PathTraversalBlocked` | Percorso assoluto, attraversamento con `..` o symlink uscente bloccato in `BuildAssets` |

Quando si incontra `M301` o `M306`, passare all'alternativa consentita a tempo di
compilazione: `BuildAssets.load_text` / `BuildAssets.load` per i file di sola lettura
nell'ambito del progetto, `ProjectInfo.package_version()` / `ProjectInfo.target_triple()`
per i metadati deterministici della build e `Hygiene.gensym(...)` per identificatori
univoci.

### `M4xx` — Errori di quote e igiene {#m4xx-quote-and-hygiene-errors}

| Codice | Variante | Significato |
|--------|----------|-------------|
| `M400` | `InvalidQuoteSyntax` | Sintassi malformata all'interno di un blocco `quote { ... }` |
| `M401` | `UnquoteOutsideQuote` | Splice `$` utilizzato al di fuori di qualsiasi blocco `quote` racchiuso |
| `M402` | `HygieneViolation` | Cattura accidentale di nome rilevata dal controllo di igiene |
| `M403` | `GensymCollision` | Collisione interna di un simbolo generato |
| `M404` | `ScopeResolutionFailed` | Il binding non può essere risolto nel codice generato |
| `M405` | `QuoteStageError` | Stage di destinazione non valido (`quote(target)` dove `target >= current`) |
| `M406` | `LiftTypeMismatch` | `lift(...)` chiamato su un tipo privo di rappresentazione in token a tempo di compilazione |
| `M407` | `InvalidTokenTree` | Albero di token malformato all'interno di un quote |
| `M408` | `CaptureNotDeclared` | Identificatore catturato senza un binding esplicito o uno splice di parametro |
| `M409` | `RepetitionMismatch` | Lunghezze di sequenza non corrispondenti nell'espansione `$[for ...]` |

### `M5xx` — Errori di calcolo a livello di tipo {#m5xx-type-level-computation-errors}

| Codice | Variante | Significato |
|--------|----------|-------------|
| `M501` | `TypeReductionFailed` | Il calcolo a livello di tipo non è riuscito a ridursi |
| `M502` | `NormalizationDiverged` | La normalizzazione del tipo ha superato il limite di iterazioni |
| `M503` | `SMTVerificationFailed` | Il risolutore SMT non è riuscito a verificare un vincolo di tipo |
| `M504` | `ProofConstructionFailed` | Impossibile costruire il termine di prova per l'obiettivo |
| `M505` | `RefinementViolation` | Predicato di raffinamento violato a tempo di compilazione |
| `M506` | `MetaWhereUnsatisfied` | Vincolo `where meta` non soddisfatto |

### `M6xx` — Errori di valutazione const {#m6xx-const-evaluation-errors}

| Codice | Variante | Significato |
|--------|----------|-------------|
| `M601` | `NonConstExpression` | L'espressione non può essere valutata a tempo di compilazione |
| `M602` | `ConstOverflow` | Overflow di interi durante la valutazione const |
| `M603` | `DivisionByZero` | Divisione per zero durante la valutazione const |
| `M604` | `ConstTypeMismatch` | Mancata corrispondenza di tipo in un'espressione const |
| `M605` | `IndexOutOfBounds` | Indice di array o slice fuori dai limiti nella valutazione const |
| `M606` | `PatternNotExhaustive` | Pattern non esaustivi in un `match` const |
| `M607` | `NoMatchingArm` | Nessun ramo corrispondente in un `match` const |

## Emissione di diagnostica dalle meta-funzioni (`CompileDiag`) {#emitting-diagnostics-from-meta-functions-compilediag}

Gli autori di meta segnalano la diagnostica rivolta al chiamante tramite
`core.meta.contexts.CompileDiag`:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

Non esiste alcun metodo `abort`: emetti la diagnostica e restituisci
`TokenStream.empty()` in modo che la compilazione segnali tutti i risultati in un
unico passaggio. `CompileDiag.has_errors()`, `.error_count()` e `.warning_count()`
ispezionano i conteggi accumulati.

Per diagnostica multi-span con suggerimenti di correzione, usa `DiagnosticBuilder`:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## Segnalazioni del meta linter (`MetaLinter`) {#meta-linter-advisories-metalinter}

`MetaLinter` (`crates/verum_compiler/src/meta/linter/patterns.rs`) controlla i corpi
delle `meta fn` rispetto a diciotto schemi di sicurezza e affidabilità:

- **Errori di sicurezza (sempre `error`):** SQL injection, command injection, path
  traversal, esecuzione dinamica di codice, accesso non sicuro alla memoria, I/O
  nascosto, mutazione globale ed esposizione di dati sensibili.
- **Avvisi di sicurezza e prestazioni (predefinito `warning`):** concatenazione di
  stringhe con input esterni, interpolazione di formato non sicura, confusione di tipo,
  cast non controllati, possibili panic a tempo di compilazione (`panic` / `unwrap`),
  ricorsione illimitata, cicli illimitati, accesso ad API di runtime, operazioni non
  deterministiche, uso eccessivo di risorse e complessità ciclomatica sopra la soglia.
- **Applicazione delle annotazioni:** una funzione marcata `@safe` che attiva un
  qualsiasi schema non sicuro fallisce con un errore di lint; una funzione non annotata
  con schemi non sicuri riceve un avviso e viene marcata automaticamente `@unsafe`.

## Lettura di una diagnostica {#reading-a-diagnostic}

Ogni diagnostica riporta gravità, codice, messaggio, span primario e span secondari,
note e righe di aiuto opzionali:

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` e `verum check` stampano la diagnostica in formato leggibile su
stderr (nessuno dei due comandi accetta attualmente il flag `--format json`). La
diagnostica JSON leggibile dalle macchine è disponibile tramite LSP e sui comandi
che supportano l'output JSON, come `verum lint --format json`,
`verum test --format json`, `verum bench --format json`,
`verum audit --format json` e `verum verify --lsp-mode`.

## Vedi anche {#see-also}

- **[Modello di compilazione](./compilation-model)** — regole della sandbox e budget di
  risorse.
- **[Quote e igiene](./quote-and-hygiene)** — igiene a insiemi di scope e
  `M400`–`M409`.
- **[Staging](./staging)** — aritmetica degli stage e `M006` / `M007` / `M405` /
  `M406`.
- **[Riferimento → meta-funzioni](/it/docs/reference/meta-functions)** — `E0410` e
  `E0441`–`E0446`.
- **[stdlib → meta](/it/docs/stdlib/meta)** — riferimento dell'API `CompileDiag`.
