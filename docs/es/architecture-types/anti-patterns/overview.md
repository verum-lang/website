---
sidebar_position: 1
title: "Catálogo de antipatrones — descripción general"
description: "Cuarenta y seis defectos arquitectónicos canónicos que ATS-V detecta en cinco bandas: núcleo, ontología, MTAC, higiene de articulación CVE y honestidad de pruebas."
slug: "/es/docs/architecture-types/anti-patterns"
locale: "es"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Catálogo de antipatrones — descripción general {#anti-pattern-catalog-overview}

El Sistema de Tipos Arquitectónicos para Verum (ATS-V) mantiene un **catálogo
canónico de 46 defectos arquitectónicos**, cada uno registrado como un
predicado comprobado en `crates/verum_kernel/src/arch_anti_pattern.rs` y
reflejado en `core/architecture/anti_patterns.vr`. Esta página indexa el
catálogo, documenta la banda de honestidad de pruebas (`AP-041` .. `AP-046`)
y enlaza con las páginas de referencia específicas de cada banda.

La enumeración cerrada `AntiPatternCode` es la única fuente de verdad; la
documentación sigue directamente al catálogo. El catálogo es *enumerable*
mediante `verum audit --arch-discharges` y *solo de adición*: las versiones
futuras pueden añadir nuevos códigos, mientras que los códigos existentes
nunca se renumeran ni se reutilizan.

## Diagnosticar y corregir una violación de `AP-001` {#diagnose-and-fix-ap-001}

Suponga que `src/fetcher.vr` abre una conexión TCP saliente sin declarar `Capability.Network` en la lista `requires` de su `@arch_module`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Compruebe el módulo:** ejecute `verum arch query --at src/fetcher.vr --json` para comparar la superficie de capacidades inferida del cuerpo frente a la fijada manualmente en `@arch_module(...)`, o ejecute `verum check` / `verum build` (`phase_ats_v`) para emitir diagnósticos `ATS-V-AP-NNN` en tiempo de compilación (`verum arch check src/fetcher.vr` comprueba únicamente la coherencia del atributo `@arch_module(...)`, sin inferencia de capacidades del cuerpo).
2. **Lea el diagnóstico:** ATS-V informa **`AP-001` (`CapabilityEscalation`)** porque el cuerpo inferido usa `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`, que está ausente de `requires`.
3. **Corríjalo de una de estas dos maneras:**
   - **Autorice la capacidad** añadiendo `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` a `requires: [...]` (y `BoundaryInvariant.AuthenticatedFirst` a `preserves: [...]` si cruza una frontera de red, evitando `AP-014`).
   - **Elimine la llamada no intencionada** (por ejemplo, inyectando un contexto simulado de solo lectura en pruebas) para que el cuerpo coincida con `requires: []`.
4. **Vuelva a ejecutar** `verum arch query --at src/fetcher.vr --json` y `verum check` (además de `verum audit --arch-discharges` para la autocomprobación del catálogo/intrínsecos) para confirmar que no hay violaciones.

## 1. Las cinco bandas {#1-the-four-bands}

Los 46 patrones se particionan en cinco bandas que coinciden con
`verum_kernel::arch_anti_pattern::AntiPatternBand`:

| Banda | Rango | Ámbito | Página |
|---|---|---|---|
| **Núcleo de capacidades / composición** (`Core`) | AP-001 .. AP-010 | Disciplina de capacidades, álgebra de composición, ordenamiento del ciclo de vida, deriva de fundamento, mezcla de registros, cruce de transacciones / recursos, completitud del cierre CVE | [classical](./classical.md) |
| **Ontología de frontera / ciclo de vida / capacidad** (`Base`) | AP-011 .. AP-026 | Admisibilidad de estratos, invariantes de frontera, declaraciones de mensajes, autenticación, disciplina `@deterministic`, modalidades lineales / afines / relevantes de capacidades, contratos de persistencia y acotación temporal, ciclo de vida transitivo, deriva entre declaración y cuerpo, alineación entre fundamento y contenido | [ontology](./articulation.md) |
| **Cálculo arquitectónico modal-temporal** (`Mtac`) | AP-027 .. AP-032 | Estabilidad temporal, fragilidad contrafactual, adjunciones de refactorización, unicidad por propiedad universal, satisfacibilidad de disparadores de evolución, invariancia del funtor observador de Yoneda | [mtac](./mtac.md) |
| **Higiene de articulación CVE** (`CveAh`) | AP-033 .. AP-040 | Operacionaliza las primitivas de [arquitectura CVE](../cve/overview.md): uso de citas retractadas, hipótesis sin plan de maduración, interpretación en corpus maduro, suplantación de observador, auditoría sin cota, sustrato implícito, sobreextensión de anclaje, autorreferencia sin operador + punto fijo | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Honestidad de pruebas y anti-manipulación de recompensas** (`ProofHonesty`) | AP-041 .. AP-046 | Operacionaliza los invariantes de honestidad de pruebas: contratos vacuos, fugas silenciosas de `admit`/`sorry`, campos testigo `bool` desnudos, testigos de no vacuidad faltantes, primitivas/axiomas sin certificar, controles negativos semánticos faltantes | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

Las bandas `Core` y `Base` cubren los defectos de arquitectura estática
decidibles a partir de formas por cog y grafos de pares entre cogs. La banda
`Mtac` cubre la superficie modal-temporal (retículo temporal no lineal, pares
contrafácticos, adjunciones de refactorización, observadores de Yoneda). La
banda `CveAh` impone las reglas de divulgación y articulación CVE (`Purpose`
declarado, `CognitiveSubstrate`, `FormalAnchoring`, `SelfReferenceWitness` e
higiene de ciclo de vida `[I]` / `[H]` / `[✗]`). La banda `ProofHonesty`
protege contra especificaciones vacuas, admisiones no registradas y
afirmaciones de verificación infalsables.

## 2. El catálogo de un vistazo {#2-the-catalog-at-a-glance}

| Código | Nombre | Banda | Activado por |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | el cuerpo usa una capacidad no declarada en el campo `requires` escrito |
| AP-002 | CapabilityLeak | core | capacidad lineal / afín pasada más allá de su ámbito declarado |
| AP-003 | DependencyCycle | core | el grafo `composes_with` contiene un ciclo |
| AP-004 | TierMixing | core | un cog de nivel N invoca a uno de nivel M incompatible sin puente |
| AP-005 | FoundationDrift | core | composición de cogs con fundamentos incompatibles y sin puente |
| AP-006 | RegisterMixing | core | una prueba / descarga cita un registro prohibido |
| AP-007 | TxStraddling | core | una transacción afín vive a través de una frontera `await` sin ámbito |
| AP-008 | ResourceStraddling | core | un recurso lineal (descriptor de archivo, conexión de BD) sobrevive a su ámbito |
| AP-009 | LifecycleRegression | core | una citación directa regresa a un rango de ciclo de vida estrictamente inferior |
| AP-010 | CveIncomplete | core | cog en modo estricto o `Lifecycle.Theorem` al que le falta un eje de cierre CVE |
| AP-011 | AbsoluteBoundaryAttempt | ontology | el cog declara `MsfsStratum.LAbs` (violación AFN-T α) |
| AP-012 | InvariantViolation | ontology | un `BoundaryInvariant` declarado en `preserves` no se respeta |
| AP-013 | DanglingMessageType | ontology | tipo de mensaje entre módulos no declarado en `messages_in` / `messages_out` |
| AP-014 | UnauthenticatedCrossing | ontology | frontera de red sin `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | función `@deterministic` que invoca primitivas no deterministas |
| AP-016 | CapabilityDuplication | ontology | capacidad lineal (`@quantity(1)`) consumida más de una vez |
| AP-017 | OrphanCapability | ontology | capacidad relevante declarada en `requires` pero nunca ejercitada |
| AP-018 | MissingHandoff | ontology | un par en `composes_with` requiere una capacidad que no está en `exposes` |
| AP-019 | FoundationDowngrade | ontology | fundamento fuerte degradado a uno más débil sin puente |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` usada después de su TTL declarado |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` declarada para una operación no durable |
| AP-022 | CapabilityLaundering | ontology | cadena multisalto de escalada de privilegios (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | el fundamento declarado contradice el corpus `@framework` citado |
| AP-024 | TransitiveLifecycleRegression | ontology | citación transitiva multisalto que alcanza un rango de ciclo de vida inferior |
| AP-025 | DeclarationDrift | ontology | la forma declarada `@arch_module` diverge de la forma inferida (o `consumes` mal formado) |
| AP-026 | FoundationContentMismatch | ontology | el cuerpo de código usa construcciones de un fundamento ajeno sin puente |
| AP-027 | TemporalInconsistency | mtac | el fundamento deriva a través de puntos temporales muestreados |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` omite `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | refactorización declarada sin su contraparte adjunta inversa |
| AP-030 | UniversalPropertyViolation | mtac | afirmación de unicidad por propiedad universal sin `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | `ArchEvolution` declarado con un disparador vacío o `"never"` |
| AP-032 | YonedaInequivalentRefactor | mtac | la refactorización cambia una proyección de observador canónico u omite observadores canónicos |
| AP-033 | RetractedCitationUse | cve-ah | un cog activo cita un artefacto `[✗]` `Lifecycle.Retracted` |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | cog `[H]` `Lifecycle.Hypothesis` sin `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` `Lifecycle.Interpretation` en modo estricto o en un corpus maduro |
| AP-036 | ObserverImpersonation | cve-ah | el rol de observador no coincide con el registro de aserción en la prosa de la crónica |
| AP-037 | BoundlessAudit | cve-ah | cog en modo estricto sin criterio de terminación `Purpose` declarado |
| AP-038 | ImplicitSubstrate | cve-ah | cog `[T]` `Lifecycle.Theorem` estricto sin `CognitiveSubstrate` declarado |
| AP-039 | AnchoringOverextension | cve-ah | cog `[T]` bajo un fundamento no-CHL sin `FormalAnchoring` declarado |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | `Shape` autorreferencial sin `SelfReferenceWitness` declarado |
| AP-041 | VacuousContract | proof-honesty | contrato, teorema o axioma vacuo (`ensures true`), que repite sus premisas (`requires == ensures`) o tiene premisas insatisfacibles |
| AP-042 | SilentAdmitLeak | proof-honesty | objetivo de prueba cerrado mediante `admit` / `sorry` sin registrar la incompletitud de la prueba |
| AP-043 | BareBoolWitnessField | proof-honesty | campo testigo `Bool` desnudo usado en lugar de un término de prueba comprobado por el núcleo |
| AP-044 | MissingNonVacuityWitness | proof-honesty | especificación o puerta de verificación sin testigo de satisfacibilidad de no vacuidad |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | primitiva integrada, intrínseco o axioma sin certificar invocado como autoridad de prueba sin reproducción en el núcleo |
| AP-046 | MissingNegativeControl | proof-honesty | afirmación de verificación o conjunto de pruebas sin un control negativo semántico que demuestre la falsabilidad |

## Banda de honestidad de pruebas y anti-manipulación de recompensas (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

Los patrones `AP-041` .. `AP-046` imponen honestidad en la verificación
automática a través de especificaciones, términos de prueba y puertas de
verificación. Los seis se disparan con severidad `Error` durante el análisis
`arch-check` / `ats_v_phase` (véase también
[Auditoría de honestidad de pruebas](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Severidad:** error · **Fase:** arch-check · **Banda:** proof-honesty

**Predicado.** `DiagnosticContext.vacuous_contracts.is_empty()`. Señala
contratos, teoremas o axiomas cuya postcondición es trivialmente verdadera
(`ensures true`, `x == x`, `x - x == 0`), repite su propia precondición
(`requires == ensures`) o asume una precondición insatisfacible
(`requires false`, `P && !P`).

**Remediación.** Sustituye las cláusulas vacuas por una especificación
sustantiva que relacione entradas, estado previo y salidas, y verifica la
satisfacibilidad de la precondición.

### AP-042 — SilentAdmitLeak {#ap-042}

**Severidad:** error · **Fase:** arch-check · **Banda:** proof-honesty

**Predicado.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Señala
obligaciones de prueba descargadas mediante `admit` o `sorry` sin registrar
la incompletitud de la prueba en el resultado de verificación o en la
superficie de auditoría.

**Remediación.** Completa el cuerpo de la prueba sin `admit`/`sorry`, o
asegúrate de que el evaluador se ejecute con `allow_admits = false` y
registre explícitamente los objetivos incompletos.

### AP-043 — BareBoolWitnessField {#ap-043}

**Severidad:** error · **Fase:** arch-check · **Banda:** proof-honesty

**Predicado.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`.
Señala estructuras de prueba o testigos categóricos que portan banderas
`Bool` sin comprobar (como `has_universal_property: Bool`) en lugar de
términos de prueba verificados por el núcleo.

**Remediación.** Sustituye los campos testigo booleanos desnudos por un
término de prueba tipado verificable por el núcleo, o clasifica el módulo
explícitamente como `verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Severidad:** error · **Fase:** arch-check · **Banda:** proof-honesty

**Predicado.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Señala especificaciones, precondiciones o puertas de verificación que carecen
de un testigo de no vacuidad que demuestre que sus premisas son conjuntamente
satisfacibles.

**Remediación.** Suministra un modelo concreto o un testigo de
satisfacibilidad que demuestre que las precondiciones declaradas admiten al
menos un habitante válido.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Severidad:** error · **Fase:** arch-check · **Banda:** proof-honesty

**Predicado.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
Señala primitivas integradas, intrínsecos del núcleo o axiomas de marco en
los que se apoya la autoridad de prueba sin verificación o reproducción del
núcleo vinculada al enunciado.

**Remediación.** Reproduce el término de prueba mediante
`verum_kernel::verify_full`, o registra la dependencia explícitamente como
una citación no verificada en lugar de
`verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Severidad:** error · **Fase:** arch-check · **Banda:** proof-honesty

**Predicado.** `DiagnosticContext.missing_negative_controls.is_empty()`.
Señala afirmaciones de verificación, comprobadores de antipatrones o
conjuntos de pruebas que carecen de un control negativo semántico que
demuestre que las entradas inválidas o vacuas son rechazadas.

**Remediación.** Empareja los controles positivos con una prueba de
contraejemplo falsador que afirme que el comprobador rechaza una entrada
inválida o vacua.

## 3. La anatomía de un antipatrón {#3-the-anatomy-of-an-anti-pattern}

Cada entrada del catálogo tiene una estructura idéntica. Todo patrón es un
predicado a nivel de refinamiento y todo diagnóstico es un contraejemplo
estructurado.

```text
┌─ AP-NNN — nombre ─────────────────────────────────────────────────┐
│                                                                   │
│  Severidad:   error / warning / hint                              │
│  Banda:       core | ontology | mtac | cve-ah | proof-honesty     │
│  Fase:        arch-check | post-arch | bundle                     │
│  Estable:     sí (fijado por RFC)                                 │
│                                                                   │
│  Predicado:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defecto                                 │
│                                                                   │
│  Diagnóstico: [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediación: [receta de corrección canónica]                     │
│                                                                   │
│  Sonda:       menor contraejemplo sintético de Shape + ctx        │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Tres propiedades son de carga portante:

1. **El código RFC es estable.** `ATS-V-AP-001` siempre identifica a
   `CapabilityEscalation`. Las herramientas que consumen informes de
   auditoría pueden confiar en el código como identificador permanente.
2. **El predicado es público.** Toda comprobación invocada por
   `check_all_anti_patterns` corresponde a una entrada registrada en
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **Cada patrón tiene una sonda ejecutable.** `verum_kernel::arch_probe`
   empareja cada código tanto con un contraejemplo infractor (control
   positivo) como con la línea base limpia predeterminada (control negativo),
   evitando la eliminación silenciosa de comprobadores o los disparos
   indiscriminados.

## 4. Niveles de severidad {#4-severity-levels}

`Severity` define tres niveles de diagnóstico:

- **Error** — infracción dura informada como error de compilación/auditoría.
- **Warning** — diagnóstico no bloqueante presentado por el compilador y
  `verum audit`. Se usa para escaladas en modo suave (`AP-001`, `AP-034`,
  `AP-039`, `AP-040` cuando `strict: false`) y comprobaciones de aviso
  (`AP-017`, `AP-021`, `AP-025`, `AP-028`, `AP-029`, `AP-031`).
- **Hint** — definido en `Severity` para sugerencias de baja prioridad
  (`Error | Warning | Hint`).

La selección de severidad está codificada por función `check_*` en
`verum_kernel::arch_anti_pattern`. Cuatro comprobaciones (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) escalan de `Warning` a `Error` cuando se establece
`@arch_module(strict: true)`. `AP-010` (`CveIncomplete`) se clasifica además
como obligación no satisfecha mediante
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`:
la compilación ordinaria lo presenta como advertencia con el mismo código
estable para que la deuda de prueba pendiente no se propague en cascada entre
módulos dependientes, mientras que `verum arch check --strict` y `verum audit`
lo tratan como un error bloqueante.

## 5. Fases {#5-phases}

Los patrones se disparan en tres fases de comprobación arquitectónica:

- **arch-check** — durante `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, invocada una vez analizado cada
  módulo mediante `on_module_parsed` y antes de la generación de código y
  ejecución), cog por cog. Aquí se disparan las comprobaciones centrales de
  capacidad/CVE, de ontología, de CVE-AH locales y de honestidad de pruebas.
- **post-arch** — recorriendo el registro de pares entre cogs y el grafo de
  dependencias transitivas (`AP-003`, `AP-005`, `AP-009`, `AP-012`, `AP-018`,
  `AP-019`, `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — en tiempo de auditoría, cuando `verum audit --bundle` ejercita
  las entradas modales-temporales a nivel de proyecto (`AP-027` .. `AP-032`
  mediante los campos de `verum_kernel::arch_anti_pattern::DiagnosticContext`
  `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`,
  `declared_evolutions` y `yoneda_observer_diff`).

## 6. Puentes y testigos explícitos (sin supresiones silenciosas) {#6-suppressions-and-exceptions}

ATS-V carece de bandera global de supresión y de puerta trasera
`@allow(...)`; los defectos arquitectónicos permanecen siempre observables
en la salida del compilador y de la auditoría. Cuando un cruce o un patrón
estructural es intencional, el autor declara el puente o testigo tipado
correspondiente en lugar de silenciar el diagnóstico:

- **Composición entre fundamentos** (`AP-005`, `AP-019`, `AP-023`, `AP-026`)
  — declara un puente mediante `@framework(bridge_corpus, ...)` o
  `@arch_corpus(foundation_bridges: [...])`.
- **Llamadas entre niveles** (`AP-004`) — declara
  `@bridge_tier(from: Tier.X, to: Tier.Y)` o enumera los niveles permitidos
  en `at_tier: Tier.MultiTier([...])`.
- **Autorreferencia intencional** (`AP-040`) — aporta un
  `SelfReferenceWitness` dentro de
  `@arch_module(declarations: ShapeDeclarations { ... })`.
- **Adopción gradual** — omite `strict: true` mientras llevas un cog al
  cumplimiento para que las comprobaciones escaladas por modo estricto
  (`AP-001`, `AP-034`, `AP-039`, `AP-040`) emitan advertencias en lugar de
  errores.

## 7. Crecimiento del catálogo {#7-catalog-growth}

El catálogo es solo de adición:

- Los nuevos patrones se añaden con el siguiente código RFC sin usar
  (`ATS-V-AP-NNN`).
- Los códigos existentes nunca se reutilizan; eliminar o declarar obsoleto un
  patrón exige un ciclo de obsolescencia de al menos dos versiones menores.
- Añadir un código exige actualizar
  `verum_kernel::arch_anti_pattern::AntiPatternCode`, su función `check_*`,
  su sonda en `verum_kernel::arch_probe`, `core/architecture/anti_patterns.vr`
  y la prueba de alineación entre lados
  `crates/verum_kernel/tests/k_arch_v_alignment.rs` en el mismo cambio.

## 8. La puerta de auditoría {#8-the-audit-gate}

`verum audit --arch-discharges` despacha los intrínsecos de descarga del
núcleo de ATS-V, enumera
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`, y escribe
`target/audit-reports/arch-discharges.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Pasa `--format json` para imprimir el informe JSON directamente en la salida
estándar. El comando termina con código distinto de cero si alguno de los
intrínsecos del núcleo listados falla al despacharse.

## 9. Severidad predeterminada de un vistazo {#9-default-severity-at-a-glance}

En modo `strict: true`, las 46 funciones `check_*` en
`crates/verum_kernel/src/arch_anti_pattern.rs` se desglosan así:

| Severidad | Cantidad | Patrones |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, salvo `consumes` mal formado de AT-5 que emite `Error`), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` está definido en la enumeración; ninguna de las 46 comprobaciones predeterminadas emite `Hint` |

Cuando `strict: false`, cuatro errores de modo estricto (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) se suavizan a `Warning`, y `AP-010` (`CveIncomplete`) solo
se dispara cuando `lifecycle` es `Lifecycle.Theorem(...)` (mediante la
comprobación de cierre AT-2).

## 10. Superficie del lado de Verum {#10-verum-side-surface}

El catálogo de 46 patrones se expone en el lado de Verum como un tipo suma de
primera clase en `core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 43 variantes más
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // los 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // fijación: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Los cogs de Verum pueden iterar `anti_pattern_full_roster()` para construir
recorridos en tiempo de ejecución. El tamaño del registro está fijado por
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) y por sondas ejecutables en
`verum_kernel::arch_probe` (`every_roster_code_has_a_probe` rechaza cualquier
entrada del registro que no pueda falsarse).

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

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` porta la carga útil para doble audiencia —tanto
explicación legible por humanos como código RFC legible por máquina— expuesta
por la fase ATS-V como un diagnóstico estructurado del compilador.

## 11. Estado de implementación {#11-implementation-status}

Cada código del registro canónico de 46 patrones tiene una implementación
`pub fn check_*` correspondiente en
`crates/verum_kernel/src/arch_anti_pattern.rs`:

| Código AP | Función de comprobación | Banda |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Cada comprobación devuelve `Option<AntiPatternViolation>` — `None` significa
que el predicado se cumple (sin infracción), y `Some(v)` porta el diagnóstico
estructurado. `check_all_anti_patterns` ejecuta los 46 comprobadores más las
cuatro comprobaciones de cierre adversarial y agrega las infracciones. La
prueba de alineación
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
verifica que cada variante de `AntiPatternCode` tenga su implementación
`pub fn check_*` correspondiente.

## 12. Cómo se descarga un patrón {#12-how-a-pattern-is-discharged}

Una cita `@kernel_discharge("kernel_arch_…")` invoca la sonda del núcleo para
ese patrón en `verum_kernel::arch_probe`. El núcleo ejecuta el contraejemplo
canónico del patrón contra el controlador activo `check_all_anti_patterns`
con ambos controles:

- el contraejemplo infractor debe informarse con el código de ese patrón, de
  modo que una comprobación eliminada, desconectada o vacua falla
  (`CheckerSilent`);
- la línea base limpia
  (`verum_kernel::arch::Shape::default_for_unannotated()` con un
  `verum_kernel::arch_anti_pattern::DiagnosticContext` vacío) debe permanecer
  en silencio, de modo que una comprobación indiscriminada falla
  (`CheckerIndiscriminate`).

Los 46 patrones son, por tanto, sondas de diagnóstico falsables por separado.
El veredicto distingue las comprobaciones de diagnóstico *calculadas* de la
reproducción formal de pruebas — véase
[honestidad de pruebas](/es/docs/verification/proof-honesty#evidence-not-just-a-count)
para saber cómo se registran y auditan los tipos de evidencia.

### Axiomas de cierre adversarial {#adversarial-closure-axioms}

Más allá de los 46 patrones declarativos, `core.architecture.anti_patterns`
declara axiomas de descarga en el núcleo que cierran vectores de ataque
conocidos contra la superficie declarativa:

- `kernel_arch_capability_ontology_check` (AT-1) — validación de registro
  para `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)` exige
  cierre CVE completo con independencia de `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — los veredictos de
  equivalencia de Yoneda deben abarcar los cinco observadores canónicos.
- `kernel_arch_consumes_format_check` (AT-5) — las entradas `consumes` deben
  coincidir con `<resource>/<positive_int> <unit>`.

La banda de higiene de articulación CVE (`AP-033` .. `AP-040`) expone puntos
de descarga individuales: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` y
`kernel_arch_self_reference_check`.

Véase [modelado de amenazas adversariales](../red-team.md) para el análisis
de vectores de ataque.

## 13. Referencias cruzadas {#13-cross-references}

- [Núcleo de capacidades / composición (AP-001 .. AP-010)](./classical.md)
- [Ontología de frontera / ciclo de vida / capacidad + higiene de articulación CVE (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Antipatrones modales-temporales (AP-027 .. AP-032)](./mtac.md)
- [Índice completo de patrones (AP-001 .. AP-046)](./coherence.md)
- [Auditoría de honestidad de pruebas](../../verification/proof-honesty.md) —
  auditoría sintáctica de cuerpos de prueba y clasificación de evidencia.
- [Protocolo de auditoría](../audit-protocol.md) — ejecución de las puertas.
- [Modelado de amenazas adversariales](../red-team.md) — vectores de ataque y
  sus axiomas de cierre.
- [Superficie de operacionalización](../operationalisation.md) — catálogo de
  auxiliares de datos puros, incluida la superficie enumerable de
  antipatrones.
- [Pruebas de fijación entre lados](../cross-side-pin.md) — disciplina de
  alineación núcleo ↔ Verum que fija el registro de 46 patrones.
- [Tres ejes ortogonales](../orthogonality.md) — por qué `AP-001` detecta una
  clase de defecto distinta de la del sistema de propiedades computacionales.
