---
sidebar_position: 6
title: "CVE — higiene de articulación (L6)"
description: "La disciplina que protege al marco CVE frente a trampas antifilosóficas: prohibiciones de registro, auditoría de autoaplicación y la capa L6 donde el marco se comprueba frente a sí mismo."
slug: "/es/docs/architecture-types/cve/articulation-hygiene"
locale: "es"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — higiene de articulación (L6) {#cve-articulation-hygiene-l6}

## Autoaplicación CVE del documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` Teorema de autosupervivencia L6 (el marco aplicado a
sí mismo satisface las tres prohibiciones de registro — véase §4 más
abajo). El campo `self_reference` es distinto de `None` porque la página
documenta la misma comprobación que la audita.

El marco CVE es recursivamente autoaplicable: se formula a *sí mismo* las
mismas tres preguntas que formula a cualquier otro artefacto. La
aplicación recursiva es lo que otorga al marco su condición portante: un
marco que no puede articularse a sí mismo en su propio vocabulario es,
por construcción, más débil que los artefactos que afirma clasificar.

La **higiene de articulación** es la disciplina que protege la
autoaplicación frente a una clase pequeña pero bien conocida de trampas
filosóficas. La higiene opera en la capa CVE **L6**, la capa
donde el marco se comprueba frente a sí mismo.

Esta página documenta las prohibiciones de registro, la auditoría de
autoaplicación y cómo Verum expone las infracciones.

## 1. ¿Por qué una disciplina de articulación? {#1-why-an-articulation-discipline}

El marco CVE es una metadisciplina. Se aplica a:

- código ordinario (L0),
- términos de prueba (L1),
- métodos de prueba (L2),
- metateorías (L3),
- formas arquitectónicas (L4),
- informes de auditoría (L5),
- el propio marco (L6).

En L6 el marco se aplica *al* propio marco. Esta recursión admite
antipatrones bien conocidos procedentes de la filosofía del lenguaje:

- **Autorreferencia sin operador.** Afirmar «esta oración es
  constructiva» sin especificar *en qué registro* habita la afirmación.
- **Colisión de registro.** Mezclar vocabulario de nivel objeto y de
  metanivel en una misma afirmación.
- **Universalidad sin fundamento.** Afirmar «toda afirmación tiene tipo C»
  sin especificar la capa a la que se aplica la universalidad.

Estas trampas son sutiles. No afloran como errores evidentes durante el
desarrollo; afloran como *inconsistencia lógica en la crónica de
auditoría*. La higiene de articulación las detecta antes de que ocurran.

## 2. La disciplina de prohibiciones de registro {#2-the-register-prohibition-discipline}

La higiene de articulación de Verum impone tres prohibiciones de
registro en L6:

### 2.1 Prohibición 1 — sin autorreferencia sin operador {#2-1-prohibition-1-no-self-reference-without-operator}

Toda afirmación CVE en la crónica de auditoría DEBE especificar la capa a
la que se aplica. Una afirmación de la forma «este artefacto es C-V-E»
solo es admisible cuando la capa es explícita:

- Válido: «En CVE-L0, `add(2, 3) = 5` es C-V-E.»
- Válido: «En CVE-L4, la `Shape` de `payment.checkout` es C-V-E.»
- Inválido: «X es C-V-E.» (¿qué capa? ¿objeto? ¿prueba? ¿marco?)

La mezcla de registros y las discordancias entre observador y registro
se detectan a nivel del sistema de tipos mediante
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
y
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036),
mientras que las formas autorreferenciales sin un testigo explícito de
operador disparan
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040).

### 2.2 Prohibición 2 — sin mezcla de nivel objeto y metanivel {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

Dentro de una misma afirmación, todos los términos deben habitar la
misma capa. Una oración que combina vocabulario L0 con vocabulario L4
constituye una colisión de registro:

- Válido: «La función `f` (L0) tiene tipo de refinamiento `Int { self > 0 }`.»
- Válido: «El cog `payment.checkout` (L4) tiene `Lifecycle` `Theorem`.»
- Inválido: «La función `f` tiene `Lifecycle` `Theorem`.» — `f` es L0;
  `Lifecycle` es L4. La afirmación es una colisión de registro.

