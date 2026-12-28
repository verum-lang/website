---
sidebar_position: 18
title: Higiene de articulación
description: "Documentación de Verum: Higiene de articulación."
locale: "es"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/es/docs/verification/articulation-hygiene"
---

# Higiene de articulación {#articulation-hygiene}

> Toda superficie «auto-X» en Verum se factoriza como `(Φ, Φ^κ, t)`,
> donde Φ es un endofuntor explícito, Φ^κ su κ-iteración y t un objeto
> terminal o fijo. El testigo de profundidad bloquea en tiempo de
> compilación el esquema paradójico de Yanofsky sin requerir trucos por
> paradoja.

La Higiene de articulación es la contraparte de sintaxis de superficie
de la comprobación de profundidad [`K-Refine`](trusted-kernel.md) del
núcleo. Mientras que `K-Refine` exige una estratificación estricta de
profundidad de M-iteración a nivel de `CoreTerms`, la Higiene de
articulación eleva la misma disciplina a la sintaxis de superficie de
Verum: todo tipo recursivo, observación correcusiva, celda de camino HIT,
función recursiva o cuerpo de protocolo que contenga `self` debe admitir
una factorización `(Φ, κ, t)`, donde Φ es un endofuntor explícito y κ un
testigo de profundidad.

Esta página es normativa para [VVA](../architecture/verification-pipeline.md)
§13.

---

## Inicio rápido {#quick-start}

