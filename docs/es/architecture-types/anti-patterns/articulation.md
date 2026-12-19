---
sidebar_position: 3
title: "Ontología de frontera / ciclo de vida / capacidad + higiene de articulación CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "La banda intermedia de antipatrones ATS-V más la banda de higiene de articulación CVE: admisibilidad de estrato, invariantes de frontera, codificación de red, autenticación, variantes de capacidad, transitividad de ciclo de vida, deriva de declaraciones, alineación de fundamento y contenido, uso de citas retractadas, hipótesis sin plan, suplantación de observador, auditoría sin cota, sustrato implícito, sobreextensión de anclaje, autorreferencia sin operador."
slug: "/es/docs/architecture-types/anti-patterns/articulation"
locale: "es"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "d0a9e6a4873dee0e"
---

# Ontología de frontera / ciclo de vida / capacidad + higiene de articulación CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Esta página cubre **24 antipatrones** procedentes de dos bandas adyacentes:

  - **AP-011..AP-026 (16 patrones)** — ontología de frontera / ciclo de
    vida / capacidad propiamente dicha. Afectan a la **ontología de
    capacidades** (modalidades lineal / afín / relevante / irrestricta),
    a la **disciplina de frontera** (codificación en red, autenticación,
    invariantes) y a la **transitividad de ciclo de vida / fundamento**
    (cadenas transitivas de citación, deriva entre declaración y cuerpo,
    desajuste entre fundamento y contenido).
  - **AP-033..AP-040 (8 patrones)** — higiene de articulación CVE.
    Afectan a cómo los cogs *articulan* su descarga Constructiva /
    Verificable / Ejecutable: uso de citas retractadas, hipótesis sin
    plan de maduración, interpretación en corpus maduro, suplantación de
    observador, auditoría sin cota, sustrato implícito, sobreextensión
    de anclaje, autorreferencia sin operador.

Las dos bandas se consolidaron en una sola página porque los patrones de
articulación CVE describen cómo los cogs articulan su descarga, lo cual
es estructuralmente cercano a la disciplina de articulación existente de
la banda AP-011..026. Véase [anti-patterns/coherence](./coherence.md) §2
para la nota completa sobre el historial de las bandas.

Los patrones de esta banda combinada se disparan bien en **arch-check**
(predicados por cog que solo tocan `Shape` más el
[`DiagnosticContext`](../../reference/glossary)) o bien en **post-arch**
(predicados transitivos que recorren el grafo de cogs).

