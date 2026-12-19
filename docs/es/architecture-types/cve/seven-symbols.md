---
sidebar_position: 4
title: "CVE — Siete símbolos canónicos"
description: "La taxonomía de siete glifos que clasifica todo artefacto de Verum: [T] [D] [C] [P] [H] [I] [✗]."
slug: "/es/docs/architecture-types/cve/seven-symbols"
locale: "es"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "138b2024c505d090"
---

# CVE — Siete símbolos canónicos {#cve-seven-canonical-symbols}

## Autoaplicación CVE del documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Some(ExecutabilitySense.StructuralReadiness),
    self_reference: None,
}
```

`Lifecycle`: `[D]` Definición (los siete glifos se definen aquí; los
sitios descendentes usan las definiciones). Anclaje cruzado:
`pin_lifecycle_seven_glyphs_canonical` en.

Todo artefacto de Verum porta exactamente uno de los siete estados
canónicos CVE, expresado como un glifo de un solo carácter. Los glifos
cumplen una función estructural en los informes de auditoría, en la
primitiva ATS-V [`Lifecycle`](../primitives/lifecycle.md) y en los
diagnósticos emitidos por el linter y el LSP.

Los siete cubren *todas* las celdas productivas de la
[tabla de verdad CVE](./seven-configurations.md). Las configuraciones
que no aparecen en la tabla no se omiten: son inalcanzables en la
práctica (una afirmación «verificable pero no constructiva» no es
estable).

## 1. La taxonomía de un vistazo {#1-the-taxonomy-at-a-glance}

| Glifo | Nombre de variante | C | V | E | Resumen de una línea |
|-------|--------------------|---|---|---|----------------------|
| `[T]` | Theorem | ✓ | ✓ | ✓ | Cierre completo — demostrado, ejecutable, la afirmación más sólida. |
| `[D]` | Definition | ✓ | trivial | ✓ | Frontera fijada por decreto; nada que demostrar. |
| `[C]` | Conditional | cond. | cond. | cond. | Demostrado bajo las hipótesis enumeradas. |
| `[P]` | Postulate | ✓ | externo | ✓ | Aceptado mediante cita externa. |
| `[H]` | Hypothesis | parcial | ausente | ausente | Especulativo, con un plan de maduración. |
| `[I]` | Interpretation | ausente | ausente | ausente | Únicamente descriptivo; estado transicional. |
| `[✗]` | Retracted | n/a | n/a | n/a | Retirado; registro conservado como ejemplo negativo. |

Un octavo estado separado — `Obsolete` (renderizado `[O]` en código) —
es la variante heredada de ATS-V para «obsoleto, programado para
eliminación». Es *menos* estricto que `[✗]` Retracted: el artefacto aún
funciona, pero se espera que sea reemplazado. El código nuevo debe
preferir `[✗]` para retiros deliberados.

### 1.1. Los tres sentidos de E (ejecutabilidad) {#three-senses-of-e}

El eje CVE-E desambigua tres sentidos operacionalmente distintos de
«ejecutable» — véase [tres ejes §3.0](./three-axes.md#three-senses)
para la desambiguación canónica:

| Sentido | Significado | ¿Canónico para E? |
|---------|-------------|-------------------|
| **Disposición estructural** | El artefacto admite una representación funcional desplegable en un entorno adecuado | ✓ — ESTE ES el eje E |
| **Ejecución actual** | El artefacto se está ejecutando actualmente en producción | más fuerte — caracteriza la madurez L0, NO el eje E |
| **Crónica post-factum** | Historia acumulada de ejecuciones pasadas | material para la crónica de antifragilidad §15, NO el eje E |

La enumeración del lado de Verum `ExecutabilitySense`
(`core/architecture/types.vr:532`) expone los tres; el anclaje de
solidez `executability_sense_canonical_unique`
(`core/architecture/types.vr:1364`) garantiza que exactamente uno
(`StructuralReadiness`) ancle a CVE-E. Confundir los sentidos es una
colisión de registro y produce defectos silenciosos en la crónica de
auditoría (la auditoría lee «ejecutable» pero el artefacto no es
desplegable, o viceversa).

La taxonomía de siete símbolos trata E en el sentido de **disposición
estructural**: un `[T]` Theorem requiere que el artefacto sea
desplegable, no meramente «en ejecución hoy» o «ejecutado ayer».

## 2. El poset de Lifecycle {#2-the-lifecycle-poset}

Los siete símbolos forman un orden parcial bajo «rango». El antipatrón
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
utiliza este orden para rechazar citas que van desde un artefacto de
rango alto hacia un artefacto citado de rango estrictamente inferior.

```text
  rango 6  [T] Theorem ────────────────────────────────────────────────────────┐
                                                                               │
  rango 5  [D] Definition ── [C] Conditional ── (pares)                        │
                                                                               │
  rango 4  [P] Postulate                                                       │
                                                                               │
  rango 3  Plan (heredado de ATS-V — comprometido pero no construido)          │
                                                                               │
  rango 2  [H] Hypothesis                                                      │
                                                                               │
  rango 1  [I] Interpretation                                                  │
                                                                               │
  rango 0  [✗] Retracted ── [O] Obsolete ── (pares)                            │
                                                                               │
   ↑ un artefacto de rango alto PUEDE citar a un artefacto de rango alto ──────┘
   ↓ un artefacto de rango alto NO DEBE citar a un artefacto de rango bajo