Usa tipos envoltorio nominales distintos para preservar los límites conceptuales en lugar de colapsar estratos independientes en enteros sin procesar:

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. Principio (NO-19) {#1-principle-no-19}

El principio de higiene es una única ley de reescritura:

> **NO-19.** Toda forma de superficie en Verum que se nombre a sí misma
> reflexivamente (`Self`, `This`, `Same`, `Own`, el propio nombre del
> tipo en un argumento de constructor, los marcadores `@recursive` /
> `@corecursive`, las variantes de celda de camino de los HITs, la
> sintaxis de cita dentro de `meta`) debe ser reducible a una terna
> `(Φ, Φ^κ, t)` donde:
>
> - **Φ** es un endofuntor *explícito* sobre la categoría portadora;
> - **Φ^κ** es su κ-iteración con κ un ordinal definido (1, ω,
>   ω^op, …);
> - **t** es un objeto terminal o fijo *nombrado* alcanzado por la
>   iteración.

La terna es un *testigo de profundidad*: la existencia de `(Φ, κ, t)`
significa que la autorreferencia atraviesa un número definido de pasos
de M-iteración, y el núcleo puede rechazar cualquier uso reflexivo que
forzaría `dp(self) ≥ dp(carrier) + 1`. Esta es exactamente la desigualdad
que [Yanofsky 2003](https://arxiv.org/abs/math/0305282) demuestra que es
necesaria para el esquema universal de paradojas; bloquearla en la
superficie cierra Russell, Curry, Cantor, Burali-Forti, Tarski, Lawvere,
Girard, diagonales estilo Gödel, Löb, Grelling–Nelson — todas a la vez.

Verum se sitúa aquí entre dos extremos:

- **Coq / Lean / Agda**: prohíben la impredicatividad mediante una
  comprobación estricta de positividad en constructores inductivos y
  luego parchean caso por caso los problemas restantes (el conmutador
  impredicativo `Set`/`Prop` de Coq, la demostración de solidez del
  axioma de cociente de Lean, `--without-K` en Agda). Cada sistema
  internaliza un conjunto *distinto* de bloqueadores de paradojas.
- **Haskell / OCaml**: no bloquean las paradojas en absoluto (System F
  admite tipado de Russell si `forall a. a` está habitado; la solidez
  proviene del tiempo de ejecución).

La postura de Verum: una única regla (`K-Refine` + la Higiene de
articulación como su elevación superficial) cierra todos los esquemas de
paradojas simultáneamente, y el costo de implementación está acotado por
el tamaño de la tabla de factorización de §13.2 — ocho filas.

---

## 2. La tabla de higiene (§13.2) {#2-the-hygiene-table-13-2}

| Forma de superficie | Factorización `(Φ, κ, t)` |
|---|---|
| `Self` (en cuerpo de protocolo) | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| `&mut self` mutable | `(Id_via_write, 1, current)` |
| Inductivo `Rec(...)` en `type T is Base \| Rec(T)` | `(T_succ, ω, least_fp)` |
| Coinductivo `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| HIT `S1` con `Loop() = Base..Base` | `(loop_action, ω, base)` |
| Cita `quote { expr }` (meta) | `(Meta_lift, 1, expr_ast)` |

**Lectura de las ternas.** Cada terna debe leerse así: la forma de
superficie denota el κ-ésimo iterado de Φ aplicado a `t`.

- `(Id, 1, receiver_object)` — la factorización trivial: `self` en un
  cuerpo de protocolo es el receptor, tras una aplicación del funtor
  identidad.
- `(T_succ, ω, least_fp)` — el tipo inductivo es el punto fijo mínimo
  del *funtor sucesor* `T_succ(X) = Base + Rec(X)`, alcanzado tras ω
  iteraciones desde `Base`.
- `(T_prod_A, ω^op, greatest_fp)` — el tipo coinductivo es el punto fijo
  *máximo* (ω^op = construcción de límite inverso) de
  `T_prod_A(X) = A × X`.
- `(loop_action, ω, base)` — una variante de celda de camino HIT
  `Loop() = Base..Base` denota la acción de un lazo `Loop : base = base`
  tras ω iteraciones.
- `(Meta_lift, 1, expr_ast)` — citar una expresión en el metasistema es
  una aplicación de `Meta_lift`, el funtor de promoción de sintaxis a
  AST.

Las factorizaciones importan en dos lugares: **como documentación**
permiten al lector comprender la estructura categórica de cada
construcción; **como disciplina del compilador** proporcionan al núcleo
un κ definido que sustituir en el cálculo `dp` de `K-Refine`.

---

## 3. Aplicación en el compilador {#3-compiler-enforcement}

La higiene se organiza en dos capas — un *informador* que expone el
perfil de un corpus y una *pasada de núcleo* vinculante que convierte
las autorreferencias no factorizables en errores de tiempo de
compilación.

### 3.1 El informador de auditoría {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # Apto para CI
```

El informador recorre cada archivo `.vr` bajo el directorio del manifiesto del
proyecto actual (no se acepta ningún argumento posicional de ruta), inspeccionando
las declaraciones de tipo y función y clasificando cada forma superficial
autorreferencial según la tabla de §13.2. No es vinculante — su objetivo es
exponer el perfil de higiene del corpus para que los autores puedan revisarlo.

Superficies reconocidas:

| Superficie detectada | Clase de higiene | Factorización |
|---|---|---|
| `type T is Base \| Rec(T)` (autorreferencia de ruta) | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)` (autorreferencia genérica) | `inductive` | como arriba |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base` (variante de celda de camino) | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)` (cuerpo newtype) | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

El analizador de recursión es deliberadamente conservador: desciende a
través de `TypeKind::{Path, Generic, Tuple, Array, Slice, Function,
Reference, DependentApp, PathType}` para detectar recursión en cualquier
posición de tipo anidada, pero no sigue alias de tipo. La actitud
conservadora en esta dirección (falsos negativos) es aceptable; la
dirección contraria (sobreseñalización) bloquearía código válido.

**Salida de ejemplo:**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

La salida JSON refleja los mismos datos con `schema_version: 1` para
consumo determinista en CI.

### 3.2 La compuerta estricta de higiene {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

La compuerta estricta promueve la comprobación de higiene de informe informativo
a un fallo vinculante en CI. Recorre cada archivo `.vr` bajo el directorio del
manifiesto del proyecto e inspecciona los cuerpos de las funciones:

1. Se permiten los métodos con un parámetro receptor `self` (donde `self` y las
   proyecciones asociadas como `Self.Item` o `&mut self` están legítimamente
   ligados por la declaración envolvente).
2. Las funciones libres se comprueban recursivamente a lo largo de sus árboles
   de expresiones en busca de ocurrencias crudas y no factorizadas de `self`.
3. Cualquier `self` crudo en el cuerpo de una función libre se reporta con el
   código `E_HYGIENE_UNFACTORED_SELF`, haciendo que `verum audit --hygiene-strict`
   salga con código distinto de cero.

Cuando la higiene estricta está habilitada en CI, las referencias a `self` no
factorizadas hacen fallar la compilación mecánicamente; `--hygiene` proporciona el
perfil informativo complementario sobre superficies inductivas, coinductivas,
HIT, newtype, recursivas y correcusivas.

---

## 4. Ejemplos prácticos {#4-worked-examples}

### 4.1 `Nat` — el inductivo canónico {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

Clasificación del informador: `inductive`, factorización `(T_succ, ω,
least_fp)`. El funtor sucesor `T_succ(X) = 1 + X` tiene su punto fijo
mínimo en ω iteraciones desde `Zero` — la conocida construcción de ℕ
como álgebra inicial de la mónada `maybe`.

En términos de `K-Refine`: `dp(Nat) = 1` (un paso de M-iteración más
allá del universo de sus constructores), de modo que cualquier predicado
sobre `Nat` debe satisfacer `dp(P) < 2` — es decir, `P` vive en
universo ≤ 1. Un predicado como `Nat.eq` vive en universo 0 y satisface
la desigualdad; el predicado diagonal `λ n. ¬(P_n n)` (estilo Russell)
empujaría `dp(P)` más allá del umbral y es rechazado.

### 4.2 `Stream<A>` — el coinductivo canónico {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

Clasificación del informador: `coinductive`, factorización `(T_prod,
ω^op, greatest_fp)`. El funtor `T_prod_A(X) = A × X` tiene su punto fijo
máximo como límite inverso — el dual categórico del caso inductivo. La
productividad (cada paso de observación termina) es el lado de
correcusión de `K-Refine`.

### 4.3 `S1` — un círculo (HIT) {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

Clasificación del informador: `higher-inductive`, factorización
`(path_action, ω, base)`. La variante de celda de camino `Loop() =
Base..Base` denota la acción de un lazo en el portador — el contenido
homotópico que distingue un HIT de un tipo inductivo ordinario. La
factorización κ = ω indica que son admisibles iteraciones arbitrarias
de la acción del lazo (`Loop ∘ Loop ∘ Loop = Loop` en homotopía).

### 4.4 Funciones `@recursive` y `@corecursive` {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` se factoriza como `(unfold_f, ω, fix_f)` — despliegue
explícito de la función hasta su punto fijo. `@corecursive` se factoriza
dualmente como `(corec_g, ω^op, fix_g)`. El atributo es el marcador de
superficie que el informador clasifica; la pasada del núcleo comprueba
además la terminación / productividad dentro del cuerpo.

