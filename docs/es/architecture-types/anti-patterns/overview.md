---
sidebar_position: 1
title: "Catálogo de antipatrones — descripción general"
description: "Cuarenta defectos arquitectónicos canónicos que ATS-V detecta en tiempo de compilación, organizados en cuatro bandas que corresponden al catálogo canónico de antipatrones."
slug: "/es/docs/architecture-types/anti-patterns"
locale: "es"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "5c6143074519cdf3"
---

# Catálogo de antipatrones — descripción general {#anti-pattern-catalog-overview}

El Sistema de Tipos Arquitectónicos para Verum mantiene un **catálogo
canónico de defectos arquitectónicos**, cada uno registrado como un
predicado de nivel de refinamiento que el compilador comprueba. Esta página indexa
el catálogo y explica su estructura. Cada antipatrón tiene su
entrada detallada en una de las cuatro páginas específicas por banda.

El propio catálogo —la enumeración cerrada de antipatrones
canónicos— es la fuente canónica. El sitio web refleja
el catálogo con exactitud; añadir un nuevo patrón es la única forma de
ampliar la superficie, y la documentación sigue al catálogo, nunca al
revés.

El catálogo es *enumerable*: `verum audit --arch-discharges`
imprime cada entrada con su veredicto actual para el proyecto en
cuestión. El catálogo también es *solo de adición*: una versión futura de Verum
puede añadir patrones; los patrones existentes nunca se renumeran ni se
eliminan.

## 1. Las cuatro bandas {#1-the-four-bands}

Los cuarenta patrones se dividen en cuatro bandas según *el tipo de
cuestión arquitectónica que abordan*. Las bandas son categorías
documentales: todas comparten la misma infraestructura de diagnóstico,
el mismo formato de código RFC (`ATS-V-AP-NNN`) y la misma tubería de
auditoría.

| Banda | Rango | Cuestión | Página |
|-------|-------|----------|--------|
| **Núcleo de capacidades / composición** | AP-001 .. AP-010 | Disciplina de capacidades, álgebra de composición, ordenamiento del ciclo de vida, deriva de Foundation, mezcla de registros, cruce de transacciones / recursos, completitud de cierre CVE | [classical](./classical.md) |
| **Ontología de límites / ciclo de vida / capacidades** | AP-011 .. AP-026 | Admisibilidad de estratos, invariantes de límite, codificación de red (*wire*), autenticación, disciplina de pruebas deterministas, variantes lineales / afines / relevantes de capacidades, contratos de persistencia y límite temporal, ciclo de vida transitivo, deriva entre declaración y cuerpo, alineación entre Foundation y contenido | [ontology](./articulation.md) |
| **Cálculo arquitectónico modal-temporal** | AP-027 .. AP-032 | Estabilidad temporal, fragilidad contrafactual, adjunciones de refactorización, unicidad por propiedad universal, satisfacibilidad de disparadores de evolución, invariancia del funtor observador de Yoneda | [mtac](./mtac.md) |
| **Higiene de articulación CVE** | AP-033 .. AP-040 | Operacionaliza las primitivas de [CVE-architecture](../cve/overview.md): uso de citas retractadas, hipótesis sin plan de maduración, interpretación en corpus maduro, suplantación de observador, auditoría sin cota, sustrato implícito, sobreextensión de anclaje, autorreferencia sin operador + punto fijo | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |

Las bandas `classical` y `ontology` cubren juntas lo que la
especificación ATS-V denomina *defectos de arquitectura estática*:
violaciones que el compilador puede decidir sin simular el tiempo ni
contrafactuales. La banda MTAC maneja la superficie modal-temporal
(según la especificación §20–§23): el tiempo como un retículo no lineal,
los contrafactuales como intercambios emparejados de decisiones, las refactorizaciones como
adjunciones y los observadores como funtores de Yoneda. La banda CVE-AH
operacionaliza los conceptos portantes de la especificación cve-architecture
que la publicación canónica de 32 patrones omitía: los
tres sentidos de E (§2.3.0), el propósito declarado para la terminación de
la auditoría (§14.6), la divulgación del sustrato cognitivo (§1.5),
el límite de anclaje formal (§4.5) y la disciplina de violadores CVE
de [I] / [H] / [✗] (§3.5).

## 2. El catálogo de un vistazo {#2-the-catalog-at-a-glance}

