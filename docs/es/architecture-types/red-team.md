---
sidebar_position: 91
title: "Modelado adversarial de amenazas — vectores de ataque cerrados"
description: "Diez vectores de ataque explícitos contra el sistema de tipos arquitectónicos ATS-V (5 de superficie + 5 de la banda CVE-AH), los axiomas de cierre que los neutralizan y la disciplina de modelado adversarial detrás del catálogo."
slug: "/es/docs/architecture-types/red-team"
locale: "es"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Modelado adversarial de amenazas — vectores de ataque cerrados {#adversarial-threat-modelling-closed-attack-vectors}

Un sistema de tipos que detecta errores honestos es necesario, pero no
suficiente. Un adversario que redacte declaraciones `@arch_module(...)`
sondeará las fronteras: qué comprobaciones son decidibles solo en la
superficie, cuáles dependen del estado del núcleo y cuáles están ausentes de
forma silenciosa. Esta página documenta los diez vectores de ataque canónicos
contra ATS-V —cinco contra la superficie canónica (AT-1..AT-5) y cinco contra
los conceptos fundamentales de la
[arquitectura CVE](./cve/overview.md) (AT-6..AT-10)—, los axiomas de cierre que
los neutralizan y la disciplina de modelado de amenazas empleada para enumerar
nuevos vectores.

## Vector de ataque AT-1 — Falsificación de la ontología de capacidades {#attack-vector-at-1-capability-ontology-forgery}

**Escenario.** Un cog malicioso declara una capacidad personalizada no registrada:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

En `core.architecture.types`, las capacidades personalizadas utilizan
`Capability.CustomCapability(Text)`, reflejadas en el lado del núcleo como
`verum_kernel::arch::Capability::Custom { tag, schema }` con un registro `CapabilitySchema`
(`description`, `transfers_privilege`, `subsumed_by`). En tiempo de análisis
sintáctico, `@arch_module(...)` analiza `Capability.Custom("admin")` (y
cualquier expresión de capacidad no reconocida) en `verum_kernel::arch::Capability::Custom` con
valores por defecto conservadores en el esquema (`transfers_privilege: false`).

**Por qué funcionaría sin cierre.** El analizador del núcleo rellena el esquema
con valores por defecto conservadores cuando el código fuente proporciona una
etiqueta personalizada, pero no valida `tag` contra ningún registro. Como las
comprobaciones de composición `B.requires ⊆ A.exposes` comparan las capacidades
personalizadas por nombre de etiqueta, un cog aguas abajo que requiera la misma
etiqueta `"admin"` no registrada se compondría sin quejas, permitiendo que
nombres arbitrarios de capacidades personalizadas eludan la revisión de la
ontología.

**Cierre.** El axioma `kernel_arch_capability_ontology_check` en
`core.architecture.anti_patterns` (implementado por
`check_capability_ontology_v` en `verum_kernel::arch_anti_pattern`) exige que
toda etiqueta de capacidad personalizada aparezca en
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES` (o en un
registro ampliado por el corpus proporcionado). Las etiquetas no registradas
afloran como `AP-001 CapabilityEscalation` (`ATS-V-AP-001`, `Severity.Error`)
durante la fase ATS-V, independientemente de `strict`.

## Vector de ataque AT-2 — Teorema sin CVE {#attack-vector-at-2-theorem-without-cve}

**Escenario.** Un cog declara:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // modo flexible
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E omitidos
)
module honest_looking.cog;
```

El estado `[T]` `Theorem` transmite «completamente demostrado y fundamental»
a todo revisor y a todo cog que cite este (`AP-009` trata `Theorem` como el
rango más alto, lo que significa que los cogs de rango inferior pueden depender
de él con seguridad).

**Por qué funcionaría sin cierre.** La comprobación base `AP-010 CveIncomplete`
emite un error estricto únicamente cuando `strict: true`. En modo flexible, los
ejes CVE faltantes permanecerían como advertencias y dejarían pasar la
compilación. Un revisor que pase por alto las advertencias del modo flexible ve
una compilación en verde con una afirmación `[T]` cuyos tres ejes CVE —testigo
Constructivo, estrategia Verificable y artefacto Ejecutable— están ausentes.

**Cierre.** El axioma `kernel_arch_theorem_cve_required` (implementado por
`check_theorem_cve_required_v`) eleva `AP-010 CveIncomplete` a `Severity.Error`
para cualquier declaración `Lifecycle.Theorem(...)` que carezca de una terna de
cierre CVE completa (`closure_degree < 3`), independientemente del indicador
`strict`. La restricción semántica —`Theorem` implica cierre CVE+ completo—
prevalece sobre el selector de rigor.

## Vector de ataque AT-3 — Falsificación de equivalencia de Yoneda {#attack-vector-at-3-yoneda-equivalence-forgery}

**Escenario.** Un cog envía un veredicto de Yoneda afirmando que dos formas son
equivalentes basándose en un único acuerdo seleccionado:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

El observador `Auditor` proyecta la forma completa, por lo que su acuerdo es
estructuralmente fuerte; sin embargo, una lista curada de un solo observador
omite comprobaciones independientes de los demás observadores (`EndUser`,
`PeerCog`, `Stakeholder`, `Adversary`).

**Por qué funcionaría sin cierre.** El registro `YonedaVerdict` permite
cualquier lista de entradas `ObserverAgreement`. Una lista vacía produce
`equivalent: false` (exigido por `yoneda_verdict_equivalent_predicate`), pero
una lista de un solo elemento con `equivalent: true` está estructuralmente bien
tipada.

**Cierre.** El axioma `kernel_arch_yoneda_canonical_roster_complete`
(implementado por `check_yoneda_canonical_roster_complete_v`) exige que todo
veredicto de equivalencia declarado abarque la lista canónica completa de los 5
observadores (`end_user`, `peer_cog`, `stakeholder`, `auditor`, `adversary`).
Las listas incompletas afloran como `AP-032 YonedaInequivalentRefactor`
(`ATS-V-AP-032`, `Severity.Error`). Esto se combina con
`observer_full_canonical_roster()` en `core.architecture.mtac`.

## Vector de ataque AT-4 — Recorrido de rutas en composición {#attack-vector-at-4-composition-path-traversal}

**Escenario.** Un cog declara:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

El campo `composes_with` tiene tipo `List<Text>` sin restricción de sintaxis de
rutas dentro del registro de forma. Un adversario proporciona cadenas con estilo
de recorrido de rutas (*path traversal*), sondeando si la resolución escapa de
la jerarquía de módulos prevista.

**Por qué podría funcionar sin cierre.** ATS-V por sí solo trata
`composes_with` como nombres de módulo opacos y comprueba la composición frente
a las formas resueltas. La resolución de rutas ocurre en el cargador de módulos,
fuera de la frontera de tipos arquitectónicos.

**Estado del cierre.** Fuera del alcance de ATS-V propiamente dicho. La
resolución de módulos y el endurecimiento frente a recorridos de rutas residen
en el cargador de módulos (`verum_modules`). La fase ATS-V trata cada entrada
de `composes_with` como un nombre que buscar; restringir las búsquedas al grafo
de módulos es responsabilidad del cargador. Se documenta aquí para completar el
modelo de amenazas.

## Vector de ataque AT-5 — Inyección en el campo `consumes` {#attack-vector-at-5-consumes-field-injection}

**Escenario.** Un cog declara:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

El campo `consumes: List<Text>` transporta entradas de consumo de recursos. Los
consumidores posteriores de contabilidad de gas y auditoría esperan entradas
estructuradas `<resource>/<N> <unit>` en lugar de cadenas arbitrarias.

**Por qué funcionaría sin cierre.** Sin imposición de formato sobre las
entradas de `List<Text>`, `arch_parse` acepta cualquier literal de cadena y lo
pasa aguas abajo.

**Cierre.** El axioma `kernel_arch_consumes_format_check` (implementado por
`check_consumes_format_v`) exige que cada entrada coincida con
`<resource_kind>/<positive_integer> <unit>`, donde `<positive_integer>` es un
entero en base 10 estrictamente positivo sin ceros a la izquierda y `<unit>`
pertenece al conjunto cerrado `{bytes, ops, ms, ns}`. Las violaciones de
formato afloran como `AP-025 DeclarationDrift` (`ATS-V-AP-025`,
`Severity.Error`) en la fase ATS-V, antes de que cualquier consumidor aguas
abajo procese el valor.

## Vector de ataque AT-6 — Blanqueo de citas retractadas {#attack-vector-at-6-retracted-citation-laundering}

**Escenario.** Un cog malicioso cita código de biblioteca marcado como
`[✗] Retracted`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // declarado Retracted
)
module evil.payment;
```

Según CVE, el cog citante es `[T]` `Theorem`, mientras que el cog citado es
`[✗]` `Retracted` con un motivo de retractación registrado.

**Por qué funcionaría sin cierre.** `AP-009 LifecycleRegression` se dispara de
forma general ante regresiones de rango (`[✗]` tiene rango 0), lo que podría
tentar a un autor a silenciar la brecha de rango degradando el cog citante a un
rango de ciclo de vida inferior como `[H]` en lugar de eliminar la dependencia
respecto a un módulo retractado.

**Cierre.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(descargo del núcleo `kernel_arch_retracted_citation_check`, implementado por
`check_retracted_citation_use`) inspecciona `cited_lifecycles` y rechaza con
`Severity.Error` cada vez que cualquier cog no retractado cita un cog
`Lifecycle.Retracted(...)`, independientemente del rango del propio cog citante.
El diagnóstico nombra el cog retractado citado e indica su eliminación o
migración hacia su reemplazo declarado (solo otro cog `Lifecycle.Retracted(...)`
puede enlazar a una entrada retractada de la crónica).

## Vector de ataque AT-7 — Hipótesis como infractor silencioso de CVE {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Escenario.** Un cog de investigación declara `[H]` sin un plan de maduración:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // sin atributo @plan(...)
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Un cog aguas abajo cita `my_app.experimental.zk_proof`. `AP-009
LifecycleRegression` rechaza que `[T]` cite `[H]`, pero un autor puede propagar
`[H]` a través de módulos aguas abajo sin proporcionar jamás una ruta de
maduración hacia un artefacto verificable.

**Por qué funcionaría sin cierre.** Según la
[taxonomía de siete símbolos CVE](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
`[H]` `Hypothesis` conlleva el **compromiso estructural** con una ruta de
maduración articulada. Sin `@plan(...)`, el cog es operativamente una `[I]`
`Interpretation` (infractor de CVE) mientras sintácticamente se presenta como
`[H]`.

**Cierre.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(descargo del núcleo `kernel_arch_hypothesis_plan_check`, implementado por
`check_hypothesis_without_maturation_plan`) comprueba cada cog
`Lifecycle.Hypothesis(...)` contra `DiagnosticContext.has_plan_attribute`,
emitiendo `Severity.Error` cuando `strict: true` y `Severity.Warning` cuando
`strict: false`, exigiendo ya sea un atributo `@plan(...)` explícito o una
degradación explícita a `Lifecycle.Interpretation("...")`.

## Vector de ataque AT-8 — Pulido infinito en auditoría {#attack-vector-at-8-audit-infinite-polish}

**Escenario.** Un cog declara `strict: true` para invocar la puerta de
auditoría estricta sin declarar un `Purpose`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations omitido (Maybe.None)
)
module my_app.scratch;
```

