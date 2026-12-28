---
sidebar_position: 4
title: "Quote, splicing e igiene"
description: "Il linguaggio di template quote { ... }, le forme di splice, QuoteBuilder e l'igiene basata su insiemi di scope."
locale: "it"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/it/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, splicing e igiene {#quote-splicing-and-hygiene}

Verum espone due modi per costruire codice a tempo di compilazione: il template
dichiarativo `quote { ... }` (la forma principale all'interno dei corpi di
`meta fn`) e l'API imperativa `QuoteBuilder` / `TokenStream` (trattata in
[Costruzione di flussi di token](#building-token-streams) e
[API dei flussi di token](./token-api)).

Questa pagina illustra il quoting, ogni operatore di splice in
`grammar/verum.ebnf` e il **modello di igiene basato su insiemi di scope** che
previene la cattura accidentale dei nomi.

## Avvio rapido {#quick-start}

Cattura la grafia del token di un identificatore a tempo di compilazione con
`@stringify(...)` insieme a un calcolo `@const` a tempo di compilazione:

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` — un'espressione di flusso di token {#quote-a-token-stream-expression}

`quote { tokens }` viene valutato in un `TokenStream` contenente l'albero di
token bilanciato tra le parentesi graffe. I token quotati vengono controllati
sintatticamente come albero di token bilanciato al momento del quote e sottoposti
a controllo dei tipi nel sito di splice una volta espansi:

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### Quote multi-token {#multi-token-quotes}

Un quote può produrre qualsiasi unità grammaticale valida nel sito di splice di
destinazione:

- **Quote di espressione**: `quote { x + 1 }`
- **Quote di istruzione**: `quote { let y = f(); }`
- **Quote di elemento**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Quote di blocco**: `quote { { let a = 1; a + 1 } }`

Una sintassi di quote malformata o forme di splice non corrispondenti emettono
`M400` (`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407`
(`InvalidTokenTree`) oppure `M409` (`RepetitionMismatch`).

## Forme di splice {#splice-forms}

La grammatica (`grammar/verum.ebnf` `quote_expr`) definisce cinque costrutti di
splice all'interno di `quote { ... }`:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — splice di espressione {#expr-expression-splice}

Valuta `expr` a tempo di compilazione ed esegue lo splice dei token risultanti
nel quote racchiudente. Accetta `TokenStream`, `Token`, letterali oppure valori
che implementano `ToTokens`:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // esegue lo splice del letterale 42
}
```

Quattro handle AST forniti dal compilatore (`MetaExpr`,
`core.meta.contexts.Type`, `Item` e `Pattern`, insieme a `TokenStream`)
implementano `ToTokens` (`Statement` e `MetaBlock` non implementano `ToTokens`).
La chiamata a `to_tokens()` preserva l'ordine dei token e gli span sorgente
(nota: scrivi l'handle della sintassi dei tipi come `core.meta.contexts.Type`,
poiché `Type` da solo indica un universo):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — abbreviazione per identificatore {#var-identifier-shorthand}

Abbreviazione per `${var}` quando si esegue lo splice di un singolo binding di
variabile:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Usa `${expr}` ogni volta che esegui lo splice di espressioni composte, accessi
a campi o chiamate a metodi.

### `$[for pattern in iter { ... }]` — ripetizione {#for-pattern-in-iter-repetition}

Ripete un modello quotato su una lista a tempo di compilazione associata a un
identificatore semplice (`iter` deve essere un identificatore, non una chiamata
a metodo come `fields.iter()`, e il corpo `{ ... }` viene espanso come alberi di
token quotati grezzi anziché come istruzioni di stadio 1):

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

Quando servono separatori espliciti tra flussi ripetuti (come le virgole in un
elenco di argomenti), costruisci una `List<TokenStream>` e combinali con
`core.meta.quote.join_with(streams, sep)`.

### Emissione condizionale {#conditional-emission}

`quote` non introduce una sintassi separata `$[if ...]`. Calcola i frammenti
condizionali con normali espressioni `if` di Verum ed esegui lo splice del
`TokenStream` risultante:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`, `$(stage N){ expr }` e `lift(expr)` — splice multi-stadio {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` indirizza esplicitamente uno stadio inferiore `M` (sempre
strettamente inferiore allo stadio racchiudente — ad esempio `quote(1) { ... }`
all'interno di `meta(2) fn`, e `quote(2) { ... }` all'interno di `meta(3) fn`).
All'interno di quote annidati:

- `$var` esegue lo splice nel quote immediatamente racchiudente (stadio `N - 1`).
- `$$var` attraversa un confine di quote esterno (stadio `N - 2`); `$$$var` ne
  attraversa due, e così via.
- `$(stage N){ expr }` valuta `expr` esplicitamente allo stadio `N`.
- `lift(expr)` eleva in token un valore a tempo di compilazione allo stadio
  corrente.

Vedi [Quoting multi-stadio](./staging) per esempi completi e aritmetica degli
stadi.

## Costruzione di flussi di token {#building-token-streams}

`core.meta.quote.QuoteBuilder` costruisce flussi di token in modo programmatico.
Usa `ident` per i nomi e `keyword` per una grafia sorgente rappresentata da
`core.meta.token.Keyword`. Le grafie distinguono tra maiuscole e minuscole:
`"fn"`, `"Some"` e `"mount"` producono token di parola chiave distinti.
`Keyword.from_name(&name)` restituisce `Maybe.None` per una grafia non
riconosciuta; passare una grafia non riconosciuta direttamente a
`QuoteBuilder.keyword` provoca un panic.

`new_spanned(span)` e `with_span(span)` impostano il `MetaSpan` per le foglie e
i delimitatori di gruppo emessi successivamente. `splice(stream)` preserva gli
alberi forniti e i relativi span originali. `operator("->")` emette due token di
punteggiatura con `Spacing.Joint` sul primo e `Spacing.Alone` sul secondo.

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)` inserisce una copia del
separatore tra flussi adiacenti preservando i confini di gruppo. Con una lista
vuota restituisce `TokenStream.empty()`; un singoletto mantiene i propri token
originali.

A tempo di compilazione, `QuoteBuilder.interpolate` converte un `T: ToTokens`
tramite `to_tokens()` ed esegue lo splice del flusso risultante.
`QuoteBuilder.join` accetta una `List<T>` con lo stesso vincolo ed emette la
punteggiatura separatrice tra gli elementi. Entrambi i metodi richiedono il
contesto `AstAccess`.

## Il modello di igiene {#the-hygiene-model}

Verum implementa l'**igiene basata su insiemi di scope**
(`crates/verum_compiler/src/hygiene/`): ogni identificatore porta con sé un
insieme di marcatori di scope opachi (`ScopeSet` / `SyntaxContext`). La
risoluzione seleziona il binding il cui insieme di scope è un sottoinsieme
dell'insieme di scope del riferimento, preferendo la corrispondenza più
specifica.

### I marcatori prevengono la cattura accidentale {#marks-prevent-accidental-capture}

Ogni espansione di quote genera un nuovo marcatore. I binding introdotti dentro
un quote portano quel marcatore e non possono collidere con i binding nel codice
del chiamante:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // La `y` della macro e la `y` del chiamante hanno insiemi di scope diversi;
    // la `y` del chiamante rimane 100.
}
```

### Gli identificatori sottoposti a splice mantengono i marcatori del chiamante {#spliced-identifiers-keep-caller-marks}

Quando un chiamante passa un identificatore a una macro e la macro ne esegue lo
splice tramite `$name` o `${name}`, l'identificatore mantiene l'insieme di scope
della propria origine, continuando così a risolversi nel binding del chiamante:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Violazioni dell'igiene {#hygiene-violations}

Dopo la sostituzione degli splice, il compilatore riesamina i token espansi per
individuare violazioni dell'igiene (`M402` `HygieneViolation`, `M404`
`ScopeResolutionFailed`, `M408` `CaptureNotDeclared`). Se una macro deve fare
riferimento a un binding del chiamante, ricevilo esplicitamente come parametro ed
eseguine lo splice anziché nominarlo implicitamente dentro `quote`.