Esta página parafrasea el predicado de cada entrada a partir del catálogo
canónico de antipatrones y sus predicados por patrón. Para la
estructura general del catálogo véase [Resumen de
antipatrones](./overview.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `Shape.stratum ≠ MsfsStratum::LAbs`. Un cog que declara
`stratum: LAbs` infringe AFN-T α (Teorema 5.1 de MSFS): el estrato de
fundamento absoluto es uniformemente vacío por construcción.

**Por qué importa.** `LAbs` es el marcador de «fuera de la jerarquía» de
la jerarquía MSFS; un algoritmo que *reclama* pertenencia a `LAbs` afirma
algo que AFN-T α refuta. La comprobación protege la [torre de
reflexión](../../verification/reflection-tower) frente a corrupción
silenciosa de estrato.

**Remediación.** Cambia el estrato a uno de `{LFnd, LCls, LClsTop}` según
la posición real del cog en el espacio de moduli.

---

## AP-012 — InvariantViolation {#ap-012}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.2

**Predicado.** `forall b : Boundary.
forall i ∈ b.invariants. preserves(traffic(b), i)`. Todo
`BoundaryInvariant` declarado (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`,
`BackpressureHonoured`, `Custom { name }`) debe ser preservado por el
tráfico real de la frontera.

**Por qué importa.** Los invariantes de frontera son el contrato que
fijan ambos lados. Una frontera que *declara* `AllOrNothing` pero admite
tráfico en estado parcial tiene semántica transaccional no sólida: los
consumidores aguas abajo confían en que el contrato se respete.

**Remediación.** Elimina el invariante de la declaración de frontera
(admite el contrato relajado), o reestructura el tráfico para respetarlo
(típicamente envolviéndolo en un coordinador o en un commit en dos fases).

---

## AP-013 — DanglingMessageType {#ap-013}

**Severidad:** advertencia · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `forall m : MessageType ∈ boundary.messages.
exists e : WireEncoding ∈ boundary.wire_encoding. e.supports(m)`.
Todo tipo de mensaje transportado a través de una frontera debe tener
configurada una codificación de transporte (*wire encoding*).

**Por qué importa.** Un tipo de mensaje sin codificación es
inimplementable: en tiempo de ejecución la frontera no puede serializar
el mensaje y el auditor no puede inspeccionar lo que la atraviesa.

**Remediación.** Configura
`@arch_module(boundary: { wire_encoding: ProtoBuf { schema_path: "..." } })`
o una de las otras cuatro codificaciones canónicas (`VerumNative`,
`Json`, `MsgPack`, `RawBytes` — ten en cuenta que `RawBytes` es en sí
mismo un antipatrón salvo justificación explícita).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `boundary.physical_layer = Network ⇒
BoundaryInvariant::AuthenticatedFirst ∈ boundary.invariants`.
Toda frontera `Network` debe declarar el invariante `AuthenticatedFirst`.

**Por qué importa.** El tráfico de red sin autenticación previa es el
antipatrón canónico desde una perspectiva de arquitectura de seguridad:
admite comandos no autenticados y es la causa raíz de la mayoría de las
categorías de brechas. La comprobación hace visible el contrato en la
capa arquitectónica.

**Remediación.** Añade `BoundaryInvariant::AuthenticatedFirst` a los
invariantes de la frontera y conecta el mecanismo de autenticación
correspondiente (certificado cliente TLS, token portador OAuth2, mTLS,
etc.).

---

## AP-015 — DeterministicViolation {#ap-015}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `Shape.tag = "dst_test" ⇒ ∀ deps. deterministic(deps)`.
Un cog de prueba de simulación determinista (DST) no debe depender de
primitivas no deterministas (hora del sistema, aleatoriedad, orden de
red, orden de enumeración del sistema de archivos).

**Por qué importa.** Las pruebas DST son críticas para la
reproducibilidad: su veredicto debe ser función únicamente de la semilla.
Una prueba que usa `Time::now()` o `Random::default()` produce
resultados intermitentes en los que la crónica de auditoría no puede
confiar.

**Remediación.** Inyecta la fuente de no determinismo como un
[contexto](../../language/context-system) (`using [Clock, Rng]`) y
conecta una implementación determinista en el arnés de pruebas.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1`. Una capacidad lineal
puede usarse como máximo una vez.

**Por qué importa.** La linealidad es multiplicidad 1; usar una capacidad
lineal dos veces infringe la disciplina de lógica subestructural que
respalda las garantías de seguridad de Verum.

**Remediación.** Consume la capacidad exactamente una vez o debilita su
`@quantity(1)` a `@quantity(omega)` si la duplicación es aceptable para
esa capacidad.

---

## AP-017 — OrphanCapability {#ap-017}

**Severidad:** advertencia · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))`. Una capacidad relevante declarada en `requires`
debe ejercitarse realmente en algún punto del cuerpo del cog.

**Por qué importa.** Las capacidades relevantes (multiplicidad
subestructural ≥ 1) *deben usarse obligatoriamente*. Una capacidad
relevante huérfana es o bien una superficie sobredeclarada (elimínala) o
bien una implementación faltante (corrige el cuerpo). En ambos casos, la
arquitectura miente sobre lo que hace el cog.

**Remediación.** Elimina la capacidad de `requires` o añade el uso
faltante en el cuerpo.

---

## AP-018 — MissingHandoff {#ap-018}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.2

**Predicado.** `forall composition c. c.passes_capability ⇒
c.target ∈ Shape.composes_with`. Un cog que transfiere una capacidad a
otro cog debe incluir ese cog en `composes_with`.

**Por qué importa.** La transferencia de capacidades es composición con
efectos secundarios: el cog receptor pasa a poseer algo que el auditor no
puede rastrear desde la lista `composes_with` del cog origen. La
comprobación garantiza que toda transferencia sea arquitectónicamente
visible.

**Remediación.** Añade el identificador del cog receptor a la lista
`composes_with` del cog emisor.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.2

**Predicado.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)`. Una cadena de pruebas —directa o transitiva— no
debe degradar silenciosamente el fundamento entre pasos sin un puente
functorial explícito.

