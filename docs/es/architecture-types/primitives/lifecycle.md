---
sidebar_position: 5
title: "Lifecycle — taxonomía de 7 símbolos CVE"
description: "Cómo codifica Verum la madurez de cada artefacto arquitectónico: nueve variantes proyectadas sobre los siete glifos canónicos de CVE."
slug: "/es/docs/architecture-types/primitives/lifecycle"
locale: "es"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "c7cc88da55b2c27d"
---

# Lifecycle — taxonomía de 7 símbolos CVE {#lifecycle-cve-7-symbol-taxonomy}

Cada cog de Verum declara su `Shape.lifecycle` — la posición del
artefacto en la
[taxonomía CVE de siete símbolos](../cve/seven-symbols.md). La
declaración es leída por la maquinaria de auditoría, por el *linter*,
por el catálogo de antipatrones del compilador y por la superficie
de doble audiencia que presenta vistas tanto orientadas al
desarrollador como orientadas al auditor.

Esta página es la referencia operacional. Para la historia
conceptual detrás de los siete símbolos, lee
[CVE — Constructivo / Verificable / Ejecutable](../cve/overview.md);
para la tabla canónica de glifos, lee
[CVE — siete símbolos canónicos](../cve/seven-symbols.md). Esta
página presupone ambos.

## 1. La variante Lifecycle {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Nueve variantes: siete de ellas son los glifos canónicos de CVE; dos
(`Plan` y `Obsolete`) son variantes heredadas de ATS-V conservadas
por compatibilidad hacia atrás.

| Variante | Glifo CVE | Rango | ¿Admisible en corpus maduro? |
|----------|-----------|-------|------------------------------|
| `Theorem(since)` | `[T]` | 6 | sí |
| `Definition` | `[D]` | 5 | sí |
| `Conditional(conditions)` | `[C]` | 5 | sí |
| `Postulate(citation)` | `[P]` | 4 | sí |
| `Plan(target_completion)` | (heredada) | 3 | desaconsejada |
| `Hypothesis(confidence)` | `[H]` | 2 | solo con `@plan(...)` |
| `Interpretation(reason)` | `[I]` | 1 | no — marcada en modo estricto |
| `Retracted(reason, repl)` | `[✗]` | 0 | no — citarla produce error |
| `Obsolete(reason, repl)` | (heredada) | 0 | no — reemplazar antes de retirar |

## 2. Lugares de declaración {#2-declaration-sites}

Un cog declara `Lifecycle` exactamente una vez, en el atributo
`@arch_module(...)` sobre su sentencia `module …;`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.checkout;
```

Dos corolarios:

1. **Un Lifecycle por cog.** `Lifecycle` no es un atributo por
   función. La granularidad a nivel de función se expresa mediante
   `@verify(strategy)` (la escala de verificación) y mediante macros
   `@plan(...)` / `@retracted(...)` que envuelven declaraciones
   dentro de un cog por lo demás maduro.
2. **Lifecycle es obligatorio en cogs `strict: true`.** Un cog que
   establece `strict: true` *debe* declarar un `Lifecycle`. El valor
   predeterminado (cuando `strict` se omite o es `false`) trata un
   `Lifecycle` ausente como `Lifecycle.Plan("unspecified")` — un
   valor predeterminado permisivo adecuado para el desarrollo
   exploratorio.

## 3. Ordenación de Lifecycle y disciplina de citas {#3-lifecycle-ordering-and-citation-discipline}

El orden parcial (*poset*) sobre `Lifecycle` es *portante* en el
sistema de tipos. El antipatrón
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
hace cumplir una única regla:

> Un cog con `Lifecycle` de rango R solo puede citar cogs con
> `Lifecycle` de rango ≥ R.

En otras palabras: un cog `[T]` `Theorem` puede citar cogs `[T]`,
`[D]`, `[C]`, `[P]` — pero *no* cogs `[H]`, `[I]`, `[✗]`. La
disciplina garantiza que «los artefactos maduros dependen de
artefactos maduros»; un cog `[T]` que cita un `[H]` `Hypothesis` es
de hecho tan fuerte como un `[H]`, pero el desarrollador afirma que
es `[T]` — el comprobador de tipos rechaza la inconsistencia.

Un escollo frecuente: la regresión *transitiva* de ciclo de vida. Un
cog `[T]` importa un cog `[D]` `Definition` que a su vez importa un
cog `[H]` `Hypothesis`. La relación directa es válida (`[T] → [D]`,
ambos de rango ≥ 5), pero la cadena transitiva revela que `[T]`
descansa en última instancia sobre un `[H]`. El antipatrón
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
recorre el grafo de importaciones y marca la cadena.

## 4. Guía operacional variante por variante {#4-variant-by-variant-operational-guide}

Cada variante tiene una disciplina recomendada sobre *cuándo
usarla*, *qué atributos adicionales añadir* y *cómo madurarla*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Cuándo:** el cog está completamente demostrado, cada función
pública porta `@verify(certified)` (o más fuerte) y el corpus de
pruebas ha sido recomprobado a través del núcleo confiable.

**Atributos acompañantes:** `@verify(certified)` en cada función
pública; opcionalmente marcadores `@framework(...)` para axiomas
citados. En **modo estricto**, el cog DEBE declarar además:

- `declarations.purpose: Some(Purpose { ... })` — umbrales
  declarados que acotan la auditoría
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Some(CognitiveSubstrate.AnalyticDecompositional)` —
  divulgación del sustrato cognitivo
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Some(FormalAnchoring.CurryHowardLawvere)` —
  requerido únicamente cuando `Foundation` está **fuera** del
  dominio CHL `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**El sentido del eje E.** Un `[T]` `Theorem` requiere E en el
