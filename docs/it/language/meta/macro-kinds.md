---
sidebar_position: 3
title: I quattro tipi di macro
description: "Macro derive, ad attributo, simili a funzione e dichiarative in Verum: sintassi, input, frammenti grammaticali e supporto del compilatore."
locale: "it"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/it/docs/language/meta/macro-kinds"
---

# I quattro tipi di macro {#the-four-macro-kinds}

Verum adotta una superficie unificata con prefisso `@` per tutte e quattro le forme di
macro a tempo di compilazione. Non esiste alcun suffisso `!` per le macro in nessuna
parte del linguaggio; ogni gestore a tempo di compilazione è dichiarato usando `meta`.

| Tipo | Sintassi | Registrazione / dichiarazione | Output tipico |
|------|----------|-------------------------------|---------------|
| **Derive** | `@derive(Protocol)` su un tipo | Integrata o `@derive_macro("Name")` su `meta fn` | Uno o più blocchi `implement` |
| **Ad attributo** | `@name(args)` su un elemento | Attributo di dichiarazione o gestore `meta fn` | Elemento/i annotato/i o trasformato/i |
| **Simile a funzione** | `@name(...)`, `@name[...]`, `@name{...}` | Meta-funzione del compilatore o `meta fn` | Un'espressione, istruzione o elemento |
| **Dichiarativa** | `@name(...)` | `meta name(params) { pattern => expr }` | Espressione riscritta tramite pattern |

## Avvio rapido {#quick-start}

Combina una macro ad attributo dichiarativa `@derive(...)` con una
meta-funzione di espressione integrata (`@file()`) in un modulo eseguibile:

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## Forme supportate end-to-end vs diagnosticate oggi {#macro-support-matrix}