```

El poset no es un orden total: `[D]` y `[C]` son pares (rango 5), y
`[✗]` y `[O]` son pares (rango 0). El poset se preserva a través de
importaciones, montajes (`mount`) y aristas `composes_with`. Un cog
`[T]` que cite un cog `[H]` produce un diagnóstico en tiempo de
compilación `LifecycleRegression` con el nombre del cog citante, el
nombre del cog citado y la diferencia de rango.

## 3. Especificación glifo por glifo {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Theorem — cierre CVE completo {#3-1-t-theorem-full-cve-closure}

**Variante:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — los tres ejes positivos.

**Constructor:** explícito, computable, de primera clase.
**Comprobación:** algorítmica, acotada, comprobable por el núcleo.
**Ejecutable:** se extrae a código ejecutable sin respaldo de
verificación en tiempo de ejecución.

**Cuándo usarlo:** el artefacto está completamente demostrado, la prueba
es recomprobada por el núcleo confiable y el comportamiento en tiempo de
ejecución coincide con la especificación. La afirmación más sólida que
Verum puede hacer. Un cog `Theorem` *puede* citarse desde cualquier otro
ciclo de vida, puede extraerse a cualquier destino y es el único ciclo
de vida adecuado para el etiquetado «crítico para la seguridad».

**Ejemplo resuelto:**

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Some(plaintext))
{ … }
```

La decoración `@verify(certified)` descarga la postcondición con dos
adaptadores de resolvedores concordantes, exporta un certificado de
prueba y lo vuelve a comprobar a través del núcleo. La anotación
`Lifecycle.Theorem("v1.0")` fija este hecho en la capa arquitectónica.

### 3.2 `[D]` Definition — frontera por decreto {#3-2-d-definition-boundary-by-fiat}

**Variante:** `Lifecycle.Definition`

**CVE:** C ∧ trivial ∧ E — constructor presente, comprobación trivial
(las definiciones no tienen contenido que verificar), ejecutable en el
sentido trivial (las definiciones se reducen a sí mismas).

**Cuándo usarlo:** el artefacto establece una *frontera*: una
declaración de tipo, una entrada de ontología de capacidades, una
constante fundacional. No hay ningún teorema que demostrar; la
definición *es* el contenido.

