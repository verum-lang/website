---
sidebar_position: 5
title: Tipi dipendenti
description: "Documentazione di Verum: Tipi dipendenti."
locale: "it"
canonicalId: "language/dependent-types"
canonicalSha256: "093fa3fb48e8283a"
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

Sebbene `@builtin_refl(x)` compili verso il proprio ramo di bytecode
`CubicalExtended` senza emettere `E0410`, l'inferenza assegna comunque
alle chiamate `@builtin_*` quella variabile di tipo fresca — per cui una
firma non corrispondente come `let x: Int = myrefl(7);` non viene rifiutata
in fase di type checking. Considera le garanzie a livello di tipo negli
esempi HoTT seguenti come intento progettuale finché la tipizzazione di
`@builtin_*` non sarà collegata alle rispettive dichiarazioni nella stdlib.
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
kernel.

**1. Firma `fn` dipendente da valore** — la forma di uso quotidiano:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. Clausola `requires` / `ensures` di contratto** — preferita quando la
relazione è complessa o quando si desidera mettere esplicitamente in
relazione input e output:

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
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

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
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

La primitiva integrata `Interval` (con alias `I` in `core.math.hott`) è
il dominio dei cammini: ha due estremi `i0` e `i1` e una struttura
continua di algebra di De Morgan.

```verum
type PathLike<A> is fn(i: Interval) -> A;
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
(e usa `HottPath<...>` in `core/math/hott.vr`, come in `Pushout`):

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
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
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
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

Poiché è un assioma anziché un meta-intrinseco, qualsiasi uso di `ua`
è visibile agli strumenti a valle sul confine di fiducia. Con un'equivalenza
concreta è quindi possibile effettuare il trasporto:

```verum
// Ora possiamo trasportare un valore lungo l'equivalenza:
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// E il normalizzatore cubico calcola ciò che fa transport —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — quindi non c'è alcun proxy a runtime; l'equivalenza viene eliminata
// computazionalmente dalle regole di riduzione cubica in
// verum_types::cubical e verum_smt::cubical_tactic.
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
- **Ragionamento in stile HoTT**: tipi quoziente, localizzazioni e strutture
  algebriche espresse a meno di equivalenza.

## Quando non farlo {#when-not-to}

- Codice CRUD semplice. I tipi di raffinamento di solito bastano.
- Prima lettura di Verum. Inizia con i raffinamenti e passa ai tipi dipendenti quando
  ne hai motivo.

## Tensori — forme statiche e a runtime {#tensors-shape-in-the-type}

Verum separa il tracciamento statico della forma a tempo di compilazione dal
calcolo tensoriale N-dimensionale con forma a runtime su tre superfici:

1. **Letterali tensoriali CPU a livello di linguaggio** (`tensor<D1, D2> Float32 { ... }`) —
   le estensioni concrete vengono tracciate direttamente dal compilatore,
   segnalando eventuali discrepanze di broadcasting prima dell'esecuzione (vedi
   **[Tipi tensore](/it/docs/language/tensor-types)**).
2. **Array e matrici con forma a tempo di compilazione** (`[T; N]`, oltre a
   `StaticVector<T, N>` e `StaticMatrix<T, M, N>` in `core.math.linalg`) —
   le dimensioni sono parametri `meta` (`N: meta USize`), e il codice utente può
   costruire wrapper con forma statica parametrizzati da `Shape: meta [USize]`.
3. **Tensori N-dimensionali con forma a runtime** (`core.math.tensor`) —
   `public type Tensor<T> is DynTensor<T>;` accetta un singolo parametro per il
   tipo degli elementi ed espone operazioni libere (`matmul`, `transpose`,
   `permute`, `softmax`, `reshape`) che convalidano le forme dinamicamente.

Un kernel di scaled dot-product attention su `core.math.tensor.Tensor<T>`
utilizza queste funzioni libere con forma a runtime:

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // forma [B, H, L, D]
    k: &Tensor<Float>,   // forma [B, H, L, D]
    v: &Tensor<Float>,   // forma [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // softmax sull'ultimo asse
    matmul(&probs, v)                            // [B, H, L, D]
}
```

Quando desideri che gli invarianti di forma vengano verificati staticamente tra
wrapper personalizzati di rango N, parametrizza un tipo wrapper con la sintassi
canonica `name: meta Type` e aggiungi vincoli `where meta`:

```verum
type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta OldShape.product() == NewShape.product()
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## Esempio svolto — un'API per matrici sicura rispetto alla forma {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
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
per `StaticMatrix<T, M, N>` in `core.math.linalg` accanto a
`DynTensor<T>` / `Tensor<T>` con forma a runtime in `core.math.tensor`.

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
