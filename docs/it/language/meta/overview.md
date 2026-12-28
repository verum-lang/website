---
sidebar_position: 1
title: Metaprogrammazione
description: "Il sistema di metaprogrammazione di Verum — un unico linguaggio usato a tempo di compilazione e a tempo di esecuzione, che unifica attributi, derivazioni, macro, quote, gestori di letterali e riflessione a tempo di compilazione."
locale: "it"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/it/docs/language/meta/overview"
---

# Metaprogrammazione {#metaprogramming}

La metaprogrammazione in Verum non è un dialetto separato. **Il linguaggio
usato a tempo di compilazione è lo stesso linguaggio usato a tempo di
esecuzione**, con lo stesso sistema di tipi, la stessa risoluzione dei moduli,
gli stessi contesti e gli stessi strumenti — eseguito in una fase precedente.
Non esiste alcuna separazione tra `macro_rules!` e macro procedurali né alcun
suffisso `!` in tutta la sintassi.

Questa pagina è la mappa del sottosistema. Ogni forma sintattica a tempo di
compilazione in Verum — `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`,
`sql#"..."`, `f"..."`, `meta fn` e `quote { ... }` — si risolve attraverso i
meccanismi qui descritti.

La valutazione a tempo di compilazione supporta un sottoinsieme delle forme di
espressione; l'accettazione della sintassi non implica il supporto da parte del
valutatore. Le parentesi preservano la computazione. Una valutazione non
supportata produce una diagnostica anziché un quotation implicito: usa
`quote { ... }` quando il risultato deve essere sintassi anziché un valore
valutato. Le dichiarazioni `meta` con parametri generici non istanziati non
vengono eseguite per il solo fatto di non avere parametri di valore.

## Avvio rapido {#quick-start}

Valuta una funzione `@const` a tempo di compilazione per popolare un elemento
`const` e ispeziona i metadati sorgente a tempo di compilazione con `@file()`:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## Cosa offre Verum a tempo di compilazione {#what-compile-time-verum-gives-you}

Quattro capacità, in ordine crescente di espressività:

1. **Valutazione a tempo di compilazione** — `@const`, constant folding e
   computazione pura a tempo di compilazione. Valori calcolati durante la
   compilazione e integrati nell'output.
2. **Generazione di codice** — derivazioni (`@derive`), macro di derivazione
   personalizzate (`@derive_macro`), trasformazioni tramite attributi,
   `meta fn` di tipo funzione e regole `meta` dichiarative.
3. **Riflessione a tempo di compilazione** — ispezione di tipi, campi, varianti,
   protocolli, attributi, metadati del progetto e dipendenze tra moduli tramite
   meta-contesti tipizzati.
4. **Estensione dei letterali** — letterali etichettati (`sql#"..."`, `rx#"..."`,
   `json#"..."`, `sh#"..."`) e gestori di interpolazione sicura
   (`@interpolation_handler`).

Tutte e quattro le capacità vengono eseguite in un ambiente a tempo di
compilazione deterministico e isolato in sandbox, con requisiti di capacità
espliciti dichiarati tramite la stessa clausola `using [...]` usata per i
contesti a tempo di esecuzione.

## Modello mentale in un'immagine {#mental-model-in-one-picture}

```text
sorgente (.vr)
    │
    │  passo 1: analisi di ogni file, registrazione di elementi e meta-gestori
    ▼
meta-registro  ────────┐
    │                  │
    │  passo 2:        │  i gestori operano con:
    │  espansione      │  • metadati completi dei tipi
    │  macro           │  • flusso di token / input AST
    │  ◄──────────────┘  • contesto di igiene
    ▼
AST espanso
    │
    │  passo 3: controllo dei tipi, CBGR, contesti, verifica
    ▼
bytecode VBC → interprete / AOT
```

L'architettura multi-passo risolve il problema dell'uovo e della gallina: le
macro hanno bisogno delle dichiarazioni da ispezionare, mentre il controllo dei
tipi ha bisogno che le macro siano prima espanse. Registrando le dichiarazioni
in tutti i moduli prima dell'espansione, entrambi i passi vedono un programma
coerente. Vedi [Modello di compilazione](./compilation-model).

## Le forme sintattiche, in sintesi {#the-surface-forms-at-a-glance}

### Attributi — annotazioni a tempo di compilazione {#attributes-compile-time-annotations}

