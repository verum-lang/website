---
sidebar_position: 6
title: logic
description: "Lógica modal (Kripke) y lógica lineal: la metateoría detrás de los tipos de sesión, las capacidades y los modificadores afines."
status: regression-only
locale: "es"
canonicalId: "stdlib/logic"
canonicalSha256: "82bdd1dc9b4588ca"
slug: "/es/docs/stdlib/logic"
---

# `core.logic` — Lógica modal y lógica lineal {#core-logic-modal-and-linear-logic}

Álgebras de términos para dos sistemas lógicos utilizados como metateoría de Verum:

- **Lógica modal de Kripke** (`kripke.vr`) — mundos, accesibilidad,
  modalidades `□ / ◇`. Utilizada para razonar sobre propiedades
  dependientes del estado y por el verificador de seguridad y capacidades.
- **Lógica lineal** (`linear.vr`) — conectivos multiplicativos, aditivos y
  exponenciales. Utilizada para análisis de linealidad, tipos de sesión y
  modificadores afines y lineales.

La mayor parte del código de usuario nunca importa este módulo directamente.
Los módulos existen para que las *especificaciones* en las que se apoya el
compilador de Verum se expresen en el propio Verum, sean demostrables por el
compilador y estén disponibles para código de usuario intensivo en pruebas
que necesite razonar sobre estos sistemas.

| Archivo     | Contenido                                                           |
|-------------|---------------------------------------------------------------------|
| `kripke.vr` | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate` |
| `linear.vr` | `LinForm` + constructores inteligentes + dualidades + predicados    |

---

## Semántica de Kripke — `kripke.vr` {#kripke-semantics-kripke-vr}

### Marcos {#frames}

```verum
public type World       is { id: Text };
public type KripkeEdge  is { from: World, to: World };
public type KripkeFrame is { worlds: List<World>, edges: List<KripkeEdge> };

// Constructores inteligentes
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

Un **marco de Kripke** es un conjunto de mundos junto con una relación
binaria de accesibilidad. Las fórmulas modales se evalúan **en un mundo**.

### Valuaciones {#valuations}

```verum
public type WorldFact  is { world_id: Text, atom: Text, truth: Bool };
public type Valuation  is { facts: List<WorldFact> };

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
    | Atom    { name: Text }                               // átomo proposicional p
    | Not     { inner: Heap<ModalForm> }                   // ¬φ
    | And     { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Or      { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Implies { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Box     { inner: Heap<ModalForm> }                   // □φ — necesariamente
    | Diamond { inner: Heap<ModalForm> };                  // ◇φ — posiblemente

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

| Clase | Axioma         | Restricción de accesibilidad             |
|-------|----------------|------------------------------------------|
| K     | (ninguno)      | Sin restricción — lógica modal base.     |
| T     | □p → p         | Reflexiva — todo mundo se ve a sí mismo. |
| B     | p → □◇p        | Simétrica.                               |
| 4     | □p → □□p       | Transitiva. S4 = T + 4.                  |
| 5     | ◇p → □◇p       | Euclídea.                                |
| S5    | (T + B + 4)    | Relación de equivalencia — universal.    |

El verificador de capacidades de Verum utiliza **S4** para razonar sobre
evidencia que crece de manera monótona.

### Ejemplo {#example}

```verum
mount core.logic.kripke.{world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate};

let source = world("w0");
let target = world("w1");
let model = frame([source.clone(), target.clone()], [edge(source.clone(), target.clone())]);
let v = valuation([world_fact(&target, "p", true)]);
let atom = modal_atom("p");
let necessary = modal_box(modal_atom("p"));

assert(evaluate(&necessary, &model, &v, &source));
assert(!evaluate(&atom, &model, &v, &source));
assert(evaluate(&atom, &model, &v, &target));
```

---

## Lógica lineal — `linear.vr` {#linear-logic-linear-vr}

### Conectivos {#connectives}

```verum
type LinForm is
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
lin_atom(name: Text) -> LinForm

lin_tensor(a: LinForm, b: LinForm) -> LinForm
lin_par(a: LinForm, b: LinForm) -> LinForm
lin_with(a: LinForm, b: LinForm) -> LinForm
lin_plus(a: LinForm, b: LinForm) -> LinForm

lin_of_course(a: LinForm) -> LinForm
lin_why_not(a: LinForm) -> LinForm

lin_dual(a: LinForm) -> LinForm

// Conectivo derivado
lin_lolli(a: LinForm, b: LinForm) -> LinForm
    // A ⊸ B := A^⊥ ⅋ B  (implicación lineal)
```

---

## Predicados {#predicates}

```verum
public fn is_unrestricted(f: LinForm) -> Bool;
    // true si y solo si f tiene la forma !A — puede duplicarse libremente

public fn is_weakenable(f: LinForm) -> Bool;
    // true si y solo si f tiene la forma !A — puede descartarse libremente
```

Por defecto, una proposición es **lineal** (debe usarse exactamente una vez).
Las modalidades `!` / `?` relajan esta restricción:
- `!A` siempre es reutilizable y descartable.
- `?A` es el dual — el lado de la «promesa».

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
let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
let g = lin_to_nnf(f);
// g ≡ lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
assert(lin_is_nnf(g));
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

Cada llamada toma prestada la fórmula y el modelo, de modo que la misma fórmula
pueda comprobarse en distintos mundos y compararse con otras fórmulas. La
igualdad estructural compara los operadores, los átomos y los hijos ordenados.
La equivalencia semántica comprueba los valores de verdad en todos los mundos
del modelo proporcionado.

`valid_in_frame` eleva la evaluación por mundo `evaluate` a un juicio a nivel
de marco («se cumple en todo mundo»). Los cinco predicados de propiedades de
marco corresponden a los axiomas modales de la tabla anterior: comprobar
`is_reflexive(f) && is_transitive(f) && is_symmetric(f)` es el puente entre
`evaluate` y «este marco es un modelo S5».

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
// Un recurso que puede leerse o escribirse, pero solo una vez.
let read_or_write = lin_with(
    lin_atom("ReadDB"),
    lin_atom("WriteDB"),
);

// Equivalente en Verum a:
//   Database with [Read] & Database with [Write]

// Su dual:
let req = lin_dual(read_or_write);
// = ReadDB^⊥ ⊕ WriteDB^⊥  — "promesa de atender una solicitud de lectura o de escritura"
```

---

## Véase también {#see-also}

- **[concurrencia → tipos de sesión](/es/docs/stdlib/concurrency#session-types-session-vr)** — la lectura en lógica lineal de los protocolos de canal.
- **[Lenguaje → tipos → afines](/es/docs/language/types#affine-types)** — los modificadores `affine` / `linear` a nivel de usuario.