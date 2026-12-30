---
sidebar_position: 6
title: logic
description: "Logica modale (Kripke), logica lineare e logica di separazione — la metateoria alla base dei tipi di sessione, delle capability, dei modificatori affini e del ragionamento sulla forma dell'heap."
status: partial
status_detail: "core-tests/logic/linear è stabile sotto l'interprete; core-tests/logic/kripke e core-tests/logic/separation dispongono di copertura parziale nell'interprete; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/it/docs/stdlib/logic"
---

# `core.logic` — Logica modale, lineare e di separazione {#core-logic-modal-and-linear-logic}

Algebre dei termini per tre sistemi logici usati come metateoria di Verum:

- **Logica modale di Kripke** (`kripke.vr`) — mondi, accessibilità,
  modalità `□ / ◇`. Usata per ragionare su proprietà dipendenti dallo
  stato e dal verificatore di sicurezza/capability.
- **Logica lineare** (`linear.vr`) — connettivi moltiplicativi /
  additivi / esponenziali. Usata per le analisi di linearità, i tipi di
  sessione e i modificatori affini / lineari.
- **Logica di separazione** (`separation.vr`) — proposizioni sulla forma
  dell'heap, congiunzione separante, triple di Hoare e livelli di
  capability dell'heap per la verifica stateful.

La maggior parte del codice utente non importa mai questo modulo
direttamente. I moduli esistono affinché le *specifiche* su cui si basa
il compilatore di Verum siano esse stesse espresse in Verum, dimostrabili
dal compilatore e disponibili al codice utente ricco di prove che desideri
ragionare su questi sistemi.

| File            | Contenuto                                                                                         |
|-----------------|---------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, predicati sui frame, helper di vista a grafo |
| `linear.vr`     | `LinForm`, smart constructor, predicati strutturali, normalizzatore NNF, utilità strutturali       |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, smart constructor, predicati di classificazione       |

### Scegliere un sottomodulo di logica {#choosing-a-logic}

| Sottomodulo | Connettivi / Oggetti principali | Uso principale in Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Proprietà dipendenti dallo stato, accessibilità delle capability, assiomi dei frame modali |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, negazione lineare) | Consumo delle risorse, ragionamento `affine`/`linear`, tipi di sessione |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Impronte di heap disgiunte, ownership dei puntatori, verifica stateful |

## Avvio rapido {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Semantica di Kripke — `kripke.vr` {#kripke-semantics-kripke-vr}

### Frame {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Smart constructor
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

Un **frame di Kripke** è un insieme di mondi più una relazione binaria di
accessibilità. `World`, `KripkeEdge` e `KripkeFrame` implementano tutti
`Clone`. Le formule modali vengono valutate **in un mondo**. Il modulo
fornisce anche helper di conversione verso una vista a grafo (`kripke_edge_to_graph`,
`kripke_edges_as_graph` e `kripke_out_edges`) che proiettano gli archi di Kripke
su `core.collections.graph.Edge<World, ()>`.

### Valutazioni {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Usa `world_fact` per assegnare un valore di verità a un atomo in un determinato
mondo. Un fatto assente viene valutato come `false`.

### Formule {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // atomo proposizionale p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — necessariamente
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — possibilmente

// Smart constructor — avvolgono i figli in Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Valutazione {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` è vera in `w` sse φ è vera in **ogni** mondo raggiungibile da
  `w`.
- `◇φ` è vera in `w` sse φ è vera in **qualche** mondo raggiungibile da
  `w`.

### Classi di frame {#frame-classes}

| Classe | Assioma        | Vincolo di accessibilità                  |
|--------|----------------|-------------------------------------------|
| K      | (nessuno)      | Nessun vincolo — logica modale di base.   |
| D      | □p → ◇p        | Seriale — ogni mondo vede almeno un mondo. |
| T      | □p → p         | Riflessivo — ogni mondo vede se stesso.   |
| B      | p → □◇p        | Simmetrico.                               |
| 4      | □p → □□p       | Transitivo. S4 = T + 4.                   |
| 5      | ◇p → □◇p       | Euclideo.                                 |
| S5     | (T + B + 4)    | Relazione di equivalenza — universale.    |

Il verificatore di capability di Verum usa **S4** per ragionare su evidenze
a crescita monotona.

### Esempio {#example}

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## Logica lineare — `linear.vr` {#linear-logic-linear-vr}

### Connettivi {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // atomo proposizionale
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — congiunzione moltiplicativa ("MTensor" per evitare collisioni con `math.tensor.Tensor`)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — disgiunzione moltiplicativa
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — congiunzione additiva ("scegline uno")
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — disgiunzione additiva ("uno tra")
    | OfCourse { inner: Heap<LinForm> }                                // !A      — esponenziale (riutilizzabile)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — duale esponenziale
    | One                                                               // 1       — unità moltiplicativa
    | Bottom                                                            // ⊥       — unità di ⅋
    | Top                                                               // ⊤       — unità di &
    | Zero                                                              // 0       — unità di ⊕
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — negazione involutiva
```

---

## Smart constructor {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Connettivo derivato: A ⊸ B := A^⊥ ⅋ B (implicazione lineare)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Predicati {#predicates}

```verum
// Vero sse f è OfCourse (!A), WhyNot (?A) o Top (⊤) — ammette
// sia indebolimento sia contrazione nella logica lineare classica.
public fn is_unrestricted(f: LinForm) -> Bool;