**Ejemplo resuelto:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` define qué significa ser una URL de base de datos en esta
base de código. No hay ningún teorema que demostrar sobre la definición
misma; el código descendente que produzca un `DatabaseUrl` debe
satisfacer el refinamiento, pero el estado CVE de la definición es `[D]`.

### 3.3 `[C]` Conditional — demostrado bajo hipótesis {#3-3-c-conditional-proven-under-hypotheses}

**Variante:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *en relación con las condiciones enumeradas*.
Fuera de las condiciones, el artefacto está indefinido; dentro de
ellas, se lee como un `[T]` Theorem.

**Cuándo usarlo:** la prueba se apoya en supuestos que el artefacto no
descarga por sí mismo — típicamente restricciones de capacidad,
invariantes de entorno o afirmaciones de solidez externas. Las
condiciones se enumeran literalmente para que los auditores descendentes
puedan verificarlas en el sitio de llamada.

**Ejemplo resuelto:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

La corrección de la función está condicionada a que `fs.realpath`
devuelva una ruta canónica, una propiedad que el sistema operativo
circundante debe garantizar al programa. Los auditores verifican las
condiciones externamente; el artefacto en sí es `[C]`.

### 3.4 `[P]` Postulate — aceptado mediante cita {#3-4-p-postulate-accepted-via-citation}

**Variante:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ externo ∧ E — constructor presente, comprobación delegada a
una base confiable externa, ejecutable.

**Cuándo usarlo:** el artefacto se acepta *sin* una prueba interna, con
base en una cita externa: un artículo revisado por pares, un corpus de
pruebas publicado o un axioma de descarga del núcleo. La cita es
obligatoria y legible por máquina.

**Ejemplo resuelto:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Univ-Ascent"
    ),
)
@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
module my_app.universe.bridge;
```

El cog declara que su contenido descansa sobre la regla
`K-Universe-Ascent` del núcleo, que a su vez es aceptada por la base
confiable. Las auditorías enumeran cada `[P]` y confirman que la cita
existe en el inventario de axiomas del marco.

### 3.5 `[H]` Hypothesis — especulativo con un plan {#3-5-h-hypothesis-speculative-with-a-plan}

**Variante:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C-parcial ∧ V-ausente ∧ E-ausente — la formulación puede estar
presente, pero sin comprobación ni forma ejecutable.

**Cuándo usarlo:** el artefacto es una *apuesta* que realiza el equipo —
formulada, graduada por confianza (`Low` / `Medium` / `High`), pero ni
demostrada ni implementada. Un artefacto `[H]` DEBE portar un plan de
maduración; una hipótesis sin plan es candidata para
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).

**Ejemplo resuelto:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

El cog se encuentra en diseño activo. El código de producción NO DEBE
citarlo; llamar a `[T]` desde `[H]` es `AP-009 LifecycleRegression`.

### 3.6 `[I]` Interpretation — únicamente descriptivo {#3-6-i-interpretation-descriptive-only}

**Variante:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** C-ausente ∧ V-ausente ∧ E-ausente — ninguno de los tres ejes
está presente. El artefacto existe *únicamente* como prosa descriptiva.

**Cuándo usarlo:** *transicional* — el artefacto se ha redactado, pero
aún no se ha rearticulado en ninguno de los estados superiores. Los
corpus maduros DEBEN contener cero entradas `[I]`.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
marca cualquier anotación `[I]` sobre un cog declarado en modo
`strict: true`; el diagnóstico obliga al autor a actualizar (`[H]` con
un plan, o `[C]` con condiciones, o superior) o a eliminar la
anotación.

**Por qué existe en absoluto:** durante la exploración arquitectónica
temprana, algunos artefactos se redactan antes de realizar cualquiera de
los mecanismos C/V/E. Nombrar el estado `[I]` en lugar de «`todo`»
obliga al equipo a madurarlo explícitamente o retirarlo explícitamente:
no existe un camino silencioso desde `[I]` hacia «en producción».

### 3.7 `[✗]` Retracted — retirado {#37-retracted--withdrawn}

**Variante:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** no aplicable — el artefacto ha sido retirado.

**Cuándo usarlo:** un artefacto declarado previamente ha sido refutado,
declarado obsoleto o reemplazado. El registro se conserva como un
*ejemplo negativo* en la crónica de auditoría, pero ningún código nuevo
puede citar un `[✗]`.

Una anotación `[✗]` DEBE portar:

1. Un `reason` — ¿por qué fue retirado? (refutado, reemplazado,
   eliminado del alcance, etc.)