Ogni costrutto con prefisso `@` in posizione di dichiarazione è un attributo
validato rispetto al registro degli attributi del compilatore:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — sintetizza `implement P for T`. Vedi [Derivazioni](./derives)
  per le derivazioni espanse sul percorso sorgente ordinario.
- `@verify(strategy)` — seleziona la strategia di verifica per l'elemento.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` —
  controlla il layout in memoria del tipo.
- `@cfg(predicate)` — compilazione condizionale su elementi, metodi, campi,
  varianti e blocchi.
- `@differentiable(wrt = "...")` — differenziazione automatica.
- `@specialize` — specializzazione dell'implementazione di un protocollo.

Vedi [Attributi](/it/docs/language/attributes) e
[Registro degli attributi](/it/docs/reference/attribute-registry) per
l'elenco completo.

### `meta fn` — la funzione a tempo di compilazione {#meta-fn-the-compile-time-function}

Una `meta fn` è una funzione pura a tempo di compilazione. Usa la normale
sintassi Verum per parametri, vincoli generici, raffinamenti e meta-contesti
`using [...]`, e restituisce tipicamente un `TokenStream`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

Una `meta fn` viene eseguita allo stadio 1 (tempo di compilazione) all'interno
della [meta-sandbox](./compilation-model#the-meta-sandbox).

### `quote { ... }` — costruzione strutturata di codice {#quote-structured-code-construction}

`quote { ... }` costruisce un `TokenStream` direttamente dalla sintassi Verum,
con operatori di splice che inseriscono valori a tempo di compilazione:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` esegue lo splice di un valore nella sintassi quotata. Per la
  costruzione programmatica a partire da nomi, letterali e flussi, vedi
  [Costruzione di flussi di token](./quote-and-hygiene#building-token-streams).
- `$var` è l'abbreviazione di `${var}` su un identificatore.
- `$[for x in xs { ... }]` ripete un modello di token su una sequenza.
- `$(stage N){ expr }` valuta `expr` allo stadio `N` ed esegue lo splice del
  risultato.
- `$$var` attraversa un confine di stadio all'interno di quote annidati (vedi
  [Staging](./staging)).
- `lift(value)` eleva un valore a tempo di compilazione in token allo stadio
  corrente.

Riferimento completo: [Quote e igiene](./quote-and-hygiene).

### Flussi di token e riflessione {#token-streams-and-reflection}

Quando una meta-funzione deve ispezionare direttamente token o metadati dei
tipi, utilizza `TokenStream` / `TokenTree` / `Token` da `core.meta.token`,
handle AST opachi (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`,
`Statement`, `MetaBlock`) tramite `AstAccess` e record di riflessione
(`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) da
`core.meta.reflection`. Vedi [API dei flussi di token](./token-api).

### Gestori di letterali {#literal-handlers}

I letterali etichettati (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`,
`sh#"..."`) assegnano tipi di dominio nominali in `verum_types` e si abbinano
a parser a tempo di compilazione in `LiteralRegistry` (invocato durante
`MacroExpansionPhase` in `verum_compiler::api::compile_with_config`). Nella
`CompilationPipeline` predefinita della CLI (`verum check`, `verum run`,
`verum build`), la validazione del contenuto tramite `LiteralRegistry` non viene
eseguita — `json#` e `sh#` ricevono controlli strutturali di base al momento del
parsing e `sh#` si abbassa direttamente a `ShellCommand.new(...)`. I gestori
definiti dall'utente si dichiarano con `@tagged_literal("tag")` e
`@interpolation_handler("name")`. Vedi
[Letterali etichettati](/it/docs/language/tagged-literals) e
[Gestori di letterali](./literal-handlers).

### I quattro tipi di macro {#the-four-macro-kinds}

Verum organizza la generazione di sintassi a tempo di compilazione in quattro
forme superficiali (vedi [Tipi di macro](./macro-kinds)):

- **Derive** — `@derive(P)` su una dichiarazione di tipo; emette blocchi
  `implement`.
- **Attributo** — `@name(args)` su un elemento; ispeziona o trasforma
  dichiarazioni.
- **Simil-funzione** — `@name(args)` / `@name[...]` / `@name{...}` in posizione
  di espressione o istruzione, usando il prefisso `@` (mai `!`).
