---
sidebar_position: 46
title: "core.types — primitive avanzate del sistema di tipi"
description: "Kind polimorfi, teoria dei tipi quantitativa (QTT) e teoria dei tipi a due livelli (2LTT) — il vocabolario di livello ricerca su cui poggiano lo strato di verifica e le librerie higher-kinded."
status: partial
status_detail: "core-tests/types/poly_kinds è completo sotto l'interprete; core-tests/types/qtt e core-tests/types/two_level offrono copertura parziale nell'interprete sulle superfici dati QTT e 2LTT; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/it/docs/stdlib/types"
---

# `core.types` — primitive avanzate del sistema di tipi {#core-types-advanced-type-system-primitives}

Questo modulo è la superficie rivolta all'utente dei meccanismi avanzati
del sistema di tipi del compilatore. Espone tre vocabolari ortogonali:

| Sottomodulo | Teoria | Riferimento principale |
|-----------|--------|------------------|
| `core.types.poly_kinds` | Kind polimorfi + unificazione dei kind | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Teoria dei tipi quantitativa (consapevole delle risorse) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Teoria dei tipi a due livelli (separazione di fase) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` riesporta inoltre al livello superiore i tipi e le funzioni
principali selezionati da tutti e tre i sottomoduli (quindi `mount core.types.{Kind,
Quantity, Layer};` funziona direttamente), insieme agli alias dei tipi
primitivi in forma abbreviata iniettati dal compilatore (`U8`, `I32`, `F64`, …).

La maggior parte del codice applicativo non tocca mai questi moduli —
costituiscono il vocabolario parlato dalle estensioni di verifica formale,
dalle librerie consapevoli delle risorse e dagli autori di macro per la
valutazione in più fasi. Tutti gli altri restano un livello più in alto
in `core.base.*`, dove `Maybe`, `Result`, `List`, `Iterator`, `Heap` e
`Shared` offrono già la superficie ergonomica.

## Scegliere un sottomodulo di teoria dei tipi {#choosing-a-type-theory-submodule}

| Esigenza | Usa | Superficie principale |
| --- | --- | --- |
| Inferenza di protocolli higher-kinded e unificazione dei kind (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Molteplicità delle risorse a tempo di compilazione, leak lineari e controlli di aliasing | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Separazione di fase tra tipi fibranti cubici/HoTT e stadi strict UIP / `@meta` | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Strutture dati applicative di uso quotidiano e gestione dell'ownership | [`core.base`](/it/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Certificati di prova verificati dal kernel e costruzioni di HoTT cubica | [`core.proof`](/it/docs/stdlib/proof), [`core.math`](/it/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Avvio rapido {#quick-start}

Verifica direttamente le regole di molteplicità delle risorse usando `core.types.qtt`:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Relazione con il compilatore {#relationship-to-the-compiler}

Ogni sottomodulo in `core.types.*` è lo **specchio a livello di sorgente**
del corrispondente modulo del compilatore in `verum_types`, mantenuto con
API parallele affinché gli strumenti nello spazio utente (librerie di macro,
DSL tipizzati, impalcature di prova) possano ragionare con le stesse
identiche algebre applicate dal compilatore:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (kind inference         │
│                          │      │   during type checking)  │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (staging separation)    │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — kind polimorfi {#core-types-polykinds-polymorphic-kinds}

Hindley-Milner a livello di kind: variabili di kind, tre costruttori di
kind (`Type`, `Constraint`, `→`) e unificazione dei kind del primo ordine
alla Robinson con occurs-check. Rispecchia `verum_types::poly_kinds`, che
inferisce i kind per tipi generici dichiarati dall'utente, protocolli e
parametri higher-kinded.

### Superficie {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // il kind dei vincoli di protocollo
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, quantificabile

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` implementa `Clone`, `PartialEq`, `Eq`, `Display` e `Debug`.
`KindError` implementa `PartialEq`, `Eq`, `Display` e `Debug`.

### Unificazione {#unification}

