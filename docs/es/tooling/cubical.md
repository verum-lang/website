---
sidebar_position: 22
title: Catálogo cúbico / HoTT
description: "Documentación de Verum: Catálogo cúbico / HoTT."
locale: "es"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/es/docs/tooling/cubical"
---

# `verum cubical` — Catálogo de primitivas de teoría de tipos cúbica + HoTT {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum es agnóstico respecto a los fundamentos: la lógica clásica, la teoría de tipos cúbica
y HoTT coexisten bajo conmutadores por corpus. Esta página cubre
el **inventario tipado de primitivas** para la capa cúbica / HoTT:
los bloques básicos que el núcleo comprueba y que las pruebas citan
cuando necesitan inducción de caminos, transporte, pegado (`glue`) o univalencia.

## Inicio rápido {#quick-start}

Construye un testigo de reflexividad `refl(x)` de tipo `HottPath<T>(x, x)` desde
`core.math.hott` en un módulo ejecutable:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## Modelo mental {#mental-model}

La teoría de tipos cúbica sustituye la igualdad proposicional por **caminos
tipados**. Un camino entre `x` e `y` en `A` es un objeto tipado de
tipo `Path A x y`. Las funciones actúan sobre caminos de manera funtorial (`ap`),
los caminos pueden invertirse (`sym`) y componerse (`trans`), y un
eliminador universal (`J` / inducción de caminos) permite reducir
motivos arbitrarios sobre caminos al caso reflexivo.

Sobre los caminos, la capa cúbica añade:

- **Transporte** (`transp` / `coe` / `subst`) — traslada términos a lo largo de una
  línea de tipos. Primitiva computacional fundamental.
- **Composición** (`hcomp` / `comp`) — rellena el cubo; la
  estructura de fibrancia de Kan que hace que los caminos se comporten bien
  computacionalmente.
- **Pegado (`Glue`)** (`Glue` / `unglue`) — pega tipos parciales a lo largo de una cara.
  Esta es la primitiva que hace que la **univalencia sea constructiva**.
- **Univalencia** (`ua : Equiv A B → Path U A B`) — los tipos equivalentes
  son iguales (en `U`). Derivable constructivamente a partir de `Glue`.

Verum distribuye todo esto como un único catálogo tipado; el IDE, la documentación y la CI
consumen los mismos datos.

## Referencia de subcomandos {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Lista cada entrada del catálogo con un resumen de su semántica en una línea.
`--category` filtra por grupo conceptual; los valores válidos son
`identity`, `path_ops`, `induction`, `transport`, `composition`,
`glue`, `universe`.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

Documentación estructurada completa de una única primitiva: signatura, semántica,
ejemplo canónico, reglas de cómputo en las que participa y un
ancla de documentación estable.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Alias: `transport` → `transp`, `ua` → `univalence`, `J` /
`path_induction` → `j_rule`, `coercion` → `coe`, etc. Los nombres desconocidos
producen una salida distinta de cero.

### `rules` {#rules}

