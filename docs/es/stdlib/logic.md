---
sidebar_position: 6
title: logic
description: "Lógica modal (Kripke), lógica lineal y lógica de separación: la metateoría detrás de los tipos de sesión, las capacidades, los modificadores afines y el razonamiento sobre la forma del montón."
status: partial
status_detail: "core-tests/logic/linear es estable bajo el intérprete; core-tests/logic/kripke y core-tests/logic/separation tienen cobertura parcial en el intérprete; la paridad AOT nativa se rastrea por separado."
locale: "es"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/es/docs/stdlib/logic"
---

# `core.logic` — Lógica modal, lineal y de separación {#core-logic-modal-and-linear-logic}

Álgebras de términos para tres sistemas lógicos utilizados como metateoría de Verum:

- **Lógica modal de Kripke** (`kripke.vr`) — mundos, accesibilidad,
  modalidades `□ / ◇`. Utilizada para razonar sobre propiedades
  dependientes del estado y por el verificador de seguridad y capacidades.
- **Lógica lineal** (`linear.vr`) — conectivos multiplicativos, aditivos y
  exponenciales. Utilizada para análisis de linealidad, tipos de sesión y
  modificadores afines y lineales.
- **Lógica de separación** (`separation.vr`) — proposiciones sobre la forma del
  montón, conjunción separadora, ternas de Hoare y niveles de capacidad de
  montón para verificación con estado.

La mayor parte del código de usuario nunca importa este módulo directamente.
Los módulos existen para que las *especificaciones* en las que se apoya el
compilador de Verum se expresen en el propio Verum, sean demostrables por el
compilador y estén disponibles para código de usuario intensivo en pruebas
que necesite razonar sobre estos sistemas.

| Archivo         | Contenido                                                                                                                     |
|-----------------|-------------------------------------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, predicados de marco, auxiliares de vista de grafo |
| `linear.vr`     | `LinForm`, constructores inteligentes, predicados estructurales, normalizador FNN, utilidades estructurales                   |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, constructores inteligentes, predicados de clasificación                         |

### Elegir un submódulo lógico {#choosing-a-logic}

| Submódulo | Conectivos / Objetos principales | Uso principal en Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Propiedades dependientes del estado, accesibilidad de capacidades, axiomas de marcos modales |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, negación lineal) | Consumo de recursos, razonamiento `affine`/`linear`, tipos de sesión |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Huellas de montón disjuntas, propiedad de punteros, verificación con estado |

## Inicio rápido {#quick-start}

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

## Semántica de Kripke — `kripke.vr` {#kripke-semantics-kripke-vr}

### Marcos {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Constructores inteligentes
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

Un **marco de Kripke** es un conjunto de mundos junto con una relación
binaria de accesibilidad. `World`, `KripkeEdge` y `KripkeFrame` implementan
todos `Clone`. Las fórmulas modales se evalúan **en un mundo**.
El módulo también proporciona auxiliares de conversión a vista de grafo
(`kripke_edge_to_graph`, `kripke_edges_as_graph` y `kripke_out_edges`) que
proyectan las aristas de Kripke hacia `core.collections.graph.Edge<World, ()>`.

### Valuaciones {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Use `world_fact` para asignar un valor de verdad a un átomo en un mundo en
particular. Un hecho ausente se evalúa como `false`.

### Fórmulas {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // átomo proposicional p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — necesariamente
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — posiblemente

// Constructores inteligentes — envuelven a los hijos en Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Evaluación {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` es verdadera en `w` si y solo si φ es verdadera en **todo** mundo
  alcanzable desde `w`.
- `◇φ` es verdadera en `w` si y solo si φ es verdadera en **algún** mundo
  alcanzable desde `w`.

### Clases de marcos {#frame-classes}

| Clase | Axioma         | Restricción de accesibilidad                         |
|-------|----------------|------------------------------------------------------|
| K     | (ninguno)      | Sin restricción — lógica modal base.                 |
| D     | □p → ◇p        | Serial — todo mundo ve al menos un mundo.            |
| T     | □p → p         | Reflexiva — todo mundo se ve a sí mismo.             |
| B     | p → □◇p        | Simétrica.                                           |
| 4     | □p → □□p       | Transitiva. S4 = T + 4.                              |
| 5     | ◇p → □◇p       | Euclídea.                                            |
| S5    | (T + B + 4)    | Relación de equivalencia — universal.                |

El verificador de capacidades de Verum utiliza **S4** para razonar sobre
evidencia que crece de manera monótona.

### Ejemplo {#example}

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

## Lógica lineal — `linear.vr` {#linear-logic-linear-vr}

### Conectivos {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // átomo proposicional
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — conjunción multiplicativa ("MTensor" para evitar colisión con `math.tensor.Tensor`)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — disyunción multiplicativa
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — conjunción aditiva ("elegir uno")
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — disyunción aditiva ("uno de")
    | OfCourse { inner: Heap<LinForm> }                                // !A      — exponencial (reutilizable)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — dual exponencial
    | One                                                               // 1       — unidad multiplicativa
    | Bottom                                                            // ⊥       — unidad de ⅋
    | Top                                                               // ⊤       — unidad de &
    | Zero                                                              // 0       — unidad de ⊕
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — negación involutiva
```

---

## Constructores inteligentes {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Conectivo derivado: A ⊸ B := A^⊥ ⅋ B (implicación lineal)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Predicados {#predicates}

```verum
// Verdadero si y solo si f es OfCourse (!A), WhyNot (?A) o Top (⊤) — admite
// tanto debilitamiento como contracción en lógica lineal clásica.
public fn is_unrestricted(f: LinForm) -> Bool;