| Forma | Stato attuale del compilatore | Note |
|---|---|---|
| `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` integrati | End-to-end su sorgenti ordinari e build di progetto | `Ord` e `Default` si espandono inoltre nelle build di progetto |
| `@derive_macro("Name")` personalizzato invocato tramite `@derive(...)` | Registrato in `MetaRegistryPhase`; il percorso sorgente ordinario emette l'avviso `W0507` | Usa blocchi `implement` espliciti quando è richiesta la compilazione portabile dei sorgenti |
| Attributi di dichiarazione integrati (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | End-to-end attraverso parser, validazione, typecheck e generazione del codice | Verificati rispetto al registro degli attributi del compilatore |
| Meta-funzioni di espressione integrate (`@cfg(...)`, `@file()`, `@line()`, …) | End-to-end per le voci implementate nel registro | Le voci non implementate nel registro delle meta-funzioni vengono rifiutate in modo pulito al sito di chiamata |
| Macro `meta` personalizzate ad attributo / simili a funzione / dichiarative | Analizzate e predisposte nel valutatore meta | Consulta [Panoramica della metaprogrammazione](./overview) per la matrice attuale dei contesti a tempo di compilazione |

## Macro derive {#derive-macros}

I derive integrati ispezionano una dichiarazione di tipo ed emettono normali blocchi
`implement` sottoposti a controllo di tipo:

- **Percorso sorgente ordinario:** `Clone` (incluso `@clone(copy)` sui campi `Copy`),
  `PartialEq`, `Eq`, `Hash`, `TypedRow` e `MysqlTypedRow`.
- **Build di progetto:** in aggiunta `Ord` (con `PartialOrd` fornito
  dall'implementazione blanket della libreria standard) e `Default` per i record non
  vuoti.

Vedi [Implementazioni derivate di protocolli](./derives) per le regole complete.

Nel Passaggio 1 (`MetaRegistryPhase`), i gestori derive personalizzati vengono
registrati con `@derive_macro("Name")` su una `meta fn`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

Sul percorso ordinario di compilazione dei sorgenti, richiedere un derive non
supportato o definito dall'utente in `@derive(...)` emette l'avviso `W0507`.

## Macro ad attributo {#attribute-macros}

Gli attributi si applicano alle dichiarazioni (`type`, `fn`, `implement`, `module`,
`field`, `variant`) e si impilano dall'alto verso il basso. Gli attributi integrati
(`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@extract`, ecc.) sono validati da
`attr_validation.rs` e smistati dai passaggi del compilatore.

Una `meta fn` che opera sul flusso di token di un elemento riceve i token tramite
`AstAccess` ed emette la sintassi trasformata tramite `quote { ... }`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### Impilamento e composizione {#stacking-and-composition}

Più attributi di dichiarazione si impilano nell'ordine in cui sono dichiarati:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

La compatibilità con la destinazione (`W0401`, ed errore bloccante per `@repr` sulle
funzioni), le coppie in conflitto (`W0402`) e i duplicati non ripetibili (`W0403`)
vengono verificati sull'intera pila di attributi.

## Macro simili a funzione {#function-like-macros}

Le invocazioni simili a funzione usano il prefisso `@` con parentesi tonde, quadre o
graffe (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

In posizione di espressione, il compilatore valida ogni chiamata `@name(...)`
rispetto a `verum_ast::meta_fn::REGISTRY`:

- Le meta-funzioni integrate in posizione di espressione (`@const`, `@cfg`,
  `@stringify`, `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc`, ecc.) sono elencate
  in [Riferimento → Meta-funzioni](/it/docs/reference/meta-functions).
- Un `@name(...)` sconosciuto fallisce la compilazione con **`E0410`** (errore
  bloccante, mai tipizzato silenziosamente come `Unit`).
- Chiamare una macro `meta` dichiarata dall'utente in posizione di espressione
  fallisce con **`E0441`** (nominando la macro); l'espansione di macro a livello di
  espressione non è implementata.

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// Sintassi di invocazione (sempre prefisso @, mai !):
let rows = @sql_query("SELECT id, name FROM users");
```

Nota sui delimitatori: nel parser, `@name{ ... }` delimitato da graffe in posizione di
espressione analizza il proprio interno come espressioni Verum anziché come sintassi
esterna arbitraria (a differenza di `quote { ... }`, che accetta alberi di token
bilanciati). Per linguaggi specifici di dominio incorporati come SQL, JSON o comandi
shell, preferisci i [letterali con tag](./literal-handlers) (`sql#"..."`, `json#"..."`,
`sh#"..."`).

## Macro dichiarative (regole `meta`) {#declarative-macros-meta-rules}

La forma dichiarativa delle macro di Verum utilizza la parola chiave `meta` (non
esiste una parola chiave separata `macro`). La grammatica autorevole
(`grammar/verum.ebnf` `meta_def`, implementata in
`crates/verum_fast_parser/src/decl.rs::parse_meta`) è:

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### Forma e utilizzo {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Invocata con il prefisso @:
let origin = @vec3(0.0, 0.0, 0.0);
```

E una regola di logging che usa la funzione integrata `print(...)` di Verum:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Invocata come:
@log_value("count", count);
```

:::note{title="Stato dell'espansione per le regole meta"}

Il parser accetta le dichiarazioni `meta name(params) { pattern => expr }` e sopprime
gli avvisi di nome sconosciuto (`E0410`) per le chiamate che corrispondono a una
dichiarazione `meta` nello stesso modulo. Al momento del controllo di tipo, chiamare
una macro `meta` dichiarata dall'utente segnala **`E0441`** (l'espansione di macro a
livello di espressione non è implementata); usa una normale `fn` dove è richiesta la
valutazione.

:::

### Specificatori `meta_fragment` supportati {#supported-metafragment-specifiers}

`grammar/verum.ebnf` definisce nove specificatori di frammento sui parametri
`meta` (nota: `parse_meta_fragment` attualmente confronta solo `TokenKind::Ident`,
quindi `type` e `pattern` — che il lexer emette come token di parola chiave —
vengono oggi rifiutati dal parser, mentre gli altri sette vengono analizzati
senza errori):

| Specificatore | Corrisponde a | Stato del parser |
|---------------|---------------|------------------|
| `expr` | Un'espressione | Accettato |
| `stmt` | Un'istruzione | Accettato |
| `type` | Un'espressione di tipo | Solo grammatica (analizzato dal lexer come parola chiave) |
| `pattern` | Un pattern di match o di binding | Solo grammatica (analizzato dal lexer come parola chiave) |
| `ident` | Un identificatore | Accettato |
| `path` | Un percorso punteggiato di modulo o tipo (ad es. `core.io.print`) | Accettato |
| `tt` | Qualsiasi albero di token bilanciato | Accettato |
| `item` | Una dichiarazione di elemento di primo livello | Accettato |
| `block` | Un blocco `{ ... }` | Accettato |

I nomi di frammento di Rust (`ty`, `pat`, `literal`, `meta`) **non** sono specificatori
di frammento validi in Verum.

## Scegliere la forma giusta {#choosing-the-right-form}

Scegli il meccanismo più ristretto che si adatta al caso:

1. **Una normale `fn` o funzione generica** — ogniqualvolta l'astrazione a runtime o
   l'inlining sono sufficienti (complessità a tempo di compilazione pari a zero).
2. **`@derive(...)`** — ogniqualvolta l'implementazione di un protocollo deriva
   meccanicamente dai campi di un tipo (`Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`,
   `Default`).
3. **Letterale con tag (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** —
   ogniqualvolta serve la validazione a tempo di compilazione di una sintassi di
   dominio incorporata.
4. **Regola `meta` dichiarativa** — riscrittura sintattica pura sulle nove categorie
   `meta_fragment`.
5. **`meta fn` con `quote { ... }`** — generazione di codice generica a tempo di
   compilazione che combina riflessione (`TypeInfo`), diagnostica (`CompileDiag`) e
   risorse di progetto (`BuildAssets`).

## Gestione degli errori dentro le meta-funzioni {#error-handling-inside-meta-functions}

Emetti la diagnostica tramite `CompileDiag` usando gli span `MetaSpan` (da
`Hygiene.call_site()`, `Hygiene.def_site()` o `MetaSpan.call_site()`):

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` non ha un metodo `abort`: emetti l'errore e restituisci
`TokenStream.empty()` in modo che il compilatore possa segnalare più diagnostiche in
una singola build.

## Integrazione con il sistema di contesti meta {#integration-with-the-meta-context-system}

Ogni `meta fn` dichiara le proprie capability richieste a tempo di compilazione con
`using [...]` scegliendo tra i quattordici contesti di `core.meta.contexts`:

| Attività | Contesti consigliati |
|----------|----------------------|
| Derive semplice | `[TypeInfo, AstAccess]` oppure `MetaCore` |
| Derive con diagnostica e nomi freschi | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Generazione consapevole del progetto | `[AstAccess, ProjectInfo, CompileDiag]` |
| Gestore di letterali | `[AstAccess, CompileDiag]` |
| Generazione di codice guidata da schemi | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Generatore multi-stage | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

L'utilizzo di un builtin meta senza dichiarare il contesto richiesto solleva
**`M201`** (`MissingContext`). Vedi **[stdlib → meta](/it/docs/stdlib/meta)** per le
API complete dei contesti.

## Vedi anche {#see-also}

- **[Modello di compilazione](./compilation-model)** — registrazione multi-pass e regole
  della sandbox.
- **[Quote e igiene](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder` e
  igiene.
- **[API del flusso di token](./token-api)** — `TokenStream`, `Token`, `MetaSpan` e
  `core.meta.reflection`.
- **[Derive](./derives)** — catalogo dei derive inclusi.
- **[Diagnostica](./error-codes)** — `M0xx`–`M6xx` e `E0410`/`E0441`–`E0446`.
