---
sidebar_position: 3
title: "CVE — siete configuraciones"
description: "La tabla de verdad sobre los ejes C/V/E que produce exactamente los siete símbolos canónicos CVE. Por qué ninguna otra celda se mapea a estados estables."
slug: "/es/docs/architecture-types/cve/seven-configurations"
locale: "es"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — siete configuraciones {#cve-seven-configurations}

## Autoaplicación CVE del documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[T]` Teorema de cierre de siete celdas — el espacio de
configuraciones de 27 celdas $\mathcal{M}^3$, donde
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$, colapsa bajo el
mapa de migración hacia las configuraciones productivas de la §1 (seis
glifos productivos, más el metaestado `[✗]` Retracted fuera de
$\mathcal{M}^3$). Testigo constructivo: la §9 más abajo enumera las
27 celdas con sus destinos de migración explícitos. Verificador: el
anclaje entre lados `pin_seven_configurations_closure_exhaustive` en
`crates/verum_kernel/tests/k_arch_v_alignment.rs` vuelve a ejecutar el
análisis de casos en tiempo de pruebas. Ejecutable: la función testigo
`seven_configurations_closure_witness(c, v, e)` en
`core/architecture/types.vr` (reflejada en
`crates/verum_kernel/src/arch.rs`) devuelve el glifo productivo
canónico para cualquier celda de entrada.

Los tres ejes C / V / E toman cada uno tres valores (presente / parcial
o condicional / ausente), produciendo un espacio de 27 celdas. De esas
27 celdas, solo **siete son productivas** en la práctica: las demás son
incoherentes (una afirmación verificable sin constructor es degenerada)
o inestables (una afirmación ejecutable que carece de constructor es
operacionalmente un esbozo).

Las siete celdas productivas son las siete configuraciones canónicas
CVE. Esta página expone la semántica de la tabla de verdad, muestra por
qué se filtran las celdas no productivas y ofrece un ejemplo resuelto
para cada celda productiva.

## 1. Las siete configuraciones productivas {#1-the-seven-productive-configurations}

| # | C | V | E | Glifo | Estado |
|---|---|---|---|---|---|
| 1 | presente | presente | presente | `[T]` | Theorem |
| 2 | presente | trivial | presente | `[D]` | Definition |
| 3 | condicional | condicional | condicional | `[C]` | Conditional |
| 4 | presente | externo | presente | `[P]` | Postulate |
| 5 | parcial | ausente | ausente | `[H]` | Hypothesis |
| 6 | ausente | ausente | ausente | `[I]` | Interpretation |
| 7 | n/a | n/a | n/a | `[✗]` | Retracted |

Cada celda productiva responde a una *pregunta de ingeniería* distinta.

## 2. Celda 1 — C∧V∧E = `[T]` Theorem {#2-cell-1-c-v-e-t-theorem}

**Pregunta:** *¿es este artefacto portante?*

Un `[T]` Theorem es el estado más sólido posible. Los tres ejes son
positivos: existe un constructor, existe una comprobación y el artefacto
se reduce a código ejecutable. Los artefactos de clase Theorem pueden
citarse desde cualquier contexto y extraerse hacia cualquier destino.

**Ejemplo resuelto:** una implementación `@verify(certified)` de
inversión de `List<T>` in situ o funcional (como `List.reverse`
emparejada con contratos `ensures` que demuestran la preservación de la
longitud y la inversión del orden de los elementos) que se compila a un
binario AOT ejecutable satisfaciendo ambas propiedades.

## 3. Celda 2 — C∧trivial(V)∧E = `[D]` Definition {#3-cell-2-c-trivial-v-e-d-definition}

**Pregunta:** *¿es esto una frontera o un teorema?*

Una `[D]` Definition establece una frontera por decreto. No hay ningún
teorema que demostrar (el eje V es *trivial*: el artefacto es su propia
comprobación). El constructor está presente (la definición misma). El
eje E está presente en el sentido trivial (las definiciones se reducen a
sí mismas).

**Ejemplo resuelto:** `type Probability is Float { 0.0 <= self &&
self <= 1.0 };`. El refinamiento establece la frontera; no se afirma
ningún teorema en esta capa.

La celda «trivial» en el eje V es lo que distingue las definiciones de
los teoremas. El verificador de una definición es «la definición
coincide con su forma declarada», una tautología. El verificador de un
teorema es un procedimiento de decisión no trivial.

## 4. Celda 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Conditional {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**Pregunta:** *¿bajo qué supuestos se cumple el artefacto?*

Un `[C]` Conditional es de clase `[T]` *en relación con los supuestos
enumerados*. Fuera de los supuestos, el artefacto está indefinido.
Dentro de ellos, se lee como un `[T]` Theorem.

**Ejemplo resuelto:** `fn realpath(path: &Text) -> Result<Text,
Error>` es un artefacto de clase Theorem *condicionado a* que el
sistema operativo anfitrión satisfaga la semántica POSIX de
`realpath(3)`. Fuera de POSIX, el artefacto está indefinido.

La crónica de auditoría registra las condiciones literalmente, de modo
que un auditor que verifique las condiciones externamente pueda elevar el
veredicto del cog de `[C]` a `[T]` para el alcance específico de esa
auditoría.

## 5. Celda 4 — C∧external(V)∧E = `[P]` Postulate {#5-cell-4-c-external-v-e-p-postulate}

**Pregunta:** *¿esto está demostrado internamente o citado externamente?*

Un `[P]` Postulate tiene los ejes C y E positivos (existe un constructor
y el artefacto se ejecuta), pero el eje V es *externo*: la verificación
se delega a una base confiable externa mediante cita.

**Ejemplo resuelto:** la regla del núcleo de la base confiable
`K-Universe-Ascent` es un `[P]` Postulate citado bajo
`@framework(verum_internal_meta, "K-Universe-Ascent")`. La verificación
es *externa* en el sentido de que la solidez de la regla se admite desde
la metateoría en lugar de rederivarse internamente.

La distinción entre V externo e interno es real. Una afirmación
verificada *internamente* mediante reproducción de certificados de
prueba es `[T]`; una afirmación verificada *externamente* mediante cita
es `[P]`. Ambas reciben tratamientos distintos en la crónica de
auditoría.

## 6. Celda 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Hypothesis {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**Pregunta:** *¿esto es especulación, borrador o producción?*

Una `[H]` Hypothesis tiene solo C *parcial*: el artefacto está
*formulado* pero no realizado. Los ejes V y E están ausentes. Una
Hypothesis está diseñada para portar un plan de maduración
([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)),
comprobado por
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(En la pasada actual del compilador, `@plan(...)` aún no se analiza en
`DiagnosticContext.has_plan_attribute`, por lo que `AP-034` se dispara
actualmente sobre todo cog `Lifecycle.Hypothesis` con independencia de
que lleve adjunto un atributo `@plan(...)`.)

**Ejemplo resuelto:** un cog de investigación `my_app.experimental.zk_proof`
formula una futura funcionalidad de prueba de conocimiento cero, pero no
tiene implementación, ni pruebas ni demostración. El cog es `[H]`
`Lifecycle.Hypothesis(ConfidenceLevel.High)` acompañado de su plan de
maduración (`@plan(target: "v0.5", ...)`).

## 7. Celda 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Interpretation {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**Pregunta:** *¿es esto algo más que prosa?*

Una `[I]` Interpretation tiene *los tres ejes ausentes*. Es únicamente
prosa descriptiva: redactada, pero no realizada, verificada ni extraída.

Las `[I]` Interpretations son **únicamente transicionales**. Los corpus
maduros contienen cero entradas `[I]`; en modo `strict: true` o dentro
de un corpus maduro, declarar un cog `[I]` dispara
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Por qué existe este estado:** durante la exploración, algunos
artefactos se redactan antes de realizar cualquiera de C/V/E. Nombrar el
estado `[I]` en lugar de «todo» o «borrador» obliga a una transición
explícita en lugar de una degradación silenciosa.

## 8. Celda 7 — n/a = `[✗]` Retracted {#8-cell-7-n-a-retracted}

**Pregunta:** *¿qué se intentó y se rechazó?*

Un `[✗]` Retracted no es una configuración CVE; es la *negación* del
espacio de configuraciones. El artefacto ha sido retirado
deliberadamente: refutado, obsoleto o eliminado del alcance. El registro
se preserva como un *ejemplo negativo* en la crónica de auditoría.

Citar un cog `[✗]` es
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033).

