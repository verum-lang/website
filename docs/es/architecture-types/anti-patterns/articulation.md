---
sidebar_position: 3
title: "Ontología de frontera / ciclo de vida / capacidad + higiene de articulación CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "Antipatrones de ontología de frontera, ciclo de vida y capacidad (AP-011..AP-026) más la banda de higiene de articulación CVE (AP-033..AP-040): admisibilidad de estrato, invariantes de frontera, declaraciones de mensajes, autenticación, determinismo, modalidades de capacidad, transitividad de ciclo de vida, deriva de declaraciones, alineación de fundamento y disciplina de articulación CVE."
slug: "/es/docs/architecture-types/anti-patterns/articulation"
locale: "es"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Ontología de frontera / ciclo de vida / capacidad + higiene de articulación CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Esta página cubre **24 antipatrones** extraídos de dos bandas:

- **AP-011..AP-026 (16 patrones)** — ontología de frontera, ciclo de vida y
  capacidad. Cubren la **ontología de capacidades** (modalidades lineal /
  afín / relevante / irrestricta), la **disciplina de frontera**
  (declaraciones de mensajes, autenticación, invariantes) y la
  **transitividad de ciclo de vida / fundamento** (cadenas transitivas de
  citación, deriva entre declaración y cuerpo, alineación entre fundamento y
  contenido).
- **AP-033..AP-040 (8 patrones)** — higiene de articulación CVE. Cubren cómo
  los cogs *articulan* su descarga Constructiva / Verificable / Ejecutable:
  uso de citas retractadas, hipótesis sin plan de maduración, interpretación
  en corpus maduro, suplantación de observador, auditoría sin cota, sustrato
  implícito, sobreextensión de anclaje y autorreferencia sin un testigo
  explícito de operador.

Los patrones de esta página se disparan bien en **arch-check** (predicados
por cog sobre `Shape` y [`DiagnosticContext`](../../reference/glossary)) o
bien en **post-arch** (predicados transitivos que recorren el grafo de cogs).