L'unificatore completo del primo ordine in stile Robinson è fornito in
questo modulo e restituisce `Result<KindSubst, KindError>` — `Result.Ok(subst)`
che trasporta la sostituzione più generale tale che `a ≡ b`, oppure un
`KindError` strutturato (`Mismatch` o `OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

L'occurs-check esclude cicli come `α ~ * → α` che altrimenti si
espanderebbero in un kind infinito. `kind_apply` attraversa un kind
sostituendo ogni `KVar` presente in `s` (idempotente una volta che la
sostituzione è in forma normale), e `kind_compose(s1, s2)` calcola
`s2 ∘ s1` (applica `s1`, poi `s2`).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Helper di comodità {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — ogni foglia è `KType` / `KConstraint`; nessun `KVar`
  da nessuna parte. Forma di produzione al termine dell'inferenza.
- `kind_arity` — conteggio dei livelli `KArrow` lungo la spina destra.
  `Type` ha arità 0; `Type → Type → Type` ha arità 2.
- `apply_args` — unifica in catena una lista di kind argomento lungo la
  spina delle frecce, restituendo `Result.Ok(KindApplication { result, bindings })`
  oppure `Result.Err(KindError.OverApplication { .. })` / un errore di unificazione.
- `free_vars` — raccoglie il `Set<Text>` deduplicato di ogni nome `KVar`
  libero in `k`.

### Utilizzatori tipici {#typical-consumers}

- **Protocolli higher-kinded**: `type Functor is protocol { type F<_>; … };`
  — il parametro di tipo `F<_>` è inferito al kind `* → *`.
- **Gerarchie di protocolli** su costruttori di tipo: es. `Monad<M<_>>`
  che estende `Applicative<M<_>>` richiede entrambi gli `M` al kind `* → *`.
- **Contenitori eterogenei**: `HList` / `HMap` codificano la propria lista
  di kind degli elementi a livello di kind e unificano i kind per elemento
  rispetto a `* → *` quando il contenitore esegue una mappa sui propri elementi.

## `core.types.qtt` — teoria dei tipi quantitativa {#core-types-qtt-quantitative-type-theory}

Ogni binding trasporta una *quantità* — un elemento del semianello delle
risorse `{0, 1, ω}` esteso con conteggi affini limitati `AtMost { n }`
(cancellato / lineare / illimitato / al più `n`). Il sistema di tipi
impone questi conteggi a tempo di compilazione, prevenendo *perdite di risorse*
(binding lineare usato zero volte) e *violazioni di aliasing* (binding
lineare usato due volte).

### Superficie {#surface-1}

```verum
public type Quantity is
    | Zero                            // cancellato (solo a tempo di compilazione)
    | One                             // esattamente una volta a runtime
    | Many                            // riutilizzo illimitato
    | AtMost { public n: Int{>= 0} }; // affine (al più n utilizzi)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Composizione sequenziale (somma degli utilizzi lungo la sequenza di `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Composizione moltiplicativa (scalatura sotto λ-binder).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Ordinamento di sottoquantità: Zero ≤ One ≤ AtMost(n) ≤ Many (per n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

L'algebra:

| Operazione | Identità | Assorbente | Nota |
|-----------|----------|-----------|------|
| `add_quantity` | `Zero` | `Many` | flusso `let` sequenziale (satura a `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | scalatura sotto λ (`Many × Zero == Zero`) |
| `is_sub` | riflessiva, antisimmetrica, transitiva | — | guida la coercizione di quantità |

`normalize_quantity` collassa `AtMost { n: 0 }` in `Zero` e
`AtMost { n: m }` per `m > QTT_SATURATION` in `Many`, mantenendo però
`AtMost { n: 1 }` distinto da `One` (poiché `AtMost { n: 1 }` ammette
zero utilizzi mentre `One` ne richiede esattamente uno).

`add_quantity` è la composizione sequenziale: quando un binding fluisce
attraverso due passi sequenziali, l'utilizzo osservato viene sommato.
`mul_quantity` scala sotto un binder: se un parametro viene usato `outer`
volte in un corpo e il valore legato trasporta la quantità `inner`, il suo
utilizzo effettivo per sito di chiamata è `outer × inner`. Entrambe le
operazioni saturano a `Many` in corrispondenza di `QTT_SATURATION` (`1 << 30`)
così che il raffinamento `Int{>= 0}` su `AtMost.n` non vada mai in overflow.

### Tracciamento dell'utilizzo {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding` e `QttViolation`
implementano `PartialEq`, `Eq`, `Clone`, `Display` e `Debug`
(`UsageCount` implementa anche `Copy`). `UsageMap` omette
intenzionalmente `Eq` e `Display` perché l'iterazione sulle voci della
mappa non ha un ordine canonico — ispezionare i conteggi tramite `usage_of`.

- `merge_sequential` somma i conteggi di utilizzo punto per punto lungo
  istruzioni sequenziali (`stmt1; stmt2`).
- `merge_branches_max` prende il massimo punto per punto tra rami
  alternativi del flusso di controllo (`if`/`else`, bracci di `match`).
- `check_binding` verifica un singolo binding rispetto a un conteggio
  osservato; `check_usage` verifica l'intero `List<TrackedBinding>` di
  uno scope rispetto a una `UsageMap`, restituendo ogni violazione
  nell'ordine di dichiarazione.

`check_binding` normalizza prima la quantità dichiarata, poi applica:

| dichiarata | osservato | verdetto |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — un binding cancellato ha raggiunto il runtime |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | qualsiasi | `None` |

`One` con `observed != 1` produce due violazioni distinte: zero utilizzi
restituisce `UnderUse`, mentre due o più restituisce `OverUse` (con il
conteggio osservato).

### Utilizzatori tipici {#typical-consumers-1}

- **Handle di file, socket, canali** — i binding lineari prevengono
  use-after-close, double-close e leak-without-close.
- **Canali one-shot** (`oneshot.Sender`) — l'operazione `send`
  consuma il mittente con quantità `One`.
- **Token di capability** — segreti, autorizzazioni con ambito di
  sessione, nonce crittografici; la quantità `Zero` rende i token di
  sola prova cancellabili dopo la verifica.

Vedere [`language/linearity`](/it/docs/language/linearity) per la sintassi
di superficie che si appoggia su QTT (i modificatori di tipo `affine` e `linear`).

## `core.types.two_level` — separazione di fase 2LTT {#core-types-twolevel-2ltt-phase-separation}

Voevodsky e il gruppo Annenkov–Capriotti–Kraus–Sattler stratificano
gli universi in due livelli:

- **Fibrant** — supporta la teoria dei tipi omotopica (HoTT) / cubica;
  UIP *non* vale; i cammini sono oggetti di prima classe.
- **Strict** — soddisfa il principio di unicità delle prove di identità
  (UIP); l'uguaglianza è decidibile; nessuna computazione sui cammini.

La superficie nella libreria standard rispecchia `verum_types::two_level`
affinché gli strumenti possano modellare i livelli di universo e applicare
la regola di coercizione unidirezionale.

### Superficie {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / cubica — UIP non vale
    | Strict;                         // UIP vale — uguaglianza decidibile

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // contagio della strictness
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // fold con identità Fibrant

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse` e `LayerVerdict` implementano
`PartialEq`, `Eq`, `Clone`, `Display` e `Debug`. `Layer` implementa
anche `Copy` e `Ord` (`Layer.Fibrant < Layer.Strict`, in corrispondenza
con `layer_flows_to`).

### I due invarianti {#the-two-invariants}

1. **Flusso tra livelli** — `Fibrant ≼ Strict`. Un universo fibrante si
   converte per coercizione *verso* un universo strict allo stesso
   livello, ma non viceversa. `universe_coerces_to` impone questo vincolo
   con un requisito di parità di livello (non vi è cambio di livello
   attraverso il confine tra strati).
2. **Contagio della strictness** — se un qualsiasi componente di una
   somma/prodotto/Σ possiede il livello `Strict`, l'intero costrutto
   possiede `Strict`. `layer_mix` è commutativa e calcola il join nel
   reticolo `Strict > Fibrant`; `layer_mix_all` esegue il fold su una
   lista di livelli con identità `Layer.Fibrant`.

### Controllo di correttezza {#soundness-gate}

`check_layer_flow(actual, expected)` restituisce `LayerVerdict.LayerOk`
solo quando l'universo effettivo può comparire legalmente dove è richiesto
`expected`. Le due modalità di errore emergono separatamente così che la
diagnostica distingua «livello di universo errato» (`LevelMismatch`) da
«tentativo di usare un tipo strict dove era richiesto un tipo fibrante»
(`StrictInFibrant`).

### Utilizzatori tipici {#typical-consumers-2}

- **Tipi di raffinamento** — i predicati di raffinamento vengono valutati
  nello strato `Strict` (l'aritmetica degli indici termina e rispetta
  UIP). I valori fibranti possono essere convertiti per coercizione in
  contesti `Strict` allo stesso livello tramite `universe_coerces_to`,
  mentre `check_layer_flow` impedisce alle uguaglianze solo-strict di
  filtrare nuovamente nelle computazioni sui cammini fibranti.
- **Libreria standard HoTT cubica** (`core.math.hott`, `core.math.cubical`) —
  i tipi di cammino, `transport`, `hcomp` e `Glue` vivono in `Fibrant`;
  la mescolanza di un tipo `Strict` in una definizione fibrante viene
  intercettata come `StrictInFibrant`.
- **Fasi di metaprogrammazione** — le riduzioni `@meta` in fasi operano
  in `Strict` (uguaglianza decidibile a tempo di compilazione), nettamente
  separate dal codice fibrante a runtime o polimorfo sui cammini.

## Come interagiscono questi tre meccanismi {#how-these-three-interact}

I tre vocabolari sono volutamente ortogonali:

| | Kind | Quantità | Livello |
|-|------|----------|-------|
| Che cosa parametrizza | Costruttori di tipo | Binding | Universi |
| Esempi | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Verificato in | Inferenza dei tipi | Analisi d'utilizzo | Controllo del flusso tra strati |

Un binding può portare simultaneamente tutte e tre le annotazioni. Ad
esempio, un handle di file lineare usato in una funzione con tipi di
raffinamento all'interno di un universo fibrante possiede:

- Kind `*` (il tipo è un normale tipo a livello di valore).
- Quantità `One` (l'handle è usato esattamente una volta — scrittura poi chiusura).
- Livello `Fibrant` (l'universo della funzione che lo racchiude partecipa
  alla struttura omotopica del modulo).

I tre controlli sono indipendenti e commutano — il compilatore esegue
prima l'inferenza dei kind (determina se i tipi sono ben formati), poi
l'analisi d'utilizzo QTT, poi il flusso tra strati. Un errore in una
qualsiasi fase viene segnalato come una diagnostica separata.

## Quando ricorrere a questo modulo {#when-to-reach-here}

Quasi mai dal codice applicativo. Vi ricorrono le librerie che necessitano di:

- **Dispatch di protocolli higher-kinded su kind diversi da `Type`** —
  ad es. un `Traversable` generico astratto sul kind del contenitore.
- **Tracciamento lineare delle risorse oltre i tipi `affine`** — ad es.
  un protocollo tipizzato a sessione in cui deve essere inviato esattamente
  un messaggio per stato.
- **Computazione in fasi** in cui i valori a tempo di compilazione hanno
  strati di universo distinti dai tipi fibranti — ad es. un'espressione
  regolare compilata la cui rappresentazione a tempo di compilazione vive
  in `Strict` e la cui interfaccia a runtime è separata dal flusso tra strati.

Tutti gli altri restano un livello più in alto in `core.base.*`.

## Vedi anche {#see-also}

- [`language/dependent-types`](/it/docs/language/dependent-types) — come
  Σ, Π e i tipi di cammino si compongono con queste primitive.
- [`language/linearity`](/it/docs/language/linearity) — la sintassi di
  superficie che utilizza `core.types.qtt`.
- [`verification/cubical-hott`](/it/docs/verification/cubical-hott) — il
  DSL di prova dello strato fibrante.
- [`language/meta/overview`](/it/docs/language/meta/overview) —
  metaprogrammazione in fasi / a due livelli.