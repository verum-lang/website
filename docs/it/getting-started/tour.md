---
sidebar_position: 5
title: Tour del linguaggio
description: "Un tour di dieci minuti di Verum: tipi, protocolli, raffinamenti, riferimenti, contesti, concorrenza, verifica e metaprogrammazione."
locale: "it"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/it/docs/getting-started/tour"
---

# Tour del linguaggio {#language-tour}

Dieci minuti. Undici funzionalità fondamentali. Niente fronzoli. Una rapida
panoramica sintattica — ogni frammento è vero codice Verum, non pseudocodice,
sebbene diverse sezioni successive siano abbreviate per mantenere il focus su
una singola funzionalità.

## Provalo in 30 secondi {#try-it-in-30-seconds}

Copia questo programma autonomo in `tour.vr` ed esegui `verum run --interp tour.vr`:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Considera le undici sezioni seguenti come una mappa; segui il capitolo collegato
alla fine della pagina per la versione completa e funzionante di ciascuna funzionalità.

## 1. Tipi e funzioni {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` dichiara un record.
- I corpi delle funzioni sono espressioni; l'ultima espressione viene restituita.
- Nessun punto e virgola finale sull'espressione di ritorno.

## 2. Tipi somma {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` dichiara un tipo somma.
- `Heap<T>` è un'allocazione owned sullo heap. `Tree<T>` è autoreferenziale
  e quindi indiretto.
- `match` su un tipo somma con binding wildcard dei campi `..`.

## 3. Tipi generici e protocolli {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` definisce un'interfaccia (un protocollo).
- `implement<T: Bound> P for X { ... }` fornisce l'implementazione.
- `&Self` è il tipo del ricevitore; nessun rumore sintattico con `self:`.

## 4. Tipi di raffinamento {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // il motore SMT dimostra il raffinamento sul risultato
}
```

I predicati di raffinamento fanno parte del tipo. Vengono controllati ai
confini in cui i valori passano da non vincolati a raffinati, ed eliminati a
runtime quando la prova ha successo. Il router delle capacità SMT
(`verum_smt::SmtBackendSwitcher`) sceglie il backend — un singolo adattatore o un
portfolio — in base alla combinazione di teorie del predicato.

## 5. Riferimenti a tre livelli {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* controllo CBGR con obiettivo < 15 ns */ }
fn proven (x: &checked T) { /* 0 ns — verificato dal compilatore */ }
fn escape (x: &unsafe T)  { /* 0 ns — prova manuale di sicurezza richiesta */ }
```

Inizia con `&T`. Profila. Quando l'analisi di escape dimostra che un
riferimento non può diventare pendente (dangling), promuovilo a `&checked T`.
Usa `&unsafe T` solo quando hai un obbligo che il compilatore non può
verificare e sei disposto a soddisfarlo tramite ispezione. Il controllo CBGR
(riferimenti generazionali basati su capability) risiede in `verum_cbgr` con un
budget di progetto `< 15 ns`.

## 6. Contesti espliciti {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Niente variabili globali. Niente `@Autowired`. I contesti sono dichiarati nella
firma, propagati lungo il grafo delle chiamate ed eliminati quando vengono
risolti staticamente.

## 7. Async + concorrenza strutturata {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` e `.await`.
- `nursery { ... }` è un ambito di concorrenza strutturata: tutti i task
  avviati vengono attesi (join) o annullati prima che `nursery` restituisca il
  controllo.
- I contesti si propagano automaticamente attraverso `spawn`.

## 8. Verifica {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` è una postcondizione.
- `invariant` e `decreases` permettono al ciclo di essere verificato
  automaticamente.
- `@verify(formal)` richiede una verifica a livello SMT. Verum offre
  **13 strategie di verifica** lungo una scala monotona — `runtime`,
  `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
  `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent` e `synthesize` — oltre alla valvola di sicurezza tracciata in
  audit `assume` (ispeziona gli inventari di prove e assiomi con
  `verum audit --proof-honesty` e i postulati esterni con
  `verum audit --framework-axioms`). Consulta
  [Verifica graduale](/it/docs/verification/gradual-verification).

## 9. Tipi dipendenti e teoremi {#9-dependent-types-and-theorems}

I tipi dipendenti permettono ai tipi di dipendere dai valori, e le
dichiarazioni `theorem` consentono di enunciare e verificare proprietà
algebriche accanto al codice ordinario:

```verum
/// Coppia dipendente (tipo Σ): vettore indicizzato per lunghezza.
type SizedVec is n: Int, data: [Int; n];

/// Funzione dipendente (tipo Π): il tipo di ritorno dipende dal valore dell'argomento.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Tipi Σ (`n: Int, data: [Int; n]`) e tipi Π (`[Int; n]`) coesistono con i
  tipi di raffinamento e i tipi generici ordinari.
