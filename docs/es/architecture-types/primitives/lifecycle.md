---
sidebar_position: 5
title: "Lifecycle — taxonomía de 7 símbolos CVE"
description: "Cómo codifica Verum la madurez de cada artefacto arquitectónico: nueve variantes proyectadas sobre los siete glifos canónicos de CVE."
slug: "/es/docs/architecture-types/primitives/lifecycle"
locale: "es"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — taxonomía de 7 símbolos CVE {#lifecycle-cve-7-symbol-taxonomy}

Cada cog de Verum declara su `ModuleShape.lifecycle` (`Shape.lifecycle`
del núcleo): la posición del artefacto en la
[taxonomía CVE de siete símbolos](../cve/seven-symbols.md). La
declaración es leída por la maquinaria de auditoría, por el *linter*,
por el catálogo de antipatrones del compilador y por la superficie de
doble audiencia que presenta vistas tanto orientadas al desarrollador
como orientadas al auditor.

Esta página es la referencia operacional. Para la historia conceptual
detrás de los siete símbolos, consulte
[CVE — Constructivo / Verificable / Ejecutable](../cve/overview.md);
para la tabla canónica de glifos, consulte
[CVE — siete símbolos canónicos](../cve/seven-symbols.md). Esta página
presupone ambos.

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

Nueve variantes: siete de ellas corresponden a los glifos canónicos de
CVE; dos (`Plan` y `Obsolete`) son variantes heredadas de ATS-V
conservadas por compatibilidad hacia atrás.

| Variante | Glifo CVE (`lifecycle_cve_glyph`) | Etiqueta (`lifecycle_tag`) | Rango (`lifecycle_rank`) | ¿Admisible en corpus maduro? |
|----------|-----------------------------------|----------------------------|--------------------------|------------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | sí (requiere clausura CVE completa) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | sí |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | sí |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | sí |
| `Plan(target_completion)` | `"Plan"` (heredada) | `"plan"` | 3 | valor predeterminado heredado sin anotación |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | el núcleo exige `@plan(...)` (`AP-034`, actualmente se dispara de forma incondicional en el compilador/CLI) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | no — prohibido con `strict: true` (`AP-035`; indicador de corpus sin cablear) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | no — citarla produce `AP-033` |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, heredada) | `"obsolete"` | 0 | no — reemplazar antes de retirar |

## 2. Sitios de declaración {#2-declaration-sites}

Un cog declara Lifecycle una sola vez, en el atributo `@arch_module(...)`
sobre su sentencia `module …;`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Dos corolarios:

1. **Un único Lifecycle por cog.** Lifecycle es una afirmación a nivel
   de módulo, no un atributo por función. La granularidad de
   verificación a nivel de función se expresa mediante `@verify(strategy)`
   (la escalera de verificación).
   (En `verum_kernel::arch_parse::parse_lifecycle`, `Hypothesis(...)`
   normaliza actualmente a `ConfidenceLevel.Medium`, `Conditional(...)`
   normaliza su lista de condiciones a vacía y `Retracted(...)`
   normaliza `replacement` a `Maybe.None`; `@plan(...)` aún no se
   analiza en `DiagnosticContext.has_plan_attribute`.)
2. **Valores predeterminados y modo estricto.** Cuando se omite
   `lifecycle` en `@arch_module(...)`, `shape_default_for_unannotated()`
   toma por defecto `Lifecycle.Plan("unspecified")`. Cuando se establece
   `strict: true`, el analizador exige una clausura CVE completa
   (`cve_closure` o los tres campos planos `cve_closure_*`), `AP-035`
   rechaza `Lifecycle.Interpretation`, `AP-037` exige
   `declarations.purpose` y, para `Lifecycle.Theorem(...)`, `AP-038`
   exige `declarations.substrate`.

## 3. Ordenamiento de Lifecycle y disciplina de citas {#3-lifecycle-ordering-and-citation-discipline}

El orden parcial (*poset*) sobre `Lifecycle` es *portante* en el
verificador arquitectónico.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
hace cumplir una única desigualdad estricta de rango en toda cita
directa:

> Un cog con Lifecycle de rango `R` solo puede citar cogs con Lifecycle
> de rango `≥ R` (la infracción se dispara siempre que
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

El ordenamiento de rangos es:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Consecuencias del orden parcial de rangos:

- Un cog `[T]` `Theorem` (rango 6) puede citar cogs `[T]` (rango 6);
  citar cualquier cog de rango estrictamente menor (como `[D]`/`[C]` en
  5, `[P]` en 4 o `[H]` en 2) dispara `AP-009`.
- Un cog `[D]` `Definition` o `[C]` `Conditional` (rango 5) puede citar
  `[T]` (6), `[D]` (5) o `[C]` (5), pero no `[P]` (4), `Plan` (3),
  `[H]` (2), `[I]` (1) ni `[✗]`/`[O]` (0).
- Un cog `[P]` `Postulate` (rango 4) puede citar rango `≥ 4`, y así
  sucesivamente descendiendo por el orden parcial.

Un escollo habitual es la regresión *transitiva* de ciclo de vida: el
cog `A` (rango 6) cita al cog `B` (rango 6), que a su vez cita al cog
`C` (rango 2 `[H]`). La arista directa `A → B` satisface `AP-009`, pero
la cadena de 2 saltos `A → B → C` dispara
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
mediante `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`.

## 4. Guía operacional variante por variante {#4-variant-by-variant-operational-guide}

Cada variante cuenta con una disciplina recomendada sobre *cuándo
usarla*, *qué atributos adicionales añadir* y *cómo madurarla*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Cuándo:** el cog está completamente demostrado, sus afirmaciones de
verificación se descargan en la `VerifyStrategy` declarada y los tres
ejes CVE (Constructivo, Verificable, Ejecutable) están cerrados.

**Atributos complementarios:** `@verify(certified)` (u otra estrategia
fuerte) en funciones públicas, `cve_closure` completa (ya sea el
registro `cve_closure: CveClosure { ... }` o los campos planos
`cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E`) y,
opcionalmente, marcadores `@framework(...)` para resultados externos
citados. En **modo estricto**, el cog también debe declarar:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — umbrales
  declarados que acotan la auditoría
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  declaración del sustrato cognitivo
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — obligatorio siempre que
  `Foundation` quede **fuera** de los seis perfiles del dominio CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**El sentido del eje E.** Un `[T]` Theorem requiere E en el sentido
**`StructuralReadiness`**, conforme a
[Tres ejes de CVE §3.0](../cve/three-axes.md#three-senses). «En
ejecución actual en producción» (`CurrentExecution`) y «se ejecutó en el
pasado» (`PostFactumChronicle`) son conceptos distintos; confundirlos
con la disponibilidad estructural es una colisión de registros.

**Aplicación.** Declarar `Lifecycle.Theorem(...)` sin una terna CVE
completamente cerrada dispara
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) con
severidad `Error` en `verum_kernel::arch_anti_pattern` **con
independencia del indicador `strict`** (clausura AT-2
`check_theorem_cve_required_v`). Dado que `CveIncomplete` se clasifica
como una obligación insatisfecha
(`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), la compilación ordinaria lo
presenta como advertencia portando `ATS-V-AP-010` para que la deuda de
pruebas no se propague en cascada a los dependientes, mientras que
`verum arch check --strict` y `verum audit` lo tratan como error de
fallo (y `strict: true` exige los tres campos CVE en tiempo de análisis
sintáctico). Por este motivo las cabeceras de la biblioteca estándar
toman por defecto `Lifecycle.Definition`: un módulo que define su
superficie sin reclamar un teorema lo declara con honestidad y asciende
a `Theorem` junto con su clausura CVE.

**Ruta de maduración:** ninguna — `[T]` es el estado terminal. Para
*retractar* un `[T]`, realice la transición a
`Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Ejemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Cuándo:** el cog establece una *frontera*: tipos, entradas de
ontología de capacidades, constantes de configuración. No hay ningún
teorema que demostrar; las definiciones son el contenido.

**Atributos complementarios:** `@derive(...)` para derivaciones de
protocolo, `@repr(C)` para registros relevantes para FFI.

**Ruta de maduración:** ninguna — `Definition` es terminal. Si la
frontera adquiere teoremas que requieren descargo formal, ascienda a
`Conditional` o `Theorem` junto con la clausura CVE completa.

**Ejemplo:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Cuándo:** el cog está demostrado *bajo supuestos enumerados*. Fuera de
esos supuestos, las afirmaciones del cog no se aplican. Resulta útil
cuando las pruebas dependen de invariantes externos (garantías del SO,
comportamientos de hardware o precondiciones explícitas de protocolo).

**Atributos complementarios:** `@verify(formal)` (o superior) en las
funciones que descargan las propiedades condicionales.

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

*(Nota: `parse_lifecycle` acepta actualmente `Lifecycle.Conditional(...)`
y almacena una lista de condiciones vacía en el `Shape` analizado.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Cuándo:** el cog se acepta *sin* prueba interna, apoyándose en una
cita externa: un artículo revisado por pares, un corpus de pruebas
publicado o un axioma de descargo del núcleo.

**Atributos complementarios:** `@framework(name, "citation")` o
`@kernel_discharge("...")` en los axiomas postulados para que
`verum audit --framework-axioms` y `verum audit --arch-discharges` los
enumeren.

**Ruta de maduración:** habitualmente terminal. Para internalizar un
postulado (reemplazar confianza externa por prueba interna), gradúelo a
`[C]` o `[T]` y retire la cita de axioma de marco.

**Ejemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(heredada)* {#4-5-plan-targetcompletion-text-legacy}

**Cuándo:** trabajo comprometido, aún no implementado. Distinto de `[P]`
Postulate (que porta el respaldo de una cita externa). También se usa
como el `lifecycle` predeterminado en `shape_default_for_unannotated()`
(`Lifecycle.Plan("unspecified")`).

**Por qué se conserva.** Las declaraciones existentes
`@arch_module(lifecycle: Lifecycle.Plan(...))` siguen siendo compatibles
por retrocompatibilidad.

**Guía de sustitución.** El código nuevo debería preferir
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` emparejado con un plan de
maduración explícito (teniendo en cuenta que `@plan(...)` aún no está
cableado en `DiagnosticContext.has_plan_attribute`), `Postulate` para
supuestos citados y `Conditional` para pruebas condicionales.

**Tratamiento en auditoría.** `Plan` porta rango `3` (por encima de
`Hypothesis` en 2 y por debajo de `Postulate` en 4) y etiqueta `"plan"` /
glifo `"Plan"`. No dispara un error por sí mismo, aunque los cogs de
rango superior (`Theorem`, `Definition`, `Conditional`, `Postulate`) no
pueden citar un cog `Plan` sin disparar `AP-009 LifecycleRegression`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Cuándo:** especulación o diseño activo aún sin prueba ni pruebas
automatizadas. En el predicado del núcleo
`check_hypothesis_without_maturation_plan`, un cog `[H]` sin
`ctx.has_plan_attribute` dispara
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
(`Error` en modo estricto, `Warning` en modo suave). En la pasada actual
del compilador y de la CLI, `@plan(...)` aún no se analiza en
`has_plan_attribute`, por lo que `AP-034` se dispara en cada cog
`Lifecycle.Hypothesis` (y `parse_lifecycle` normaliza el nivel de
confianza analizado a `ConfidenceLevel.Medium`).

**Atributos complementarios:** `@plan(target: "...", milestones: [...])`
(convención de documentación hasta que quede cableado en
`has_plan_attribute`).

**Ruta de maduración:** a medida que el cog madura, realice la
transición hacia:

- `Conditional(...)` una vez exista una prueba bajo hipótesis explícitas,
- `Theorem(...)` una vez exista una prueba incondicional con clausura CVE
  completa, o
- `Retracted(...)` si la hipótesis se abandona o se refuta.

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

**Cuándo:** el cog se ha redactado con los tres ejes CVE ausentes y sin
plan de maduración. *Únicamente transitorio*. Un corpus maduro contiene
cero entradas `[I]`: toda `Interpretation` debe madurar a un estado
superior o eliminarse antes de publicar.

En modo `strict: true` (o cuando `ctx.in_mature_corpus` está activado
en las comprobaciones del núcleo — `phase_ats_v` y
`verum audit --arch-corpus` dejan actualmente `in_mature_corpus` en
`false`, por lo que solo `strict: true` lo dispara en la ruta del
compilador/CLI), declarar `Lifecycle.Interpretation(...)` dispara
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`), y `lifecycle_is_mature_corpus_forbidden` devuelve `true`
exclusivamente para `Interpretation`.

**Ruta de maduración:** demostrar (`→ [T]` / `[C]`), degradar con un
plan (`→ [H]` + `@plan(...)`) o eliminar.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Cuándo:** el artefacto se ha retirado deliberadamente —refutado,
obsoleto o eliminado del alcance—. El registro se conserva como *ejemplo
negativo* en la crónica de auditoría.

Citar un cog `[✗]` desde cualquier ciclo de vida no retractado dispara
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
con severidad `Error` independientemente del rango del cog que cita. (Se
permite que un cog `[✗]` cite a otro cog `[✗]` para el enlace en la
crónica.)

**Ejemplo:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Nota: `parse_lifecycle` captura actualmente el primer argumento de
cadena como `reason` y establece `replacement` en `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(heredada)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Cuándo:** obsoleto y programado para su retirada. Menos estricto que
`[✗]` Retracted: el artefacto sigue funcionando mientras los llamadores
migran, y citarlo no dispara `AP-033` (aunque los cogs de rango superior
que citen un cog `Obsolete` de rango 0 siguen disparando
`AP-009 LifecycleRegression`).

**Guía de sustitución.** El código nuevo debería preferir
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` para retiradas
explícitas y `Lifecycle.Definition` para módulos de frontera `[D]`.

## 5. Resumen de comprobaciones en tiempo de compilación {#5-compile-time-checks-summary}

El verificador de tipos arquitectónicos hace cumplir las siguientes
comprobaciones relacionadas con `Lifecycle` en
`verum_kernel::arch_anti_pattern` y `verum_kernel::arch_parse`:

| Comprobación | Código / Error | Cuándo se dispara |
|--------------|----------------|-------------------|
| El cog citante tiene rango estrictamente mayor que el cog citado | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | cita directa |
| Cadena transitiva (`profundidad ≥ 2`) alcanza un cog de menor rango | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | recorrido transitivo de pares |
| `Lifecycle.Theorem(...)` sin clausura CVE completa (o `strict: true` con ejes CVE faltantes) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | declaración / arch-check |
| Un cog activo cita un cog `[✗]` `Retracted` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | cita directa |
| `[H]` `Hypothesis` sin `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | sitio de declaración (`@plan` sin cablear, por lo que actualmente se dispara en todos los cogs `Hypothesis`) |
| `[I]` `Interpretation` en `strict: true` (o `in_mature_corpus` del núcleo) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | sitio de declaración (`strict: true` en el compilador/CLI) |
| `[T]` `Theorem` estricto sin `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | sitio de declaración |
| `[T]` `Theorem` bajo fundamento no CHL sin `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | sitio de declaración |

Todas ellas se ejecutan estáticamente en tiempo de compilación o
auditoría con sobrecarga cero en tiempo de ejecución.

## 6. Enumeración en tiempo de auditoría {#6-audit-time-enumeration}

`verum audit --arch-corpus` recorre cada cog anotado, ejecuta las 46
comprobaciones de antipatrones en todo el corpus, imprime una tabla por
cog y escribe `target/audit-reports/arch-corpus.json` (que registra
`lifecycle_tag`, `foundation`, `stratum`, `mount_count` y `violations`
de cada cog):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Pase `--format json` para emitir la carga útil JSON estructurada
directamente por salida estándar para archivado posterior o consultas de
distribución de ciclo de vida.

## 7. Acceso programático {#7-programmatic-access}

Ambos lados exponen accesores alineados de datos puros anclados por
[`cross-side-pin`](../cross-side-pin.md):

**Lado de Verum (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — etiqueta de un solo token
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — glifo canónico
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — rango entero `0..=6` usado
  por `AP-009` y `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  `true` si y solo si es `Interpretation(_)`.

**Lado del núcleo (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — fuente única de verdad que
  devuelve `{ tag, cve_glyph, rank }`.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()` y
  `lifecycle.is_mature_corpus_forbidden()` — proyecciones sobre `meta()`.

## 8. Referencias cruzadas {#8-cross-references}

- [Vista general de CVE](../cve/overview.md) — el marco universal de
  corrección.
- [CVE — siete símbolos canónicos](../cve/seven-symbols.md) — la
  referencia de glifos.
- [CVE — siete capas](../cve/seven-layers.md) — dónde encaja Lifecycle
  en la aplicación por capas de CVE.
- [Shape](./shape.md) — el portador agregado del cual Lifecycle es un
  campo.
- [Antipatrón AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Antipatrón AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Antipatrón AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Antipatrón AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Antipatrón AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Antipatrón AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