**Ejemplo resuelto:** un cog que implementa el cifrado heredado DES se
retira con el motivo «primitiva débil — desaprobada por NIST SP
800-131A» y el reemplazo `my_app.crypto.aes256_gcm`.

## 9. Teorema de cierre — análisis exhaustivo de casos {#closure-theorem}

> **Teorema (cierre de siete celdas CVE).** Sea
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ el conjunto de
> modos por eje (`CveAxisMode.Positive`, `Partial`, `Absent`). El
> espacio de configuraciones $\mathcal{M}^3$ tiene 27 celdas. Cada
> celda migra de manera única bajo
> `seven_configurations_closure_witness` a uno de los seis glifos
> productivos de la §1 (`[T]`, `[D]`, `[C]`, `[P]`, `[H]`, `[I]`),
> mientras que el séptimo glifo `[✗]` Retracted yace fuera de
> $\mathcal{M}^3$ como un metaestado (retiro deliberado).

La demostración es por análisis exhaustivo de casos sobre $\mathcal{M}^3$.
Modos de caso:
- $\checkmark$ (`Positive`) — eje positivo (constructor presente,
  verificador presente, ejecutable);
- $\blacklozenge$ (`Partial`) — eje parcial (testigo formulado,
  verificación condicional, delegación externa o trivial por
  definición);
