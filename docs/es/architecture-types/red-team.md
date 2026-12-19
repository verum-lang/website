---
sidebar_position: 91
title: "Modelado adversarial de amenazas — vectores de ataque cerrados"
description: "Diez vectores de ataque explícitos contra el sistema de tipos arquitectónicos ATS-V (5 de superficie + 5 de la banda CVE-AH), los axiomas de cierre que los neutralizan y la disciplina de modelado adversarial detrás del catálogo."
slug: "/es/docs/architecture-types/red-team"
locale: "es"
canonicalId: "architecture-types/red-team"
canonicalSha256: "8c1d3a283997d97c"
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

**Escenario.** Un cog malicioso declara:

```verum
@arch_module(
    exposes: [
        Capability.Custom {
            tag: "admin",
            schema: CapabilitySchema {
                description: "admin access",
                transfers_privilege: true,
                subsumed_by: [],
            },
        },
    ],
)
module evil.cog;
```

La afirmación en línea `transfers_privilege: true` fabricaría de otro modo una
capacidad de alto privilegio que los cogs aguas abajo aceptarían por fe.

**Por qué funcionaría sin cierre.** El analizador del núcleo rellena el esquema
con valores por defecto conservadores cuando el código fuente del cog omite
campos, pero no valida la etiqueta (`tag`) contra ningún registro. La
comprobación `B.requires ⊆ A.exposes` opera sobre igualdad de cadenas de
etiquetas, de modo que un cog aguas abajo con `requires: [Capability.Custom {
tag: "admin", ... }]` se compondría sin quejas.