// Delega en is_unrestricted(f); clasifica las mismas tres formas.
public fn is_weakenable(f: LinForm) -> Bool;
```

Por defecto, una proposición es **lineal** (debe usarse exactamente una vez).
En `core.logic.linear`, tanto `is_unrestricted` como `is_weakenable` devuelven
`true` para las mismas tres formas:
- `!A` (`OfCourse`) — modalidad exponencial que admite debilitamiento y contracción.
- `?A` (`WhyNot`) — modalidad exponencial dual que admite debilitamiento y contracción.
- `⊤` (`Top`) — verdad aditiva, que absorbe cualquier contexto circundante.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), los átomos simples y todos los demás
conectivos devuelven `false`.

---

## Dualidades de De Morgan {#de-morgan-dualities}

La lógica lineal posee una dualidad perfecta mediante `(·)^⊥`:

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

## Normalizador a FNN y utilidades estructurales {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` reescribe toda fórmula a **forma normal de negación** — cada
  constructor `Dual` envuelve únicamente un `Atom`; cualquier otro conectivo
  aparece con argumentos positivos (no dualizados). La función aplica las
  reescrituras de De Morgan y de involutividad anteriores. Es idempotente:
  `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` es el predicado de poscondición.
- `lin_eq` es la igualdad **estructural** sobre el árbol de constructores
  (`LinForm` no tiene ligadores). Para equivalencia semántica, normalice primero
  ambos lados con `lin_to_nnf`.
- `lin_size` cuenta los conectivos que no son hojas (cada conectivo binario
  aporta 1; cada modalidad unaria aporta 1; los átomos y las unidades aportan
  0). Úsela como métrica de terminación en búsquedas de demostraciones.
- `lin_atom_count` — número de hojas `Atom`.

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

## Validez en marcos y predicados de correspondencia de axiomas (Kripke) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // axioma D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // axioma T
public fn is_transitive(f: KripkeFrame) -> Bool;   // axioma 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // axioma B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // axioma 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame` y `semantically_equivalent` toman prestados la
fórmula y el modelo (`&KripkeFrame`, `&Valuation`, `&ModalForm`), de modo que la
misma fórmula puede comprobarse en distintos mundos y compararse con otras
fórmulas. La igualdad estructural (`PartialEq` / `Eq` sobre `ModalForm`) compara
los operadores, los átomos y los hijos ordenados. La equivalencia semántica
comprueba los valores de verdad en todos los mundos del modelo proporcionado.

`valid_in_frame` eleva la evaluación por mundo `evaluate` a un juicio a nivel
de marco («se cumple en todo mundo»). Los predicados de propiedades de marco
(`is_serial`, `is_reflexive`, `is_transitive`, `is_symmetric`, `is_euclidean`
e `is_s5`) reciben `KripkeFrame` por valor y corresponden a los axiomas modales
de la tabla anterior: comprobar `is_s5(f)` (reflexivo, transitivo y simétrico)
identifica un modelo S5.

---

## Lógica de separación — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` expone la superficie proposicional para razonar sobre
la forma del montón: montón vacío (`emp`), punto único (`addr ↦ value`),
conjunción separadora (`P ∗ Q`), conjunción estable sobre el montón (`P ∧ Q`),
proposiciones puras, predicados nombrados, ternas de Hoare y niveles de
capacidad de montón.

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

- `can_read` devuelve `true` para `Read`, `Write` y `Own`, y `false` para
  `NoCap`. `can_write` devuelve `true` solo para `Write` y `Own`.
- `is_pure` devuelve `true` para `HeapPredicate.Pure` y recursivamente para
  `HeapPredicate.And` cuando ambos operandos son puros.
- `linear_to_separation` es actualmente un marcador (*stub*) que siempre
  devuelve `Maybe.None`.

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

## Conexión con el sistema de tipos de Verum {#connection-to-verum-s-type-system}

- **Tipos afines** (`type affine T is …`) corresponden a proposiciones sin
  modalidades `!`/`?` pero con debilitamiento (pueden descartarse).
- **Tipos lineales** (`type linear T is …`) corresponden a proposiciones
  lineales estrictas (exactamente una vez).
- **Tipos de sesión** se codifican como proposiciones de lógica lineal: `Send`
  se convierte en `!`, `Recv` se convierte en `?`, `Offer` se convierte en `&`,
  y `Select` se convierte en `⊕`.
- **Capacidades de contexto** (`Database with [Read]`) utilizan el orden de
  subconjuntos inducido por el conectivo `&` de la lógica lineal.

---

## Ejemplo {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Un recurso que puede leerse o escribirse, pero solo una vez.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Equivalente en Verum a:
    //   Database with [Read] & Database with [Write]

    // Su dual: ReadDB^⊥ ⊕ WriteDB^⊥
    // ("promesa de atender una solicitud de lectura o de escritura")
    let _req = lin_dual(read_or_write);
}
```

---

## Véase también {#see-also}

- **[concurrencia → tipos de sesión](/es/docs/stdlib/concurrency#session-types-session-vr)** — la lectura en lógica lineal de los protocolos de canal.
- **[Lenguaje → tipos → afines](/es/docs/language/types#affine-types)** — los modificadores `affine` / `linear` a nivel de usuario.
