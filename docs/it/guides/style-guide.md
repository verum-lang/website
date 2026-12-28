---
sidebar_position: 2
title: "Guida di stile"
description: "Convenzioni su nomi, formattazione, importazioni e idiomi seguite dalla stdlib."
locale: "it"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/it/docs/guides/style-guide"
---

# Guida di stile {#style-guide}

Convenzioni adottate da `core/` e dal compilatore stesso. Applicate da
`verum fmt`; fatte rispettare (con possibilità di override) da `verum lint`.

## Avvio rapido {#quick-start}

Frammento di riferimento conforme a tutte le regole di denominazione e
formattazione di questa guida (costanti in `SCREAMING_SNAKE_CASE`, tipi e
varianti in `UpperCamelCase`, funzioni in `snake_case` e matching qualificato
delle varianti):

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Tabella riassuntiva {#style-cheat-sheet}

| Elemento | Convenzione | Esempio |
|---|---|---|
| Tipi, record, varianti somma, protocolli | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Funzioni, metodi, variabili locali, campi, moduli | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Costanti e static | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Visibilità | `public`, `public(cog)`, `public(super)`, privato predefinito | `public fn open(...)` |
| Formattazione (`verum.toml` `[fmt]`) | 4 spazi, `max_width = 100`, virgole finali, `mount` ordinati | `verum fmt --check` |
| Test | `@test` / `@property` di primo livello in `tests/*.vr` | `verum test` |

## Denominazione {#naming}

### Tipi {#types}

`UpperCamelCase`. I costruttori di tipo (varianti) usano la stessa notazione.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Protocolli {#protocols}

`UpperCamelCase`, di norma un verbo o un aggettivo.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Funzioni, metodi, variabili {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Costanti e static {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Moduli {#modules}

`lower_snake_case`, al singolare per i concetti, al plurale quando il modulo
raccoglie istanze o famiglie di tipi.

```
core.net.tcp           // concetto
core.collections       // collezione di tipi
core.math.linalg       // sotto-area
```

### Parametri generici {#generic-parameters}

Una sola lettera, maiuscola, significativa quando possibile. Usa `T` per un
singolo parametro di tipo, `K`/`V` per chiavi/valori, `E` per gli errori, `F`
per le funzioni, `S` per lo stato, `I` per gli iteratori.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Lifetime {#lifetimes}

Verum non richiede annotazioni di lifetime nelle firme — CBGR e l'analisi di
escape gestiscono la sicurezza dei riferimenti. I token di lifetime (`'a`, `'b`)
sono accettati dal parser per leggibilità o per la migrazione da altri
linguaggi, ma vengono scartati e non impongono vincoli di prestito.
Omettili nel codice Verum idiomatico.

## Formattazione {#formatting}

`verum fmt` è l'arbitro definitivo. Regole principali che applica:

- **Indentazione di 4 spazi.** Nessuna tabulazione.
- **Larghezza di riga di 100 caratteri.** Eccezioni per URL e letterali lunghi.
- **Virgole finali** in liste / tuple / record su più righe.
- **Un'istruzione per riga.** Eccezione: flusso di controllo su una riga
  (`if x { foo() } else { bar() }`) fino a 80 caratteri.
- **Le ascrizioni di tipo stanno con il binding**: `let x: Int = 42;`, non
  `let x = 42 : Int;`.

### Parentesi graffe {#braces}

Parentesi graffa di apertura sulla stessa riga della dichiarazione:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Mai:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Inizializzatori di campo {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

`..other` per l'aggiornamento di un record va per ultimo, senza virgola finale:

```verum
let v2 = User { name: "Bob", ..user };
```

## Importazioni {#imports}

### Ordinamento {#ordering}

1. Libreria standard (`mount core.*`).
2. Cog esterni.
3. Cog corrente (`mount self.*`, `mount super.*`, `mount cog.*`, o `mount .submod.*` relativo a un modulo figlio).

Una riga vuota tra i gruppi. All'interno di un gruppo, in ordine alfabetico.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Cog esterni illustrativi
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Importazioni glob {#glob-imports}

Consentite per i moduli in stile prelude (`mount core.*`). Evitale altrove;
sii esplicito su ciò che importi.

## Visibilità {#visibility}

- Predefinita a privata. Usa `public` (`pub` è un sinonimo accettato) per
  l'API esportata.
- Usa `public(cog)` (o `pub(cog)`) per esprimere accesso limitato al cog.
  `internal` è un modificatore distinto e nel verificatore di accesso resta
  limitato al modulo che lo definisce.
- Verifica le [limitazioni sulla visibilità delle importazioni](/it/docs/language/modules#visibility)
  prima di fare affidamento sull'accesso ristretto: le importazioni da sorgente
  possono rifiutare questi elementi, e alcuni percorsi di caricamento del
  progetto non ne preservano le restrizioni.
- Gli elementi pubblici documentati ricevono commenti doc `///`.

## Documentazione {#documentation}

- I commenti doc `///` si associano all'elemento successivo.
- I commenti doc interni `//!` si associano al modulo che li racchiude.
- Preferisci commenti doc ricchi di esempi; la libreria standard li usa
  estensivamente.

```verum
/// Raddoppia il valore, saturando a `Int.MAX`.
///
/// # Esempi
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Errori {#errors}

- Preferisci un tipo somma tipizzato per gli errori agli errori testuali per le
  funzioni non banali:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Riserva `core.base.Error` (il contenitore generico basato su testo) agli
  script rapidi e al wrapper più interno.
- Implementa `Display` (e `Debug` dove utile) esplicitamente per i tuoi tipi di
  errore affinché le catene di errori siano formattate in modo chiaro, e usa
  `@derive(Clone, Eq)` per l'uguaglianza strutturale e la clonazione (evita
  `@derive(Debug, Display, Error)` sul percorso sorgente ordinario, che emette
  `W0507`).

## Convenzioni sui raffinamenti {#refinement-conventions}

- Mantieni i raffinamenti brevi e decidibili. Quelli lunghi appartengono a
  helper puri con un predicato dotato di nome.

  ```verum
  // Buono
  type Positive is Int { self > 0 };

  // Refactoring consigliato
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Non raffinare per puro ornamento. Se né il chiamante né il chiamato ne
  traggono beneficio, elimina il raffinamento.

## Riferimenti {#references}

- Usa `&T` come predefinito. Lascia che l'analisi di escape lo promuova.
- Usa `&checked T` quando vuoi una garanzia a tempo di compilazione che il
  controllo sia stato eliso (percorsi caldi critici).
- Usa `&unsafe T` solo con un commento `// SAFETY: ...` che spieghi l'obbligo.

## Clausole di contesto {#context-clauses}

- Elenca le dipendenze iniettate in ordine logico: prima le risorse dati, poi
  i contesti di logging o notifica, infine strumentazione/metriche. (I contesti
  dichiarano la dependency injection a runtime tramite `using [...]`; le
  proprietà computazionali inferite dal compilatore come `Pure`, `IO`,
  `Async` o `Mutates` sono tracciate separatamente e non compaiono mai in
  `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Dichiara esattamente ciò che usi — non aggiungere un contesto "per sicurezza".
  L'analizzatore statico segnala i contesti inutilizzati.

## Async {#async}

- Dai ai future asincroni il nome del task, non dello stato: `fetch_user`, non
  `user_future`.
- Preferisci catene brevi di `.await` rispetto a `match` profondamente annidati
  su `Poll`.
- Preferisci `nursery { }` rispetto a `spawn` isolati per il lavoro concorrente
  che deve completarsi prima che il chiamante ritorni.

## Test {#tests}

- Tieni i test sotto `tests/`, separati da `src/` — `verum test` individua i
  file `.vr` ricorsivamente sotto `tests/`.
- Usa `@test` per i casi unitari e di integrazione, `@test_case(...)` per i
  casi parametrizzati e `@property` per i test basati su proprietà.
- Dai ai test nomi come `fn test_<cosa>_<circostanza>()` oppure
  `fn <cosa>_should_<esito>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Messaggi di commit (convenzione di tutto il cog) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - nuova funzionalità
fix(area): ...        - correzione di bug
perf(area): ...       - miglioramento delle prestazioni
refactor(area): ...   - nessuna modifica funzionale
docs(area): ...       - sola documentazione
test(area): ...       - soli test
build(area): ...      - sistema di build
```

## Configurazione del formattatore {#formatter-configuration}

Configura `verum fmt` in `verum.toml` (o `.verum.toml`):

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

Usa `verum fmt --check` in CI e `verum fmt --stdin` per le integrazioni
format-on-save negli editor. I marcatori di commento inline come `fmt: off` non
sono riconosciuti da `verum fmt`; sovrascrivi la gestione degli errori di
parsing per singola esecuzione con `--on-parse-error fallback|skip|error`.

## Vedi anche {#see-also}

- **[Buone pratiche](/it/docs/guides/best-practices)** — pattern di visione più
  ampia.
- **[FAQ](/it/docs/guides/faq)** — risposte rapide alle domande comuni.