### 2.3 Prohibición 3 — sin universalidad sin fundamento {#2-3-prohibition-3-no-ungrounded-universality}

Las cuantificaciones universales (∀, «todo», «siempre») deben especificar
la capa sobre la que varían:

- Válido: «Todo cog anotado (L4) lleva un `Lifecycle`.»
- Válido: «Toda regla del núcleo (L1/L2) es admisible en la etapa BoundedByOneInaccessible de la torre de reflexión MSFS (L3).»
- Inválido: «Toda afirmación tiene tipo C.» (¿sobre qué capa? ¿solo L0?
  ¿todas las capas?)

La universalidad sin fundamento es la más sutil de las tres: la
afirmación sin fundamento *podría* ser verdadera en cada capa, pero la
auditoría no puede verificarla mecánicamente porque el rango de
cuantificación no está definido.

## 3. La compuerta de auditoría L6 {#3-the-l6-audit-gate}

Estos son criterios de revisión para las afirmaciones de auditoría. El
comando actual `verum audit --bundle` no implementa una comprobación
universal de autoaplicación L6 sobre todos los diagnósticos, citas y
campos de informe. Emite diagnósticos de ejecución con
`l4_load_bearing: false`; esto no debe presentarse como una prueba de
que se haya comprobado cada regla de articulación. Véase el
[protocolo de auditoría](../audit-protocol.md).

Los predicados estructurados a nivel de tipos en la banda CVE de
higiene de articulación (`AP-033`..`AP-040`) están implementados en
`crates/verum_kernel/src/arch_anti_pattern.rs`. Durante la fase ATS-V
del compilador (`phase_ats_v`), `AP-033`, `AP-035` (vía `strict: true`),
`AP-037` y `AP-038` están conectados directamente frente a las formas
`@arch_module` analizadas; `has_plan_attribute` (`AP-034`),
`in_mature_corpus` (indicador de corpus de `AP-035`),
`observer_role_register_mismatches` (`AP-036`) y `self_module_path`
(`AP-040`) aún no son poblados por `phase_ats_v` (y
`parse_foundation` solo acepta los seis fundamentos CHL, por lo que
`AP-039` se ejercita actualmente mediante contextos programáticos del
núcleo y pruebas unitarias y de sonda).

## 4. Autoaplicación — ¿sobrevive el marco? {#4-self-application-does-the-frame-survive}

La prueba decisiva de la higiene de articulación es si el marco CVE, al
aplicarse a sí mismo, *satisface* las tres prohibiciones de registro. La
respuesta es **sí**, por diseño.

La autoaplicación del marco:

- *«¿Es constructivo el marco CVE?»* — Sí, en CVE-L6. El marco se
  realiza como tipos de Verum y despachadores de auditoría.
- *«¿Es verificable el marco CVE?»* — Sí, en CVE-L6. El manifiesto de
  glifo CVE a regla es enumerable y auditado.
- *«¿Es ejecutable el marco CVE?»* — Sí, en CVE-L6. Cada compuerta de
  auditoría es un subcomando ejecutable.

Cada respuesta especifica su capa (CVE-L6). El vocabulario de cada
respuesta permanece dentro de L6. La universalidad está fundamentada en
la capa específica.

Por lo tanto, el marco *sobrevive* a su propia higiene de articulación.
Esta es la propiedad que hace a CVE adecuado como fundamento en lugar de
una mera convención.

## 5. Por qué son necesarias las prohibiciones {#5-why-the-prohibitions-are-necessary}

Un escepticismo natural: *«si el marco sobrevive mediante una aplicación
cuidadosa, ¿por qué exponer las prohibiciones explícitamente?»*

La respuesta: las prohibiciones no protegen el uso *previsto* del marco;
protegen el uso *no previsto* del marco. Una base de código que adopta
CVE puede producir informes de auditoría cuya prosa infrinja la
disciplina de higiene. Sin criterios de revisión L6, las infracciones de
registro se propagan silenciosamente a la crónica de auditoría.