| Código | Nombre | Banda | Activado por |
|--------|--------|-------|--------------|
| AP-001 | CapabilityEscalation | core | el cuerpo usa una capacidad no declarada en `requires` |
| AP-002 | CapabilityLeak | core | capacidad lineal / afín pasada más allá de su ámbito declarado |
| AP-003 | DependencyCycle | core | el grafo `composes_with` contiene un ciclo |
| AP-004 | TierMixing | core | un cog de nivel N llama a uno de nivel M sin un puente |
| AP-005 | FoundationDrift | core | composición de cogs con Foundations incompatibles y sin puente |
| AP-006 | RegisterMixing | core | una prueba / descarga mezcla registros MSFS incompatibles |
| AP-007 | TxStraddling | core | una transacción sobrevive a través de un límite `await` sin ámbito |
| AP-008 | ResourceStraddling | core | un recurso lineal (descriptor de archivo, conexión de BD) sobrevive a su ámbito |
| AP-009 | LifecycleRegression | core | una cadena de citas regresa a un rango de ciclo de vida estrictamente inferior |
| AP-010 | CveIncomplete | core | cog en modo estricto con al menos un eje de cierre CVE faltante |
| AP-011 | AbsoluteBoundaryAttempt | ontology | el cog declara `MsfsStratum::LAbs` (violación AFN-T α) |
| AP-012 | InvariantViolation | ontology | el `BoundaryInvariant` declarado no es preservado por el tráfico del límite |
| AP-013 | DanglingMessageType | ontology | tipo de mensaje declarado sin una codificación de red (*wire*) |
| AP-014 | UnauthenticatedCrossing | ontology | límite `Network` sin `BoundaryInvariant::AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | prueba DST / de reproducción depende de primitivas no deterministas |
| AP-016 | CapabilityDuplication | ontology | capacidad `Linear` usada dos veces (violación de multiplicidad) |
| AP-017 | OrphanCapability | ontology | capacidad `Relevant` declarada pero nunca ejercida |
| AP-018 | MissingHandoff | ontology | capacidad de composición no listada en `composes_with` |
| AP-019 | FoundationDowngrade | ontology | Foundation fuerte pasada a través de una más débil sin puente |
| AP-020 | TimeBoundLeakage | ontology | capacidad `TimeBound` sobrevive a su TTL declarado |
| AP-021 | PersistenceMismatch | ontology | capacidad `Persist` para una operación que no es realmente durable |
| AP-022 | CapabilityLaundering | ontology | escalada de privilegios multisalto a través de un límite sin marcar |
| AP-023 | FoundationForgery | ontology | la Foundation declarada contradice el corpus de axiomas citado |
| AP-024 | TransitiveLifecycleRegression | ontology | cadena transitiva de citas `[T] → … → [H]` |
| AP-025 | DeclarationDrift | ontology | el shape declarado `@arch_module(...)` diverge del shape inferido |
| AP-026 | FoundationContentMismatch | ontology | el cuerpo de código usa construcciones de una Foundation ajena |
| AP-027 | TemporalInconsistency | mtac | un invariante deja de cumplirse entre dos puntos temporales muestreados |
| AP-028 | CounterfactualBrittleness | mtac | el veredicto es frágil ante un intercambio contrafactual de decisión |
| AP-029 | MissedAdjoint | mtac | refactorización afirmada sin su par adjunto inverso |
| AP-030 | UniversalPropertyViolation | mtac | afirmación de unicidad por propiedad universal sin testigo |
| AP-031 | PhantomEvolution | mtac | la ruta de evolución declarada atraviesa un disparador insatisfacible |
| AP-032 | YonedaInequivalentRefactor | mtac | la refactorización cambia el funtor observador (no equivalente según Yoneda) |
| AP-033 | RetractedCitationUse | cve-ah | cita a un artefacto `[✗]` Retracted (especificación cve-architecture §3.5) |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `[H]` Hypothesis sin `@plan(...)` (especificación cve-architecture §3.5) |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` Interpretation en modo estricto / corpus maduro (especificación cve-architecture §3.4) |
| AP-036 | ObserverImpersonation | cve-ah | el rol de observador no coincide con el registro de aserción (especificación cve-architecture §6.7 L6) |
| AP-037 | BoundlessAudit | cve-ah | auditoría en modo estricto contra un Shape sin `Purpose` declarado (especificación cve-architecture §14.6) |
| AP-038 | ImplicitSubstrate | cve-ah | cog `[T]` estricto sin `CognitiveSubstrate` declarado (especificación cve-architecture §1.5) |
| AP-039 | AnchoringOverextension | cve-ah | cog `[T]` bajo Foundation no-CHL sin `FormalAnchoring` declarado (especificación cve-architecture §4.5) |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | patrón de `Shape` autorreferencial (self ∈ composes_with / destino de capacidad) sin `SelfReferenceWitness` declarado (especificación cve-architecture §16; cierra el invariante de revisión arquitectónica R4) |

