---
sidebar_position: 5
title: "Mehrstufiges Quoting"
description: 'N-stufige Metaprogrammierung in Verum — meta(N), quote(M), stufenübergreifendes lift, $(stage N){ ... } und $$-Escapes.'
locale: "de"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/de/docs/language/meta/staging"
---

# Mehrstufiges Quoting {#multi-stage-quoting}

Bei der einstufigen Metaprogrammierung läuft eine `meta fn` auf **Stufe 1** und
erzeugt Code für **Stufe 0** (Laufzeit). Verum verallgemeinert dies zum
**N-stufigen Quoting**: Eine Stufe-2-Funktion generiert Stufe-1-Meta-Funktionen,
eine Stufe-3-Funktion generiert Stufe-2-Funktionen und so weiter.

## Schnellstart {#quick-start}

Trennen Sie Compile-Time-Staging (in `const`-Konstanten ausgewertete
`@const fn`s) von der Laufzeitausführung auf Stufe 0 in `fn main()`:

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## Stufen und Stufenarithmetik {#stages-and-stage-arithmetic}

| Stufe | Syntax | Generiert |
|:-----:|--------|-----------|
| 0 | `fn` (Laufzeit) | Wird zur Laufzeit ausgeführt |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` oder `quote(0) { ... }` → Stufe-0-Code |
| 2 | `meta(2) fn` | `quote { ... }` oder `quote(1) { ... }` → Stufe-1-`meta fn`-Code |
| 3 | `meta(3) fn` | `quote { ... }` oder `quote(2) { ... }` → Stufe-2-`meta(2) fn`-Code |

Die grundlegende Stufenkohärenz-Invariante (`grammar/verum.ebnf`
`meta_modifier` und `quote_expr`, durchgesetzt durch Fehlercode **`M405`**):

> Innerhalb einer Funktion auf Stufe `N` zielt bloßes `quote { ... }` auf Stufe
> `N - 1`. Ein explizites `quote(M) { ... }` **muss `M < N` erfüllen**.

`quote(2) { ... }` direkt innerhalb einer `meta(2) fn` zu schreiben, ist ein
Stufenfehler (`M405: Quote stage 2 >= current stage 2`); eine Stufe-2-Funktion
quotiert **Stufe-1**-Code mit `quote(1) { ... }` (oder bloßem `quote { ... }`),
und innerhalb dieser generierten Stufe-1-`meta fn` quotiert `quote(0) { ... }`
(oder bloßes `quote { ... }`) **Stufe-0**-Code.

## Wann sich mehrstufiges Quoting lohnt {#when-multi-stage-is-worth-it}

Der meiste Kompilierzeit-Code benötigt nur Stufe 1. Greifen Sie zu `meta(2)`,
wenn ein echtes zweistufiges Generierungsproblem vorliegt:

- **Makro-generierende Bibliotheken** — eine Bibliothek erzeugt
  spezialisierte Stufe-1-Derives oder -Codecs, die auf ein vom Benutzer
  bereitgestelltes Schema oder Protokoll zugeschnitten sind.
- **Gestufte Spezialisierung** — Stufe 2 gibt einen auf feste Dimensionen oder
  Layouts spezialisierten Stufe-1-Generator aus, den Stufe 1 dann zu
  Laufzeit-Kernels expandiert.
- **Taktik-Generatoren** — Stufe 2 erzeugt wiederverwendbare
  Stufe-1-Beweistaktiken.

## Deklaration einer Stufe-2-Funktion {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Stufe 2 generiert Stufe-1-Code mit quote(1) (oder bloßem quote):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Stufe 1 generiert Stufe-0-Laufzeitcode mit quote(0) (oder bloßem quote):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Von außen nach innen gelesen:

1. `meta(2) fn generator_for<T>` läuft auf Stufe 2.
2. `quote(1) { ... }` senkt die Stufe von 2 auf 1 und erzeugt die Tokens einer
   Stufe-1-`meta fn inner()`.
3. Innerhalb von `inner()` senkt `quote(0) { ... }` die Stufe von 1 auf 0 und
   erzeugt eine Laufzeitfunktion.

## Stufenübergreifende Referenzen {#cross-stage-references}

Eine auf Stufe `N` erstellte Bindung ist innerhalb eines quotierten Blocks für
Stufe `N - 1` oder niedriger **nicht implizit sichtbar**; die Stufengrenze
muss explizit überschritten werden. Drei Mechanismen übernehmen das:

### `lift(expr)` — einen Wert in Tokens heben {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` wertet `expr` auf der aktuellen Stufe aus und bettet seinen Wert
als Token-Literal in die quotierte Ausgabe ein (syntaktischer Zucker für
`$(stage current){ expr }`):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // Stufe-1-Bindung
    quote(0) {
        let y: Int = lift(x);    // als Literal 42 in Stufe-0-Code eingebrannt
    }
}
```

### `$(stage N){ expr }` — explizites Stufen-Escape {#stage-n-expr-explicit-stage-escape}

Wertet `expr` auf Stufe `N` aus und splicet das Ergebnis in das umgebende
Quote:

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### Mehrstufige Splice-Tiefe (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

Die Anzahl führender `$`-Zeichen wählt aus, wie viele Quote-Ebenen weiter oben
ein Splice liest:

- `$var` — Splice aus dem Erzeuger des umgebenden Quotes (Stufe `N - 1`
  innerhalb eines Stufe-`N`-Generators bzw. Stufe 1 innerhalb eines
  Stufe-0-Quotes).
- `$$var` — Splice aus einer Quote-Ebene weiter außen (Stufe 2 in ein
  Stufe-0-Quote, das in einem Stufe-1-Quote verschachtelt ist).
- `$$$var` — Splice aus zwei Ebenen weiter außen (Stufe 3 in Stufe 0).

Dieselbe Regel gilt für Ausdrucks-Splices (`${expr}`, `$${expr}`) und
Wiederholungen (`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // wörtlich von Stufe 2 in Stufe 0 gesplicet
            }
        }
    }
}
```

`$body` im inneren `quote(0)` zu schreiben würde nach einer Stufe-1-Bindung
namens `body` statt nach dem Stufe-2-Parameter suchen.

## Fehler bei Stufenkonflikten {#stage-mismatch-errors}

Der Compiler verfolgt die Stufe jeder Funktion, jedes Quotes und jeder Bindung
und löst bei Verstößen strukturierte Fehler der `M`-Serie sowie
`W10xx`-Lint-Warnungen aus:

| Code | Ursache | Behebung |
|------|---------|----------|
| `M006` | Ungültige Stufenebene in `meta(N)` oder `quote(M)` | Gültige nicht-negative ganzzahlige Stufenebene verwenden |
| `M007` | Verletzung der Stufenkohärenz | Stufenübergreifende Aufrufe von höherer zu niedrigerer Stufe anordnen |
| `M405` | `QuoteStageError`: `quote(target)` hat `target >= current` | Sicherstellen, dass `target < current` (z. B. `quote(1)` in `meta(2) fn`) |
| `M406` | `LiftTypeMismatch`: Wert kann nicht in Tokens gehoben werden | Vor dem Aufruf von `lift(...)` eine hebbare Repräsentation (Primitivtyp, `Text`, `TokenStream`, `List`) extrahieren |
| `W1000` / `W1001` / `W1002` | Stufen-Lint: Quote-Stufenkonflikt, ungenutzte Stufe oder Stufenherabstufung | Stufenannotationen an die tatsächliche Quote-Verschachtelung anpassen |

## Grenzen von `lift` {#lift-limits}

Werte mit einer kanonischen Kompilierzeit-Token-Repräsentation können gehoben
werden (Primitivtypen wie `Int`, `Float`, `Bool`, `Char`, `Text`, `TokenStream`,
`Token` und `List` hebbarer Werte). Werte ohne Quellrepräsentation können nicht
gehoben werden und schlagen mit **`M406`** fehl:

- Funktionszeiger oder Closures.
- Referenzen (`&T`, `&checked T`, `&unsafe T`).
- Opake Laufzeit-Handles (Sockets, Dateideskriptoren, Mutexe).

Extrahieren Sie serialisierbare Metadaten (Namen, Anzahlen, primitive
Konstanten), bevor Sie `lift(...)` aufrufen.

## Staging und Hygiene {#staging-and-hygiene}

Jede Stufe verwaltet ihre eigene Hygiene-Scope-Menge. Verwenden Sie
`Hygiene.stage_unique_ident(base)` (oder `StageInfo.stage_unique_ident(base)`),
wenn Sie Bezeichner generieren, die über verschachtelte Stufen hinweg eindeutig
bleiben müssen:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // eindeutige auf Stufe 2 generierte Bindung
                let $inner_name = 2;   // eindeutige auf Stufe 1 generierte Bindung
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Debuggen mehrstufigen Codes {#debugging-multi-stage-code}

1. **`StageInfo`-Kontext (`core.meta.contexts.StageInfo`)** — fragen Sie den
   Stufenzustand direkt innerhalb einer `meta fn` ab und protokollieren Sie
   ihn über `CompileDiag.emit_note(...)`:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Stufenbezogene Limits: `stage_iteration_limit()`, `stage_recursion_limit()`,
     `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Diagnosen bei Stufenkonflikten** — melden die fehlerhafte Spanne zusammen
   mit der aktuellen Stufe, der Zielstufe und einem Korrekturhinweis in der
   Diagnosemeldung.

## Praktisches Beispiel — gestufte Kernel-Spezialisierung {#practical-example-staged-kernel-specialisation}

Ein Stufe-2-Generator nimmt Tensor-Dimensionen zur Kompilierzeit entgegen und
gibt eine auf diese Form zugeschnittene Stufe-1-Meta-Funktion aus, die
wiederum eine Stufe-0-Laufzeitfunktion mit der eingebrannten berechneten
Tile-Größe ausgibt:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## Siehe auch {#see-also}

- **[Kompilierungsmodell](./compilation-model)** — mehrstufige Pipeline und
  Sandbox-Garantien.
- **[Quote und Hygiene](./quote-and-hygiene)** — einstufiges Quoting und
  Sets-of-Scopes-Hygiene.
- **[Token-Stream-API](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  und `StageInfo`.
- **[Diagnosen](./error-codes)** — `M006`, `M007`, `M405`, `M406` und
  `W1000`–`W1002`.