- **Dichiarativa** — riscrittura basata su regole
  `meta name(x: expr) { pattern => expr }` (`grammar/verum.ebnf` `meta_def`).

## I quattordici contesti a tempo di compilazione {#the-fourteen-compile-time-contexts}

Ogni meta-funzione dichiara le proprie capacità a tempo di compilazione con
`using [...]`. In `core.meta.contexts` sono definiti quattordici meta-contesti:

| Contesto | Ruolo principale |
|----------|------------------|
| `TypeInfo` | Riflessione sui tipi — nomi, campi, varianti, generici, protocolli, layout |
| `AstAccess` | Parsing di flussi di token in handle AST, visita dell'AST, formattazione, span |
| `CompileDiag` | Errori, avvisi, note, suggerimenti e builder diagnostici strutturati |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Letture di file nell'ambito del progetto (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Configurazione di build, versione del compilatore, limiti attivi delle risorse della sandbox |
| `MacroState` | Caching tra invocazioni (`cache_get`, `cache_set`, `memo`) e tracciamento delle dipendenze |
| `SourceMap` | Tracciamento della provenienza e mappatura degli span per il codice generato |
| `StageInfo` | Stadio corrente, stadio di destinazione del quote, catena di generazione, limiti per stadio |
| `ProjectInfo` | Metadati del manifest del cog, dipendenze, feature abilitate, tripla target |
| `CodeSearch` | Interrogazioni sul codebase per funzioni, tipi, utilizzi e moduli |
| `Schema` | Validazione strutturale dei `TokenStream` generati |
| `DepGraph` | Grafo delle dipendenze dei moduli, rilevamento di cicli, ordine topologico |
| `MetaBench` | Tempi a tempo di compilazione, uso della memoria e contatori |

