---
sidebar_position: 6
title: Teoria dei tipi cubica e HoTT
description: "Documentazione Verum: Teoria dei tipi cubica e HoTT."
locale: "it"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/it/docs/verification/cubical-hott"
---

# Teoria dei tipi cubica e HoTT {#cubical-type-theory-and-hott}

Il sistema di tipi di Verum include un frammento **cubico** — tipi di
cammino, tipi induttivi superiori e univalenza computazionale. Ciò
consente un ragionamento equazionale che il semplice SMT non può
esprimere.

:::caution{title="Esecuzione delle operazioni sui cammini"}

L'interprete bytecode valuta un cammino riflessivo a entrambi gli estremi
dell'intervallo. Per un punto intero, questa funzione restituisce `54`.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

Se il punto è esso stesso una funzione, chiamare il risultato
dell'applicazione del cammino nell'interprete solleva
`callable ownership requires a declared function carrier`. Nel lowering
AOT nativo (`crates/verum_codegen/src/llvm/instruction.rs`),
`CubicalSubOpcode::PathRefl` viene abbassato direttamente a IR nativo
(`lower_value_identity`), mentre `CubicalSubOpcode::PathApp` fallisce
esplicitamente durante il lowering LLVM con
`LlvmLoweringError::unsupported` anziché emettere simboli di linking
irrisolti.

Il verificatore sul sorgente esamina gli operandi delle espressioni
`@builtin_*`, inclusi i corpi delle closure. Traccia i prestiti che un
risultato può portare fuori dal chiamante. Ad esempio, restituire
`@builtin_refl(&x)` come riferimento a una variabile locale `x` viene
rifiutato.

Il verificatore sul sorgente può comunque accettare un input di tipo
`HottPath<Int>(2, 5)` come risultato di tipo `HottPath<Int>(5, 2)`. Una
prova di simmetria richiede di invertire il cammino.
:::

La funzione `core.math.hott.happly<A: Copy, B>(f, g, p, x)` accetta un
cammino tra due funzioni e lo applica a un punto `x` di tipo `A`. La
valutazione del cammino può utilizzare tale punto ripetutamente. Il
vincolo `Copy` impedisce che un riferimento esclusivo venga duplicato
attraverso i risultati.

Gli argomenti di `core.math.cubical.Square<A>` iniziano con i quattro
vertici `a00, a01, a10, a11`. Il lato superiore va da `a00` a `a01`,
quello inferiore da `a10` a `a11`, il sinistro da `a00` a `a10` e il
destro da `a01` a `a11`. Il verificatore sul sorgente accetta un lato
invertito su questo bordo.

## Avvio rapido {#quick-start}

Costruisci un cammino di riflessività (`refl(x)`) che attesti
`HottPath<T>(x, x)` da `core.math.hott`:

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## Perché la teoria cubica {#why-cubical}

L'uguaglianza tradizionale è o:
- **Proposizionale**: `a == b` è una proposizione; le prove vivono in un
  universo separato.
- **Definizionale**: `a ≡ b` se si riducono alla stessa forma normale;
  troppo grossolana.

L'**uguaglianza per cammini** è migliore: `HottPath<A>(a, b)` è un
_cammino continuo_ da `a` a `b` nel tipo `A`. I cammini si compongono, si
invertono e trasportano valori — e sono computazionali, il che significa
che `transport refl x` si riduce davvero a `x`.

## Tipi di cammino {#path-types}

Il modulo `core/math/hott.vr` della stdlib dichiara il tipo e le sue
forme di introduzione ed eliminazione. Queste sono le firme canoniche —
il compilatore associa ciascun `@builtin_*` a una sotto-operazione VBC
`CubicalExtended` tramite i rami `@builtin_refl` / `@builtin_transport` /
`@builtin_sym` / `@builtin_trans` in
`verum_vbc::codegen::expressions::try_compile_builtin`.