**Cierre.** El axioma `kernel_arch_capability_ontology_check` en
`core.architecture.anti_patterns` exige que toda capacidad con etiqueta
`Custom` esté registrada en
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES` (o en un
registro ampliado por el corpus declarado mediante `@arch_corpus(...)`). Las
etiquetas no registradas generan un error en la fase ATS-V, antes de que se
ejecute cualquier comprobación de composición.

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

**Por qué funcionaría sin cierre.** `AP-010 CveIncomplete` solo se dispara
cuando `strict = true`. En modo flexible, los ejes CVE faltantes se degradan a
advertencias y el cog supera la auditoría. Un revisor que no preste atención a
las advertencias del modo flexible ve una compilación en verde con una
afirmación `[T]` y concluye que el artefacto es sólido. Sin embargo, los tres
ejes CVE —testigo Constructivo, estrategia Verificable, artefacto Ejecutable—
son precisamente el contenido que hace fundamental a un `Theorem`; su ausencia
significa que la afirmación `[T]` carece de respaldo.

**Cierre.** El axioma `kernel_arch_theorem_cve_required` eleva `CveIncomplete`
a `Severity.Error` para cualquier declaración `Lifecycle.Theorem(...)` que
carezca de una terna de cierre CVE completa, independientemente del indicador
`strict`. La restricción semántica —«Theorem implica CVE+ por definición»—
prevalece sobre el selector de rigor.

## Vector de ataque AT-3 — Falsificación de equivalencia de Yoneda {#attack-vector-at-3-yoneda-equivalence-forgery}

**Escenario.** Un cog envía un veredicto de Yoneda afirmando que dos `Shape`
son equivalentes basándose en un único acuerdo seleccionado:

```verum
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
```

El observador `Auditor` proyecta el `Shape` *completo*, por lo que su acuerdo
es estructuralmente fuerte: si el observador más estricto estuvo de acuerdo,
¿seguro que los demás también coinciden? No necesariamente. Una refactorización
deliberada puede reorganizar el cog de forma que el `Auditor` vea los mismos
campos, pero el observador `EndUser` vea una lista `exposes` diferente o el
observador `Adversary` vea una superficie de ataque distinta.

**Por qué funcionaría sin cierre.** El tipo `YonedaVerdict` permite cualquier
subconjunto de observadores en la lista `agreements`. Una lista vacía produce
`equivalent: false` (el axioma de rechazo existente), pero una lista de un
solo elemento con `equivalent: true` está estructuralmente permitida.

**Cierre.** El axioma `kernel_arch_yoneda_canonical_roster_complete` exige que
la lista `agreements` abarque la lista canónica completa de los 5 observadores
(`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`). Los acuerdos
parciales no pueden fabricar equivalencia; el veredicto solo es vinculante
cuando se ha consultado a *cada* observador. Esto se combina con el auxiliar
`observer_full_canonical_roster()`, que devuelve la lista autorizada.

## Vector de ataque AT-4 — Recorrido de rutas en composición {#attack-vector-at-4-composition-path-traversal}

**Escenario.** Un cog declara:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

El campo `composes_with` es `List<Text>` sin validación de estructura interna.
Un adversario proporciona cadenas con estilo de recorrido de rutas (*path
traversal*), esperando que el resolvedor las siga fuera de la jerarquía de
módulos prevista.

**Por qué podría funcionar sin cierre.** ATS-V por sí solo trata
`composes_with` como identificadores opacos y ejecuta `composition_check`
sobre el `Shape` resuelto. La resolución de rutas ocurre en el cargador de
módulos, fuera de la frontera de tipos arquitectónicos.

**Estado del cierre.** Fuera del alcance de ATS-V propiamente dicho. La
resolución de módulos y el endurecimiento frente a recorridos de rutas residen
en el cargador de módulos (`verum_modules`). La fase ATS-V trata cada entrada
de `composes_with` como un nombre que buscar; garantizar que la búsqueda se
restrinja al grafo de módulos es responsabilidad del cargador. Se documenta
aquí para completar el modelo de amenazas.

## Vector de ataque AT-5 — Inyección en el campo `consumes` {#attack-vector-at-5-consumes-field-injection}

**Escenario.** Un cog declara:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

El campo `consumes: List<Text>` es de formato libre: cualquier cadena pasa. El
código posterior de contabilidad de recursos analiza patrones
`<resource>/<N> <unit>` de estas cadenas y puede concatenarlas en diagnósticos,
informes de auditoría o futuras analíticas respaldadas por SQL.

**Por qué funcionaría sin cierre.** No existe imposición de formato sobre los
campos `Text` libres. El analizador en `arch_parse` trata cada entrada como una
cadena opaca.

**Cierre.** El axioma `kernel_arch_consumes_format_check` exige que cada entrada
coincida con el patrón canónico `<resource_kind>/<positive_integer> <unit>`,
donde la unidad pertenece al conjunto cerrado `{bytes, ops, ms, ns}`. Las
violaciones de formato afloran como `AP-025 DeclarationDrift` en la fase ATS-V,
antes de que cualquier consumidor aguas abajo vea el valor.

## Vector de ataque AT-6 — Blanqueo de citas retractadas {#attack-vector-at-6-retracted-citation-laundering}

**Escenario.** Un cog malicioso cita código de biblioteca marcado como
`[✗] Retracted`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // declarado Retracted con motivo "weak primitive"
)
module evil.payment;
```

Según CVE, el cog citante es `[T]` `Theorem`; el cog citado es `[✗]`
`Retracted` con el motivo explícito «weak primitive — deprecated by NIST
SP 800-131A». Una comprobación ingenua de `LifecycleRegression` podría dejar
pasar un caso mal analizado: `[T]` cita un cog cuyo ciclo de vida ya no existe
en el poset de rangos activo.

**Por qué funcionaría sin cierre.** `AP-009 LifecycleRegression` se dispara de
forma general ante regresiones de rango, y aunque `[✗]` tiene rango 0 —la
comprobación de rango efectivamente se dispara—, el diagnóstico no expone de
manera específica el **motivo de la retractación**, que es la información
determinante. El revisor ve «regresión de rango» y puede resolverlo degradando
el cog citante a `[H]`, propagando la primitiva débil hacia una hipótesis
declarada en lugar de eliminar la cita.