---

## 5. Relación con otros sistemas {#5-relation-to-other-systems}

| Sistema | Cómo bloquea el esquema paradójico de Yanofsky |
|---|---|
| Coq | Comprobación estricta de positividad en `Inductive`; conmutador de `Prop` impredicativo; revisión de solidez por axioma (`Acc` para recursión bien fundada). |
| Lean 4 | Positividad estricta; solidez del axioma de cociente integrada en el núcleo; sin `Type` impredicativo. |
| Agda | Indicador `--without-K`; comprobador de positividad; sin impredicatividad; tipos con tamaño (*sized types*) opcionales. |
| Idris 2 | Teoría de Tipos Cuantitativa; el comprobador de totalidad rechaza la correcusión no productiva. |
| F* | Subtipos de refinamiento con descarga SMT; sin soporte nativo de HIT. |
| Verum (este) | Regla única del núcleo `K-Refine` (`dp(P) < dp(A) + 1`) + Higiene de articulación como su elevación superficial. La tabla §13.2 es la enumeración *completa* de formas superficiales autorreferenciales; cada forma se mapea a una terna que el núcleo puede sustituir en la comprobación de profundidad. |

La compensación que hace Verum es *uniformidad frente a amplitud*: una
única regla cubre todas las formas de paradoja, al costo de exigir que
toda construcción autorreferencial tenga una entrada en §13.2. Las
nuevas construcciones autorreferenciales requieren una extensión de la
tabla de higiene antes de poder ser válidas en sintaxis de superficie.