## 3. La anatomía de un antipatrón {#3-the-anatomy-of-an-anti-pattern}

Cada entrada del catálogo tiene una estructura idéntica. El catálogo
*es* una especificación a nivel de tipos de refinamiento: cada patrón es un
predicado y cada diagnóstico es un contraejemplo.

```text
┌─ AP-NNN — nombre ────────────────────────────────────────────┐
│                                                              │
│  Severidad:   error / warning / hint                         │
│  Banda:       core | ontology | mtac                         │
│  Fase:        arch-check | post-arch | bundle                │
│  Estable:     sí (fijado por RFC)                            │
│                                                              │
│  Predicado:   forall Shape s, DiagnosticContext ctx.         │
│               P(s, ctx) → defecto                            │
│                                                              │
│  Diagnóstico: [plantilla de error con punteros de span]      │
│                                                              │
│  Remediación: [receta de corrección canónica]                │
│                                                              │
│  Pin test:    Shape sintético más pequeño que lo reproduce   │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

Tres propiedades son portantes:

1. **El código RFC es estable.** `AP-001` siempre significa
   `CapabilityEscalation`, aunque se reescriba la explicación en
   prosa. Las herramientas que consumen informes de auditoría pueden confiar en
   el código como identificador permanente.
2. **El predicado es público.** El predicado de cada antipatrón
   forma parte de la superficie observable externamente del catálogo. No
   existen patrones ocultos que se disparen sin una entrada en esta
   tabla. El predicado del catálogo es la referencia canónica;
   la documentación lo parafrasea.
3. **La prueba de anclaje (*pin test*) existe.** Cada entrada del catálogo tiene un
   ejemplo sintético de anclaje de regresión. La compuerta de auditoría señalaría
   un *falso negativo* si el patrón dejara de dispararse en su
   anclaje: el anclaje protege al catálogo contra la degradación silenciosa.

## 4. Niveles de severidad {#4-severity-levels}

Los patrones se disparan en uno de tres niveles de severidad:

- **Error**: la compilación falla. La mayoría de los patrones core y de ontología
  son errores cuando el cog está en modo `strict`. El compilador
  se niega a emitir código.
- **Warning**: la compilación continúa, pero `verum audit` informa el
  patrón. Se usa para patrones que pueden tener soluciones alternativas
  legítimas en modo flexible (p. ej., `AP-001 CapabilityEscalation`
  es una advertencia cuando `strict = false`, y error en modo estricto).
- **Hint**: solo informativo; el patrón es un *candidato*,
  pendiente de confirmación por contexto adicional. Se usa para sugerencias
  de inferencia (p. ej., «considere declarar esta capacidad explícitamente»).

La severidad es por patrón × por cog: muchos patrones escalan a
error en `strict: true` y permanecen como advertencias en modo flexible. La
escalada se codifica en la selección de `Severity` de cada función `check_*`.
`verum.toml` permite sobrescrituras por proyecto mediante
`[ats_v.severity]`:

```toml
[ats_v.severity]
ap_005_foundation_drift = "warning"   # ← degradar desde error
ap_019_foundation_downgrade = "error" # ← siempre error
```

Algunos patrones *no pueden* degradarse por debajo de "warning": aquellos que
comprometerían la solidez si se silenciaran (la mayoría de los patrones de ontología
que tocan la base confiable y todos los patrones MTAC).

## 5. Fases {#5-phases}

Los patrones se disparan en tres fases de la compilación:

- **arch-check**: durante la fase de comprobación de tipos arquitectónicos,
  cog por cog. Aquí se disparan la mayoría de los patrones core.
- **post-arch**: después de que cada cog ha sido comprobado arquitectónicamente,
  recorriendo el grafo entre cogs. Aquí se disparan los patrones transitivos
  (`AP-024 TransitiveLifecycleRegression`,
  `AP-022 CapabilityLaundering`) y los invariantes a nivel de corpus.
- **bundle**: en tiempo de auditoría, cuando `verum audit --bundle` recorre
  todo el proyecto. Aquí se disparan los patrones MTAC, porque
  requieren el grafo completo del proyecto más las muestras temporales / contrafactuales
  / de observadores como entrada
  (véase `DiagnosticContext::temporal_samples` /
  `counterfactual_pairs` / `yoneda_observer_diff`).

La fase de un patrón es fija; la tubería de auditoría ejecuta las fases en
orden y agrega los veredictos.

## 6. Supresiones y excepciones {#6-suppressions-and-exceptions}

ATS-V proporciona un único mecanismo de supresión visible en auditoría:

```verum
@arch_module(
    requires: [...],
    @suppress(AP_005_foundation_drift, "explicitly bridged via core.proof.bridges")
)
module my_app.cross_foundation_proof;
```

El atributo `@suppress`:

- Nombra el código RFC específico (sin comodines).
- Lleva una *cadena de justificación obligatoria*. La justificación se
  conserva en la crónica de auditoría.
- *No* oculta el patrón de `verum audit`; el informe de
  auditoría muestra los patrones suprimidos por separado, con su
  justificación.

No existe una bandera de supresión global. No existe `#[allow(...)]`.
Los defectos arquitectónicos son siempre observables.