```verum
// Cammino nel tipo A da a a b. Concettualmente una funzione
// dall'intervallo [0, 1] ad A tale che p(i0) = a e p(i1) = b.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Riflessività
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Inverso (simmetria)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Concatenazione (transitività)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

Una dichiarazione `@builtin_path` lega un tipo portante e due estremi.
Entrambi i tipi degli estremi devono risolversi a tale tipo portante nel
modulo dichiarante. Un alias di tipo trasparente può nominare il tipo
portante.

Entrambe le forme raggiungono i rispettivi rami di codegen ed emettono la
sotto-operazione `CubicalExtended` corrispondente. Il type checker
accetta lo spazio dei nomi `builtin_`; il lowering deve preservare
l'operazione selezionata.

## L'intervallo `I` {#the-interval-i}

`core.math.hott` fornisce i due estremi chiusi `i0` e `i1`. L'inversione
li scambia. `meet` seleziona l'estremo inferiore e `join` seleziona
l'estremo superiore. Ciascuna di queste operazioni accetta coordinate di
tipo `I`.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` confronta due estremi e restituisce `Bool`.

## Trasporto {#transport}

Il trasporto sposta un valore lungo un cammino a livello di tipo:

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Proprietà chiave: `transport(refl(A), x) ≡ x` si riduce per definizione.
Il trasporto lungo un cammino non-refl esegue la computazione codificata
nel cammino — per i cammini di univalenza, si tratta della funzione di
equivalenza.

## Tipi induttivi superiori {#higher-inductive-types}

Gli HIT consentono costruttori di cammino:

```verum
// Cerchio: un punto e un cappio non banale.
type Circle is
    | Base
    | Loop() = Base..Base;

// Intervallo: due estremi e un cammino tra essi.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Troncamento proposizionale: due elementi qualsiasi sono uguali per cammino.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

Il pattern matching su un HIT deve gestire sia i costruttori di valore
sia i costruttori di cammino; il compilatore verifica la coerenza.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## Univalenza computazionale {#computational-univalence}

L'assioma di univalenza afferma: _l'equivalenza tra tipi implica
l'uguaglianza tra tipi_. Il normalizzatore cubico di Verum implementa
questo principio in modo computazionale. `ua` è dichiarato come assioma
Verum in `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

Poiché `ua` è dichiarato in `core/math/hott.vr` senza un attributo
`@framework(...)`, non viene segnalato da `verum audit --framework-axioms`
(che enumera le dichiarazioni annotate con `@framework`). Con
un'equivalenza concreta, il trasporto lungo `ua(e)` si riduce mediante
le regole del normalizzatore cubico (implementate in
`verum_smt/src/cubical_tactic.rs`):

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

Il kernel denominato implementa il `Transport` ordinario sulla
riflessività e la riduzione riflessiva di `PathOver` in
`crates/verum_kernel/src/support.rs::normalize_core`. Queste regole non
stabiliscono gli obblighi completi di fibranza di Kan.

I termini grezzi denominati `CoreTerm::HComp` e `CoreTerm::Glue` vengono
rifiutati con un errore `UnsupportedCubical`. La loro sintassi è
conservata per la diagnostica, ma né la tipizzazione né la
normalizzazione interpretano i nomi di variabile come evidenza di faccia
o assegnano regole generali a termini arbitrari `CoreTerm::HComp` o
`CoreTerm::Glue`. Uno schema di regola esportato astratto o una voce di
catalogo non stabiliscono l'accettazione da parte del kernel denominato.

L'algebra delle facce in `crates/verum_kernel/src/cofibration.rs`
fornisce join finiti canonici, meet, implicazione e restrizione agli
estremi. Le sue forme normali immutabili rimuovono contraddizioni,
clausole duplicate e clausole assorbite. Il parser di verifica esegue il
lowering in questa algebra condivisa solo dopo aver controllato tutte le
dimensioni menzionate rispetto a un ambito esplicito, incluse le
dimensioni le cui occorrenze scompaiono durante la semplificazione. Ciò
verifica la formula di faccia; non scarica gli obblighi restanti del
termine cubico. In particolare, `(i = 0) ∨ (i = 1)` non è l'intero
intervallo.