Las prohibiciones son, por lo tanto, *criterios de calidad sobre la
crónica de auditoría*, análogos a cómo el verificador de tipos es una
compuerta de calidad sobre el código fuente. Ambos evitan que artefactos
silenciosamente erróneos lleguen a producción.

## 6. Disparadores comunes de prohibición de registro L6 {#6-common-l6-register-prohibition-triggers}

Tres patrones infringen con mayor frecuencia los criterios de revisión
L6:

**Disparador 1.** Un mensaje de diagnóstico que utiliza vocabulario de
nivel objeto para describir un concepto arquitectónico:

- Inválido: «Esta *función* tiene Lifecycle Theorem.»
- Válido: «Este *cog* tiene Lifecycle Theorem.»

**Disparador 2.** Un resumen de auditoría que agrega entre capas sin
especificar la capa:

- Inválido: «Total de artefactos constructivos: 1024.»
- Válido: «Total de artefactos constructivos CVE-L0: 1024.
  Total de artefactos constructivos CVE-L4: 64.»

**Disparador 3.** Una cita de marco que eleva un resultado sin
documentar el tránsito de capa:

- Inválido: «Citado bajo `@framework(joux_2009, "Theorem 4.2")`.»
- Válido: «Citado bajo `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")`.»
  (la cita especifica *qué clase* de teorema en *qué capa*)

Las correcciones para cada disparador son mecánicas durante la revisión
de crónicas y la redacción de diagnósticos.

## 7. La conexión L6 ↔ CVE-AH {#7-the-l6-cve-ah-connection}