## 7. Crecimiento del catálogo {#7-catalog-growth}

El catálogo es solo de adición:

- Pueden añadirse nuevos patrones en cualquier versión. Toman el siguiente
  código RFC sin usar.
- Los patrones existentes pueden tener su *prosa* reescrita o su
  diagnóstico mejorado.
- Los patrones existentes pueden *dividirse* en dos patrones más precisos
  (el código original se conserva como un *alias obsoleto*).
- Los patrones existentes pueden *degradarse en severidad*, pero nunca
  eliminarse.
- Los patrones existentes pueden *promoverse de warning a error* únicamente
  en versiones mayores, y solo con un ciclo de obsolescencia.

Esta disciplina ofrece a las bases de código derivadas un objetivo estable. Una
compilación que supera `verum audit --arch-discharges` hoy
seguirá superándola bajo versiones futuras, salvo los patrones de
activación opcional estricta (*opt-in*).

## 8. La compuerta de auditoría {#8-the-audit-gate}

`verum audit --arch-discharges` ejecuta el catálogo y emite un
informe JSON estructurado:

```json
{
  "schema_version": 2,
  "verum_version": "0.x.y",
  "patterns": [
    {
      "code": "ATS-V-AP-001",
      "name": "CapabilityEscalation",
      "severity": "error",
      "verdict": "ok",
      "occurrences": []
    },
    {
      "code": "ATS-V-AP-009",
      "name": "LifecycleRegression",
      "severity": "error",
      "verdict": "violations",
      "occurrences": [
        {
          "citing": "my_app.checkout",
          "cited":  "my_app.experimental.zk_proof",
          "citing_lifecycle": "Theorem(\"v1.0\")",
          "cited_lifecycle":  "Hypothesis(Medium)",
          "rank_diff": 4
        }
      ]
    }
  ],
  "summary": {
    "total_patterns": 32,
    "ok": 31,
    "violations": 1,
    "suppressed": 0
  }
}
```

El informe es apto para su archivo en crónicas de auditoría. La versión de
esquema 2 es el esquema actual; las versiones anteriores del esquema se
conservan como adaptadores.

## 9. Severidad predeterminada de un vistazo {#9-default-severity-at-a-glance}

Una pregunta habitual: *«¿cuántos de los cuarenta son errores por
defecto?»*. El valor predeterminado está codificado en cada función `check_*`;
muchos patrones escalan cuando `Shape.strict == true`. El resumen
siguiente muestra el panorama en *modo estricto*:

| Severidad | Cantidad | Patrones |
|-----------|----------|----------|
| Error | 24 | AP-001..AP-009 (core), AP-011, AP-012, AP-014, AP-015, AP-016, AP-018, AP-019, AP-022, AP-023, AP-024, AP-025, AP-027, AP-028, AP-029, AP-031 |
| Warning | 6 | AP-010 (CveIncomplete en modo flexible), AP-013, AP-017, AP-020, AP-021, AP-026 |
| Hint | 2 | AP-030 (candidato a UniversalPropertyViolation), AP-032 (candidato a YonedaInequivalentRefactor) |

