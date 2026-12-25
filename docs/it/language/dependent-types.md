---
sidebar_position: 5
title: Tipi dipendenti
description: "Documentazione di Verum: Tipi dipendenti."
locale: "it"
canonicalId: "language/dependent-types"
canonicalSha256: "d140ff99a80e2c05"
slug: "/it/docs/language/dependent-types"
---

# Tipi dipendenti {#dependent-types}

Verum supporta i tipi dipendenti completi — tipi che dipendono da valori.
Le applicazioni pratiche includono array indicizzati dalla lunghezza, API
che trasportano dimostrazioni e tipi induttivi superiori cubici.

:::caution{title="La sezione sui tipi cammino rappresenta la superficie prevista, non una funzionante"}

I tipi Σ, i tipi Π e gli esempi indicizzati dalla lunghezza
in questa pagina funzionano. Il blocco **cammino / HoTT** più in basso presenta due
problemi che il lettore incontra immediatamente.

**Importare la libreria distribuita si ferma al type checker.**
`core/math/hott.vr` chiama il tipo `HottPath`, non `Path`:

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**Scrivere le dichiarazioni manualmente compila ed esegue — ma non controlla
nulla.** Le chiamate `@builtin_*` raggiungono effettivamente il bytecode
`CubicalExtended` reale, quindi un programma costruito in questo modo produce un valore. Il tipo che
produce, però, si unifica con qualsiasi cosa:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

Questo file supera il controllo, esegue e stampa `x=nil` — un tipo cammino accettato
dove era richiesto un `Int`, e che non restituisce nulla. Non è che il
checker non sappia riconoscere questa forma; un tipo ordinario nella stessa posizione viene
rifiutato:

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — questo blocco è un controesempio; il rifiuto È il punto.
```

Il rifiuto manca specificamente per un tipo dichiarato tramite
`@builtin_path`, e il motivo risiede nel type checker piuttosto che nella
codegen. `@builtin_*` è uno spazio dei nomi aperto il cui significato vive nel
sito di dichiarazione della stdlib, quindi l'inferenza assegna a qualsiasi nome sotto di esso una *variabile
di tipo fresca* — che si unifica con `Int`, con `Wrapped`, con qualsiasi cosa
la firma circostante dichiari.

Il `warning<E0410>: unknown meta-function` che in passato accompagnava queste
chiamate non c'è più, e non è mai stato la diagnostica corretta:
al parser mancava la regola di prefisso presente sia nel type checker che nel
validatore degli attributi, per cui segnalava nomi che il compilatore accetta
deliberatamente. Ciò che lo ha sostituito si manifesta solo quando nulla implementa un nome, e
parla dalla codegen, dove tale informazione è nota.

Quindi i VALORI ora sono reali — `@builtin_refl(x)` raggiunge il suo
ramo `CubicalExtended` anziché compilare a `nil`. Il TIPO è ancora
la variabile fresca sopra menzionata, ed è per questo che l'esempio seguente supera il type checking
dove non dovrebbe. Leggi la garanzia, non l'accettazione, come intento
progettuale.
:::

## Tipi Sigma (coppie dipendenti) {#sigma-types-dependent-pairs}

```verum
// Un vettore la cui lunghezza fa parte del suo tipo.
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

La sintassi `name: Type` nella posizione `type ... is` introduce un
binding dipendente. La seconda componente e le successive possono fare riferimento ai nomi
precedenti.

## Tipi Pi (funzioni dipendenti) {#pi-types-dependent-functions}

```verum
// Una funzione il cui tipo di ritorno dipende dal suo argomento.
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// Utilizzatore
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

I tipi Π nascono naturalmente dai tipi di raffinamento: il tipo di ritorno `[T; n]`
dipende dal _valore_ `n`, non da un numerale a livello di tipo.

### Le due forme di superficie di Π {#the-two-surface-forms-of-π}

Verum consente di scrivere una funzione dipendente in due modi equivalenti.
Entrambi elaborano nello stesso tipo di funzione dipendente (`Π`) del core nel
kernel. Entrambi sono stati compilati prima di essere scritti qui.

**1. Firma `fn` dipendente da valore** — la forma di uso quotidiano:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. Clausola `where` / `ensures`** — preferita quando la relazione è
complessa o quando si desidera un nome separato per la dimostrazione:

```verum
fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

:::caution{title="Non esiste una sintassi di superficie esplicita per `Pi`"}
`Π` è il nome interno del kernel per il tipo funzione dipendente, non
qualcosa che si scrive direttamente. `type ReplicateOf<T> is Pi (n: Int) . [T; n];`
è un errore di parsing — il parser si ferma al `.`. Scrivi la funzione
dipendente stessa, in una delle due forme sopra, e lascia che venga elaborata.