La higiene de articulación en L6 se conecta con la banda CVE de higiene
de articulación mediante cuatro antipatrones portantes:

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — el rol del observador no coincide con el registro del contenido de la
  afirmación. Distinto de
  [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029) de MTAC:
  `AP-029` se dispara sobre decisiones arquitectónicas (una
  refactorización afirmada sin su adjunto inverso); `AP-036` se dispara
  sobre prosa de la crónica de auditoría donde el registro del
  observador y el contenido de la afirmación discrepan.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — cog `[T]` en modo estricto sin un `CognitiveSubstrate` declarado.
  La autodivulgación del sustrato forma parte de la higiene L6; véase
  [resumen §4.1 divulgación del sustrato](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — cog `[T]` bajo fundamento no-CHL (`CustomFoundation`) sin
  `FormalAnchoring` declarado. La ley arquitectónica se extiende entre
  dominios únicamente cuando el anclaje paralelo se nombra
  explícitamente; véase
  [resumen §4.2 frontera de anclaje formal](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — patrón `Shape` autorreferencial sin `SelfReferenceWitness`
  declarado. Operacionaliza la
  [disciplina de autorreferencia](#self-reference-spec) más abajo
  («nunca auto-X, siempre operador + punto fijo»). Cierra el invariante
  abierto de revisión arquitectónica **R4**.

En conjunto, las reglas de revisión de crónicas L6 cubren las
colisiones de registro a nivel de prosa, mientras que `AP-036`,
`AP-038`, `AP-039` y `AP-040` detectan colisiones de registro a nivel
del sistema de tipos y construcciones autorreferenciales sin testigo.

## 8. Autorreferencia: operador + punto fijo como disciplina a nivel de tipos {#self-reference-spec}

> **Declaraciones de sección.**
> `FormalAnchoring`: `CurryHowardLawvere` — Banach / Tarski / Adamek
> habitan dentro del anclaje CHL (teoremas categóricos de punto fijo).
> `Substrate`: `AnalyticDecompositional`. `Lifecycle`: `[T]` Teorema de
> la ley arquitectónica (operacionalizado vía
> [`AP-040`](../anti-patterns/articulation.md#ap-040)).

El principio de higiene de articulación es una especialización del
cierre CVE a **construcciones autorreferenciales**, enunciado en CVE-L4
(ley arquitectónica) y operacionalizado en CVE-L0 mediante
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040):

> **Principio (CVE-L4).** Para toda construcción autorreferencial $X$
> admitida en CVE-L0, la identidad de la construcción no es la mera
> afirmación «$X$ es $X$», sino el punto fijo
> $\mathrm{Fix}(\mathcal{T}_X)$ de un operador explícitamente nombrado
> $\mathcal{T}_X$ bajo un teorema de punto fijo citado en CVE-L4.

La descomposición CVE:

| Eje | Realización |
|---|---|
| **C** | el operador $\mathcal{T}_X$ se da de manera **constructiva** — una regla de transformación explícita sobre el argumento |
| **V** | la existencia del punto fijo se **demuestra** mediante un teorema de punto fijo: Banach para operadores contractivos, Tarski–Knaster para monótonos, Adamek para funtores continuos sobre categorías cocompletas |
| **E** | el punto fijo se **calcula** — las iteraciones $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ constituyen un programa |

El principio se aplica en todo dominio donde surge la autorreferencia:

| Dominio | La forma auto-X | Higiene de articulación |
|---|---|---|
| Matemáticas | «el conjunto de todos los conjuntos que no se contienen a sí mismos» | operador + punto fijo en una categoría donde tal punto existe y es único |
| Ingeniería de software | código automodificable | entorno de metaprogramación con seguridad de tipos; primero construir el operador de transformación, luego hallar el punto estable |
| Sistema jurídico | una constitución que regula su propia enmienda | un procedimiento formal de enmienda (operador) + el punto fijo como la constitución estable que sobrevive a las iteraciones de enmienda |
| Arquitectura de IA | un proceso de entrenamiento automodificable | operador de metaaprendizaje + punto fijo como la arquitectura estable que sobrevive al metaentrenamiento |
| Estructura organizacional | una organización que se reestructura a sí misma | procedimiento formal de reestructuración (operador) + punto fijo como la estructura estable |

La técnica de higiene de articulación es la **vía constructiva de
elusión** de la familia de teoremas de imposibilidad (Russell, Gödel,
Tarski, Lawvere y sus generalizaciones). Estos teoremas muestran que, en
un sistema completo, toda formulación «auto-X» conduce a una paradoja.
La higiene ofrece una manera operacional de trabajar con construcciones
autorreferenciales **sin** caer en la paradoja: en lugar de «auto-X», un
operador y su punto fijo en una categoría adecuada. Resulta aplicable no
solo en matemáticas, sino en cualquier dominio donde operen análogos de
estos teoremas de imposibilidad (sistemas de software vía teoría de la
computabilidad, sistemas jurídicos vía teoremas de imposibilidad sobre
autovalidación total, etc.).

La lectura operacional: **en CVE-L0 (nivel objeto), una afirmación
autorreferencial es admisible únicamente cuando se rearticula como el
punto fijo de un operador explícitamente nombrado bajo un teorema de
clase de punto fijo de CVE-L4.** Toda declaración `Shape`
autorreferencial en CVE-L0 sin un `SelfReferenceWitness` explícito es
operacionalmente indistinguible de una construcción de paradoja de
Russell; la mera afirmación «X es X» (o sus análogos en CVE-L0: un cog
que se cita a sí mismo en `composes_with`, una capacidad dirigida al
propio holón del cog, una constitución que ratifica su propio proceso de
enmienda) dispara
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
(`Error` en modo estricto, `Warning` en caso contrario).

Verum operacionaliza esta disciplina mediante dos tipos de primera
clase y un antipatrón dedicado.

### 8.1 Los dos tipos de primera clase {#8-1-the-two-new-types}

#### Clasificador por propiedad universal {#fixpoint-class-universal}

Categóricamente, un teorema de punto fijo es la afirmación de que para
una categoría elegida $\mathcal{C}$ y una clase elegida de endomorfismos
$\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$, todo
$\mathcal{T} \in \mathcal{E}$ tiene un punto fijo
$\mathrm{Fix}(\mathcal{T})$ y, cuando corresponde, el punto fijo es
único. El tipo de los testigos de punto fijo está, por lo tanto,
indexado por la terna $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

El tipo `FixpointClass` del lado de Verum
(`core.architecture.types.FixpointClass`, reflejado por
`verum_kernel::arch::FixpointClass`) habita directamente este
clasificador universal: es el tipo registro
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
donde cada componente es una enumeración separada:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

Los tres teoremas nombrados —Banach, Tarski–Knaster, Adamek— son
producidos por **constructores inteligentes** que fijan las ternas
canónicas $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

| Constructor inteligente | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Unicidad |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | único |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | existencia garantizada; unicidad condicional |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | único salvo isomorfismo canónico (álgebra inicial) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | según lo citado |

Un testigo se construye ergonómicamente llamando a
`fixpoint_class_banach()` (en correspondencia con
`verum_kernel::arch::FixpointClass::banach()` en el lado del núcleo), al tiempo que expone
la categoría y la clase de endomorfismos como campos consultables de
primera clase en lugar de ocultarlos dentro de una etiqueta plana.

La terna es **abierta**: otros teoremas nombrados (variante de retículo
de Knaster–Tarski, punto fijo de Kleene sobre dcpos, Brouwer para
automapas continuos de conjuntos convexos compactos, Lefschetz para
mapas algebraico-topológicos, ...) se admiten mediante
`fixpoint_class_custom_fixpoint(citation)` portando una cita
`@framework(...)`, enumerable mediante `verum audit --framework-axioms`.
A medida que se añaden nuevos teoremas de punto fijo al registro de
marcos de un proyecto, el clasificador universal se extiende sin
modificar ninguna enumeración.

Paridad entre lados: cada constructor inteligente y cada variante de
enumeración componente está verificada mediante prueba de anclaje por
`pin_fixpoint_class_four_canonical` en
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`) empaqueta el par
operador + punto fijo más la clase de punto fijo citada:

```verum
public type SelfReferenceWitness is {
    operator: Text,        // path to the cog implementing T_X
    fixed_point: Text,     // path to the cog implementing Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

El testigo reside en `ShapeDeclarations.self_reference:
Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) junto con `purpose`,
`substrate`, `anchoring` y `e_sense`. El predicado de `AP-040`
`check_self_reference_without_operator` en
`crates/verum_kernel/src/arch_anti_pattern.rs` exige que todo cog cuya
`Shape` exhiba un patrón auto-X porte un testigo distinto de `None`.

### 8.2 La regla de detección (AP-040) {#8-2-the-detection-rule-ap-040}

En `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
(ejercitado por las pruebas unitarias del núcleo y `arch_probe`;
`ctx.self_module_path` aún no es poblado por `phase_ats_v` ni por
`verum audit --arch-corpus`), la `Shape` de un cog exhibe un **patrón
auto-X** cuando `self_path` no está vacío y se cumple al menos una de
las siguientes condiciones:

1. La propia ruta de módulo del cog (`self_path`) aparece en
   `composes_with` (la variante más común).
2. Una entrada `Capability.Read` o `Capability.Write` en `exposes` o
   `requires` apunta a un recurso cuya cadena de etiqueta contiene
   `self_path` (por ejemplo
   `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
   desde el cog `synarc.governance.constitution`).
3. Una `Capability.CustomCapability(tag)` en `exposes` o `requires`
   cuya etiqueta contiene `self_path` (por ejemplo
   `synarc:holon/<self>`).

Cuando auto-X está presente, `AP-040` se dispara (`Error` en modo
estricto, `Warning` en caso contrario) salvo que
`Shape.declarations.self_reference` porte un testigo explícito.

### 8.3 Ejemplo resuelto — un cog de enmienda constitucional {#8-3-worked-example-a-constitution-amendment-cog}

**Sin testigo (dispara AP-040 cuando se suministra `self_module_path`):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarations omitted: strict mode triggers AP-037/AP-038, and AP-040
    // rejects the unwitnessed self-reference when self_module_path is checked
)
module synarc.governance.constitution;
```

El cog se cita a sí mismo en `composes_with` (la forma de la paradoja de
Russell: «la constitución está compuesta de la constitución»). Bajo
`check_self_reference_without_operator`, el modo estricto rechaza la
declaración con severidad `Error`.

**Con testigo (admitido por AP-037, AP-038 y AP-040):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, witnessed
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

El testigo rearticula la mera auto-X como: *la constitución es el punto
fijo único del operador de enmienda bajo el teorema de Banach*.
`AP-040` admite el cog porque `self_reference` está presente; cualquier
teorema de punto fijo personalizado suministrado mediante
`fixpoint_class_custom_fixpoint(citation)` se empareja con un marcador
`@framework(...)` para que `verum audit --framework-axioms` enumere la
base citada.

### 8.4 La disciplina aplicada a funcionalidades existentes de cadena {#8-4-the-discipline-applied-to-existing-chain-features}

Varios conceptos a nivel de cadena que parecen autorreferencia se
articulan como operador + punto fijo. Las rutas siguientes nombran
módulos del proyecto **chain**, no del árbol del compilador o de la
biblioteca estándar de Verum — ninguna de ellas resuelve bajo `core/` o
`crates/`, y son ejemplos externos ilustrativos:

| Concepto | Operador | Punto fijo | Clase |
|---|---|---|---|
| Rotación del conjunto de validadores (§A2.6) | `synarc.consensus.rotation_operator` | conjunto activo de validadores | `fixpoint_class_tarski()` (monótono sobre retículo ponderado por participación) |
| Protección coinductiva de holones (§L6) | `synarc.cognition.holon_operator` | holón autosimilar en profundidad N | `fixpoint_class_adamek()` (funtor continuo sobre coálgebra) |
| Articulación canónica de Diakrisis (§A1.1) | `core.math.diakrisis.canonicalize` | forma canónica única | `fixpoint_class_banach()` (contractivo sobre métrica de Bures) |
| Autoaplicación de paquete de auditoría (§L4) | `chain.audit.self_audit` | cog de auditoría de estado `[T]` | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Cada uno de estos casos es una autorreferencia legítima porque el cog
declara explícitamente el operador y el punto fijo. `AP-040` detecta
los cogs que exhiben autorreferencia sin declarar un testigo.

## 9. La disciplina aplicada — un ejemplo de revisión de crónica {#8-the-discipline-applied-a-real-example}

Un breve ejemplo resuelto de revisión L6 sobre prosa de crónica.
Suponga que una nota de la crónica de auditoría contiene:

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

La revisión frente a la Prohibición 3 señala *universalidad sin
fundamento* — ¿sobre qué escenarios? ¿Todos los escenarios posibles,
la batería predeterminada de cinco entradas o pares personalizados?

Reescrito con alcance explícito:

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

La afirmación acotada nombra la entrada exacta y la rama de veredicto,
de modo que un auditor pueda verificar la afirmación directamente
contra `target/audit-reports/counterfactual.json`.

## 10. Referencias cruzadas {#9-cross-references}

Marcadores de relación según la convención introducida en
[tres ejes §5](./three-axes.md#5-cross-references):

- *marco:* [Resumen CVE](./overview.md) — ley arquitectónica universal
  CVE (esta página operacionaliza L6).
- *marco:* [Tres ejes](./three-axes.md) — ejes C/V/E cuya
  autoaplicación en L6 audita esta página.
- *marco:* [Siete capas](./seven-layers.md) — dónde se sitúa L6 en la
  estratificación.
- *operacionalización:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  y [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — contrapartes en el sistema de tipos para colisiones de registro.
- *operacionalización:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — autodivulgación del sustrato (véase
  [resumen §4.1](./overview.md#substrate-disclosure)).
- *operacionalización:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — frontera de anclaje formal (véase
  [resumen §4.2](./overview.md#anchoring-disclosure)).
- *operacionalización:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — disciplina de autorreferencia operador + punto fijo (véase
  [§8 más arriba](#self-reference-spec)).
- *operacionalización:* [Protocolo de auditoría](../audit-protocol.md)
  — ejecutor de compuertas y alcance de los diagnósticos de `--bundle`.