Una compilación limpia en modo predeterminado emite cero advertencias; una compilación limpia
en modo estricto también tiene cero sugerencias (*hints*). Muchas bases de código adoptan el modo estricto
de forma incremental por cog (mediante `@arch_module(strict: true)`).

## 10. Superficie del lado de Verum {#10-verum-side-surface}

El catálogo de 40 patrones se expone en el lado de Verum como una
enumeración de primera clase en `core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation        // AP-001
    | CapabilityLeak              // AP-002
    // ... 30 variantes más
    | YonedaInequivalentRefactor; // AP-032

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text       // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text           // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>     // los 32
public fn anti_pattern_roster_size_invariant() -> Bool            // anclaje: == 32
```

Los cogs de Verum pueden iterar `anti_pattern_full_roster()` para construir
recorridos en tiempo de ejecución (p. ej., un cog de auditoría en proceso que registra qué
patrones ha superado su base de código). El tamaño del registro está fijado por
la prueba cruzada en
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`): añadir un código requiere
actualizar tanto `AntiPatternCode::full_list()` en el lado del núcleo como el
registro del lado de Verum en el mismo conjunto de cambios, y dotar al nuevo patrón de
un contraejemplo ejecutable en `verum_kernel::arch_probe`
(`every_roster_code_has_a_probe` rechaza una entrada del registro que ninguna ejecución pueda
falsificar).

Tipos complementarios:

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};
```

`AntiPatternViolation` porta la carga útil para doble audiencia —tanto
texto legible por humanos como código RFC legible por máquina— expuesta por
la fase ATS-V como un diagnóstico estructurado del compilador.

## 11. Estado de implementación {#11-implementation-status}

Cada código en el registro canónico de 40 patrones tiene una función
`check_*` correspondiente en el lado del núcleo. La correspondencia es:

| Código AP | Función de comprobación | Reside en |
|-----------|-------------------------|-----------|
| AP-001 | `check_capability_escalation` | `arch_anti_pattern.rs` |
| AP-002 | `check_capability_leak` | `arch_anti_pattern.rs` |
| AP-003 | `check_dependency_cycle` | `arch_anti_pattern.rs` |
| AP-004 | `check_tier_mixing` | `arch_anti_pattern.rs` |
| AP-005 | `check_foundation_drift` | `arch_anti_pattern.rs` |
| AP-006 | `check_register_mixing` | `arch_anti_pattern.rs` |
| AP-007 | `check_tx_straddling` | `arch_anti_pattern.rs` |
| AP-008 | `check_resource_straddling` | `arch_anti_pattern.rs` |
| AP-009 | `check_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-010 | `check_cve_incomplete` | `arch_anti_pattern.rs` |
| AP-011 | `check_stratum_admissible` | `arch_anti_pattern.rs` |
| AP-012 | `check_invariant_violation` | `arch_anti_pattern.rs` |
| AP-013 | `check_dangling_message_type` | `arch_anti_pattern.rs` |
| AP-014 | `check_unauthenticated_crossing` | `arch_anti_pattern.rs` |
| AP-015 | `check_deterministic_violation` | `arch_anti_pattern.rs` |
| AP-016 | `check_capability_duplication` | `arch_anti_pattern.rs` |
| AP-017 | `check_orphan_capability` | `arch_anti_pattern.rs` |
| AP-018 | `check_missing_handoff` | `arch_anti_pattern.rs` |
| AP-019 | `check_foundation_downgrade` | `arch_anti_pattern.rs` |
| AP-020 | `check_time_bound_leakage` | `arch_anti_pattern.rs` |
| AP-021 | `check_persistence_mismatch` | `arch_anti_pattern.rs` |
| AP-022 | `check_capability_laundering` | `arch_anti_pattern.rs` |
| AP-023 | `check_foundation_forgery` | `arch_anti_pattern.rs` |
| AP-024 | `check_transitive_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-025 | `check_declaration_drift` | `arch_anti_pattern.rs` |
| AP-026 | `check_foundation_content_mismatch` | `arch_anti_pattern.rs` |
| AP-027 | `check_temporal_inconsistency` | `arch_anti_pattern.rs` |
| AP-028 | `check_counterfactual_brittleness` | `arch_anti_pattern.rs` |
| AP-029 | `check_missed_adjoint` | `arch_anti_pattern.rs` |
| AP-030 | `check_universal_property_violation` | `arch_anti_pattern.rs` |
| AP-031 | `check_phantom_evolution` | `arch_anti_pattern.rs` |
| AP-032 | `check_yoneda_inequivalent_refactor` | `arch_anti_pattern.rs` |