Lo stesso vale per la grafia del binder implicito descritta sotto:
neanche `Pi { k: K } (m: Map<K, V>) . Maybe<V>` supera il parsing.
I parametri impliciti si scrivono nella lista dei generici della funzione stessa. Nelle firme di teoremi
elaborate sotto `verum-source-pi-id/1`, le ipotesi di legge dipendenti di ordine superiore
possono anche essere scritte come tipi funzione rank-2 solo-meta
`fn<i: meta X>() -> E(...)` e istanziate tramite applicazione esplicita di termine
`law(j)`, corrispondenti a `forall i: X. ...` nel replay nativo.
:::

### Parametri impliciti {#implicit-parameters}

Un binder Π scritto tra parentesi graffe è **implicito** — completato
dall'inferenza al sito di chiamata, nel modo in cui lo gestiscono Agda e Lean:

In Verum quel binder è la lista stessa dei parametri generici della funzione —
non esiste una grafia `Pi` separata in cui scriverlo:

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

Il chiamante scrive `lookup(my_map)` e il compilatore sintetizza `K`
e `V` dall'argomento. Usa parametri impliciti per
indici rilevanti per le dimostrazioni che non devono appesantire il sito di chiamata.

### Universo di un Π {#universe-of-a-π}

Un tipo Π vive in `max(u_domain, u_codomain)` per impostazione predefinita, dove gli
universi sono quelli del binder e del corpo. Se il corpo ricade in
`Prop`, il Π ricade in `Prop` — questa è la regola `imax` che rende le
proposizioni impredicative. Vedi [Universi](./universes.md) per la
trattazione completa.

### Relazione con i tipi di raffinamento {#relationship-to-refinement-types}

Un raffinamento `T { P(self) }` è esattamente una Σ (coppia dipendente)
`Σ (x: T) . P(x)` con `P(x) : Prop`. Il duale, un raffinamento sull'*output*
di una funzione, è esattamente un Π: `Π (x: A) . { y: B | Q(x, y) }`.
Entrambi sono scritti qui in notazione matematica, non in sintassi Verum.
I raffinamenti e i tipi dipendenti sono **due sintassi per un unico meccanismo**.

## Computazione a livello di tipo {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<const R: Int, const C: Int, T> is
    { data: [[T; C]; R] };

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // la forma viene controllata a livello di tipo
    ...
}
```

Chiamare `mul` con forme incompatibili è un errore di compilazione, non un
panic a tempo di esecuzione.

## Tipi cammino (cubici) {#path-types-cubical}

Un `Path<A>(a, b)` è una dimostrazione che `a` e `b` sono uguali come elementi di
`A`. I tipi cammino hanno significato computazionale in Verum — le dimostrazioni di uguaglianza
sono _dati_ lungo i quali è possibile effettuare il trasporto.

```verum
// Riflessività: ogni valore è cammino-uguale a sé stesso.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// Simmetria: inverte un cammino.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// Trasporto lungo un cammino: sposta un valore da un tipo uguale a un altro.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Come `@builtin_refl` sopra, anche `@builtin_sym` e `@builtin_transport` raggiungono i rispettivi
rami nel bytecode `CubicalExtended` senza `warning<E0410>`, mentre l'inferenza dei tipi
assegna attualmente alle chiamate `@builtin_*` una variabile di tipo fresca — considera quindi questo blocco
come la superficie prevista anziché come un'uguaglianza di cammini garantita dal sistema di tipi.

La stdlib li distribuisce in `core/math/hott.vr` sotto il nome
`HottPath` — scritto `Path` qui per leggibilità, quindi copia i nomi
dalla libreria anziché da questo blocco. Gli intrinseci `@builtin_*`
sul lato destro sono effettivamente associati dal compilatore alla famiglia
di opcode VBC `CubicalExtended`, un ramo ciascuno in
`verum_vbc::codegen::expressions::try_compile_builtin`.

Ciò che *non* è ancora al suo posto è il loro TIPO — e il motivo è più
specifico di «nessun ramo». L'inferenza ha un ramo dedicato per l'intero
prefisso `builtin_`, e ciò che quel ramo restituisce è una *variabile di tipo fresca*:
il vero tipo del nome vive nel sito di dichiarazione della stdlib, non in una tabella
interna al compilatore, quindi il controllo bidirezionale è pensato per unificare la
variabile con il tipo dichiarato dalla firma circostante. Una variabile
fresca si unifica con qualsiasi cosa, ed è esattamente per questo che la firma viene
accettata senza che il corpo la contraddica mai — vedi il riquadro in cima
a questa pagina per sapere cosa comporta.