I gruppi di contesti standard (anch'essi in `core.meta.contexts`) raccolgono i
sottoinsiemi più comuni:
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
e `MetaFull`. I dettagli completi dell'API si trovano in
**[stdlib → meta](/it/docs/stdlib/meta)**.

## Igiene, in una frase {#hygiene-in-one-sentence}

Gli identificatori introdotti dentro un `quote { ... }` non possono catturare
accidentalmente i binding del chiamante, e gli identificatori inseriti via splice
in un quote mantengono i propri marcatori di scope originali. Vedi
[Quote e igiene](./quote-and-hygiene).

## Staging, in un paragrafo {#staging-in-one-paragraph}

Una normale `meta fn` viene eseguita allo stadio 1; `quote { ... }` o
`quote(0) { ... }` al suo interno genera codice runtime di stadio 0. Quando
serve una funzione a tempo di compilazione che generi un'altra funzione a tempo
di compilazione, si scrive `meta(2) fn` con `quote(1) { ... }` (lo stadio di
destinazione è sempre strettamente inferiore allo stadio corrente). I valori
cross-stadio utilizzano `lift(value)` o `$(stage N){ expr }`. Vedi
[Staging](./staging).

## La meta-sandbox, in un paragrafo {#the-meta-sandbox-in-one-paragraph}

Ogni `meta fn` viene eseguita in una sandbox deterministica che vieta I/O di
rete, orologi, casualità, avvio di processi, codice `unsafe` e variabili
globali mutabili. L'unico accesso al filesystem consentito è il caricamento in
sola lettura limitato al progetto tramite `BuildAssets`. Ciò mantiene la
compilazione una funzione pura dei propri input, abilitando build riproducibili
e caching incrementale. Vedi
[Modello di compilazione → sandbox](./compilation-model#the-meta-sandbox).

## Quando usare cosa {#when-to-reach-for-what}

| Problema | Strumento |
|----------|-----------|
| Aggiungere `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord` o `Default` | `@derive(...)` |
| Definire un gestore di derivazione personalizzato | `@derive_macro("Name")` su una `meta fn` |
| Valutazione inline a tempo di compilazione in una costante | `@const(expr)` o una `meta fn` |
| Scrivere un letterale tipizzato SQL, regex, JSON, URI o shell | Letterale etichettato predefinito (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Aggiungere un letterale etichettato specifico del dominio | `@tagged_literal("tag")` su una `meta fn` |
| Eseguire automaticamente l'escape dei valori interpolati | `@interpolation_handler("name")` su una `meta fn` |
| Trasformare sintassi tramite pattern matching in sintassi più semplice | `meta name(params) { pattern => expr }` dichiarativa |
| Generare codice da un file di schema del progetto | `meta fn` con `using [BuildAssets, Schema, CompileDiag]` |
| Produrre una `meta fn` di stadio 1 da un generatore di stadio 2 | `meta(2) fn` che restituisce `quote(1) { ... }` |

## Un piccolo esempio completo {#a-complete-small-example}

Un gestore di derivazione personalizzato che sintetizza `to_url_query()` e
`from_url_query()` per un tipo record usando `TypeInfo`, `Hygiene` e
`CompileDiag`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError` e `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`) risiedono in `core.net.url` (`parse_query_map` è un helper locale
dell'applicazione che suddivide le coppie `k=v&...` in una `Map<Text, Text>`).
Nota che `$[for item in list { ... }]` accetta un identificatore di lista nudo
(non `list.iter()`) ed espande token-tree quotati grezzi — calcola gli
identificatori di stadio 1 (`Token.ident`, `lift`) prima di `quote` ed esegui
lo splicing dei flussi di token risultanti nella ripetizione.

:::note{title="Stato attuale dell'espansione per le derivazioni definite dall'utente"}

`@derive_macro("Name")` registra i gestori nel `MetaRegistry` del compilatore
durante il Passo 1. Sul percorso ordinario di compilazione dei sorgenti, le
derivazioni integrate (`Clone`, `PartialEq`, `Eq`, `Hash`, più `Ord` e `Default`
nelle build di progetto) vengono espanse direttamente, mentre i nomi di
derivazione non applicati producono `W0507`. Vedi
[Implementazioni derivate di protocolli](./derives).

:::

## Osservabilità {#observability}

- Le diagnostiche di `CompileDiag` fluiscono attraverso la pipeline standard
  del compilatore (`verum build`, `verum check`, LSP e CI).
- Le metriche di tempo e memoria a tempo di compilazione sono disponibili
  programmaticamente tramite il contesto `MetaBench`.
- I flag CLI dedicati per il dump dell'espansione delle macro (`expand-macros`,
  `--show-expansions`) non sono attualmente implementati su `verum build` o
  `verum check`.

## Approfondimenti {#further-reading}

Il resto della guida alla metaprogrammazione:

- **[Modello di compilazione](./compilation-model)** — pipeline multi-passo,
  sandbox, garanzie di determinismo e limiti delle risorse.
- **[Tipi di macro](./macro-kinds)** — forme derive, attributo, simil-funzione
  e dichiarativa.
- **[Quote e igiene](./quote-and-hygiene)** — `quote { ... }`, operatori di
  splice, `QuoteBuilder` e igiene basata su insiemi di scope.
- **[Staging](./staging)** — `meta(N)` e `quote(M)` multi-stadio, `lift`,
  `$(stage N){ ... }` ed escape `$$`.
- **[API dei flussi di token](./token-api)** — `TokenStream`, `Token`,
  `Literal`, `MetaSpan`, `CompileDiag` e `core.meta.reflection`.
- **[Derivazioni](./derives)** — derivazioni incluse ed esatta semantica del
  codice generato.
- **[Gestori di letterali](./literal-handlers)** — letterali etichettati
  integrati, `@tagged_literal` e `@interpolation_handler`.
- **[Diagnostica](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`,
  `W0400`–`W0403`, `W0507`, `W1000`–`W1002` e avvisi di `MetaLinter`.

E nelle sezioni correlate:

- **[Attributi](/it/docs/language/attributes)** — guida d'uso per gli
  attributi di dichiarazione.
- **[Riferimento → meta-funzioni](/it/docs/reference/meta-functions)** — il
  registro completo delle funzioni `@name(...)` in posizione di espressione.
- **[Riferimento → registro degli attributi](/it/docs/reference/attribute-registry)** —
  ogni attributo di dichiarazione registrato con target e semantica.
- **[stdlib → meta](/it/docs/stdlib/meta)** — superficie API di ogni
  meta-contesto.
- **[Cookbook → scrivere una derivazione](/it/docs/cookbook/write-a-derive)** —
  guida pratica orientata al compito.
- **[DSL per le dimostrazioni](/it/docs/language/proof-dsl)** — integrazione di
  tattiche e dimostrazioni.