**Por qué importa.** La fuerza del fundamento es monótona bajo la
composición de pruebas: una prueba Cubical puede importarse en un
contexto HoTT, pero la inversa necesita un puente que demuestre el
contrato de preservación. La degradación silenciosa oculta el hecho de
que la prueba ya no es de carga portante en el fundamento aguas arriba.
El caso *transitivo* es más sutil: una cadena `Cubical → HoTT → ZFC`
puede superar cada arista adyacente bajo una afirmación de puente local
mientras la composición extremo a extremo cae dos estratos.

**Implementación.** La comprobación se ejecuta en dos capas: la
superficie directa de aristas a un salto (ya presente en la banda
`peer_resolution`) más la capa transitiva compuesta frente a
`verum_kernel::arch_transitive::for_each_transitive_peer`. Las
infracciones indirectas afloran en `PhaseInputs.foundation_downgrades`
con `depth ≥ 2`; el emisor regular de AP-019 consume ambas fuentes.
Véase [Protocolo de auditoría → Capa de resolución transitiva entre pares](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Remediación.** Añade un puente functorial citado mediante
`@framework(bridge_corpus, ...)`, o alinea la cadena de pruebas para que
trabaje íntegramente en el fundamento más débil.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Severidad:** advertencia · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)`. Una capacidad acotada en el tiempo debe
ejercitarse antes de su expiración declarada.

**Por qué importa.** Una capacidad acotada en el tiempo cuyo plazo puede
vencer antes de ejercitarse es código muerto a nivel arquitectónico:
consume presupuesto de auditoría sin proteger ninguna frontera.

**Remediación.** Ajusta el ámbito emisor para que la capacidad se
ejercite antes de su vencimiento, o amplía la política de expiración
para que cubra la ventana de uso real.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Severidad:** advertencia · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))`. Una capacidad `Persist` debe custodiar
operaciones que realmente tengan semántica durable.

**Por qué importa.** Declarar `Persist { medium: Disk { path } }` para
una operación que solo escribe en un búfer es un error de categoría: la
crónica de auditoría registra «persistido» pero la operación se evapora
al finalizar el proceso.

**Remediación.** Mueve la operación a un medio durable (escritura real en
disco, confirmación en base de datos, anexión a registro distribuido) o
degrada la capacidad a una variante no persistente.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.2

**Predicado.** `forall (A → B → C) ∈ capability_chain.
A.privilege ≤ C.privilege ⇒ visible_handoff(A, B) ∧ visible_handoff(B, C)`.
La escalada de privilegios en múltiples saltos debe trazarse a través de
fronteras visibles en cada paso.

**Por qué importa.** El blanqueo de capacidades es el análogo
arquitectónico de la escalada de privilegios en un contexto de
seguridad: el cog final acaba con un privilegio elevado que el auditor
no puede atribuir a una fuente específica. Cada salto debe declarar qué
transfiere para que la crónica reconstruya la cadena completa.

**Remediación.** Haz explícita cada transferencia que eleve privilegios
en la lista `composes_with` del cog emisor y en la lista `requires` del
cog receptor.

---

## AP-023 — FoundationForgery {#ap-023}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.2

**Predicado.** `Shape.foundation.consistent_with(cited_axioms)`.
Un cog que declara `foundation: Hott` no debe citar axiomas de
`@framework(corpus, ...)` pertenecientes a un fundamento que HoTT no
pueda interpretar.

