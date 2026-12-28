---
sidebar_position: 6
title: "Foundation — perfil metateórico"
description: "La primitiva Foundation: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff y CustomFoundation — cada cog declara el perfil fundacional sobre el que descansa su corpus de pruebas."
slug: "/es/docs/architecture-types/primitives/foundation"
locale: "es"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — perfil metateórico {#foundation-meta-theoretic-profile}

Un **fundamento** (`Foundation`) en ATS-V es el perfil metateórico
sobre el que descansa el corpus de pruebas de un cog. La maquinaria de
verificación de Verum admite múltiples fundamentos, y no todo par es
automáticamente compatible: componer dos cogs cuyos fundamentos se
contradicen sin un puente-funtor explícito dispara
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

La primitiva Foundation responde a *«¿bajo qué universo matemático vive
el corpus de pruebas de este cog?»*. Las citas entre fundamentos y los
perfiles fundacionales son auditables mediante
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts` y `verum audit --arch-corpus`.

## 1. La variante Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (nombre, framework_corpus)
```

Seis perfiles canónicos más una vía de escape personalizada (reflejada
en el lado del núcleo como `verum_kernel::arch::Foundation::Custom {
name, framework_corpus }`):

| Foundation | Etiqueta (`foundation_tag`) | Lectura | Uso típico |
|------------|-----------------------------|---------|------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Teoría de conjuntos de Zermelo-Fraenkel + 2 cardinales fuertemente inaccesibles | El valor predeterminado. Las reglas del núcleo de Verum son sólidas bajo este perfil. |
| **`Hott`** | `"hott"` | Teoría de Tipos Homotópica (Fundamentos Univalentes) | Tipos inductivos superiores, equivalencias como igualdad. |
| **`Cubical`** | `"cubical"` | Teoría de Tipos Cúbica | Interpretación computacional de los tipos de camino de HoTT. |
| **`Cic`** | `"cic"` | Cálculo de Construcciones Inductivas | Teoría de tipos dependientes inductivos al estilo de Coq/Rocq. |
| **`Mltt`** | `"mltt"` | Teoría de Tipos de Martin-Löf | El núcleo intuicionista de la teoría de tipos dependientes. |
| **`Eff`** | `"eff"` | Topos Efectivo (*Effective Topos*) | Topos de realizabilidad de Hyland (semántica constructiva de realizabilidad). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Específico del proyecto | Fundamento definido por el usuario que cita un corpus de marco registrado. |

## 2. El valor predeterminado — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Cuando `@arch_module(...)` no especifica un fundamento, el compilador
toma por defecto `Foundation.ZfcTwoInacc`. Este es el fundamento bajo el
cual:

- Las reglas del núcleo de Verum están demostradas sólidas.
- La jerarquía de universos del núcleo de base confiable es
  interpretable.
- Los diagnósticos de reflexión finita de la torre de reflexión se
  descargan.

### Convención de uso de etiquetas {#tag-usage-convention}

El tipo variante `Foundation` tiene siete constructores, mientras que
`ZfcTwoInacc` es la etiqueta estándar en todo `core/`, incluidos
`core/math/hott.vr` y `core/math/cubical.vr`. Esos módulos *exponen*
primitivas de HoTT y cúbicas, pero su propio código fuente `.vr` está
implementado en la metateoría estándar ZFC de Verum.

Las variantes canónicas no ZFC (`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)
se reservan para cogs cuya propia semántica `.vr` requiere los axiomas
de ese fundamento para su solidez. En `verum_kernel::arch_anti_pattern`,
reclamar un fundamento que contradice los axiomas citados corresponde a
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(actualmente ejercitado en pruebas/sondas del núcleo;
`foundation_forgeries` todavía no lo pueblan `phase_ats_v` ni
`verum audit --arch-corpus`).

## 3. Tabla de compatibilidad de fundamentos {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)` (espejo de
`verum_kernel::arch::Foundation::directly_subsumed_by`) reconoce
únicamente la identidad más dos inclusiones canónicas asimétricas sin
puente explícito:

| `src` | `target` | Justificación |
|-------|----------|---------------|
| `F` | `F` (cualquier `F` canónico) | Identidad (reflexividad) |
| `Mltt` | `Cic` | CIC subsume la Teoría de Tipos de Martin-Löf (MLTT + familias inductivas) |
| `Hott` | `Cubical` | La Teoría de Tipos Cúbica subsume Book HoTT |

`foundation_directly_subsumed_by` es deliberadamente **asimétrica**:
`foundation_directly_subsumed_by(Cic, Mltt)` es `false`, y
`foundation_directly_subsumed_by(Cubical, Hott)` es `false` (anclado por
`foundation_canonical_inclusions_hold()` en `core.architecture.types`).

Al componer dos cogs `A` y `B`, `check_foundation_drift` (`AP-005`),
`compose(A, B)` y `CorpusInvariant.FoundationConsistency` aceptan el par
si y solo si `A.foundation == B.foundation` o existe subsunción directa
en cualquiera de las dos direcciones (`Mltt ↔ Cic`, `Hott ↔ Cubical`).
Todos los pares entre paradigmas —como `ZfcTwoInacc ↔ Hott`,
`ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt`, o cualquier par que involucre
`CustomFoundation`— requieren un puente-funtor explícito.

## 4. Puentes entre fundamentos — `@framework(bridge_corpus, ...)` y `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Cuando dos cogs en fundamentos incompatibles necesitan componerse, ATS-V
documenta la costura entre fundamentos a través de dos superficies de
atributos:

1. **Marcador de cita en el axioma o teorema puente** mediante
   `@framework(bridge_corpus, "...")`:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Declaración de puente a nivel de corpus** mediante
   `@arch_corpus(foundation_bridges: [...])` (analizado por
   `verum_kernel::arch_parse::parse_arch_corpus`, que actualmente no
   tiene llamadores en el compilador/CLI fuera de las pruebas unitarias
   del núcleo):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Nota sobre el cableado actual del verificador:

- `@framework(bridge_corpus, "...")` aflora en
  `verum audit --framework-axioms` y
  `verum audit --foundation-profiles` como parte de la frontera de
  confianza legible por máquina del proyecto, haciendo explícito el
  teorema de interpretación para los auditores.
- Ni `check_foundation_drift` (`AP-005`) ni
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  suprimen hoy pares de fundamentos incompatibles en función de
  `foundation_bridges` o `@framework(bridge_corpus, ...)`; la supresión
  automática consciente de puentes todavía no está conectada en el
  compilador ni en la CLI.

## 5. Por qué importan los fundamentos — consecuencias para la solidez {#5-why-foundations-matter-soundness-consequences}

Dos razones por las cuales ATS-V rastrea explícitamente los fundamentos
en lugar de admitir composiciones arbitrarias entre fundamentos:

### 5.1 Fundamentos distintos tienen axiomas incompatibles {#5-1-different-foundations-have-incompatible-axioms}

El axioma de univalencia de Voevodsky vale en `Hott` y `Cubical`, pero
es incompatible con UIP (unicidad de pruebas de identidad) en entornos
clásicos `MlttUip` / `Cic`. Componer un cog dependiente de la
univalencia con un cog dependiente de UIP sin aislamiento ni puente
explícito deriva una contradicción.

La primitiva Foundation impide la composición silenciosa entre
paradigmas, atrapando aristas directas mediante
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) y
cadenas multisalto (`profundidad ≥ 2`) mediante
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019).