sentido **`StructuralReadiness`**, según la
[especificación cve-architecture §2.3.0](../cve/three-axes.md#three-senses).
«Ejecutándose actualmente en producción» y «ejecutado en el pasado»
son conceptos colocalizados pero distintos; confundirlos constituye
una colisión de registros.

**Aplicación.** Declarar `Theorem(…)` sin una terna CVE
completamente cerrada es un **error de compilación independientemente
del indicador `strict`** — [`AP-010
CveIncomplete`](../anti-patterns/classical.md#ap-010) se dispara con
severidad Error porque `[T]` es un compromiso incondicional CVE⁺. Por
eso los propios encabezados de la biblioteca estándar toman
`Definition` por defecto: un módulo que define su superficie y no
reclama prueba alguna lo declara así, y asciende a `Postulate` /
`Conditional` / `Theorem` únicamente junto con la evidencia que el
estado nombra.

**Ruta de maduración:** ninguna — `[T]` es el estado terminal. Para
*retractar* un `[T]`, transiciona a `Retracted("reason", Some(replacement))`.

**Ejemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    strict: true,
    declarations: ShapeDeclarations {
        purpose: Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true)
{ … }
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Cuándo:** el cog establece una *frontera* — tipos, entradas de
ontología de capacidades, constantes de configuración. No hay ningún
teorema que demostrar; las definiciones SON el contenido.

**Atributos acompañantes:** `@derive(...)` para derivaciones de
protocolos, `@repr(C)` para registros relevantes de FFI.

**Ruta de maduración:** ninguna — `Definition` es terminal. Si la
frontera necesita demostración (p. ej., satisfacibilidad de
refinamientos), el cog asciende a `Theorem` una vez añadidas las
pruebas.

**Ejemplo:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Cuándo:** el cog está completamente demostrado *bajo las
suposiciones listadas*. Fuera de dichas suposiciones, el cog es
indefinido. Útil cuando la prueba depende de invariantes externos
(garantías del sistema operativo, comportamientos de hardware,
estándares criptográficos).

**Atributos acompañantes:** `@verify(formal)` es lo habitual; los
marcadores `@condition(...)` pueden fijar condiciones individuales en
los sitios de llamada.

**Ruta de maduración:** descargar las condiciones (pasar a `[T]`) o
degradar a `[H]` si las condiciones no pueden satisfacerse.

**Ejemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Cuándo:** el cog se acepta *sin* prueba interna, apoyado en la
fuerza de una cita externa: un artículo revisado por pares, un
corpus de pruebas publicado o un axioma de descarga de núcleo.

**Atributos acompañantes:** `@framework(name, "citation")` o
`@kernel_discharge` son obligatorios; la puerta de auditoría los
enumera.

**Ruta de maduración:** normalmente terminal. Para «internalizar» un
postulado (reemplazar la confianza externa por una prueba interna),
asciende a `[C]` o `[T]` y elimina la cita de marco.

**Ejemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
module my_app.crypto.security_arguments;
```

### 4.5 `Plan(target_completion: Text)` — *(legado)* {#4-5-plan-targetcompletion-text-legacy}

**Cuándo:** trabajo comprometido, aún no implementado. Distinto de
`[P]` `Postulate` (que lleva respaldo mediante cita).

**Por qué se conserva.** Los cogs del corpus existente ya citan
entradas de ciclo de vida `Plan(...)`; eliminar la variante rompería
esas citas. Se conserva como forma heredada pendiente de un futuro
RFC que integre `Plan` en `Hypothesis(...)` más el atributo
`@plan(...)`.

**Guía de reemplazo.** El código nuevo DEBERÍA preferir
`Hypothesis(ConfidenceLevel.X)` más `@plan(target: "...",
milestones: [...])` — la misma intención («comprometido pero no
implementado») expresada mediante el par de maduración canónico.

**Tratamiento en auditoría.** Advertencia de *lint*, no error. La
puerta de auditoría marca las declaraciones `Plan(...)` como «legacy»
en la salida del paquete de auditoría, pero no bloquea el
lanzamiento. Existe una exclusión por cog `@suppress("legacy_lifecycle")`
para cogs que cuenten con un plan de migración documentado.

**Atributos acompañantes:** `@plan(target: "...", milestones: [...])`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Cuándo:** especulación. El cog está en diseño activo, sin
implementación, sin pruebas formales y sin tests. DEBE portar un
plan de maduración; una hipótesis sin atributo `@plan(...)` es
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).

**Atributos acompañantes:** `@plan(target: ..., milestones: [...])`.

**Ruta de maduración:** a medida que el cog madura, transiciona a:

- `Conditional(...)` una vez exista la prueba bajo hipótesis, o
- `Theorem(...)` una vez exista la prueba de forma incondicional, o
- `Retracted(...)` si la apuesta no prospera.

**Ejemplo:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Cuándo:** el cog se ha redactado pero ni se ha realizado, ni se ha
comprobado, ni se ha extraído. *Solo transitorio*. Un corpus maduro
contiene cero entradas `[I]` — cada `Interpretation` debe madurar a
un estado superior o eliminarse antes de que el corpus se publique.

En modo `strict: true`, una anotación `Interpretation` es
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Ruta de maduración:** transicionar hacia afuera tan pronto como el
artefacto adquiera contenido C, V o E.

**Por qué existe siquiera:** durante la exploración, algunos
artefactos se redactan antes de que cualquiera de C/V/E se realice.
Nombrar el estado `[I]` en lugar de «todo» o «draft» fuerza una
transición explícita en lugar de una degradación silenciosa.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Cuándo:** el artefacto se ha retirado deliberadamente — refutado,
obsoleto, eliminado del alcance. El registro se conserva como un
*ejemplo negativo* en la crónica de auditoría.

Citar un cog `[✗]` produce un error en tiempo de compilación
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

**Atributos acompañantes:** `@retracted_as_of(date: "YYYY-MM-DD")`
fija opcionalmente la fecha de retractación para la cronología de
auditoría.

**Ejemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Some("my_app.crypto.aes256_gcm"),
    ),
)
@retracted_as_of(date: "2024-03-15")
module my_app.crypto.des_legacy;
```

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(legado)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Cuándo:** programado para eliminación. *Menos* estricto que `[✗]`
`Retracted`: el artefacto sigue funcionando pero se espera que sea
reemplazado.

**Por qué se conserva.** Una etapa de ciclo de vida de eliminación
gradual es genuinamente útil: `Retracted` es «no citar», `Obsolete`
es «todavía invocable, pero cita el reemplazo en adelante». Los cogs
existentes usan `Obsolete` para rutas de migración graduales donde
romper a los invocadores en una sola versión sería poco práctico. Se
conserva pendiente de un futuro RFC que integre `Obsolete` en
`Retracted` con una anotación `@migration_window(release: "...")`.

**Guía de reemplazo.** El código nuevo DEBERÍA preferir
`Retracted(reason, Some(replacement))` para retiradas explícitas. Para
rutas de migración donde el artefacto deba seguir siendo invocable
durante uno o más ciclos de lanzamiento antes de su eliminación
definitiva, documenta la ventana explícitamente en el campo `reason` y
usa `Retracted(...)` con el puntero de reemplazo — la mayoría de los
consumidores leerán `reason` y migrarán.

**Tratamiento en auditoría.** Advertencia de *lint*, no error. Los
cogs que declaran `Obsolete(...)` se listan en la sección
`legacy_status` del paquete de auditoría; la puerta de auditoría
emite una advertencia pero no bloquea el lanzamiento. Citar un cog
`Obsolete(...)` está permitido en tiempo de compilación (a diferencia
de `Retracted`, que produce AP-033).

## 5. Resumen de comprobaciones en tiempo de compilación {#5-compile-time-checks-summary}

El compilador de Verum hace cumplir las siguientes comprobaciones
relacionadas con `Lifecycle`:

| Comprobación | Antipatrón | Cuándo se dispara |
|--------------|------------|-------------------|
| El cog que cita tiene rango menor que el citado | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) | cita directa |
| La cadena de citas expone un enlace de rango bajo | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) | recorrido transitivo |
| Citar un cog `[✗]` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) | cita directa |
| `[H]` `Hypothesis` sin `@plan` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) | lugar de declaración |
| `[I]` `Interpretation` en `strict: true` | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) | lugar de declaración |
| `Lifecycle` ausente en cog `strict: true` | `ATS-V-LIFECYCLE-MISSING` (error de declaración) | lugar de declaración |
| Cog `Lifecycle.Theorem` cuyo cuerpo carece de `@verify(...)` | `ATS-V-LIFECYCLE-UNDERSPECIFIED` | lugar de declaración |