2. Un `replacement` opcional — el nombre canónico del artefacto que lo
   sustituye, si existe.

Citar un cog `[✗]` produce un error en tiempo de compilación
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. Las variantes heredadas `Plan` y `Obsolete` {#4-the-legacy-plan-and-obsolete-variants}

Existen dos variantes adicionales de `Lifecycle` por compatibilidad
retroactiva:

- **`Plan(target_completion: Text)`** — la variante heredada de ATS-V
  para «comprometido pero aún no implementado». Distinta de `[P]`
  Postulate. El código nuevo DEBERÍA preferir `[H]` Hypothesis con un
  atributo `@plan(...)`, o `[D]` Definition con implementaciones
  provisionales.
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** — la variante
  heredada para «obsoleto, programado para eliminación». Distinta de
  `[✗]` Retracted: el artefacto aún funciona, pero se espera que sea
  reemplazado. Los artefactos históricos conservan la variante; las
  nuevas obsolescencias deberían preferir `[✗]`.

Los siete glifos canónicos constituyen la taxonomía *principal*; las
variantes heredadas existen únicamente para la migración y se
integrarán en los siete con el tiempo.

## 5. Representación de glifos entre superficies {#5-glyph-rendering-across-surfaces}

| Superficie | Representación de `[T]` Theorem |
|------------|---------------------------------|
| Código fuente (Verum) | `Lifecycle.Theorem("v1.0")` |
| Mensaje de diagnóstico | `[T]` (letra ASCII única) |
| Salida JSON de auditoría | `"lifecycle_glyph": "T", "lifecycle_tag": "theorem"` |
| Texto emergente LSP | `[T] theorem · since v1.0` |
| Cita de regla del núcleo | `K-Theorem(v1.0)` |
| Exportación a Coq | `Theorem … : … . Proof. … Qed.` |
| Exportación a Lean | `theorem …` |

Las representaciones son estables entre versiones. El glifo en sí es un
token estructural — cada entrada del catálogo utiliza la forma canónica
de una sola letra ASCII (`T` / `D` / `C` / `P` / `H` / `I` / `O` / `✗`),
por lo que las canalizaciones de auditoría preservan el glifo
literalmente.

## 6. Acceso programático al glifo CVE de un cog {#6-programmatic-access-to-a-cog-s-cve-glyph}

`verum_kernel.arch::Lifecycle` de Verum expone un método `cve_glyph()`
que devuelve el glifo canónico como `&str` estático. Las herramientas que
consumen informes de auditoría — IDE, bots de revisión de código,
paneles de control — deberían utilizar este método en lugar de rederivar
el glifo a partir de la etiqueta de variante.

```verum
let lifecycle = shape.lifecycle;
print(f"status: {lifecycle.cve_glyph()} ({lifecycle.tag()})");
// status: T (theorem)
```

El reflejo en superficie del lado de Verum es el tipo
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md); el
descriptor de acceso `cve_glyph` se expone mediante el mismo contrato de
atributos.

## 7. Referencias cruzadas {#7-cross-references}

Marcadores de relación según la convención introducida en
[tres ejes §5](./three-axes.md#5-cross-references):

- *marco:* [Tres ejes](./three-axes.md) — ejes ortogonales C/V/E cuyas
  configuraciones producen estos siete glifos.
- *marco:* [Siete configuraciones](./seven-configurations.md) —
  semántica de tabla de verdad subyacente a cada glifo.
- *refinamiento:* [Siete capas](./seven-layers.md) — aplicación
  estratificada del marco CVE entre objeto / prueba / método /
  fundamento / forma / comunicación / marco.
- *refinamiento:* [Higiene de articulación](./articulation-hygiene.md)
  — prohibiciones de registro CVE-L6 sobre la autoaplicación.
- *operacionalización:* [primitives/lifecycle](../primitives/lifecycle.md)
  — la primitiva ATS-V `Lifecycle` que porta estos glifos.
- *operacionalización:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  y [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — antipatrones que consumen el ordenamiento del ciclo de vida.