// Delega a is_unrestricted(f); classifica le stesse tre forme.
public fn is_weakenable(f: LinForm) -> Bool;
```

Una proposizione è **lineare** per impostazione predefinita (deve essere usata esattamente una volta).
In `core.logic.linear`, sia `is_unrestricted` sia `is_weakenable`
restituiscono `true` per le stesse tre forme:
- `!A` (`OfCourse`) — modalità esponenziale che ammette indebolimento e contrazione.
- `?A` (`WhyNot`) — modalità esponenziale duale che ammette indebolimento e contrazione.
- `⊤` (`Top`) — verità additiva, che assorbe qualsiasi contesto circostante.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), gli atomi nudi e tutti gli altri
connettivi restituiscono `false`.

---

## Dualità di De Morgan {#de-morgan-dualities}

La logica lineare possiede una dualità perfetta tramite `(·)^⊥`:

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## Normalizzatore NNF + utilità strutturali {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` riscrive ogni formula in **forma normale negativa** —
  ogni costruttore `Dual` avvolge soltanto un `Atom`; ogni altro
  connettivo compare con argomenti positivi (non dualizzati). La
  funzione applica le riscritture di De Morgan / involutività viste sopra.
  Idempotente: `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` è il predicato di postcondizione.
- `lin_eq` è l'uguaglianza **strutturale** sull'albero dei costruttori
  (`LinForm` non ha leganti). Per l'equivalenza semantica, normalizza
  prima entrambi i lati con `lin_to_nnf`.
- `lin_size` conta i connettivi non foglia (ciascun connettivo binario
  contribuisce per 1; ciascuna modalità unaria contribuisce per 1; atomi /
  unità contribuiscono per 0). Da usare come metrica di terminazione per la
  ricerca di prove.
- `lin_atom_count` — numero di foglie `Atom`.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g equivale a lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## Validità su frame + predicati di corrispondenza agli assiomi (Kripke) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // assioma D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // assioma T
public fn is_transitive(f: KripkeFrame) -> Bool;   // assioma 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // assioma B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // assioma 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame` e `semantically_equivalent` prendono in prestito la
formula e il modello (`&KripkeFrame`, `&Valuation`, `&ModalForm`), così la
stessa formula può essere verificata tra più mondi e confrontata con altre
formule. L'uguaglianza strutturale (`PartialEq` / `Eq` su `ModalForm`)
confronta gli operatori, gli atomi e i figli ordinati. L'equivalenza semantica
verifica i valori di verità in ogni mondo del modello fornito.

`valid_in_frame` solleva la funzione `evaluate` per singolo mondo a un giudizio
a livello di frame «vale in ogni mondo». I predicati sulle proprietà dei frame
(`is_serial`, `is_reflexive`, `is_transitive`, `is_symmetric`,
`is_euclidean` e `is_s5`) prendono `KripkeFrame` per valore e
corrispondono agli assiomi modali nella tabella precedente — verificare
`is_s5(f)` (riflessivo, transitivo e simmetrico) identifica un modello S5.

---

## Logica di separazione — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` espone la superficie proposizionale per il
ragionamento sulla forma dell'heap: heap vuoto (`emp`), points-to singoletto
(`addr ↦ value`), congiunzione separante (`P ∗ Q`), congiunzione stabile sull'heap
(`P ∧ Q`), proposizioni pure, predicati con nome, triple di Hoare e
livelli di capability sull'heap.

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read` restituisce `true` per `Read`, `Write` e `Own`, e `false`
  per `NoCap`. `can_write` restituisce `true` solo per `Write` e `Own`.
- `is_pure` restituisce `true` per `HeapPredicate.Pure` e ricorsivamente per
  `HeapPredicate.And` quando entrambi i congiunti sono puri.
- `linear_to_separation` è attualmente uno stub che restituisce sempre
  `Maybe.None`.

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## Connessione con il sistema di tipi di Verum {#connection-to-verum-s-type-system}

- I **tipi affini** (`type affine T is …`) corrispondono a proposizioni
  prive delle modalità `!`/`?` ma dotate di indebolimento (possono essere scartate).
- I **tipi lineari** (`type linear T is …`) corrispondono a proposizioni
  strettamente lineari (esattamente una volta).
- I **tipi di sessione** sono codificati come proposizioni della logica lineare — `Send`
  diventa `!`, `Recv` diventa `?`, `Offer` diventa `&`, `Select`
  diventa `⊕`.
- Le **capability di contesto** (`Database with [Read]`) usano l'ordinamento
  per sottoinsieme indotto da `&` nella logica lineare.

---

## Esempio {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Una risorsa che può essere letta oppure scritta, ma una sola volta.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Equivalente in Verum a:
    //   Database with [Read] & Database with [Write]

    // Il suo duale: ReadDB^⊥ ⊕ WriteDB^⊥
    // ("prometti di soddisfare una richiesta di lettura oppure una di scrittura")
    let _req = lin_dual(read_or_write);
}
```

---

## Vedi anche {#see-also}

- **[concurrency → tipi di sessione](/it/docs/stdlib/concurrency#session-types-session-vr)** — l'interpretazione in logica lineare dei protocolli su canali.
- **[Linguaggio → tipi → affini](/it/docs/language/types#affine-types)** — i modificatori `affine` / `linear` a livello utente.