- `requires` / `ensures` associano contratti verificati direttamente a
  funzioni e teoremi.
- `proof by ...` invoca tattiche integrate — tra cui `trivial`,
  `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`,
  `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`,
  `cases`, `blast`, `auto`, `smt`, oltre a tattiche di dominio di livello
  superiore (`cubical`, `category_simp`, `category_law`, `descent_check`).
  Consulta il [Catalogo delle tattiche](/it/docs/reference/tactics).

## 10. Metaprogrammazione {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` genera implementazioni deterministiche di protocolli per
  `Clone`, `PartialEq`, `Eq`, `Hash` e (per record non vuoti) `Ord` e
  `Default`. Consulta [Implementazioni derivate](/it/docs/language/meta/derives).
- `meta fn` viene eseguita a tempo di compilazione con la stessa sintassi e
  lo stesso sistema di tipi di Verum; `quote { ... }` costruisce frammenti AST
  in modo igienico.
- Le meta-funzioni integrate a tempo di compilazione (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) usano tutte il prefisso `@`
  — mai il suffisso `!` in stile Rust.

## 11. Il kernel fidato {#11-the-trusted-kernel}

Tutto il lavoro dimostrativo — tattiche, dimostrazioni SMT, riduzioni cubiche e
assiomi `@framework(id, "citation")` citati esplicitamente — produce termini di
prova verificati da `verum_kernel`, il kernel in stile LCF che costituisce
l'**unico** verificatore fidato nello stack di Verum. È soggetto a un budget di
audit per singolo revisore / singola sessione e include un'ampia suite di
test di libreria che fissa ogni regola di tipizzazione.

```bash
$ verum audit --framework-axioms    # elenca eventuali assiomi esterni postulati
$ cargo test -p verum_kernel        # riesegue la suite di test del kernel fidato
```

Un bug al di fuori del kernel si manifesta come «programma valido rifiutato» o
«replay del certificato fallito», mai come «teorema falso accettato». Consulta
**[Architettura → kernel fidato](/it/docs/architecture/trusted-kernel)**.

## Approfondimenti: prove formali e HoTT cubica {#going-deeper-formal-proofs-cubical-hott}

Una volta acquisita dimestichezza con il Verum di tutti i giorni (record,
protocolli, raffinamenti, contesti e contratti `requires` / `ensures`), puoi
attivare livelli più avanzati di verifica formale ogni volta che il dominio lo
richiede:

- **[Prove formali](/it/docs/verification/proofs)** — induzione strutturata,
  catene di calcolo (`calc`), passaggi `have` / `show` e tattiche
  personalizzate.
- **[HoTT e logica cubica](/it/docs/verification/cubical-hott)** — tipi di
  cammino (`HottPath<T>(a, b)`), `transport`, `hcomp` e univalenza
  computazionale per ragionamenti equazionali superiori.
- **[Assiomi di framework](/it/docs/verification/framework-axioms)** —
  postulati matematici esterni dotati di citazione sottoposti ad audit con
  `verum audit --framework-axioms`.

## Prossimi passi {#where-to-next}

Ogni funzionalità vista sopra ha un capitolo dedicato:

- **Modello mentale e Stele di Rosetta**: [/docs/getting-started/mental-model](/it/docs/getting-started/mental-model)
- **Tipi**: [/docs/language/types](/it/docs/language/types)
- **Tipi di raffinamento**: [/docs/language/refinement-types](/it/docs/language/refinement-types)
- **Tipi dipendenti**: [/docs/language/dependent-types](/it/docs/language/dependent-types)
- **Riferimenti e memoria**: [/docs/language/memory-model](/it/docs/language/memory-model)
- **Sistema di contesti**: [/docs/language/context-system](/it/docs/language/context-system)
- **Async**: [/docs/language/async-concurrency](/it/docs/language/async-concurrency)
- **Verifica graduale** (13 strategie + `assume`, dispatch a 2 livelli): [/docs/verification/gradual-verification](/it/docs/verification/gradual-verification)
- **Prove formali**: [/docs/verification/proofs](/it/docs/verification/proofs)
- **HoTT e logica cubica**: [/docs/verification/cubical-hott](/it/docs/verification/cubical-hott)
- **Assiomi di framework** (confine fidato): [/docs/verification/framework-axioms](/it/docs/verification/framework-axioms)
- **Kernel fidato** (TCB in stile LCF): [/docs/architecture/trusted-kernel](/it/docs/architecture/trusted-kernel)
- **Metaprogrammazione**: [/docs/language/meta/overview](/it/docs/language/meta/overview)