Sin un criterio de terminación declarado, las sucesivas pasadas de auditoría no
tienen un objetivo acotado para determinar cuándo el cog está listo para
cerrarse.

**Por qué funcionaría sin cierre.** Según la
[disciplina de terminación de auditoría CVE](./cve/overview.md#purpose-disclosure)
operacionalizada en [audit-protocol §0](./audit-protocol.md#purpose-termination),
una auditoría sin un `Purpose` declarado carece de criterio de parada y
degenera en una crítica indefinida.

**Cierre.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(descargo del núcleo `kernel_arch_boundless_audit_check`, implementado por
`check_boundless_audit`) se dispara con `Severity.Error` en modo estricto contra
cualquier `ModuleShape` (`Shape` en el núcleo) cuyo campo `declarations` o
`declarations.purpose` sea `Maybe.None`. La remediación exige declarar
`Purpose { role, k_min, v_min, e_min }` para que la auditoría termine una vez
alcanzados los umbrales K/V/E configurados.

## Vector de ataque AT-9 — Disfraz de sustrato universal {#attack-vector-at-9-universal-substrate-disguise}

**Escenario.** Un cog reclama el estatus de ley arquitectónica en modo estricto
sin revelar bajo qué sustrato cognitivo opera:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate omitido
)
module my_app.universal_law;
```

Sin revelación explícita del sustrato, una afirmación `[T]` estricta se presenta
como universalmente aplicable en dominios donde el modo analítico-descomposicional
de CVE no se aplica de forma nativa.

**Por qué funcionaría sin cierre.** Según la
[revelación de sustrato cognitivo CVE](./cve/overview.md#substrate-disclosure),
omitir `substrate` oculta el modo operativo bajo el cual se evalúa la
afirmación, permitiendo aplicaciones erróneas entre registros.

**Cierre.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(descargo del núcleo `kernel_arch_implicit_substrate_check`, implementado por
`check_implicit_substrate`) se dispara con `Severity.Error` en todo cog
`Lifecycle.Theorem(...)` en modo estricto cuyo `declarations.substrate` sea
`Maybe.None`. Declarar `CognitiveSubstrate` explícitamente acota la afirmación a
su modo operativo declarado.

## Vector de ataque AT-10 — Sobreextensión de anclaje {#attack-vector-at-10-anchoring-overextension}

**Escenario.** Un cog formaliza un dominio no CHL (como un procedimiento de
gobernanza institucional) como un `[T]` `Theorem` bajo un fundamento
personalizado no CHL sin declarar su `FormalAnchoring` paralelo:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // sin FormalAnchoring declarado
    s
}
```

Los seis fundamentos CHL integrados (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) habitan el anclaje de Curry-Howard-Lawvere (lógica ↔ tipos ↔
categorías). Los dominios anclados fuera de CHL —como `InstitutionalDesign`,
`ControlTheory`, `AutomataTheory` o `DistributedProtocols`— poseen fronteras de
anclaje formal distintas.

**Por qué funcionaría sin cierre.** Según la
[frontera de anclaje formal CVE](./cve/overview.md#anchoring-disclosure), el CVE
metodológico se aplica antes de establecer un anclaje formal en un dominio y el
CVE formalmente anclado después. Sin un `FormalAnchoring` explícito, un
artefacto `[T]` personalizado no CHL reclamaría silenciosamente semántica
formalmente anclada sin identificar su tradición de anclaje.

**Cierre.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(descargo del núcleo `kernel_arch_anchoring_overextension_check`, implementado
por `check_anchoring_overextension`) se dispara en cualquier forma
`Lifecycle.Theorem(...)` cuyo fundamento quede fuera de las seis variantes CHL
integradas (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`, `Eff`) —es decir,
`Foundation.CustomFoundation(...)`— cuando `declarations.anchoring` es
`Maybe.None` (`Severity.Error` cuando `strict: true`, `Severity.Warning` cuando
`strict: false`). Ten en cuenta que `verum_kernel::arch_parse::parse_foundation` actualmente
solo analiza las seis variantes CHL integradas en `@arch_module(...)`; `AP-039`
hace cumplir la frontera cada vez que una forma `verum_kernel::arch::Foundation::Custom` entra en la
comprobación de antipatrones del núcleo.

## Cómo se añaden nuevos vectores {#how-new-vectors-get-added}

El catálogo canónico en `core.architecture.anti_patterns` abarca 46 antipatrones
(`AP-001..AP-046`), incluido el cierre de autorreferencia
(`AP-040 SelfReferenceWithoutOperator`) y la banda de honestidad de pruebas
(`AP-041..AP-046`). Un nuevo vector de amenaza se incorpora al catálogo cuando:

1. Un revisor o investigador demuestra una vía de falsificación, evasión o
   escalada que las comprobaciones actuales no cubren.
2. Una prueba de regresión demuestra el fallo en una compilación sin parchear.
3. Se añade un axioma de cierre a `core.architecture.anti_patterns` con un
   nombre estable (`kernel_arch_*_check`) y se referencia cruzadamente bajo un
   código de vector (`AT-N`).
4. El núcleo implementa la comprobación en `verum_kernel::arch_anti_pattern` y
   registra el puente de despacho intrínseco.
5. La prueba de anclaje entre lados
   (`crates/verum_kernel/tests/k_arch_v_alignment.rs`) se amplía para cubrir el
   nuevo axioma y el código de antipatrón.

## Referencias cruzadas {#cross-reference}

- [Vista general del catálogo de antipatrones](./anti-patterns/overview.md)
- [Superficie de operacionalización](./operationalisation.md)
- [Ontología de capacidades](./primitives/capability.md)