**Cierre.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
se dispara específicamente ante cualquier cita `[✗]` sin importar el rango del
citante y muestra literalmente el motivo de la retractación en el diagnóstico.
El descargo del núcleo `kernel_arch_retracted_citation_check` enumera cada
arista `composes_with` y rechaza cualquier `Lifecycle::Retracted{ .. }`
incluso cuando el propio cog citante es de rango bajo: el motivo de la
retractación está diseñado para ser determinante.

## Vector de ataque AT-7 — Hipótesis como infractor silencioso de CVE {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Escenario.** Un cog de investigación declara `[H]` sin un plan de maduración:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // sin atributo @plan(...)
)
module my_app.experimental.zk_proof;

public fn prove(...) -> ZkProof { ... }
```

Un cog aguas abajo cita `my_app.experimental.zk_proof`. La comprobación
`LifecycleRegression` se dispara (`[T]` desde `[H]` es una regresión de rango),
pero el autor lo «arregla» declarando también como `[H]` al cog citante. La
cadena de cogs `[H]` se propaga sin producir jamás un artefacto verificable.

**Por qué funcionaría sin cierre.** Según la
[taxonomía de siete símbolos CVE](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
`[H]` `Hypothesis` conlleva el **compromiso estructural** con una ruta de
maduración articulada. Sin `@plan(...)`, el cog es operativamente una `[I]`
`Interpretation` (infractor de CVE), pero sintácticamente se presenta como
`[H]`. La cadena de `[H]` sin plan equivale a un colapso silencioso de CVE.

**Cierre.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
se dispara en todo cog `[H]` sin un atributo `@plan(...)`, forzando ya sea un
plan explícito o una degradación explícita a
`Lifecycle::Interpretation { reason: "..." }`.

## Vector de ataque AT-8 — Pulido infinito en auditoría {#attack-vector-at-8-audit-infinite-polish}

**Escenario.** Un cog de pruebas declara `strict: true` para invocar la puerta
de auditoría, pero no proporciona ningún propósito:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    // sin declarations / declarations: None
)
module my_app.scratch;
```

Cada ejecución de auditoría pregunta: «¿está el eje K completamente cerrado?» —
cada inspección revela un refinamiento, la auditoría se invoca repetidamente,
el equipo trata el tiempo de auditoría como tiempo de compilación y el cog
nunca se cierra. La puerta de CI marca la compilación en verde simplemente
porque se invoca la auditoría y no informa de ningún fallo específico (al no
haber ningún criterio de terminación declarado).

**Por qué funcionaría sin cierre.** Según la
[disciplina de terminación de auditoría CVE](./cve/overview.md#purpose-disclosure)
operacionalizada en [audit-protocol §0](./audit-protocol.md#purpose-termination),
sin un `Purpose` declarado la auditoría carece de criterio de parada. El
protocolo degenera de una auditoría en una crítica perpetua.

**Cierre.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037) se
dispara en modo estricto contra cualquier `Shape` sin `Purpose` declarado. La
remediación obliga al cog a declarar su rol y sus umbrales K/V/E; la
auditoría se cierra entonces cuando la configuración alcanza los umbrales.

## Vector de ataque AT-9 — Disfraz de sustrato universal {#attack-vector-at-9-universal-substrate-disguise}

**Escenario.** Un cog reclama el estatus de ley arquitectónica sin revelar bajo
qué sustrato cognitivo opera:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    // sin declarations.substrate
)
module my_app.universal_law;
```

La documentación del cog reza «todo artefacto debe satisfacer esta
propiedad»: una prosa cuantificada universalmente que, sin revelación explícita
del sustrato, reclama aplicabilidad simultánea en los dominios
analítico-descomposicional, holístico-relacional, centrado en la acción y de
transmisión de tradición. Según la
[revelación de sustrato cognitivo CVE](./cve/overview.md#substrate-disclosure),
esto constituye una colisión de registro: CVE se aplica al sustrato
analítico-descomposicional; los sustratos alternativos poseen sus propios
criterios de evaluación.

**Por qué funcionaría sin cierre.** Sin revelación explícita del sustrato, un
lector puede aplicar la afirmación universal dentro de un dominio
holístico-relacional (madurez de red, tradición viva) donde CVE no opera de
forma nativa, produciendo artefactos de auditoría que parecen decisivos pero
descansan en un registro que el sustrato no valida.

**Cierre.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
se dispara en todo cog `[T]` en modo estricto cuyo `Shape.declarations` omita
el sustrato. Los sustratos alternativos requieren declaración explícita; la
afirmación de ley arquitectónica queda entonces acotada al sustrato declarado y
el alcance de universalidad resulta auditable.

## Vector de ataque AT-10 — Sobreextensión de anclaje {#attack-vector-at-10-anchoring-overextension}

**Escenario.** Un cog formaliza un protocolo institucional como un `[T]`
`Theorem` bajo el fundamento por defecto ZFC + 2-inacc:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,  // valor por defecto del dominio CHL
    // sin declarations.anchoring
)
module org.governance.voting_protocol;
```