- $\times$ (`Absent`) — eje ausente.

El mapa de migración es operacional: cada celda o bien *coincide* con
una celda productiva o bien *migra* a una cuando el artefacto madura
(según la [regla de decisión §10](#deciding-rule)).

| # | C | V | E | Glifo testigo | Motivo |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Theorem | cierre completo — coincide con la celda 1 de la §1 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditional | E parcial se eleva a E-condicional bajo el entorno declarado |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Conditional | prueba en papel y lápiz; la condición registra el extractor faltante |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]` (por defecto; se especializa a `[D]` o `[P]` según el tipo de V parcial) | V parcial se clasifica según el tipo de parcialidad — véase la subclasificación de V parcial más abajo |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditional | tanto V como E parciales; la conjunción se lee como cierre condicional |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Conditional | cierre condicional que registra el estado V-parcial y E-ausente |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` Hypothesis | código en ejecución sin verificación — degradado a `[H]` con un plan de maduración hasta que se demuestre |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Hypothesis | constructor presente, sin V, E parcial — implementación especulativa sin especificación |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Hypothesis | constructor sin V ni E — formulación desnuda que compila |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Conditional | C parcial se lee como construcción condicional (esquema tipado o implementación de referencia acotada) |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditional | C y E parciales con V presente — cierre condicional |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Conditional | C parcial, V presente, E ausente — prueba sin ejecución |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Conditional | C y V parciales, E presente — prototipo en ejecución bajo supuestos |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditional | todo parcial — coincide con la celda 3 de la §1 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Hypothesis | C+V parciales, sin E — una apuesta que requiere un plan de maduración |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Hypothesis | C parcial, sin V, E presente — prototipo en ejecución sin especificación, apuesta con plan |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Hypothesis | C parcial, sin V, E parcial — estado de hipótesis |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Hypothesis | solo C parcial — coincide con la celda 5 de la §1 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interpretation *(transicional)* | V y E sin C es una comprobación en tiempo de ejecución sin testigo constructivo; debe añadir testigo C o eliminarse |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(transicional)* | igual que la celda 19 con E más débil — debe madurar o eliminarse |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(transicional)* | V por sí solo es operacionalmente vacío; transicional |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(transicional)* | E sin C es un artefacto de caja negra; debe madurar a `[H]` (con plan-C) o eliminarse |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(transicional)* | V y E parciales sin C — únicamente descriptivo |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(transicional)* | V parcial por sí solo — descriptivo |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(transicional)* | código en ejecución sin especificación ni testigo — debe madurar a `[H]` con un plan de maduración (`@plan(...)`) |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(transicional)* | E parcial por sí solo — descriptivo |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interpretation | celda vacía — coincide con la celda 6 de la §1 |
| $\bot$ | n/a | n/a | n/a | `[✗]` Retracted | metaestado fuera de $\mathcal{M}^3$: retiro deliberado; registro preservado como ejemplo negativo |

**Subclasificación de V parcial (usada en la celda 4):**

| Modo V parcial | Migra a |
|---|---|
| `trivial` (definición por decreto) | `[D]` Definition (celda 2 de la §1) |
| `external` (delegado a una cita confiable) | `[P]` Postulate (celda 4 de la §1) |
| `conditional` (bajo supuestos declarados) | `[C]` Conditional (celda 3 de la §1) |

**Cierre (fin de la demostración).** A cada celda de $\mathcal{M}^3$ se le
ha asignado un destino de migración productivo único. Los representantes
directos en $\mathcal{M}^3$ son las celdas 1 (`[T]`), 4 (`[D]` / `[P]` /
`[C]` según el tipo de V parcial), 14 (`[C]`), 18 (`[H]`) y 27 (`[I]`);
todas las demás celdas son *transicionales* y la regla de decisión (§10)
las conduce o bien hacia una celda productiva (vía Acción A — reposición,
o Acción B — degradación) o bien al retiro/eliminación (Acción C). Junto
con el metaestado `[✗]` Retracted, las siete configuraciones de la §1
son los **atractores estables** de todo el espacio de configuraciones. ∎

El testigo de cierre del lado de Verum es
`seven_configurations_closure_witness(c, v, e)` en
`core/architecture/types.vr` (devuelve el glifo productivo más general
— `[C]` para V parcial — para cualquier celda de entrada), reflejado en
`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`,
y verificado mediante prueba de anclaje por
`pin_seven_configurations_closure_exhaustive` en
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 10. La regla de decisión — tres acciones {#deciding-rule}

Cuando el cierre CVE se **viola en relación con el propósito declarado
del artefacto** (véase
[terminación de auditoría](./overview.md#purpose-disclosure)), la
auditoría aplica una de tres acciones de decisión. Si el propósito
declarado se satisface y no existe ningún defecto respecto a él, no se
aplica ninguna acción: el artefacto se preserva tal como está y la
auditoría se cierra (la
[cuarta resolución](./overview.md#purpose-disclosure): preservación sin
cambios).

### Acción A — Reposición del componente faltante {#action-a-replenishment-of-the-missing-component}

Si el componente faltante puede construirse en un tiempo razonable, se
construye.

- **Ejemplo en matemáticas.** *«Existe un punto fijo del operador
  $\mathcal{T}$»* con $\mathcal{T}$ contractivo satisface el eje V
  (teorema de Banach) pero no el eje C (sin testigo explícito). Reponer:
  enunciar el procedimiento iterativo $x_{n+1} = \mathcal{T}(x_n)$ y
  demostrar la convergencia; el punto límite es el testigo
  constructivo, y el eje E sigue automáticamente. Configuración V →
  CVE⁺.
- **Ejemplo en ingeniería de software.** Una especificación afirma una
  API sin una implementación de referencia: se viola el eje C. Reponer:
  escribir una implementación de referencia y validarla mediante la
  batería de pruebas. Configuración V → CVE⁺.
- **Ejemplo en sistema jurídico.** Una ley declara un derecho sin
  procedimiento de realización: se viola el eje E. Reponer: desarrollar
  un procedimiento de aplicación y ratificarlo mediante legislación
  subordinada. Configuración CV → CVE⁺.

### Acción B — Degradación de estado {#action-b-status-downgrade}

Si la reposición no es posible en un tiempo razonable, el estado del
artefacto se degrada a uno que refleje la configuración real. Una
hipótesis sin prueba ni contraejemplo pasa al estado `[H]` (o a su
análogo de dominio: un elemento de trabajo pendiente, una cuestión
científica abierta, un proyecto de ley pendiente).

### Acción C — Eliminación {#action-c-deletion}

Si ni la reposición ni la degradación producen un resultado sensato, el
artefacto se elimina. El caso canónico: una afirmación metafísica *«X es
Y»* sin especificar la categoría en la que ocurre la identificación y
sin un funtor formal entre los conceptos no tiene configuración CVE.
Eliminar.

### Eliminación universal de afirmaciones con estado poco claro {#universal-removal-of-unclear-status-assertions}

Todo corpus CVE-L5 que reclame estado agregado maduro `[T]` elimina las
afirmaciones **sin una configuración CVE-L0 definida**. El mecanismo se
especializa por dominio: en teoría matemática, las afirmaciones CVE-L0
de estado `[I]` se eliminan antes de la edición canónica; en ingeniería
de software, los comentarios *«TODO: figure out»* se limpian antes del
lanzamiento; en sistemas jurídicos, las normas que carecen de un
procedimiento de aplicación definido se eliminan en la codificación; en
estándares, las formulaciones vagas se eliminan en la finalización. El
predicado de madurez CVE-L5 es: **todo artefacto CVE-L0 en el corpus
tiene una configuración CVE determinada con precisión, fijada mediante
un estado explícito de la
[taxonomía de siete símbolos](./seven-symbols.md)**.

### Regla de resolución, en forma tabular {#solving-rule-in-tabular-form}

Según el [protocolo de auditoría](../audit-protocol.md#purpose-termination)
(donde `C` corresponde a `CveThresholdK` en los tipos de umbral de
Verum/núcleo):

| Configuración de respuestas C / V / E | Acción |
|---|---|
| Las tres «sí» | cerrado bajo CVE, estado maduro, preservar |
| Dos «sí» + una «no» o «parcial» | Acción A (reponer) o Acción B (degradar) |
| Una «sí» + dos «no» o «parcial» | Acción B (degradar a hipótesis) o Acción C (eliminar) |
| Las tres «no» | Acción C (eliminar) |

La regla de decisión es uniforme entre dominios; únicamente los
criterios «sí» / «parcial» / «no» para cada eje varían según el dominio.

## 11. La tabla de verdad es *cerrada* {#11-the-truth-table-is-closed}

Añadir una nueva configuración productiva requeriría o bien una nueva
combinación de modos C/V/E o bien un nuevo modo en uno de los ejes (más
allá de presente / parcial / condicional / externo / ausente). La
restricción de diseño de Verum es que las siete configuraciones son
*cerradas*: no se admite ninguna nueva variante sin una extensión
correspondiente de los modos C/V/E.

Este cierre es la *positividad C del marco en L6*: el marco CVE,
interrogado sobre sí mismo, responde «las siete configuraciones
canónicas son exactamente las celdas productivas de la tabla de verdad».
Una nueva configuración falsaría la respuesta.

## 12. Referencias cruzadas {#12-cross-references}

Marcadores de relación según la convención introducida en
[tres ejes §5](./three-axes.md#5-cross-references):

- *marco:* [Resumen CVE](./overview.md) — el marco universal.
- *marco:* [Tres ejes](./three-axes.md) — las dimensiones C / V / E cuya
  tabla de verdad enumera esta página.
- *especialización:* [Siete símbolos canónicos](./seven-symbols.md) —
  referencia de glifos para las siete celdas.
- *refinamiento:* [Siete capas](./seven-layers.md) — aplicación
  estratificada de CVE mediante las mismas configuraciones.
- *refinamiento:* [Higiene de articulación](./articulation-hygiene.md) —
  disciplina de prohibiciones de registro CVE-L6.
- *operacionalización:* [Primitiva Lifecycle](../primitives/lifecycle.md)
  — la primitiva ATS-V que porta los siete glifos.