### `Hygiene.gensym` {#hygiene-gensym}

Quando un quote introduce variabili o etichette temporanee che devono restare
distinte tra le invocazioni, richiedi nomi freschi dal contesto `Hygiene`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)` restituisce un nome `Text` univoco garantito privo di
collisioni con il codice utente o con altre espansioni. Per il codice
multi-stadio, `Hygiene.stage_unique_ident(base)` incorpora le informazioni di
stadio affinché i nomi restino distinti attraverso i confini di stadio.

### `Hygiene.call_site()`, `def_site()` e `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Tutti e tre restituiscono un `MetaSpan`:

- **`Hygiene.call_site()`** — posizione sorgente e contesto di igiene in cui la
  macro è stata invocata. Usalo per le diagnostiche lato chiamante.
- **`Hygiene.def_site()`** — posizione e contesto di igiene in cui la macro è
  stata definita. Usalo per gli helper interni della macro e gli errori interni.
- **`Hygiene.mixed_site()`** — posizione del sito di chiamata con semantica di
  risoluzione del sito di definizione.

## Debug dei quote e tracce di espansione {#quote-debugging-and-expansion-traces}

All'interno di una `meta fn`, emetti tracce diagnostiche con
`CompileDiag.emit_note(...)` per ispezionare i token e gli span generati durante
la compilazione. (Un flag CLI `--show-expansions` non è attualmente
implementato su `verum build` o `verum check`.)

### Traccia di espansione programmatica {#programmatic-expansion-trace}

Gli strumenti del compilatore e i test che pilotano direttamente `QuoteExpander`
possono abilitare `ExpansionConfig.debug_bindings = true` (valore predefinito
`false`, zero allocazioni quando disabilitato) per registrare una traccia in
ordine di sei punti critici dell'igiene:

| Tipo di evento | Registrato quando |
|----------------|-------------------|
| `EnterQuote` | `enter_quote` aumenta la profondità di annidamento del quote |
| `ExitQuote` | `exit_quote` diminuisce la profondità di annidamento del quote |
| `Binding(BindingKind)` | `process_binding` registra `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern` o `Label` |
| `Reference` | `process_reference` elabora l'uso di un identificatore |
| `Splice` | Uno splice `$name` si risolve in una ricerca di binding |
| `Lift` | Viene elaborata un'espressione `lift(expr)` |

Ogni `DebugBindingEvent` contiene `kind`, `name`, `span` e `depth`, esposti
tramite `debug_bindings_log()` (prestito) e `take_debug_bindings_log()`
(svuotamento).

## Esempio svolto — generatore igienico di getter/setter {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## Vedi anche {#see-also}

- **[Modello di compilazione](./compilation-model)** — quando viene eseguita
  l'espansione dei quote.
- **[Tipi di macro](./macro-kinds)** — come i quote si integrano in ciascun
  tipo di macro.
- **[Staging](./staging)** — quote multi-stadio, `lift` ed escape `$$`.
- **[API dei flussi di token](./token-api)** — `TokenStream`, `Token`,
  `MetaSpan` e `CompileDiag`.
- **[Diagnostica](./error-codes)** — codici `M400`–`M409` relativi a quote e
  igiene.