**Por qué importa.** La falsificación de fundamento es uno de los
defectos arquitectónicos más sutiles: el auditor que lee la `Shape` ve
«este cog usa HoTT», pero el cuerpo se apoya en axiomas que requieren
ZFC + inaccesibles adicionales. El veredicto de auditoría sería de carga
portante sobre el papel pero no de hecho.

**Remediación.** Alinea el corpus citado con el fundamento declarado o
cambia el fundamento declarado por uno que admita todos los axiomas
citados.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.2

**Predicado.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
∀ i. A_i.lifecycle.rank() ≥ A_{i+1}.lifecycle.rank()`. La regla de
regresión por citación directa (AP-009) elevada a cadenas transitivas.

**Por qué importa.** Un teorema `[T]` puede citar legítimamente un
postulado `[P]`, el cual cita legítimamente otro teorema `[T]`, pero si
la cadena pasa alguna vez por una hipótesis `[H]`, el teorema original
hereda la fuerza de la hipótesis aunque ninguna citación individual
regrese. El recorrido transitivo saca esto a la luz.

**Implementación.** El predicado se comprueba mediante
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`,
un recorredor en profundidad sobre `Session.arch_shape_registry` con
prevención integrada de ciclos y `MAX_TRANSITIVE_DEPTH = 32`. El filtro
es `depth ≥ 2`: las regresiones de profundidad 1 (directas) las captura
AP-009. Las infracciones afloran en
`PhaseInputs.transitive_lifecycle_regressions` con la ruta completa de
cogs intermedios para que la salida de auditoría preserve la cadena.

**Remediación.** Madura cada eslabón de la cadena hasta al menos el rango
del artefacto citante, o inserta un marcador explícito de degradación
que rompa la afirmación transitiva.

---

## AP-025 — DeclarationDrift {#ap-025}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `Shape == infer_shape(body(cog))`. La forma declarada en
`@arch_module(...)` debe coincidir con la forma inferida a partir del
cuerpo del cog.

**Por qué importa.** La deriva de declaraciones es el defecto
arquitectónico comodín: cualquier cosa que haga el cuerpo y la
declaración no capture (y viceversa) es una mentira a nivel de
arquitectura. Los auditores que lean atributos deben estar leyendo la
verdad.

**Remediación.** Actualiza la declaración para que coincida con el cuerpo
(la solución preferida por la auditoría) o elimina el contenido del
cuerpo que la declaración no admite.

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Severidad:** advertencia · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `forall construct ∈ body(cog).
construct.foundation ⊆ Shape.foundation.admitted_constructs()`.
El cuerpo del cog no debe invocar construcciones del lenguaje que
pertenezcan a un fundamento distinto del declarado.

**Por qué importa.** Construcciones exclusivas de Cubical (`Path`,
`hcomp`, `transp`) dentro de un cog con fundamento ZFC significan que o
bien el cog está mal declarado o bien la construcción se está usando de
forma informal. En cualquier caso, el razonamiento de fuerza de
fundamento del auditor es erróneo.

**Remediación.** Cambia `Shape.foundation` por uno que admita la
construcción, o reescribe el cuerpo para evitar la construcción de un
fundamento ajeno.

---

## Banda de higiene de articulación CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