Todas estas se emiten en *tiempo de compilación*. No hay coste en
tiempo de ejecución.

## 6. Enumeración en tiempo de auditoría {#6-audit-time-enumeration}

`verum audit --arch-corpus` enumera cada cog anotado con su glifo
CVE, su rango y su grafo de citas. La salida es apta para archivarse
en crónicas de auditoría:

```
$ verum audit --arch-corpus

corpus: 267 annotated cogs
  [T] Theorem        : 89   (33%)
  [D] Definition     : 121  (45%)
  [C] Conditional    : 31   (11%)
  [P] Postulate      : 17   (6%)
  Plan (legacy)      : 4    (1%)
  [H] Hypothesis     : 4    (1%)
  [I] Interpretation : 0    (0%)  ✓ mature corpus
  [✗] Retracted      : 1    (0%)
  Obsolete (legacy)  : 0    (0%)

regression edges: 0   (✓ Lifecycle poset honoured)
retracted citations: 0   (✓ no [✗] cited)

audit duration: 1.4s
```

La insignia «mature corpus» aparece cuando el conteo de `[I]` es
cero. Un conteo distinto de cero de `[I]` en modo `strict` es un
fallo de compilación; en modo permisivo es una indicación.

## 7. Acceso programático {#7-programmatic-access}

La variante `Lifecycle` expone tres métodos utilizados por la
canalización de auditoría y por las herramientas:

- `lifecycle.tag()` — devuelve una cadena estable de un único token
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle.cve_glyph()` — devuelve el glifo canónico como cadena
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`,
  `"O"`).
- `lifecycle.rank()` — devuelve el rango entero utilizado por
  `LifecycleRegression`.

Las herramientas que consumen la salida de auditoría deben preferir
estos accesores en lugar de volver a derivar los valores a partir de
la etiqueta de variante.

## 8. Referencias cruzadas {#8-cross-references}

- [Resumen de CVE](../cve/overview.md) — el marco universal de
  corrección.
- [CVE — siete símbolos canónicos](../cve/seven-symbols.md) — la
  referencia de glifos.
- [CVE — siete capas](../cve/seven-layers.md) — dónde se sitúa
  Lifecycle en la aplicación por capas de CVE.
- [Shape](./shape.md) — el portador agregado del cual Lifecycle es
  un campo.
- [Antipatrón AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Antipatrón AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Antipatrón AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Antipatrón AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
- [Antipatrón AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