---

## 6. Dónde buscar en el código fuente {#6-where-to-look-in-the-codebase}

| Superficie | Origen |
|---|---|
| Informador — `verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_with_format`) |
| Compuerta estricta — `verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_strict_with_format`), controlada mediante `crates/verum_cli/src/commands/audit_gate.rs` |
| Diagnóstico `E_HYGIENE_UNFACTORED_SELF` | `crates/verum_cli/src/commands/audit.rs` |
| Suite de regresión de formas de superficie | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| Primitivas del lado del núcleo | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. Superficie de implementación — las primitivas del lado del núcleo {#7-implementation-surface-the-kernel-side-primitives}

La disciplina de higiene de articulación reside en tres módulos del
núcleo (catalogados en [kernel-module-map](./kernel-module-map.md)):

| Módulo | Rol |
|---|---|
| `verum_kernel::factorisation` | Tipos de datos `FactorisationSystem` + `Factorisation`, predicado decidible `is_orthogonal`, constructor algorítmico `factorise`, `build_epi_mono_factorisation` (HTT 5.2.8.4), `build_n_truncation_factorisation` (HTT 5.2.8.16), `build_localisation_factorisation` (HTT 5.2.7.5), `factorisation_uniqueness`, `closure_under_composition` |
| `verum_kernel::depth` | `m_depth(term)` para profundidad finita de M-iteración (Diakrisis T-2f*); `m_depth_omega(term) -> OrdinalDepth` para profundidad modal con valores ordinales (estratificación transfinita del Teorema 136.T); punto de entrada de regla del núcleo `check_refine_omega` que condiciona la formación de tipos de refinamiento a `md^ω(P) < md^ω(A) + 1` |
| `verum_kernel::truncation` | n-truncamiento `τ_{≤n}` (Lurie HTT 5.5.6) utilizado en la factorización de celda de camino HIT `(loop_action, ω, base)` |

La terna `(Φ, κ, t)` de §1 corresponde directamente a:
- `Φ` ↔ un generador de clase `FactorisationSystem.left_class_name` / `Factorisation.left_factor`,
- `κ` ↔ un valor en forma normal de Cantor de `OrdinalDepth`,
- `t` ↔ un registro `truncation::Truncation` (que porta `level: Ordinal`).

Las pasadas `verum audit --hygiene` y `--hygiene-strict` de la CLI son
recorredores de AST sobre las declaraciones del proyecto que rechazan las
referencias `self` sin factorizar en bruto con `E_HYGIENE_UNFACTORED_SELF`
(por separado de las primitivas internas del núcleo
`verum_kernel::{factorisation, depth, truncation}`).

## 8. Lecturas adicionales {#8-further-reading}

- [Mapa de módulos del núcleo](./kernel-module-map.md) — inventario
  completo de los módulos del núcleo utilizados por esta disciplina.
- [Núcleo confiable](./trusted-kernel.md) — la regla `K-Refine` y su
  metateoría.
- [Introducción a Cubical / HoTT](./cubical-hott.md) — celdas de camino
  HIT, el origen de la factorización `(loop_action, ω, base)`.
- [Axiomas de marco](./framework-axioms.md) — cómo las superficies
  vinculadas a axiomas interactúan con la comprobación de higiene.
- [Torre de reflexión](./reflection-tower.md) — la capa de metasolidez
  fundamentada en MSFS bajo la cual vive la disciplina de higiene.
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