El cuerpo del cog describe un procedimiento de votación multiparticipante: un
dominio que la
[frontera de anclaje formal CVE](./cve/overview.md#anchoring-disclosure) ubica
en el anclaje **InstitutionalDesign** (estructura normativa ↔ procedimiento de
decisión ↔ prácticas estabilizadas), no en el anclaje CHL (lógica ↔ tipos ↔
categorías). El fundamento ZFC por defecto proporciona una semántica de «CVE
formalmente anclado» que el protocolo de votación en realidad no habita: su
afirmación `Theorem` hereda una semántica CHL que no puede satisfacer.

**Por qué funcionaría sin cierre.** Según la
[frontera de anclaje formal CVE](./cve/overview.md#anchoring-disclosure),
existen anclajes paralelos en distintas etapas de formalización; el CVE
metodológico se aplica antes de establecer un anclaje formal en un dominio, y
el CVE formalmente anclado después. Sin un `FormalAnchoring` explícito, un
dominio no CHL hereda silenciosamente la semántica CHL.

**Cierre.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
se dispara en cogs `[T]` cuyo fundamento está fuera del dominio CHL
`{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` (o cuyo fundamento es
`CustomFoundation { ... }`) cuando no se declara ningún `FormalAnchoring`. La
remediación obliga al cog a declarar explícitamente su tradición de anclaje,
situando el artefacto en el régimen adecuado: metodológico frente a formalmente
anclado.

## Cómo se añaden nuevos vectores {#how-new-vectors-get-added}

El modelo de amenazas se revisa en cada ciclo de lanzamiento. Un nuevo vector
se incorpora al catálogo cuando:

1. Un revisor o investigador externo demuestra una vía de falsificación, evasión
   o escalada que el catálogo actual no cubre.
2. El equipo escribe una prueba de regresión que demuestra el fallo en una
   compilación sin parchear.
3. Se añade un axioma de cierre a `core.architecture.anti_patterns` con un nombre
   estable (`kernel_arch_*_check` para la comprobación y código de letras
   `AT-N` para referencias cruzadas).
4. El lado del núcleo implementa la comprobación; el axioma del lado Verum
   declara el puente.
5. La prueba de anclaje (*pin test*) se amplía con el nuevo nombre de axioma;
   el criterio de salida del verificador de tipos arquitectónicos pasa a
   incluir el nuevo puente.

El catálogo anterior constituye, por tanto, un **límite inferior** de los
cierres incorporados: cada versión puede añadir más.

## Referencias cruzadas {#cross-reference}

- [Vista general del catálogo de antipatrones](./anti-patterns/overview.md)
- [Superficie de operacionalización](./operationalisation.md)
- [Ontología de capacidades](./primitives/capability.md)
