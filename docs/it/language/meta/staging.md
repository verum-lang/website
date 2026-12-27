---
sidebar_position: 5
title: Quoting multi-stadio
description: "Metaprogrammazione staged a N livelli in Verum — meta(N), quote(M), lift cross-stadio, $(stage N){ ... } ed escape $$."
locale: "it"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/it/docs/language/meta/staging"
---

# Quoting multi-stadio {#multi-stage-quoting}

Nella metaprogrammazione a singolo stadio, una `meta fn` viene eseguita allo
**stadio 1** e produce codice per lo **stadio 0** (tempo di esecuzione). Verum
generalizza questo modello al **quoting a N stadi**: una funzione di stadio 2
genera meta-funzioni di stadio 1, una funzione di stadio 3 genera funzioni di
stadio 2, e così via.

## Avvio rapido {#quick-start}

Separa lo staging a tempo di compilazione (`@const fn` valutata in costanti
`const`) dall'esecuzione a runtime allo stadio 0 in `fn main()`:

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

## Stadi e aritmetica degli stadi {#stages-and-stage-arithmetic}

| Stadio | Sintassi | Genera |
|:------:|----------|--------|
| 0 | `fn` (tempo di esecuzione) | Eseguita a tempo di esecuzione |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` o `quote(0) { ... }` → codice di stadio 0 |
| 2 | `meta(2) fn` | `quote { ... }` o `quote(1) { ... }` → codice `meta fn` di stadio 1 |
| 3 | `meta(3) fn` | `quote { ... }` o `quote(2) { ... }` → codice `meta(2) fn` di stadio 2 |

L'invariante fondamentale di coerenza degli stadi (`grammar/verum.ebnf`
`meta_modifier` e `quote_expr`, applicata tramite il codice di errore **`M405`**):

> All'interno di una funzione allo stadio `N`, un `quote { ... }` senza
> argomenti indirizza lo stadio `N - 1`. Un `quote(M) { ... }` esplicito
> **deve soddisfare `M < N`**.

Scrivere `quote(2) { ... }` direttamente dentro una `meta(2) fn` è un errore di
stadio (`M405: Quote stage 2 >= current stage 2`); una funzione di stadio 2 quota
codice di **stadio 1** con `quote(1) { ... }` (o `quote { ... }` semplice), e
all'interno di quella `meta fn` di stadio 1 generata, `quote(0) { ... }` (o
`quote { ... }` semplice) quota codice di **stadio 0**.

## Quando il multi-stadio conviene {#when-multi-stage-is-worth-it}

La maggior parte del codice a tempo di compilazione richiede solo lo stadio 1.
Ricorri a `meta(2)` quando hai un vero problema di generazione a due livelli:

- **Librerie generatrici di macro** — una libreria genera derivazioni o codec
  specializzati di stadio 1 su misura per uno schema o un protocollo fornito
  dall'utente.
- **Specializzazione staged** — lo stadio 2 emette un generatore di stadio 1
  specializzato su dimensioni o layout fissi, che lo stadio 1 espande poi in
  kernel a tempo di esecuzione.
- **Generatori di tattiche** — lo stadio 2 produce tattiche di dimostrazione
  riutilizzabili di stadio 1.

## Dichiarazione di una funzione di stadio 2 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Lo stadio 2 genera codice di stadio 1 con quote(1) (o quote semplice):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Lo stadio 1 genera codice runtime di stadio 0 con quote(0) (o quote semplice):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Leggendo dall'esterno verso l'interno:

1. `meta(2) fn generator_for<T>` viene eseguita allo stadio 2.
2. `quote(1) { ... }` abbassa lo stadio da 2 a 1, producendo i token di una
   `meta fn inner()` di stadio 1.
3. All'interno di `inner()`, `quote(0) { ... }` abbassa lo stadio da 1 a 0,
   producendo una funzione a tempo di esecuzione.

## Riferimenti cross-stadio {#cross-stage-references}

Un binding creato allo stadio `N` **non è implicitamente visibile** dentro un
blocco quotato destinato allo stadio `N - 1` o inferiore; devi attraversare il
confine di stadio esplicitamente. Tre meccanismi gestiscono questo passaggio:

### `lift(expr)` — elevazione di un valore in token {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` valuta `expr` allo stadio corrente e incorpora il suo valore come
letterale di token nell'output quotato (zucchero sintattico per
`$(stage current){ expr }`):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // binding di stadio 1
    quote(0) {
        let y: Int = lift(x);    // fissato come letterale 42 nel codice di stadio 0
    }
}
```

### `$(stage N){ expr }` — escape di stadio esplicito {#stage-n-expr-explicit-stage-escape}

Valuta `expr` allo stadio `N` ed esegue lo splice del risultato nel quote
racchiudente:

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

### Profondità di splice multi-stadio (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

Il numero di caratteri `$` iniziali seleziona da quanti livelli di quote
superiori legge uno splice:

- `$var` — splice dal produttore del quote racchiudente (stadio `N - 1` dentro
  un generatore di stadio `N`, oppure stadio 1 dentro un quote di stadio 0).
- `$$var` — splice da un livello di quote più esterno (stadio 2 dentro un quote
  di stadio 0 annidato in un quote di stadio 1).
- `$$$var` — splice da due livelli più esterni (stadio 3 dentro stadio 0).

La stessa regola si applica agli splice di espressione (`${expr}`, `$${expr}`) e
alle ripetizioni (`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // splice letterale dallo stadio 2 allo stadio 0
            }
        }
    }
}
```

Scrivere `$body` nel `quote(0)` interno cercherebbe un binding di stadio 1 di
nome `body` anziché il parametro di stadio 2.

## Errori di mancata corrispondenza di stadio {#stage-mismatch-errors}

Il compilatore traccia lo stadio di ogni funzione, quote e binding, sollevando
errori strutturati della serie `M` e avvisi di lint `W10xx` in caso di
violazioni:

| Codice | Causa | Correzione |
|--------|-------|------------|
| `M006` | Livello di stadio non valido in `meta(N)` o `quote(M)` | Usa un livello di stadio intero non negativo valido |
| `M007` | Violazione di coerenza dello stadio | Mantieni le chiamate cross-stadio ordinate da uno stadio superiore a uno inferiore |
| `M405` | `QuoteStageError`: `quote(target)` ha `target >= current` | Assicurati che `target < current` (es. `quote(1)` dentro `meta(2) fn`) |
| `M406` | `LiftTypeMismatch`: il valore non può essere elevato a token | Estrai una rappresentazione elevabile (primitivo, `Text`, `TokenStream`, `List`) prima di chiamare `lift(...)` |
| `W1000` / `W1001` / `W1002` | Lint di stadio: mancata corrispondenza dello stadio di quote, stadio inutilizzato o declassamento dello stadio | Allinea le annotazioni di stadio con l'annidamento effettivo dei quote |

## Limiti di `lift` {#lift-limits}

I valori con una rappresentazione canonica in token a tempo di compilazione
possono essere elevati (primitivi come `Int`, `Float`, `Bool`, `Char`, `Text`,
`TokenStream`, `Token` e `List` di valori elevabili). I valori privi di
rappresentazione sorgente non possono essere elevati e falliscono con
**`M406`**:

- Puntatori a funzione o closure.
- Riferimenti (`&T`, `&checked T`, `&unsafe T`).
- Handle opachi a tempo di esecuzione (socket, descrittori di file, mutex).

Estrai i metadati serializzabili (nomi, conteggi, costanti primitive) prima di
chiamare `lift(...)`.

## Staging e igiene {#staging-and-hygiene}

Ogni stadio mantiene il proprio insieme di scope di igiene. Usa
`Hygiene.stage_unique_ident(base)` (o `StageInfo.stage_unique_ident(base)`)
quando generi identificatori che devono rimanere distinti attraverso stadi
annidati:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // binding distinto generato allo stadio 2
                let $inner_name = 2;   // binding distinto generato allo stadio 1
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Debug di codice multi-stadio {#debugging-multi-stage-code}

1. **Contesto `StageInfo` (`core.meta.contexts.StageInfo`)** — interroga lo
   stato dello stadio direttamente dentro una `meta fn` e registralo tramite
   `CompileDiag.emit_note(...)`:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Limiti per stadio: `stage_iteration_limit()`, `stage_recursion_limit()`,
     `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Diagnostiche di mancata corrispondenza di stadio** — riportano lo span
   interessato insieme allo stadio corrente, allo stadio di destinazione e a un
   suggerimento correttivo nel messaggio diagnostico.

## Esempio pratico — specializzazione staged di kernel {#practical-example-staged-kernel-specialisation}

Un generatore di stadio 2 accetta dimensioni di tensore a tempo di compilazione
ed emette una meta-funzione di stadio 1 su misura per quella forma, la quale a
sua volta emette una funzione a tempo di esecuzione di stadio 0 con la
dimensione del tile calcolata e incorporata:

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

## Vedi anche {#see-also}

- **[Modello di compilazione](./compilation-model)** — pipeline multi-passo e
  garanzie della sandbox.
- **[Quote e igiene](./quote-and-hygiene)** — quoting a singolo stadio e igiene
  basata su insiemi di scope.
- **[API dei flussi di token](./token-api)** — `TokenStream`, `Token`,
  `MetaSpan` e `StageInfo`.
- **[Diagnostica](./error-codes)** — `M006`, `M007`, `M405`, `M406` e
  `W1000`–`W1002`.