El inventario completo de reglas de cómputo: toda regla de reducción que
documenta el catálogo. El catálogo documenta **32 reglas canónicas** que cubren
identidad (`path-refl`, `path-J`, `path-J-refl-elim`), operaciones sobre caminos (`sym-sym-id`,
`sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), transporte (`transp-const`,
`transp-fill`, `coe-uncurry`, `subst-refl`), composición (`hcomp-id-when-empty-system`,
`comp-collapses-to-hcomp`), pegado (`glue-on-true-face`, `glue-on-false-face`,
`glue-equiv`, `unglue-glue`), equivalencia (`equiv-id`, `equiv-trans`, `equiv-sym`)
y univalencia (`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`).

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

Analiza y valida una fórmula de cara CCHM: las condiciones de contorno
que dirigen `hcomp` / `comp` / `Glue`.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

El analizador acepta la gramática Unicode canónica (`∧` / `∨` /
`⊤` / `⊥`) y alternativas ASCII (`/\` / `\/` / `top` / `bot` /
`and` / `or`). Precedencia: `∧` enlaza con mayor fuerza que `∨`; los paréntesis
anulan la precedencia. Constantes: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

La salida JSON entrega el AST analizado + renderizado canónico + variables
libres, útil para integraciones de IDE que necesitan inspeccionar programáticamente la
estructura de contorno del cubo.

## Las 17 primitivas canónicas {#the-17-canonical-primitives}

### Identidad (3) {#identity-3}

- **`path`** — igualdad tipada. `Path A x y` es el tipo de los caminos
  de `x` a `y` en `A`.
- **`path_over`** — camino heterogéneo sobre un camino base. Se utiliza en
  funtorialidad dependiente.
- **`refl`** — reflexividad. `refl A x : Path A x x`.

### Operaciones sobre caminos (4) {#path-operations-4}

- **`sym`** — simetría de caminos. Involutiva: `sym (sym p) ≡ p`.
- **`trans`** — concatenación de caminos. Asociativa; la identidad a izquierda + derecha
  es `refl`.
- **`ap`** — acción funtorial sobre caminos.
- **`apd`** — acción funtorial dependiente.

### Inducción (1) {#induction-1}

- **`j_rule`** (alias: `j`, `path_induction`) — la regla J.
  Inducción de caminos; reduce el eliminador sobre `refl` al caso
  base.

### Transporte (3) {#transport-3}

- **`transp`** (alias: `transport`) — transporte a lo largo de una línea de
  tipos. Primitiva HoTT.
- **`coe`** (alias: `coercion`) — coerción a través de un camino. Definible
  como `transp`.
- **`subst`** — sustitución a lo largo de un camino.

### Composición (2) {#composition-2}

- **`hcomp`** — composición homogénea. Primitiva CCHM que
  impulsa la fibrancia de Kan.
- **`comp`** — composición heterogénea. Generalización de
  `hcomp` sobre una línea variable de tipos.

### Pegado (`Glue`) (2) {#glue-2}

- **`glue`** — pega tipos parciales a lo largo de una cara. La
  primitiva que habilita la univalencia.
- **`unglue`** — destructor para términos `glue`.

### Universo (2) {#universe-2}

- **`equiv`** — tipo de equivalencias tipadas.
- **`univalence`** (alias: `ua`) — `Equiv A B → Path U A B`.
  Derivable constructivamente a partir de `Glue`. `ua-unique` impone la
  unicidad salvo camino canónico.

## Fronteras de implementación {#implementation-boundaries}

La CLI expone el catálogo de primitivas, las reglas de cómputo con nombre y un
analizador de fórmulas de cara con sintaxis Unicode y ASCII, precedencia, paréntesis
y seguimiento de variables libres. Analizar y renderizar una cara no certifica una
prueba cúbica.

Los consumidores de biblioteca pueden usar `FaceFormula::lower_scoped` de
`verum_verification::cubical` para comprobar un alcance explícito de dimensiones y reducirlo
al álgebra de caras canónica del núcleo. Las dimensiones desconocidas se rechazan
antes de la simplificación. La normalización preserva la distinción entre las
dos caras extremas y todo el intervalo.

El núcleo nombrado admite transporte de caminos ordinarios y formación de caminos
dependientes. `CoreTerm::HComp` general, `CoreTerm::Glue` arbitrario y la
eliminación inductiva superior son rechazados por `verum_kernel::infer` hasta que
se implementen sus juicios completos de contorno y coherencia, mientras que
`verum_kernel::total_glue` proporciona reglas derivadas de Glue por isomorfismo estricto
(`TotalGlue`, `PartialGlue`, `GlueCover`) sobre caras totales y recubrimientos parciales
finitos. Las reglas matemáticas del catálogo describen las operaciones cúbicas
completas; no son pruebas de que todas las operaciones estén implementadas
en general. Véase
[fronteras de pruebas cúbicas](/es/docs/verification/cubical-hott#computational-univalence).

## Uso en CI {#ci-usage}

Fije la forma del catálogo para que cualquier commit futuro que añada /
elimine una primitiva sin actualizar a los consumidores aguas abajo falle:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Referencias cruzadas {#cross-references}

- **[Catálogo de tácticas](/es/docs/tooling/tactic-catalogue)** — la
  superficie de combinadores que dirige los cuerpos de prueba; las primitivas cúbicas
  son las operaciones de nivel de núcleo que manipulan las tácticas.
- **[Verificación → cubical-hott](/es/docs/verification/cubical-hott)**
  — la integración en el lado de verificación: cómo participan las primitivas cúbicas
  en `@verify(formal)`.
- **[Generador automático de artículos](/es/docs/tooling/auto-paper)** — cada
  `doc_anchor` de una primitiva se consume para generar hipervínculos estables entre formatos
  en los artículos renderizados.