## Tipo intervallo {#interval-type}

L'intervallo `I` è il dominio dei cammini: `I` ha due estremi
`i0, i1` e una struttura continua.

```verum
type PathLike<A> is fn(i: I) -> A;
// dove p(i0) = a e p(i1) = b
```

Operazioni primitive:
- `i0, i1` — gli estremi.
- `meet(i, j)` — minimo.
- `join(i, j)` — massimo.
- `rev(i)` — inversione (`1 - i`).

## Tipi induttivi superiori {#higher-inductive-types}

Gli HIT consentono di dichiarare **costruttori di cammino** — non solo valori, ma
uguaglianze tra essi.

Verum accetta due grafie equivalenti per i metadati degli estremi su un
costruttore di cammino. La forma a intervallo è concisa:

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // cammino da Base a Base

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

La **forma con annotazione di tipo** rispecchia la presentazione matematica `Path<C>(a, b)`
ed è la grafia usata in tutto `core/math/hott.vr`:

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Entrambe le forme vengono abbassate negli stessi metadati `PathConstructor` sulla
variante, ed entrambe supportano payload unitari, a tupla e a record sul
costruttore. I nomi delle varianti possono essere scelti dallo spazio delle parole chiave di Verum
(`loop`, `merid`, ecc.) — i costruttori di variante vivono in un proprio
spazio dei nomi e non entrano mai in collisione con gli identificatori riservati.

Il pattern matching su un HIT deve gestire sia i costruttori di punto sia i costruttori di cammino
(verificati dal compilatore per coerenza).

## Univalenza (computazionale) {#univalence-computational}

Il normalizzatore cubico di Verum implementa l'**univalenza computazionale** —
un'equivalenza tra tipi diventa un cammino tra essi, e il
trasporto lungo quel cammino si comporta operativamente.

`ua` è postulato come un assioma Verum (il postulato canonico di univalenza)
e risiede in `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> Path<Type>(A, B);
```

Poiché è un assioma anziché un meta-intrinseco, qualsiasi uso di `ua`
è visibile agli strumenti a valle sul confine di fiducia. Con un'equivalenza
concreta è quindi possibile effettuare il trasporto:

```verum
// Ora possiamo trasportare un valore lungo l'equivalenza:
let p: Path<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// E il normalizzatore cubico calcola ciò che fa transport —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — quindi non c'è alcun proxy a runtime; l'equivalenza viene eliminata
// computazionalmente dalle regole di riduzione cubica in
// verum_smt.cubical_tactic.
```

## Cancellazione delle dimostrazioni {#proof-erasure}

Il meccanismo dei tipi dipendenti viene **cancellato** (erased) durante la fase di codegen VBC.
Valori cammino, applicazioni dell'univalenza e trasporti diventano operazioni nulle o
operazioni identità nel bytecode. Il modello dei costi:

- Computazione a livello di tipo: solo a tempo di compilazione.
- Termini di dimostrazione: compilati in funzioni identità che l'ottimizzatore
  elimina.
- Pattern matching dipendente: stesso codice del matching ordinario.

## Quando ricorrere ai tipi dipendenti {#when-to-reach-for-dependent-types}

- **Operazioni su array in cui la forma è importante**: moltiplicazione di matrici,
  reshape di tensori, broadcasting statico.
- **Invarianti di protocollo**: «questa macchina a stati torna a `Idle`
  prima di poter accettare un'altra richiesta».
- **Validazione a costo zero**: `Vec` con la lunghezza nel tipo significa che non
  è mai necessario alcun controllo dei limiti.
- **Ragionamento in stile HoTT**: tipi quoziente, localizzazioni, gestori di effetti
  espressi come equivalenze.

## Quando non farlo {#when-not-to}

- Codice CRUD semplice. I tipi di raffinamento di solito bastano.
- Prima lettura di Verum. Inizia con i raffinamenti e passa ai tipi dipendenti quando
  ne hai motivo.

## Tensori — la forma nel tipo {#tensors-shape-in-the-type}

`Tensor<T: Numeric, meta Shape: [USize]>` della stdlib è l'uso
in produzione dei tipi dipendenti. La forma è una lista a tempo di compilazione
di dimensioni; il compilatore verifica ogni operazione rispetto a essa.