### 5.2 Fundamentos distintos tienen jerarquías de universos distintas {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` modela universos mediante dos cardinales fuertemente
inaccesibles (`κ₁ < κ₂`), mientras que `Cic`, `Mltt` y `Hott` portan
disciplinas distintas de cumulatividad y polimorfismo de universos.
Mezclar supuestos de universos entre fundamentos sin una interpretación
explícita produce razonamiento no sólido sobre niveles de universo.

## 6. Auditoría de fundamentos y citas de marco {#6-auditing-foundations-and-framework-citations}

Cuatro opciones de `verum audit` inspeccionan la superficie fundacional
de un proyecto:

- **`verum audit --framework-axioms`** — enumera cada marcador
  `@framework(name, "citation")` adjunto a declaraciones `axiom`,
  `theorem`, `lemma` y `corollary`, agrupado por nombre de marco:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — clasifica cada cita
  `@framework(...)` en su fundamento lógico subyacente
  (`FoundationProfile` en `verum_kernel::foundation_profile`), imprime
  recuentos por fundamento y nombres de marco no resueltos, señala pares
  incompatibles (como UIP ⊥ univalencia) y escribe
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — comprueba los distintos
  nombres de marco citados frente a la matriz conocida de
  incompatibilidades y termina con código distinto de cero ante
  conflictos.