La banda CVE-AH operacionaliza los conceptos de carga portante de
[arquitectura CVE](../cve/overview.md) que faltaban en ATS-V en su
primera versión canónica: los [tres sentidos del eje
E](../cve/three-axes.md#three-senses), la [disciplina de articulación
de siete símbolos](../cve/seven-symbols.md), la [divulgación del
sustrato cognitivo](../cve/overview.md#substrate-disclosure), la
[frontera de anclaje formal](../cve/overview.md#anchoring-disclosure), la
[terminación de la auditoría mediante propósito
declarado](../cve/overview.md#purpose-disclosure), las prohibiciones de
registro L6 (§16) y la disciplina operador+punto-fijo para la
autorreferencia (§16). AP-040 cierra el [invariante de revisión
arquitectónica **R4**](../cve/architectural-revisions.md).

Los patrones de esta banda se disparan bien en **arch-check**
(predicados por cog que tocan `Shape.declarations`) o bien en
**post-arch** (predicados transitivos que recorren el grafo de cogs).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.3

**Predicado.** `forall c ∈ Shape.composes_with. ¬ matches(lifecycle(c), Lifecycle::Retracted{..})`
salvo que el propio cog citante sea `Lifecycle::Retracted`.

**Por qué importa.** Distinto de
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 se dispara
ante regresiones de rango en general; AP-033 se dispara específicamente
ante la citación de `[✗]` con independencia del rango del citante. El
campo `reason` de la retractación está pensado como carga portante: la
citación silenciosa derrota el papel de **ejemplo negativo** de la
crónica de auditoría según [la especificación cve-architecture
§3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Remediación.** Elimina la cita o migra al artefacto `replacement`
declarado en el registro de retractación.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Severidad:** error en modo estricto, advertencia en caso contrario · **Fase:** arch-check · **Estable desde:** v0.3

**Predicado.**
`matches(Shape.lifecycle, Lifecycle::Hypothesis{..}) ⇒ has_attribute(@plan(...))`.

**Por qué importa.** Según [la especificación cve-architecture
§3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
una Hipótesis `[H]` es el compromiso estructural con una ruta de
maduración articulada. Sin `@plan(...)`, el cog se degrada a una
Interpretación `[I]` —un infractor oculto de CVE— sin nombrar la
degradación. AP-034 cierra este defecto de degradación silenciosa.

**Remediación.** Añade `@plan(target: "v0.X", milestones: [...])` al
cog, o degrada explícitamente a `Lifecycle::Interpretation { reason: "..." }`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.3

**Predicado.**
`matches(Shape.lifecycle, Lifecycle::Interpretation{..}) ⇒ ¬ Shape.strict ∧ ¬ in_mature_corpus(cog)`.

**Por qué importa.** Según [la especificación cve-architecture §3.4 +
§6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself), los corpus
maduros deben contener CERO entradas `[I]`. El estado `[I]` es el
infractor canónico de CVE: los tres ejes ausentes y sin plan para
formalizar. La práctica madura cierra todo `[I]` mediante una de tres
transformaciones: demostrar → `[T]`/`[C]`, degradar → `[H]` con
`@plan(...)`, o eliminar el cog.

**Remediación.** Aplica una de las tres transformaciones anteriores.
Nombrar el estado `[I]` en lugar de «todo» o «draft» fuerza la elección
en lugar de permitir el deterioro silencioso.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.3

**Predicado.** Toda emisión etiquetada con observador en la crónica de
auditoría debe hacer coincidir su registro de aserción con el rol del
observador.

**Por qué importa.** Según [la especificación cve-architecture §6.7 L6 +
§16](../cve/articulation-hygiene.md), una colisión de registros entre
roles de observador (por ejemplo, una aserción `EndUser` adjunta a una
afirmación de forma arquitectónica que vive en el registro `Architect`)
es un defecto silencioso en la crónica de auditoría. Distinto de
[AP-029 MissedAdjoint](./mtac.md#ap-029): AP-029 se dispara sobre
decisiones arquitectónicas; AP-036 se dispara sobre la prosa de la
crónica de auditoría.

**Remediación.** Acota el rol de observador a uno que coincida con el
contenido de la aserción, o califica la aserción para especificar la
capa sobre la que cuantifica. Este es un criterio de revisión de
articulación; el comando actual `verum audit --bundle` no establece una
prueba universal L6 de esta propiedad.

---

## AP-037 — BoundlessAudit {#ap-037}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.3

**Predicado.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Por qué importa.** Según [la especificación cve-architecture
§14.6](../audit-protocol.md#purpose-termination), la auditoría termina
en relación con un `Purpose` declarado. Sin él, el protocolo carece de
criterio de parada y degenera en un pulido infinito: para sistemas
Turing-completos prohibido por el teorema de Rice, para modelos
entrenados prohibido por la opacidad natural de los pesos de alta
dimensión.

**Remediación.** Añade a `@arch_module(...)`:

```verum
declarations: ShapeDeclarations {
    purpose: Some(Purpose {
        role: "...",
        k_min: CveThresholdK.FullWitness,        // o TypedSchema, ReferenceImplBounded
        v_min: CveThresholdV.TypecheckPlusTests, // o FullFormalProof, NamedCertification
        e_min: CveThresholdE.StructurallyReady,  // o DeployedInOneEnv, FunctorialOnly
    }),
    ..ShapeDeclarations.empty()
}
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.3

**Predicado.**
`(matches(Shape.lifecycle, Lifecycle::Theorem{..}) ∧ Shape.strict) ⇒ Shape.declarations.substrate.is_some()`.

**Por qué importa.** Según [la especificación cve-architecture
§1.5](../cve/overview.md#substrate-disclosure), declarar el sustrato
cognitivo forma parte de la higiene operativa: CVE conoce su modo y no se
hace pasar por un aparato neutral universal. Un cog `[T]` en modo
estricto sin sustrato explícito es operacionalmente indistinguible de
una afirmación vacua de universalidad.

**Remediación.** Añade a `@arch_module(...)`:

```verum
declarations: ShapeDeclarations {
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    // ... o HolisticRelational, ActionCentric, TraditionTransmitting
    //     para cogs en dominios de sustrato no predeterminados
    ..ShapeDeclarations.empty()
}
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Severidad:** error en modo estricto, advertencia en caso contrario · **Fase:** arch-check · **Estable desde:** v0.3

**Predicado.**
`(matches(Shape.lifecycle, Lifecycle::Theorem{..}) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

El dominio CHL es `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation { ... }` está **fuera** del dominio CHL.

**Por qué importa.** Según [la especificación cve-architecture
§4.5](../cve/overview.md#anchoring-disclosure), el anclaje CHL es el más
desarrollado de los siete anclajes; extender la ley CVE a otros
dominios (teoría de autómatas, teoría de control, protocolos
distribuidos, sistemas funcionales, diseño institucional) exige una
declaración explícita. Sin ella, el artefacto hereda silenciosamente una
semántica CHL que no satisface.

**Remediación.** Añade a `@arch_module(...)`:

```verum
declarations: ShapeDeclarations {
    anchoring: Some(FormalAnchoring.AutomataTheory),
    // ... o ControlTheory, DistributedProtocols, FunctionalSystems,
    //     InstitutionalDesign, CustomAnchoring("..."), según el
    //     dominio real de formalización
    ..ShapeDeclarations.empty()
}
```

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Severidad:** error en modo estricto, advertencia en caso contrario · **Fase:** arch-check · **Estable desde:** v0.4

**Predicado.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
donde `self_path` es la ruta de módulo completamente cualificada del cog.

**Por qué importa.** Según la higiene de articulación de [la
especificación cve-architecture
§16](../cve/articulation-hygiene.md#self-reference-spec), toda
afirmación auto-X debe rearticularse como `(operador T_X, punto fijo
Fix(T_X))` con un teorema citado de clase de punto fijo. Una aserción
auto-X desnuda (un cog que se cita a sí mismo en `composes_with`, una
capacidad que apunta al propio holón del cog, una constitución que
ratifica su propio proceso de enmienda) es operacionalmente
indistinguible de una construcción de paradoja de Russell: el auditor de
la cadena no puede distinguir un punto fijo legítimo de una
autorreferencia circular sin el testigo. AP-040 cierra el [invariante
abierto de revisión arquitectónica
**R4**](../cve/architectural-revisions.md#7-open-invariants).

**Alcance de detección.** La comprobación inspecciona tres superficies
textuales:

1. `shape.composes_with` — autocitación directa (la más común).
2. `shape.exposes` y `shape.requires` — destinos de capacidad (etiquetas
   de recurso `Read`/`Write`, etiquetas de capacidad `Custom`) cuyo
   texto de destino contiene la propia ruta del cog. Ejemplos:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
     declarado por el cog `synarc.governance.constitution` → auto-X a
     través de destino de capacidad.
   - `Capability.CustomCapability("synarc:holon/<self>")` declarado por
     el cog cuya ruta coincide con `<self>` → auto-X a través de
     etiqueta personalizada.
3. La comprobación es **a nivel de cadena**, no semántica; captura la
   aserción desnuda. La autorreferencia semántica sutil (p. ej., un cog
   que referencia a otro cog que a su vez referencia al primero) queda
   acotada por AP-003 `DependencyCycle`.

**Remediación.** Añade `declarations.self_reference: Some(...)` a
`@arch_module(...)`:

```verum
declarations: ShapeDeclarations {
    self_reference: Some(SelfReferenceWitness {
        operator:       "path.to.operator_cog",     // T_X
        fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
        fixpoint_class: FixpointClass.Banach,
        //          // o Tarski / Adamek / CustomFixpoint("...")
    }),
    ..ShapeDeclarations.empty()
}
```

El cog operador debe tener ciclo de vida ≥ `Conditional` y descargar la
obligación de la clase de punto fijo citada. La clase de punto fijo
nombra qué teorema cierra la existencia (y la unicidad cuando proceda)
de `Fix(T_X)`:

| Clase | Teorema | Cuándo citar |
|-------|---------|--------------|
| `Banach` | Punto fijo de Banach | operador contractivo sobre espacio métrico completo |
| `Tarski` | Tarski-Knaster | operador monótono sobre retículo completo |
| `Adamek` | Teorema de Adamek sobre álgebras iniciales | funtor continuo sobre categoría cocompleta |
| `CustomFixpoint(citation)` | teorema citado por el usuario | requiere el atributo `@framework(...)` |

**Ejemplo desarrollado.** Un cog de enmienda constitucional sin testigo
frente a otro con testigo:

```verum
// Dispara AP-040 en modo estricto:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // AUTO
    strict:        true,
    // declarations omitido
)
module synarc.governance.constitution;
```

```verum
// Admitido (la constitución como punto fijo del operador de enmienda):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    declarations: ShapeDeclarations {
        self_reference: Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: FixpointClass.Banach,
        }),
        ..ShapeDeclarations.empty()
    },
)
module synarc.governance.constitution;
```

La segunda forma rearticula la auto-X desnuda como «la constitución es
el único punto fijo del operador de enmienda bajo el teorema de Banach».
El cog operador de enmienda descarga la cota del coeficiente de
contracción; AP-040 admite el cog porque el testigo está presente.

---

## Véase también {#see-also}

- [Resumen del catálogo de antipatrones](./overview.md) — la página de
  indexación con la tabla completa de 40 entradas.
- [Núcleo de capacidades y composición (AP-001..AP-010)](./classical.md)
- [Antipatrones modales-temporales (AP-027..AP-032)](./mtac.md)
- [Torre de reflexión](../../verification/reflection-tower) — para el
  respaldo mediante el Teorema 5.1 de MSFS de la afirmación `LAbs` de
  AP-011.
- [Modelo de referencias de tres niveles](../../language/memory-model)
  — para la disciplina de linealidad de AP-016 `CapabilityDuplication`.
- [Resumen de CVE](../cve/overview.md) — las primitivas de la
  especificación cve-architecture que operacionaliza la banda CVE-AH
  (AP-033..AP-040).
- [Protocolo de auditoría — terminación mediante Purpose](../audit-protocol.md#purpose-termination)
  — el concepto de carga portante de la banda CVE-AH para AP-037.
- [Higiene de articulación §8 — autorreferencia](../cve/articulation-hygiene.md#self-reference-spec)
  — la disciplina operador+punto-fijo detrás de AP-040.
- [Crónica de revisiones arquitectónicas §7 — cierre de R4](../cve/architectural-revisions.md)
  — el invariante abierto que AP-040 cierra.
