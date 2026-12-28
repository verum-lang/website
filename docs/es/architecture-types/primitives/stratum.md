---
sidebar_position: 8
title: "Stratum — estrato de admisibilidad lógica"
description: "La primitiva MsfsStratum: el perfil de admisibilidad lógica de un cog (LFnd / LCls / LClsTop / LAbs — constructivo / clásico / clásico+reflexión / absoluto). LAbs es incondicionalmente inadmisible por AFN-T α (AP-011)."
slug: "/es/docs/architecture-types/primitives/stratum"
locale: "es"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — estrato de admisibilidad lógica {#stratum-logical-admissibility-stratum}

Un **stratum** (estrato) en ATS-V es el **perfil de admisibilidad
lógica** de un cog: qué principios de razonamiento está autorizado a
utilizar su contenido y cómo se compone a través del retículo de
estratos. La primitiva stratum responde a *«¿cuánto compromiso lógico
conlleva este cog?»*

:::info{title="Préstamo de nombres — no es la estratificación MSFS de 𝔐"}
Los nombres de variantes `LFnd` / `LCls` / `LClsTop` / `LAbs` proceden
de MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
pero el estrato de ATS-V mide una **cosa distinta**. En MSFS
propiamente dicho, los estratos clasifican objetos del espacio de
módulos `𝔐` **por rol** —`L_Fnd` = fundamentos ricos (R1)–(R5),
`L_Cls` = *clasificadores* (M1)–(M5) (metamarcos como ∞-cosmos o
Fundamentos Univalentes, no «sistemas clásicos»), `L_Cls^⊤` =
clasificadores maximales—, mientras que el estrato de ATS-V gradúa el
*compromiso de razonamiento* de un cog: constructivo → clásico →
clásico + reflexión → absoluto. Ambas escalas solo se tocan en la cima:
`LAbs` es inadmisible aquí *porque* AFN-T demuestra allí que
`L_Abs = ∅`. Para la coordenada MSFS fiel al artículo de un teorema,
véase [Coordenada MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Cuatro estratos, en orden creciente de compromiso lógico:

| Estrato | Etiqueta (`stratum_tag`) | Lectura | Admisibilidad (`stratum_is_admissible`) |
|---------|--------------------------|---------|-----------------------------------------|
| **`LFnd`** | `"l_fnd"` | Nivel fundacional — contenido base constructivo | `true` (predeterminado) |
| **`LCls`** | `"l_cls"` | Nivel clásico — principios de razonamiento clásico | `true` |
| **`LClsTop`** | `"l_cls_top"` | Nivel clásico superior — razonamiento clásico con reflexión de nivel superior | `true` |
| **`LAbs`** | `"l_abs"` | Nivel absoluto — cuantificación absoluta / reflexiva | `false` — **incondicionalmente inadmisible** por AFN-T α (Teorema MSFS 5.1) |

## 1. ¿Por qué una estratificación? {#1-why-a-stratification}

La disciplina MSFS aborda una cuestión fundamental en los fundamentos
formales: a medida que se asciende en fuerza de teoría de la
demostración, se adquieren principios de razonamiento más potentes, pero
también compromisos metateóricos más fuertes. La estratificación
explícita mantiene el contenido fuerte *direccionable* a la vez que
impide que una afirmación sin cualificar alcance la frontera absoluta
imposible.

`MsfsStratum` en Verum convierte esta estratificación en un concepto de
primera clase. El estrato de un cog se declara en
`@arch_module(stratum: ...)` y se hace cumplir mediante
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
y el invariante de corpus [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

## 2. Los cuatro estratos en detalle {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — fundacional {#2-1-lfnd-foundational}

El nivel base. El contenido aquí:

- Utiliza razonamiento constructivo sin axiomas clásicos (LEM, AC).
- Es admisible bajo todo perfil de `Foundation`.

Este es el estrato predeterminado en `shape_default_for_unannotated()`.
La mayoría de los cogs de aplicación y de la biblioteca estándar
permanecen en `LFnd`.

### 2.2 `LCls` — clásico {#2-2-lcls-classical}

El nivel clásico. El contenido aquí:

- Puede utilizar principios clásicos (como LEM o AC).
- Se empareja de forma natural con fundamentos clásicos (`ZfcTwoInacc`,
  `Cic`).
- Bajo fundamentos puramente constructivos (`Hott`, `Cubical`), los
  supuestos clásicos deberían aislarse como condiciones explícitas o
  puentes.

### 2.3 `LClsTop` — clásico con reflexión de nivel superior {#2-3-lclstop-classical-with-top-level-reflection}

El nivel clásico superior añade reflexión de nivel superior —razonar
sobre principios de reflexión en la cima de la escalera admisible—:

- Combina principios clásicos con descargo de torre de reflexión (véase
  [torre de reflexión](../../verification/reflection-tower.md)).
- Es el estrato admisible más alto en ATS-V
  (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — absoluto {#2-4-labs-absolute}

El nivel absoluto representa la cuantificación absoluta sin
restricciones, que AFN-T α (Teorema MSFS 5.1) demuestra que es
uniformemente vacía (`L_Abs = ∅`):

- `stratum_is_admissible(MsfsStratum.LAbs)` devuelve `false`
  incondicionalmente (anclado por `stratum_l_abs_unique_inadmissible()`
  en `core.architecture.types` y `msfs_stratum_l_abs_is_inadmissible` en
  `verum_kernel::arch`).
- Declarar `stratum: MsfsStratum.LAbs` falla incondicionalmente en
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  con severidad `Error` y en el invariante de corpus
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

La variante existe en `MsfsStratum` precisamente para que un intento de
reclamar la frontera absoluta sea representable, analizable y rechazado
de manera determinista por el verificador, en lugar de ignorado en
silencio.

## 3. La comprobación de admisibilidad de estrato {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`) se dispara
con severidad `Error` siempre que un cog declara
`stratum: MsfsStratum.LAbs`:

```verum
// ERROR: dispara ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Resumen de diagnóstico:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

La corrección es siempre seleccionar un estrato admisible de
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` acorde con
la disciplina real de razonamiento del cog.

## 4. Por qué `LAbs` no tiene anulación — auxiliares y composición {#4-why-labs-has-no-override-helpers-and-composition}

A diferencia de las llamadas entre niveles (`@bridge_tier`) o las
costuras entre fundamentos (`@framework(bridge_corpus, ...)`),
`MsfsStratum.LAbs` no admite **ningún** atributo de anulación ni vía de
escape mediante certificado: AFN-T α demuestra que el estrato es vacío,
por lo que tanto la comprobación por cog (`AP-011`) como la comprobación
de corpus completo (`CorpusInvariant.NoLAbsClaim`) lo rechazan
incondicionalmente.

A través de la composición por pares `compose(A, B)` en
`verum_kernel::arch_composition`:

- Si `A.stratum` o `B.stratum` es `LAbs`, la composición se rechaza con
  `AP-011 AbsoluteBoundaryAttempt`.
- En caso contrario, el shape compuesto toma el **ínfimo** (`min`) sobre
  la cadena admisible `LFnd < LCls < LClsTop`: por ejemplo, componer un
  cog `LFnd` con un cog `LCls` produce `LFnd`.

Auxiliares de datos puros en `core.architecture.types` (reflejados en
`verum_kernel::arch::MsfsStratum`):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` para `LAbs`,
  `true` para `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — anclaje de solidez que
  afirma que `LAbs` es la única variante inadmisible.

## 5. Las auditorías de coordenada MSFS y de alineación de fundamentos {#5-the-msfs-coordinate-and-foundation-alignment-audits}

La declaración por cog `(Foundation, MsfsStratum)` de ATS-V trabaja
junto con la maquinaria de coordenada MSFS a nivel de teorema de Verum:

- **`verum audit --arch-corpus`** recorre cada cog anotado, comunica las
  etiquetas `foundation` y `stratum` de cada cog y ejecuta las
  comprobaciones de antipatrones cableadas al corpus —incluidas
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (`LAbs` inadmisible) y
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (discrepancias de fundamentos entre cogs). La comprobación de
  fundamento del cuerpo frente al declarado
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  se ejecuta en `phase_ats_v` del compilador (tenga en cuenta que
  `verum audit --arch-corpus` deja `foreign_foundation_constructs`
  vacío).
- **`verum audit --coord`**, **`--coord-consistency`** y
  **`--no-coord`** calculan y validan la coordenada MSFS a nivel de
  teorema `(Framework, ν, τ)` sobre términos de prueba (véase
  [Coordenada MSFS](../../verification/msfs-coord.md)).

Disciplina recomendada de emparejamiento `(Foundation, Stratum)`:

| Foundation | Stratum | Lifecycle típico |
|------------|---------|------------------|
| `ZfcTwoInacc` | `LFnd` | Cualquier estado admisible (`Definition`, `Conditional`, `Postulate`, `Theorem` con clausura CVE) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` con supuestos clásicos explícitos |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` bajo descargo de torre de reflexión |
| `Hott` / `Cubical` | `LFnd` | Contenido constructivo univalente/cúbico |
| Cualquiera | `LAbs` | **Prohibido** (`AP-011` y `CorpusInvariant.NoLAbsClaim`) |

## 6. Stratum y el patrón de mezcla de registros {#6-stratum-and-the-register-mixing-pattern}

Stratum (`MsfsStratum`) y
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) son
comprobaciones distintas y complementarias:

- **`MsfsStratum`** gradúa el *compromiso de razonamiento lógico* de un
  cog (`LFnd` / `LCls` / `LClsTop` / `LAbs` prohibido), exigido por
  `AP-011` y `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** hace cumplir la prohibición antifilosófica
  de registros de CVE L6
  (`verum_kernel::arch_anti_pattern::check_register_mixing`): los
  teoremas formales no deben citar registros epistémicos prohibidos
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) como
  justificación portante, con independencia del estrato admisible que
  ocupe el cog.

Incluso en `LCls` o `LClsTop`, las justificaciones portantes deben
permanecer estructurales, descargadas por el núcleo o citadas
formalmente mediante `@framework(...)`.

## 7. Comportamiento predeterminado del estrato {#7-default-stratum-behaviour}

Los cogs sin un campo `stratum:` explícito toman por defecto
`MsfsStratum.LFnd` mediante `shape_default_for_unannotated()`. Este es
el nivel admisible más conservador: los cogs permanecen constructivos
por defecto y optan explícitamente por `LCls` o `LClsTop` cuando lo
necesitan.

## 8. Ejemplo desarrollado — proyecto multiestrato {#8-worked-example-multi-stratum-project}

```verum
// Estrato LFnd: código de producción, base constructiva
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// Estrato LCls: contenido clásico utilizado en teoremas clásicos
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// Estrato LClsTop: clásico con reflexión de nivel superior
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

La auditoría de corpus recorre cada cog anotado e imprime su fundamento,
estrato, montajes y recuento de infracciones:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

Una fila por cog, con la columna `Stratum` mostrando la etiqueta
canónica (`l_fnd`, `l_cls`, `l_cls_top`). Pase `--format json` para
inspeccionar o agregar programáticamente el campo `stratum` desde
`target/audit-reports/arch-corpus.json`.

Mantener el grueso de los cogs en `LFnd` es la línea base saludable;
ascender a `LCls` o `LClsTop` debe ser deliberado y explícito.

## 9. Referencias cruzadas {#9-cross-references}

- [Primitiva Foundation](./foundation.md) — el perfil metateórico
  emparejado con Stratum.
- [Primitiva Lifecycle](./lifecycle.md) — la taxonomía CVE de 7
  símbolos.
- [Primitiva Composition](./composition.md) — semántica de ínfimo sobre
  `LFnd < LCls < LClsTop`.
- [Primitiva Corpus](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Antipatrón AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  citas prohibidas de registros epistémicos de CVE L6.
- [Antipatrón AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  la comprobación canónica de admisibilidad de estrato (`stratum ≠ LAbs`).
- [Antipatrón AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  alineación del fundamento declarado frente al cuerpo.
- [Verificación → coordenada MSFS](../../verification/msfs-coord.md)
  — la maquinaria de coordenada MSFS `(Framework, ν, τ)` a nivel de
  teorema.
- [Verificación → torre de reflexión](../../verification/reflection-tower.md)
  — los diagnósticos de la torre de reflexión.