`crates/verum_kernel/src/interval.rs` fornisce un'algebra dell'intervallo
di De Morgan separata: estremi, dimensioni, meet, join, involuzione e
sostituzione. Le sue espressioni canoniche preservano `i ∧ ~i ≠ 0` e
`i ∨ ~i ≠ 1`; trattare gli intervalli come valori booleani invaliderebbe
il ragionamento cubico. La proiezione agli estremi mappa un'espressione
dell'intervallo nell'algebra delle facce condivisa.
`Context::extend_dimension` e `Context::check_interval` verificano uno
spazio dei nomi delle dimensioni separato in
`crates/verum_kernel/src/ctx.rs`. `Context::assume_face` aggiunge
assunzioni di faccia con ambito; `entails_face` controlla la copertura e
`intervals_equal` verifica l'uguaglianza tra intervalli sotto ogni
disgiunto dell'assunzione. Le dimensioni libere mantengono la loro piena
struttura di De Morgan: l'accordo ai soli estremi è insufficiente. Gli
errori di ambito vengono rifiutati anche sotto assunzioni contraddittorie.
La sostituzione generale dell'intervallo sulle facce commuta con la
proiezione agli estremi.

Separatamente da `CoreTerm::Glue` grezzo,
`crates/verum_kernel/src/total_glue.rs` fornisce **regole strict-Glue
derivate** sul frammento limitato `Pi`/`Sigma`/`Path` (al massimo 256
nodi AST e profondità di annidamento 16 per input, registro degli
assiomi vuoto e livelli di universo chiusi corrispondenti):

- **Faccia totale (`GlueIndex` / `TotalGlue`):** `GlueIndex::introduce`
  verifica un isomorfismo stretto (`f : T → A`, `g : A → T`, sezione
  definizionale, retrazione e coerenza triangolare) su una faccia
  implicata in un `Context` non contraddittorio, restituendo un
  testimone di grafo `Sigma` controllato le cui operazioni
  `TotalGlue::unglue` e `GlueIndex::unglue_function` eseguono il replay
  attraverso i giudizi ordinari `Pi`/`Sigma`/`Path`.
  `GlueIndex::unglue_from_equivalence` valida ogni campo di una
  `GlueEquivalence` specializzata (`forward`, `backward`, `fwd`, `bwd` e
  la `proof` annidata `GlueHalfAdjoint`) rispetto a cammini definizionali
  stretti prima di derivare `T → A`.
- **Copertura parziale finita (`GlueCover` / `PartialGlue`):**
  `GlueCover::introduce` verifica un portante globale e una base con un
  sistema finito di pareti che copre una faccia con ambito (al massimo 8
  clausole totali e 16 letterali per clausola), verifica l'esatta
  copertura delle pareti e l'accordo a coppie sulle intersezioni per
  fibre, entrambe le mappe e i punti su ogni intersezione di pareti non
  vuota, e supporta proiezione globale (`project`), restrizione a singola
  parete (`restrict`), reindicizzazione dell'intervallo (`reindex`),
  astrazione dei parametri (`unglue_function`) e istanziazione di
  termini (`instantiate`) con cammini rieseguibili `GlueAgreement`.

Le espressioni di intervallo non sono termini ordinari in un universo
fibrante. Queste regole strict-Glue derivate coprono soltanto isomorfismi
stretti nel frammento limitato `Pi`/`Sigma`/`Path`; non forniscono
legatori generali di cammini cubici, composizione di Kan `HComp`
generale, equivalenze dipendenti arbitrarie né regole di tipizzazione e
riduzione per `CoreTerm::Glue` grezzo o per valori runtime VBC.