- **`verum audit --arch-corpus`** — comunica la etiqueta
  `@arch_module(foundation: ...)` declarada por cada cog anotado junto
  con las infracciones entre cogs `AP-005` / `AP-019` en
  `target/audit-reports/arch-corpus.json`.

## 7. Fundamentos personalizados {#7-custom-foundations}

Los proyectos que requieren un fundamento fuera de los seis perfiles
canónicos construyen `Foundation.CustomFoundation(name, framework_corpus)`
en el lado de Verum (espejo de `verum_kernel::arch::Foundation::Custom {
name, framework_corpus }`):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Los fundamentos personalizados:

- Portan tanto un `name` legible por humanos como una cita
  `framework_corpus` y devuelven la etiqueta `"custom"` mediante
  `foundation_tag`.
- Son **opacos** para `foundation_directly_subsumed_by`: toda
  composición con otro fundamento requiere un puente explícito.
- Disparan
  [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  cuando se emparejan con `Lifecycle.Theorem(...)` sin un campo
  `declarations.anchoring` explícito (puesto que los fundamentos
  personalizados quedan fuera de los seis perfiles del dominio CHL).

**Limitación del analizador:** `verum_kernel::arch_parse::parse_foundation`
acepta las seis variantes canónicas simples (`ZfcTwoInacc`, `Hott`,
`Cubical`, `Cic`, `Mltt`, `Eff`) en `@arch_module(foundation: ...)`. Los
cogs que operan bajo un fundamento personalizado citan su corpus externo
mediante `@framework(<corpus>, "<citation>")` junto con el valor
programático `Foundation.CustomFoundation(...)`.

## 8. Antipatrones de fundamentos {#8-foundation-anti-patterns}

Cuatro antipatrones hacen cumplir la disciplina de fundamentos a través
de declaraciones, cuerpos y grafos entre cogs:

| Antipatrón | Ámbito | Disparador |
|------------|--------|------------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Composición directa | Componer dos cogs cuyos fundamentos no son ni iguales ni directamente subsumidos (`Mltt → Cic`, `Hott → Cubical`) sin un puente |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Multisalto (`profundidad ≥ 2`) | Una cadena transitiva `composes_with` alcanza un fundamento incompatible sin un puente |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Declaración ↔ cita | El `Shape.foundation` declarado contradice los axiomas de marco citados (predicado del núcleo ejercitado por pruebas/sondas; `foundation_forgeries` todavía no conectado en el compilador/CLI) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Declaración ↔ cuerpo | El cuerpo cita constructos de un fundamento ajeno no subsumido directamente por `Shape.foundation` |

Además, [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
exige que todo cog `[T]` `Theorem` fuera de los seis fundamentos del
dominio CHL declare explícitamente `declarations.anchoring`.

## 9. Ejemplo desarrollado — proyecto multifundamento {#9-worked-example-multi-foundation-project}

Un proyecto que combina un cog de producción fundamentado en ZFC, un cog
de investigación fundamentado en HoTT y un puente de corpus explícito:

```verum
// Cog de producción — fundamentado en ZFC
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Cog de investigación — fundamentado en HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Cog puente — cita explícita de marco
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` enumera el fundamento declarado de cada cog
(señalando los pares entre fundamentos sin puente mediante `AP-005` /
`AP-019`), mientras que `verum audit --framework-axioms` y
`verum audit --foundation-profiles` hacen aflorar la cita portante de
`@framework(bridge_corpus, ...)`. (`@arch_corpus(foundation_bridges: ...)`
es analizado por `verum_kernel::arch_parse::parse_arch_corpus` en
pruebas del núcleo y todavía no está conectado para suprimir `AP-005` en
la CLI.)

## 10. Referencias cruzadas {#10-cross-references}

- [Primitiva Lifecycle](./lifecycle.md) — la taxonomía CVE de 7 símbolos
  que se compone junto con Foundation.
- [Primitiva Stratum](./stratum.md) — el estrato de admisibilidad lógica
  emparejado con Foundation.
- [Shape](./shape.md) — el portador agregado.
- [Antipatrón AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Antipatrón AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Antipatrón AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Antipatrón AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Verificación → axiomas de marco](../../verification/framework-axioms.md)
  — la maquinaria de citas e inventario `@framework(...)`.
- [Verificación → torre de reflexión](../../verification/reflection-tower.md)
  — la jerarquía metateórica en la que participa Foundation.