```verum
mount core.math.tensor.{Tensor, matmul, softmax, reshape};

fn attention<
    T: Numeric,
    const B: USize,          // batch
    const H: USize,          // teste
    const L: USize,          // lunghezza della sequenza
    const D: USize,          // dimensione per testa
>(
    q: &Tensor<T, [B, H, L, D]>,
    k: &Tensor<T, [B, H, L, D]>,
    v: &Tensor<T, [B, H, L, D]>,
) -> Tensor<T, [B, H, L, D]> {
    let kt = k.transpose<[0, 1, 3, 2]>();              // [B, H, D, L]
    let scores: Tensor<T, [B, H, L, L]> = matmul(q, &kt);
    let probs = softmax<_, _, 3>(&scores);             // softmax sull'ultima dim
    matmul(&probs, v)
}
```

Tutto ciò che è portante viene *controllato dai tipi*:

- `matmul(a: [M, K], b: [K, N]) -> [M, N]` — una mancata corrispondenza delle dimensioni
  sarebbe un errore di compilazione, non un `DimensionError` a tempo di esecuzione.
- `transpose<Perm>` porta `where meta Perm.is_permutation_of(0..ndim)`.
- `softmax<_, _, Dim>` porta `where meta Dim < ndim`.
- `reshape<NewShape>` porta `where meta Shape.product() == NewShape.product()`.

Lo stesso tipo `Tensor` è il percorso di codice per SIMD su CPU, GPU (MLIR)
e autodiff (`@differentiable`). Scendere a forme a tempo di esecuzione è
esplicito — `DynTensor<T>` con una conversione `try_static<Shape>() ->
Maybe<Tensor<T, Shape>>` ai confini.

## Esempio svolto — un'API per matrici sicura rispetto alla forma {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<const R: Int, const C: Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<const R: Int, const C: Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<const N: Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // OK
    // let d = mul(&a, &a);                     // errore di compilazione: 4 != 3
}
```

L'errore di forma è una mancata corrispondenza di tipi, non un `DimensionError` a tempo di esecuzione.
Vedi **[Ricettario → tensori sicuri rispetto alla forma](/it/docs/cookbook/shape-safe)**
per il tipo `Tensor<Dims, T>` della stdlib che generalizza questo schema.

## Relazione con il kernel fidato {#relation-to-the-trusted-kernel}

Π, Σ, Path, `Transport` riflessivo ed eliminazione induttiva hanno ciascuno
regole di tipizzazione dedicate in `verum_kernel` (mentre `HComp` e `Glue` nominali sono
attualmente rifiutati con `UnsupportedCubical`), e il replay portabile dei certificati
`verum-native/1` risiede in `verum_proof`. Le dimostrazioni con tipi dipendenti raggiungono il
kernel come valori `CoreTerm` con l'esatta struttura dominio / codominio
preservata, così la regola App del kernel sostituisce gli argomenti nei codomini
evitando la cattura delle variabili e la regola Path verifica i tipi degli estremi rispetto al portatore.

Il kernel è l'**unico** verificatore fidato — un bug nel valutatore cubico
NbE, nell'elaboratore dipendente o in una tattica non può accettare
un teorema falso; può solo non riuscire a costruire un termine di dimostrazione valido
oppure fallire al controllo del kernel.

Vedi **[Architettura → kernel fidato](/it/docs/architecture/trusted-kernel)**
per la tabella completa delle regole di tipizzazione.

## Vedi anche {#see-also}

- **[Cubico e HoTT](/it/docs/verification/cubical-hott)** — trattazione approfondita
  delle funzionalità cubiche.
- **[Dimostrazioni](/it/docs/verification/proofs)** — DSL per teoremi/lemmi/dimostrazioni.
- **[Assiomi di framework](/it/docs/verification/framework-axioms)** —
  postulare risultati dipendenti dalla matematica esterna
  (risultati su ∞-topos di Lurie HTT, ricostruzione di Connes, ecc.) così che
  i corpus stratificati restino verificabili.
- **[Architettura → kernel fidato](/it/docs/architecture/trusted-kernel)**
  — il ciclo di controllo in stile LCF, il replay portabile `verum-native/1` e i confini delle regole del kernel.
- **[Ricettario → tensori sicuri rispetto alla forma](/it/docs/cookbook/shape-safe)**
- **[Ricettario → dimostrazioni con `calc`](/it/docs/cookbook/calc-proofs)** — scrivere
  dimostrazioni equazionali con `Path` e il DSL per le dimostrazioni.
- **[Tutorial sulle strutture dati verificate](/it/docs/tutorials/verified-data-structure)**
  — i tipi dipendenti incontrano gli invarianti verificati via SMT.