Il termine denominato `Transport(p, x)` richiede `p : Path(Type(u), A, B)`
e `x : A`, e restituisce un termine di tipo `B`. Si riduce a `x` solo
quando `p` si normalizza a `Refl(A)`. I cammini neutrali rimangono
espliciti. Nomi locali come `i1`, `true` o `1` non hanno alcuna autorità
computazionale. Il termine denominato serializzato utilizza il tag
`Transport` con i campi `path` e `value`; i payload legacy `Transp` con
un argomento di regolarità vengono rifiutati.

Questa operazione non implementa il `transp` cubico generalizzato. Tale
operazione richiede un intervallo tipizzato e un giudizio di costanza
sulla faccia specificata, come descritto nelle
[regole di trasporto di Cubical Agda](https://agda.readthedocs.io/en/latest/language/cubical.html#transport).
Il kernel denominato non fornisce tale giudizio. La sua regola di
riflessività appartiene all'ordinaria eliminazione dell'identità e non
deve essere presentata come l'uguaglianza definizionale di Cubical Agda.

Per `PathOver(M, p, x, y)`, il kernel denominato richiede evidenza
`p : Path(B, a, b)`, una famiglia `M : B → U` e gli estremi
`x : M(a)` e `y : M(b)`. Un'annotazione di tipo di cammino non può
sostituire l'evidenza di cammino. `PathOver(M, Refl(a), x, y)` si riduce
al cammino omogeneo `Path(M(a), x, y)`. Estremi coincidenti di un cappio
altrimenti neutrale non autorizzano questa riduzione. Questo è il caso
riflessivo dei cammini dipendenti descritto in
[A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf).
L'eliminazione induttiva superiore rimane rifiutata finché la sua
evidenza di coerenza dei cammini non viene controllata; vedi
[limitazioni attuali](/it/docs/architecture/verification-pipeline#current-limitations).

## Inventario Cubical Agda {#cubical-agda-inventory}

Il file esportato `verification/external/agda/KernelSoundness.agda`
descrive la sintassi ed elenca i nomi delle regole supportate e le
omissioni. La modalità cubica di Agda può controllare queste
dichiarazioni. L'artefatto non contiene alcuna derivazione di trasporto,
composizione o incollamento per il verificatore di Verum. Il
verificatore nativo rifiuta `HComp` e `Glue` laddove sarebbe richiesta
evidenza di bordo. Il replay da CLI esegue Lean, Coq e Isabelle.
[Verifica con dimostratori esterni](/it/docs/architecture/external-prover-verification)

Applicazioni:
- **Tipi quoziente**: esprimere `Q = A / R` come un HIT, dimostrarne la
  proprietà universale, usarlo computazionalmente.
- **Codifiche di effetti**: monadi libere e gestori di effetti come
  equivalenze tra frammenti di programma.
- **Formalizzazione matematica**: gruppi, anelli, categorie in cui
  «equivalente» e «uguale» non devono divergere.

## Cancellazione delle prove {#proof-erasure}

Il macchinario cubico viene **cancellato** durante la generazione del
codice VBC (`verum_compiler::phases::proof_erasure`). Cammini, trasporti
e casi di cammino degli HIT vengono compilati in operazioni identità /
passthrough. Il codice viene eseguito a piena velocità; i tipi sono uno
strumento a tempo di compilazione.

## `Equiv<A, B>` {#equiv}

Un'equivalenza è una funzione `A → B` accoppiata a un inverso bilatero
più l'intero pacchetto di coerenza HoTT. Il file `core/math/hott.vr`
della stdlib dichiara il tipo come:

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

Il record memorizza quattro valori funzione puri distinti. All'interno di
`core.math.hott`, `(e.forward)(a)` applica ad `a` la funzione
memorizzata in `e.forward`. Un modulo importatore non può leggere questi
campi privati. Il campo `proof` contiene il testimone di quasi-inverso
`IsEquiv<A, B>`.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* Coerenza HoTT — i due modi di mostrare
                   f(g(f(a))) = f(a) concordano */
};
```

La costruzione all'interno di `core.math.hott` fornisce tutte e quattro
le funzioni e il record di prova. I tipi dei campi consentono di fornire
le quattro funzioni indipendentemente.

## Tattiche per la teoria cubica {#tactics-for-cubical}

La grammatica espone tre tattiche specifiche per il cubico nella sua
produzione `tactic_name`: `cubical`, `category_simp` e `category_law`,
oltre al verificatore di discesa `descent_check`.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` instrada al normalizzatore cubico
(`verum_smt::cubical_tactic`), che normalizza le uguaglianze `lhs == rhs`
su `CubicalNorm` — coprendo la riduzione dei cammini (le otto regole
elencate sopra) e la normalizzazione del trasporto lungo
`refl` / `ua(e)` / `sym(ua(e))`. Il controllo generale di coerenza dei
casi di cammino degli HIT e le riduzioni `Glue` / `Unglue` non sono
implementati in `verum_smt::cubical_tactic` (le regole Glue derivate
strette risiedono separatamente in `verum_kernel::total_glue`).

Vedi `verum_smt/src/cubical_tactic.rs` per l'instradamento.

## Limitazioni {#limitations}

- **L'uguaglianza decidibile** nel frammento cubico non è universale;
  alcuni obiettivi sui cammini richiedono termini di prova, non
  `by auto`.
- **Il pattern matching sugli HIT** richiede prove di coerenza per i
  rami sui costruttori di cammino — il compilatore le emette quando
  l'obbligo è sintattico, altrimenti le chiede all'utente.
- **Prestazioni**: la riduzione cubica può essere costosa a tempo di
  compilazione per codice fortemente basato su tipi quoziente. La caching
  mitiga il problema.
- **La superficie della stdlib distribuita segnala `Unit`.** Le
  dichiarazioni precedenti funzionano quando le scrivi esplicitamente —
  un `type MyPath<A>(a, b) is @builtin_path;` locale con il relativo
  costruttore `@builtin_refl` compila ed esegue. Chiamare quelli
  ARCHIVIATI non funziona: `mount core.math.hott.{refl};
  let x: Int = refl(7);` risponde `expected 'Int', found 'Unit'`, quindi
  l'archivio non ha conservato il tipo di ritorno dichiarato di `refl`.
  Tutto il resto in questa pagina — l'assioma, il normalizzatore, le
  sotto-operazioni — è presente e verificato.

## Quando usarla {#when-to-use}

- Formalizzazione di strutture algebriche (gruppi, monoidi, anelli).
- Tipi quoziente che devono effettivamente computare.
- Equivalenze di effetti / programmi che desideri usare come riscritture.
- Ricerca — applicazioni HoTT nel tuo dominio.

Per la maggior parte del codice Verum — CRUD, protocolli, logica di
sistema — i tipi di raffinamento e dipendenti sono sufficienti. Il
cubico è lì quando ti serve.

## Vedi anche {#see-also}

- **[Tipi dipendenti](/it/docs/language/dependent-types)** — Σ, Π,
  cammini a livello di superficie; come si intrecciano con il resto del
  linguaggio.
- **[Prove](/it/docs/verification/proofs)** — DSL delle tattiche e ruolo
  del kernel nel ricontrollare ogni termine di prova cubico.
- **[Assiomi del framework](/it/docs/verification/framework-axioms)** —
  postulare risultati esterni affini a HoTT (∞-topoi Lurie HTT, coerenza
  Baez–Dolan, super-coesione Schreiber DCCT) la cui meccanizzazione è
  fuori ambito.
- **[Architettura → Integrazione SMT](/it/docs/architecture/smt-integration)**
  — instradamento della tattica cubica.
- **[Architettura → Kernel fidato](/it/docs/architecture/trusted-kernel)**
  — regole di cammino supportate e confini dell'accettazione nativa
  delle prove.