Cada comprobación devuelve `Option<AntiPatternViolation>`: `None` significa que el
predicado se cumple (sin violación), `Some(v)` porta el diagnóstico
estructurado. `check_all_anti_patterns` recorre cada función y
agrega las violaciones. La prueba de anclaje cruzada en
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
verifica que cada entrada de esta tabla tenga una `pub fn check_*` coincidente en
el código fuente, de modo que la enumeración y la tabla avanzan al unísono.

## 12. Cómo se descarga un patrón {#12-how-a-pattern-is-discharged}

Una cita `@kernel_discharge("kernel_arch_…")` solicita al núcleo que
atestigüe que un patrón se hace cumplir. El núcleo responde **ejecutando**
el contraejemplo canónico de ese patrón contra los comprobadores activos
—el mismo punto de entrada `check_all_anti_patterns` que invoca la fase
arquitectónica— y el veredicto incluye ambos controles:

* el contraejemplo debe informarse con el código de ese patrón, de modo que una
  comprobación eliminada, desconectada o vacua ponga la descarga en rojo;
* la línea base limpia debe permanecer en silencio, de modo que una comprobación que se dispare
  indiscriminadamente tampoco pueda aprobar.

Cuarenta afirmaciones que antes compartían un único sello infalsable son,
por lo tanto, cuarenta hechos falsables por separado. El veredicto también indica
que fue *calculado* (*computed*) en lugar de aceptado por cita —véase
[honestidad de pruebas](/es/docs/verification/proof-honesty#evidence-not-just-a-count)
para saber qué significan ambos tipos de evidencia y cómo los cuenta la auditoría.

### Axiomas de cierre adversarial {#adversarial-closure-axioms}

Más allá de los patrones declarativos, el cog del lado de Verum
`core.architecture.anti_patterns` declara axiomas de descarga en el núcleo
que cierran vectores de ataque conocidos contra la superficie declarativa:

- `kernel_arch_capability_ontology_check` (cierra AT-1) —
  validación de registro para `Capability.CustomCapability(Text)`: la
  variante porta una etiqueta `Text`, no un registro `{ tag, schema }`
  (`core/architecture/types.vr:241`).
- `kernel_arch_theorem_cve_required` (cierra AT-2) —
  `Lifecycle.Theorem(...)` requiere cierre CVE independientemente de
  `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (cierra AT-3) —
  los veredictos de Yoneda exigen el registro canónico completo de 5 elementos.
- `kernel_arch_consumes_format_check` (cierra AT-5) — aplicación del
  formato del campo `consumes`.

La banda de higiene de articulación CVE (AP-033 .. AP-040) cuenta con sus propios
puntos de entrada: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` y
`kernel_arch_self_reference_check`.

Véase [modelado de amenazas adversariales](../red-team.md) para el análisis completo
de vectores de ataque.

## 13. Referencias cruzadas {#13-cross-references}

- [Núcleo de capacidades / composición (AP-001 .. AP-010)](./classical.md)
- [Ontología de límites / ciclo de vida / capacidades (AP-011 .. AP-026)](./articulation.md)
- [Antipatrones modales-temporales (AP-027 .. AP-032)](./mtac.md)
- [Protocolo de auditoría](../audit-protocol.md) — ejecución de las compuertas.
- [Modelado de amenazas adversariales](../red-team.md) — diez vectores de
  ataque y sus axiomas de cierre.
- [Superficie de operacionalización](../operationalisation.md) — catálogo
  completo de auxiliares de datos puros, incluida la superficie enumerable de
  antipatrones.
- [Pruebas de anclaje cruzado](../cross-side-pin.md) — disciplina de alineación
  núcleo ↔ Verum que fija el tamaño del registro en 32.
- [Tres ejes ortogonales](../orthogonality.md) — por qué `AP-001`
  detecta una clase de defecto diferente a la del sistema de propiedades.