Cada entrada parafrasea el predicado impuesto en
`crates/verum_kernel/src/arch_anti_pattern.rs`. Para el índice completo del
catálogo de 46 patrones véase [Resumen de antipatrones](./overview.md) e
[Índice del catálogo](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Severidad:** error · **Fase:** arch-check · **Banda:** ontology

**Predicado.** `Shape.stratum ≠ MsfsStratum.LAbs`. Un cog que declara
`stratum: MsfsStratum.LAbs` infringe AFN-T α (Teorema 5.1 de MSFS): el
estrato de fundamento absoluto es uniformemente vacío por construcción.

**Por qué importa.** `LAbs` es el marcador de «fuera de la jerarquía» de la
jerarquía MSFS; un cog que *reclama* pertenencia a `LAbs` afirma algo que
AFN-T α refuta. La comprobación protege la
[torre de reflexión](../../verification/reflection-tower) frente a corrupción
silenciosa de estrato.

**Remediación.** Cambia el estrato a uno de `{LFnd, LCls, LClsTop}` según la
posición real del cog en el espacio de moduli.

---

## AP-012 — InvariantViolation {#ap-012}

**Severidad:** error · **Fase:** post-arch · **Banda:** ontology

**Predicado.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. Todo
`BoundaryInvariant` declarado (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`,
`BackpressureHonoured`, `CustomInvariant(Text)`) en `preserves` debe ser
preservado por la implementación del cog.

**Por qué importa.** Los invariantes de frontera son el contrato que fijan
ambos lados. Una frontera que *declara* `AllOrNothing` pero admite tráfico en
estado parcial tiene semántica transaccional no sólida: los consumidores
aguas abajo confían en que el contrato se respete.

**Remediación.** Elimina el invariante de `preserves` (admite el contrato
relajado), o reestructura el cuerpo para respetarlo (por ejemplo envolviendo
las actualizaciones de estado en un coordinador o en un commit en dos fases).

---

## AP-013 — DanglingMessageType {#ap-013}

**Severidad:** error · **Fase:** arch-check · **Banda:** ontology

**Predicado.** `DiagnosticContext.dangling_message_types.is_empty()`. Todo
tipo de mensaje entre módulos enviado o recibido por el cuerpo del cog debe
estar declarado en la lista `messages_in` o `messages_out` de la frontera.

**Por qué importa.** El tráfico entre módulos no declarado provoca deriva
silenciosa de esquemas: los consumidores no pueden validar lo que atraviesa
la arista y el auditor no puede verificar la compatibilidad entre emisor y
receptor.

**Remediación.** Añade cada tipo que cruza la frontera a la lista
`messages_in` / `messages_out` como un `MessageType` declarado (por ejemplo
`MessageType.TypedMessage(name, schema_hash)` en `core.architecture.types`)
emparejado con una `WireEncoding` tipada (`VerumNative`, `ProtoBuf(Text)`,
`JsonEncoding(Text)` o `MsgPack`; evita `RawBytes` sin justificación).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Severidad:** error · **Fase:** arch-check · **Banda:** ontology

**Predicado.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (comprobado
mediante `DiagnosticContext.network_boundaries_without_auth`). Toda frontera
de red debe declarar `BoundaryInvariant.AuthenticatedFirst`.

**Por qué importa.** El tráfico de red sin autenticación previa admite
comandos no autenticados a través de fronteras de confianza. La comprobación
convierte la autenticación del par antes del procesamiento de la carga útil
en un requisito arquitectónico explícito.

**Remediación.** Añade `BoundaryInvariant.AuthenticatedFirst` a la lista
`invariants` de la frontera y conecta el mecanismo de autenticación
correspondiente (mTLS, certificados cliente TLS, tokens portadores OAuth2 o
identidades SPIFFE).

---

## AP-015 — DeterministicViolation {#ap-015}

**Severidad:** error · **Fase:** arch-check · **Banda:** ontology

**Predicado.** `DiagnosticContext.deterministic_violations.is_empty()`. Toda
función anotada con `@deterministic` no debe invocar primitivas no
deterministas (hora del sistema, generación de números aleatorios, mtime del
sistema de archivos u orden de red).

**Por qué importa.** Las funciones `@deterministic` respaldan la verificación
por reproducción y las pruebas de simulación determinista (DST): su salida
debe ser una función pura de sus entradas y su semilla a través de
ejecuciones, nodos y dominios de reloj.

**Remediación.** Elimina `@deterministic`, o inyecta la dependencia no
determinista explícitamente como un
[contexto](../../language/context-system) (`using [Clock, Rng]`) o parámetro
y suministra una implementación determinista en las pruebas.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Severidad:** error · **Fase:** arch-check · **Banda:** ontology

**Predicado.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (comprobado mediante
`DiagnosticContext.linear_capability_duplications`). Una capacidad lineal
(`@quantity(1)`) puede consumirse como máximo una vez por enlace.

**Por qué importa.** La linealidad es multiplicidad 1; usar una capacidad
lineal dos veces equivale a fabricar una capacidad nueva e infringe la
disciplina de lógica subestructural que respalda la contabilidad de recursos
de ATS-V.

**Remediación.** Consume la capacidad una sola vez, promueve el enlace de
`@quantity(1)` a `@quantity(omega)` cuando la duplicación sea aceptable, o
usa un combinador explícito de partición si el recurso admite división.

---

## AP-017 — OrphanCapability {#ap-017}

**Severidad:** advertencia · **Fase:** arch-check · **Banda:** ontology

**Predicado.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (comprobado mediante
`DiagnosticContext.relevant_capability_orphans`). Una capacidad relevante
declarada en `requires` debe ejercitarse al menos una vez en el cuerpo del
cog.

**Por qué importa.** Las capacidades relevantes conllevan un contrato de al
menos un uso. Una capacidad relevante sin usar señala código muerto o una
declaración `requires` obsoleta que sobredimensiona lo que el cog realmente
necesita.

**Remediación.** Elimina la capacidad huérfana de `requires` o añade el punto
de consumo faltante en el cuerpo.

---

## AP-018 — MissingHandoff {#ap-018}

**Severidad:** error · **Fase:** post-arch · **Banda:** ontology

**Predicado.** Para toda composición `A ⊗ B`, `B.requires ⊆ A.exposes`
(comprobado mediante `DiagnosticContext.composition_handoff_gaps`). Toda
capacidad requerida por un cog par en `composes_with` debe estar expuesta en
la transferencia.

**Por qué importa.** La composición `A ⊗ B` no puede superar la comprobación
de tipos cuando un par requiere capacidades que el cog emisor no expone; las
transferencias no registradas ocultan el flujo de capacidades al auditor.

**Remediación.** Añade la capacidad faltante a `exposes`, o elimina el par de
`composes_with` y enruta a través de un cog intermedio que proporcione la
transferencia.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Severidad:** error · **Fase:** post-arch · **Banda:** ontology

**Predicado.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (comprobado mediante
`DiagnosticContext.foundation_downgrades`). Una cadena de pruebas —directa o
transitiva— no debe degradar silenciosamente el fundamento entre pasos sin un
puente functorial explícito.

**Por qué importa.** Componer con un par cuyo fundamento es estrictamente más
débil degrada silenciosamente pruebas de carga portante. En el caso
transitivo, una cadena multisalto como `Cubical → HoTT → ZFC` puede parecer
localmente plausible aun perdiendo fundamento de extremo a extremo.

**Implementación.** La comprobación se ejecuta tanto sobre la superficie
directa de aristas a un salto como sobre la capa transitiva respaldada por
`verum_kernel::arch_transitive::for_each_transitive_peer`. Las infracciones
indirectas afloran en `PhaseInputs.foundation_downgrades` con `depth ≥ 2`; el
comprobador de AP-019 consume ambas fuentes. Véase
[Protocolo de auditoría → Capa de resolución transitiva entre pares](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Remediación.** Añade un puente functorial citado mediante
`@framework(bridge_corpus, ...)` o `@arch_corpus(foundation_bridges: [...])`,
o alinea toda la cadena de pruebas a un fundamento compatible.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Severidad:** error · **Fase:** arch-check · **Banda:** ontology

**Predicado.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (comprobado mediante
`DiagnosticContext.time_bound_leaks`). Una `Capability.TimeBound` no debe
usarse más allá de su TTL declarado.

**Por qué importa.** Usar una capacidad acotada en el tiempo después de su
expiración declarada es el equivalente en tiempo de vida de capacidades de un
uso tras liberación: el emisor asumió que el derecho habría expirado antes de
ejecutarse el punto de llamada.

**Remediación.** Ajusta el ámbito emisor o modifica el TTL para cubrir la
ventana de uso, o factoriza la operación tardía en un cog separado que
adquiera una capacidad acotada en el tiempo nueva.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Severidad:** advertencia · **Fase:** arch-check · **Banda:** ontology

**Predicado.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (comprobado mediante
`DiagnosticContext.persistence_mismatches`). Una declaración
`Capability.Persist` debe corresponder a operaciones con semántica durable.

**Por qué importa.** Declarar
`Capability.Persist(PersistenceMedium.Disk(path))` (o
`capability_persist_disk(path)`) para una escritura en búfer en memoria
sobrestima la garantía de durabilidad: la crónica de auditoría registra
persistencia durable aunque el estado se evapora al salir del proceso.

**Remediación.** Añade la barrera de durabilidad (fsync, confirmación de base
de datos o anexión a registro durable) a la operación, o sustituye `Persist`
por una capacidad no durable como `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Severidad:** error · **Fase:** post-arch · **Banda:** ontology

**Predicado.** `DiagnosticContext.capability_laundering_chain_length < 2`. Se
rechazan las cadenas multisalto de escalada de privilegios (como
`Escalate → Persist → Network`) a través de cogs intermedios sin
justificación explícita por salto.

**Por qué importa.** El blanqueo de capacidades es el análogo arquitectónico
de la escalada de privilegios multisalto: el privilegio efectivo ejercido al
final de la cadena supera lo que cualquier declaración individual justifica
explícitamente.

**Remediación.** Haz explícito cada salto que eleve privilegios en las listas
`composes_with` / `exposes` del cog emisor y en la lista `requires` del cog
receptor, o colapsa la cadena en un único punto de escalada revisable.

---

## AP-023 — FoundationForgery {#ap-023}

**Severidad:** error · **Fase:** post-arch · **Banda:** ontology

**Predicado.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation` debe coincidir con el corpus de axiomas citado por las
declaraciones `@framework(...)` dentro del cog.

**Por qué importa.** Un cog que declara `foundation: Foundation.Hott`
mientras cita axiomas que requieren ZFC importa supuestos del universo
metateórico equivocado, haciendo inconsistente el corpus local de pruebas.

**Remediación.** Alinea el corpus citado con el fundamento declarado, cambia
`Shape.foundation` para que coincida con el corpus citado, o inserta un
puente de fundamento explícito.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Severidad:** error · **Fase:** post-arch · **Banda:** ontology

**Predicado.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Un cog no debe citar
transitivamente un artefacto de rango de ciclo de vida estrictamente inferior
(se dispara una infracción siempre que algún cog terminal alcanzable cumpla
`lc.rank() < self_rank`). Esto eleva
[AP-009 LifecycleRegression](./classical.md#ap-009) a cadenas multisalto.

**Por qué importa.** Un teorema `[T]` que cita un condicional `[C]` que a su
vez cita una hipótesis `[H]` o una interpretación `[I]` sigue descansando
sobre fundamentos no demostrados, aunque la cita directa parezca inocua.

**Implementación.** Se comprueba mediante
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`, un
recorredor en profundidad sobre `Session.arch_shape_registry` con prevención de
ciclos y `MAX_TRANSITIVE_DEPTH = 32`. Las regresiones de profundidad 1 las
captura AP-009; las cadenas multisalto (`depth ≥ 2`) afloran en
`PhaseInputs.transitive_lifecycle_regressions` preservando la ruta de cogs
intermedios.

**Remediación.** Madura cada eslabón de la cadena hasta al menos el rango del
artefacto citante, o retracta / degrada la dependencia citante.

---

## AP-025 — DeclarationDrift {#ap-025}

**Severidad:** advertencia (error para entradas `consumes` mal formadas de AT-5) · **Fase:** arch-check · **Banda:** ontology

**Predicado.** `Shape == infer_shape(body(cog))` (comprobado mediante
`DiagnosticContext.declaration_drift`), y toda entrada en `Shape.consumes`
debe coincidir con `<resource>/<positive_int> <unit>` donde
`unit ∈ {bytes, ops, ms, ns}` (comprobado por `check_consumes_format_v`, que
emite `AP-025` con severidad `Error`).

**Por qué importa.** La deriva de declaraciones significa que la huella de
`@arch_module(...)` discrepa de lo que realmente hace el cuerpo: bien omite
capacidades usadas (superficie oculta) o bien afirma capacidades no usadas
(huella obsoleta). Las cadenas `consumes` de formato libre también rompen la
contabilidad de recursos aguas abajo.

**Remediación.** Actualiza `@arch_module(...)` para que coincida con la forma
inferida (o ajusta el cuerpo para que coincida con la declaración) y
reescribe cualquier entrada `consumes` a la forma canónica (por ejemplo
`"randomness/16384 bytes"` o `"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Severidad:** error · **Fase:** arch-check · **Banda:** ontology

**Predicado.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Toda construcción específica de
fundamento usada en el cuerpo debe pertenecer al fundamento declarado del cog
o a uno subsumido directamente por él (identidad, `Mltt → Cic`,
`Hott → Cubical`).

**Por qué importa.** Mientras que AP-023 comprueba la falsificación de
fundamento en el nivel de declaración a corpus, AP-026 captura construcciones
de un fundamento ajeno dentro del propio cuerpo (como eliminadores exclusivos
de CIC dentro de un cog declarado como HoTT sin un puente).

**Remediación.** Inserta un puente de fundamento para la construcción, cambia
`Shape.foundation` por un fundamento que la subsuma, o reescribe el cuerpo
usando construcciones nativas del fundamento declarado.

---

## Banda de higiene de articulación CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

La banda de higiene de articulación CVE operacionaliza los conceptos de carga
portante de [arquitectura CVE](../cve/overview.md): los
[tres sentidos del eje E](../cve/three-axes.md#three-senses), la
[disciplina de articulación de siete símbolos](../cve/seven-symbols.md), la
[divulgación del sustrato cognitivo](../cve/overview.md#substrate-disclosure),
la [frontera de anclaje formal](../cve/overview.md#anchoring-disclosure), la
[terminación de la auditoría mediante propósito declarado](../cve/overview.md#purpose-disclosure),
la disciplina de registro L6 y la regla de operador más punto fijo para la
autorreferencia. AP-040 impone el
[invariante de revisión arquitectónica **R4**](../cve/architectural-revisions.md).

Los patrones de esta banda se disparan bien en **arch-check** (predicados por
cog que inspeccionan `Shape.lifecycle` y `Shape.declarations`) o bien en
**post-arch** (comprobaciones de grafo y crónica).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Severidad:** error · **Fase:** post-arch · **Banda:** cve-ah

**Predicado.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. Ningún cog activo (no retractado)
puede citar un cog `[✗]` `Lifecycle.Retracted`.

**Por qué importa.** Distinto de
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 se dispara ante
regresiones de rango en general; AP-033 se dispara específicamente ante la
citación de `[✗]` con independencia del rango del citante. El campo `reason`
de la retractación es de carga portante: la citación silenciosa derrota el
papel de ejemplo negativo de la crónica de auditoría según
[la especificación cve-architecture §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Remediación.** Elimina la cita o migra al artefacto de reemplazo declarado
en el registro de retractación.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Severidad:** error en modo estricto, advertencia en caso contrario · **Fase:** arch-check · **Banda:** cve-ah

**Predicado.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Por qué importa.** Según
[la especificación cve-architecture §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
una Hipótesis `[H]` conlleva un compromiso estructural con una ruta de
maduración articulada. Sin `@plan(...)`, el cog se degrada operacionalmente a
Interpretación `[I]` — un infractor de CVE no reconocido.

**Remediación.** Añade `@plan(target: "...", milestones: [...])` al cog, o
degrada explícitamente a `Lifecycle.Interpretation("...")`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Severidad:** error · **Fase:** arch-check · **Banda:** cve-ah

**Predicado.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Por qué importa.** Según
[la especificación cve-architecture §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
los corpus maduros o estrictos deben contener cero entradas `[I]`. El estado
`[I]` marca ausentes los tres ejes CVE y sin plan de formalización. Cierra
todo `[I]` demostrándolo (`[T]`/`[C]`), degradándolo a `[H]` con `@plan(...)`
o eliminando el cog.

**Remediación.** Aplica una de las tres transformaciones anteriores en lugar
de dejar entradas `[I]` dentro de corpus estrictos o maduros.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Severidad:** error · **Fase:** post-arch · **Banda:** cve-ah

**Predicado.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Toda emisión etiquetada con observador en la crónica de auditoría debe hacer
coincidir su registro de aserción con el rol de observador declarado.

**Por qué importa.** Según
[la especificación cve-architecture §6.7 L6 + §16](../cve/articulation-hygiene.md),
una colisión de registros entre roles de observador (por ejemplo, una aserción
`EndUser` adjunta a una afirmación de forma arquitectónica en el registro
`Auditor` o `Architect`) introduce un defecto silencioso en la crónica de
auditoría. Distinto de [AP-029 MissedAdjoint](./mtac.md#ap-029): AP-029 se
dispara sobre refactorizaciones sin emparejar; AP-036 se dispara sobre
desajustes entre observador y registro en la prosa de la crónica.

**Remediación.** Acota el rol de observador a uno que coincida con el
contenido de la aserción, o califica la aserción para especificar la capa
sobre la que cuantifica. Este es un criterio de revisión de articulación;
`verum audit --bundle` no establece una prueba universal L6 de esta propiedad.

---

## AP-037 — BoundlessAudit {#ap-037}

**Severidad:** error · **Fase:** arch-check · **Banda:** cve-ah

**Predicado.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Por qué importa.** Según
[la especificación cve-architecture §14.6](../audit-protocol.md#purpose-termination),
una auditoría termina en relación con un `Purpose` declarado. Sin él, el
protocolo carece de criterio de parada y degenera en un pulido sin fin.

**Remediación.** Añade un `Purpose` dentro de `@arch_module(declarations: ...)`:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // o TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // o FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // o DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Severidad:** error · **Fase:** arch-check · **Banda:** cve-ah

**Predicado.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Por qué importa.** Según
[la especificación cve-architecture §1.5](../cve/overview.md#substrate-disclosure),
declarar el sustrato cognitivo forma parte de la higiene operativa: CVE
divulga su modo analítico en lugar de presentarse como un aparato universal
neutral.

**Remediación.** Añade `substrate` a `@arch_module(declarations: ...)`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... o HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Severidad:** error en modo estricto, advertencia en caso contrario · **Fase:** arch-check · **Banda:** cve-ah

**Predicado.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

El dominio CHL es `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation(name, corpus)` está **fuera** del dominio CHL.

**Por qué importa.** Según
[la especificación cve-architecture §4.5](../cve/overview.md#anchoring-disclosure),
extender la ley CVE más allá del anclaje Curry-Howard-Lawvere (teoría de
autómatas, teoría de control, protocolos distribuidos, sistemas funcionales,
diseño institucional) requiere una declaración explícita para que el
artefacto no herede silenciosamente una semántica CHL que no satisface.

**Remediación.** Proporciona `anchoring` dentro de `ShapeDeclarations` siempre que
un cog `Lifecycle.Theorem(...)` opere bajo un fundamento personalizado ajeno a CHL.
Debido a que `verum_kernel::arch_parse::parse_foundation` actualmente solo
acepta las seis variantes canónicas puras de CHL (`ZfcTwoInacc`, `Hott`,
`Cubical`, `Cic`, `Mltt`, `Eff`) en `@arch_module(foundation: ...)` y
rechaza `CustomFoundation(...)` con `ArchParseError.UnknownVariant`, un
fundamento personalizado se construye programáticamente sobre `ModuleShape` (o se
cita mediante `@framework(<corpus>, "<citation>")` junto a la declaración
del atributo):

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... o ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

Al usar `@arch_module(...)` en un módulo cuyo corpus externo reside
fuera de CHL, adjunta `@framework(dfa_corpus, "...")` y declara
`declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
directamente en el atributo.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Severidad:** error en modo estricto, advertencia en caso contrario · **Fase:** arch-check · **Banda:** cve-ah

**Predicado.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
donde `self_path` es la ruta de módulo completamente cualificada del cog
(`DiagnosticContext.self_module_path`; la detección se omite cuando está vacía).

**Por qué importa.** Según la higiene de articulación de
[la especificación cve-architecture §16](../cve/articulation-hygiene.md#self-reference-spec),
toda afirmación auto-X debe rearticularse como
`(operador T_X, punto fijo Fix(T_X))` con un teorema citado de clase de punto
fijo. Una aserción auto-X desnuda (un cog que se cita a sí mismo en
`composes_with` o que apunta a su propia ruta en una capacidad) no puede
distinguirse de una construcción circular no sólida sin el testigo. AP-040
impone el
[invariante de revisión arquitectónica **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Alcance de detección.** La comprobación inspecciona tres superficies
textuales:

1. `shape.composes_with` — autocitación directa.
2. `shape.exposes` y `shape.requires` — etiquetas de recurso `Read`/`Write` y
   etiquetas `CustomCapability` cuyo texto de destino contiene `self_path`:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
     declarado por `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")` declarado por el
     cog cuya ruta coincide con `<self>`.
3. La comprobación es **a nivel de cadena**, no semántica; los ciclos entre
   múltiples cogs los captura
   [AP-003 `DependencyCycle`](./classical.md#ap-003).

**Remediación.** Añade `declarations.self_reference: Maybe.Some(...)` a
`@arch_module(...)` usando uno de los constructores inteligentes de
`FixpointClass` de `core.architecture.types` (analizados por
`verum_kernel::arch_parse::parse_fixpoint_class`):

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // o fixpoint_class_tarski() / fixpoint_class_adamek()
            // o fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` es un registro `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` cuyos
constructores inteligentes seleccionan el teorema que descarga la existencia
(y unicidad cuando proceda) de `Fix(T_X)`:

| Constructor inteligente | `FixpointTheorem` | Categoría y clase de endomorfismo |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Teorema citado por el usuario (requiere `@framework(...)`) |

El cog operador debe tener ciclo de vida ≥ `Conditional` y descargar la
obligación de la clase de punto fijo citada.

**Ejemplo desarrollado.** Un cog de enmienda constitucional sin testigo
frente a otro con testigo:

```verum
// Dispara AP-040 en modo estricto:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // AUTO
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations omitido
)
module synarc.governance.constitution;
```

```verum
// Admitido (la constitución como punto fijo del operador de enmienda):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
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

La segunda forma rearticula la auto-X desnuda como el único punto fijo de
`synarc.governance.amendment_operator` bajo el teorema del punto fijo de
Banach. El cog operador de enmienda descarga la cota del coeficiente de
contracción; AP-040 admite el cog porque el testigo está presente.

---

## Véase también {#see-also}

- [Resumen del catálogo de antipatrones](./overview.md) — página de
  indexación con la tabla completa de 46 entradas y la banda de honestidad de
  pruebas (AP-041..AP-046).
- [Núcleo de capacidades y composición (AP-001..AP-010)](./classical.md)
- [Antipatrones modales-temporales (AP-027..AP-032)](./mtac.md)
- [Torre de reflexión](../../verification/reflection-tower) — respaldo del
  Teorema 5.1 de MSFS para AP-011 (`LAbs`).
- [Modelo de referencias de tres niveles](../../language/memory-model) —
  disciplina subestructural relacionada con AP-016 `CapabilityDuplication`.
- [Resumen de CVE](../cve/overview.md) — primitivas operacionalizadas por la
  banda CVE-AH (AP-033..AP-040).
- [Protocolo de auditoría — terminación mediante Purpose](../audit-protocol.md#purpose-termination)
  — disciplina de terminación para AP-037.
- [Higiene de articulación — autorreferencia](../cve/articulation-hygiene.md#self-reference-spec)
  — disciplina de operador+punto-fijo detrás de AP-040.
- [Crónica de revisiones arquitectónicas — cierre de R4](../cve/architectural-revisions.md)
  — invariante impuesto por AP-040.
