---
sidebar_position: 13
title: "Protocolo de auditoría — ejecución de las compuertas"
description: "Cómo ejecutar, interpretar y archivar las compuertas de auditoría arquitectónica. El agregador de paquete, la semántica por compuerta y la superficie de veredicto dual."
slug: "/es/docs/architecture-types/audit-protocol"
locale: "es"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# Protocolo de auditoría — ejecución de las compuertas {#audit-protocol-running-the-gates}

La maquinaria en tiempo de compilación de ATS-V emite diagnósticos; el **protocolo
de auditoría** es el flujo de trabajo en tiempo de ejecución que convierte esos diagnósticos
en informes archivales aptos para aprobación (*sign-off*). El protocolo gira
en torno a una única superficie CLI (`verum audit ...`) con un conjunto reducido de
compuertas que se componen en un **agregador de paquete** (*bundle aggregator*) de nivel superior.

Esta página documenta:

1. El catálogo de compuertas de auditoría y qué verifica cada una.
2. El agregador de paquete y el alcance de su evidencia.
3. Cómo leer las salidas JSON, archivarlas e integrarlas
   en CI.
4. La superficie de veredicto dual (resumen orientado al desarrollador + detalle
   orientado al auditor).

## 0. Terminación mediante `Purpose` declarado {#purpose-termination}

Una auditoría ingenua no tiene criterio de terminación incorporado: cada
inspección podría revelar un refinamiento, y el protocolo deriva hacia un
pulido infinito. Según
[CVE — terminación de auditoría mediante Purpose declarado](./cve/overview.md#purpose-disclosure),
la auditoría cierra en relación con el **propósito declarado** de cada
artefacto: el rol para el cual se construye, con umbrales explícitos
en los ejes K/V/E.

El campo `Shape.declarations.purpose: Maybe<Purpose>` del lado de Verum porta
esta declaración:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

La auditoría está **completa** cuando la configuración de cada artefacto cumple
sus umbrales declarados. La invocación en modo estricto contra un Shape
sin `Purpose` declarado es la colisión de registro canónica
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037): la auditoría carece de criterio de terminación y
degenera en crítica perenne.

**Cuatro funciones de cada ronda de auditoría** (según
[CVE — terminación de auditoría mediante Purpose declarado](./cve/overview.md#purpose-disclosure)):

1. **Diferenciadora** — determina en qué eje está cerrado el
   artefacto y en cuál no.
2. **Orientada a objetivos** — compara la configuración observada frente a
   los umbrales declarados.
3. **Traductora** — convierte los defectos observados en una de las
   tres acciones: reponer (Acción A), degradar (Acción B),
   eliminar (Acción C).
4. **Terminadora** — emite el veredicto «auditoría completa» o «se necesita
   otra ronda».

La cuarta función es lo que distingue la auditoría de la crítica
perenne. Sin una función terminadora explícita, las tres primeras
giran en vacío.

## 1. El catálogo de compuertas de auditoría — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` expone cada compuerta como una bandera. Las banderas de compuerta
se despachan a través de una cadena `if / else if` mutuamente excluyente (una
compuerta por invocación; solo las banderas modificadoras como `--format`,
`--backend`, `--strict`, `--docker`, `--no-coord`, `--details` y
`--direct-only` se combinan con una compuerta). El catálogo organiza sus
compuertas en ocho bandas:

### 1.1 Banda de solidez del núcleo {#1-1-kernel-soundness-band}

| Bandera | Verifica | Salida |
|---------|----------|--------|
| `--kernel-rules` | La lista de reglas de inferencia de la base confiable (una fila por regla con cita) | stdout (`--format plain\|json`) |
| `--kernel-recheck` | Vuelve a comprobar cada teorema del proyecto contra la base confiable | stdout (`--format plain\|json`) |
| `--kernel-soundness` | Inventario abstracto de reglas, cobertura por backend y archivos de esquema Lean / Coq | `kernel-soundness/` (multiarchivo) |
| `--trust-extension-report` | Instantánea por regla que clasifica cada regla del núcleo por estado de descarga / cita | `trust-extension/report.json` |
| `--external-prover-replay` | Ejecuta el catálogo de esquemas de solidez del núcleo a través de Lake (Lean 4), `coqc` (Coq/Rocq) e Isabelle; admite `--backend` y `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | Concordancia certificado por certificado entre Rust ↔ Lean `ReferenceChecker` sobre la batería canónica | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | El manifiesto autohospedado en Verum `kernel_v0` frente al sistema de archivos | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | Registro de intrínsecos del núcleo — cada entrada de despacho `kernel_*` | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | Inventario de evidencia de intrínsecos; estado estructural y cero descargas de prueba | `kernel-discharged-axioms.json` |
| `--differential-kernel` | Concordancia de núcleo de tres ranuras (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | Fuzzer de propiedades por mutación sobre el registro del núcleo | `differential-kernel-fuzz.json` |
| `--reflection-tower` | Huellas declaradas y diagnósticos finitos de reflexión, sin reproducción de teoremas | `reflection-tower.json` |
| `--codegen-attestation` | Estado de descarga en el núcleo por pasada de generación de código (6 pasadas de codegen) | `codegen-attestation.json` |

### 1.2 Banda ATS-V (tipos arquitectónicos) {#1-2-ats-v-architectural-types-band}

| Bandera | Verifica | Salida |
|---------|----------|--------|
| `--arch-discharges` | El catálogo de 46 antipatrones y 20 intrínsecos de núcleo ATS-V | `arch-discharges.json` |
| `--arch-coverage` | Densidad de anotaciones + informe de Shapes faltantes | `arch-coverage.json` |
| `--arch-corpus` | Inventario por Lifecycle de los cogs anotados | `arch-corpus.json` |
| `--counterfactual` | Batería de escenarios no destructivos sobre Shapes | `counterfactual.json` |
| `--adjunctions` | Detección de adjunciones arquitectónicas (4 pares canónicos) | `adjunctions.json` |
| `--yoneda` | Comprobador de equivalencia de Yoneda según la especificación §20.7 | `yoneda.json` |

### 1.3 Banda de axiomas de marco + citas {#1-3-framework-axiom-citation-band}

| Bandera | Verifica | Salida |
|---------|----------|--------|
| `--framework-axioms` | Registro de citas — cada marcador `@framework(name, "...")` | stdout (`--format plain\|json`) |
| `--framework-conflicts` | Detecta pares de citas cuyas pruebas son mutuamente inconsistentes | stdout (`--format plain\|json`) |
| `--framework-soundness` | Clasificador de metadatos de citas del lado del corpus; las referencias no certifican pruebas | stdout (`--format plain\|json`) |
| `--foundation-profiles` | Inventario de Foundation por cog (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | Enumeración de marcadores Diakrisis Axi-4 `@accessibility(λ)` | stdout (`--format plain\|json`) |
| `--soundness-iou` | Reglas sin resolver por categoría, con recuentos separados para admisiones, referencias no verificadas, operaciones no soportadas y juicios de modelo faltantes | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | Recorredor del grafo de aplicación para impacto en teoremas aguas abajo | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | Resolución de dependencias, con obligaciones de teoremas no verificadas informadas por separado | `apply-graph.json` |
| `--bridge-discharge` | Reproducción de puntos de llamada `apply kernel_*_strict(...)` en cuerpos de prueba a través de `verum_kernel::dispatch_intrinsic` | `bridge-discharge.json` |
| `--bridge-admits` | Admisiones de marcadores puente + sus IOUs de cita | stdout (`--format plain\|json`) |

### 1.4 Banda de higiene + coherencia {#1-4-hygiene-coherence-band}

| Bandera | Verifica | Salida |
|---------|----------|--------|
| `--hygiene` | Comprobación de higiene de articulación: cada self-X se factoriza como `(Φ, κ, t)` | stdout (`--format plain\|json`) |
| `--hygiene-strict` | Recorre las funciones libres de nivel superior y rechaza las ocurrencias de `self` sin factorizar (`E_HYGIENE_UNFACTORED_SELF`) | stdout (`--format plain\|json`) |
| `--coord` | Enumeración de coordenadas MSFS por cog (Foundation × Stratum) | stdout (`--format plain\|json`) |
| `--coord-consistency` | Consistencia de coordenadas MSFS entre cogs (compuerta de supremo de coordenadas citadas) | stdout (`--format plain\|json`) |
| `--no-coord` | Modificador sobre `verum audit` sin banderas que omite la auditoría predeterminada de coordenadas por teorema | modificador para `verum audit` sin banderas |
| `--coherent` | Coherencia operacional: veredictos de certificados bidireccionales α/ε | stdout (`--format plain\|json`) |
| `--epsilon` | Auditoría de ejecución del lado ε (dualidad Diakrisis 108.T) | stdout (`--format plain\|json`) |
| `--proof-honesty` | Clasificación sintáctica de cuerpos de prueba en 9 categorías (sin reproducción de pruebas); se empareja con `verum_verification::contract_honesty` (`ARH-001..004`) | stdout (`--format plain\|json`) |

### 1.5 Banda de exportación + formatos cruzados {#1-5-cross-format-export-band}

| Bandera | Verifica | Salida |
|---------|----------|--------|
| `--round-trip` | Clasificación del estado de ida y vuelta de dualidad 108.T AC/OC (`Decidable` / `SemiDecidable` / `Undecidable`) | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | Emisión de Coq (`.v`) y Lean 4 (`.lean`) por teorema comprobada por `coqc` / `lean` (admite `--docker`) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | Compuerta estricta de CI entre formatos a través de los backends externos requeridos (`Coq`, `Lean4`, `Dedukti`) | stdout (`--format plain\|json`) |
| `--owl2-classify` | Grafo de clasificación ontológica OWL 2 FS para el corpus | stdout (`--format plain\|json`) |

### 1.6 Banda de mecanización y cobertura {#16-roadmap-coverage-band}

| Bandera | Verifica | Salida |
|---------|----------|--------|
| `--htt-roadmap` | Cobertura de mecanización de la teoría de topos superiores (HTT) de Lurie (`verum_kernel::mechanisation_roadmap`) | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Cobertura de mecanización de categorías localmente presentables y accesibles de Adámek–Rosický (1994) | stdout (`--format plain\|json`) |
| `--manifest-coverage` | Estado de conexión de campos del manifiesto `Verum.toml` (`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`) | `manifest-coverage.json` |
| `--mls-coverage` | Topología de clasificación Multi-Level Security (MLS) (funciones/parámetros clasificados, fronteras `@declassify`, contextos sumidero) | `mls-coverage.json` |
| `--verify-ladder` | Enumeración de la escalera de estrategias de verificación por cog | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | Comprobación de monotonicidad ν-ordinal en la escalera de verificación | stdout (`--format plain\|json`) |

### 1.7 Banda del lado de herramientas {#1-7-tooling-side-band}

| Bandera | Verifica | Salida |
|---------|----------|--------|
| `--proof-term-library` | Inventario de ejemplos canónicos de términos de prueba | `proof-term-library.json` |
| `--signatures` | Auditoría de firmas de procedencia de ida y vuelta entre formatos | `signatures.json` |
| `--attribute-registry` | Exportación del registro de atributos del compilador (`name`, `category`, `doc`) | `attribute-registry.json` (con `--format json`) |
| `--stdlib-layers` | Clasificación de capas de la stdlib incrustada (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | Auditoría de integridad y recibos de teoremas del archivo de pruebas VBC incrustado | `proof-archive.{md,json}` |
| `--docker` | Modificador de backend de contenedor para `--cross-format-roundtrip` (ejecuta `coqc` / `lean` en imágenes canónicas) | modificador para `--cross-format-roundtrip` |

### 1.8 Agregador {#1-8-aggregator}

| Bandera | Verifica | Salida |
|---------|----------|--------|
| `--bundle` | Diagnósticos actuales de ejecución de compuertas con identidad de ejecución y de ejecutable; sin afirmación agregada de prueba | `bundle.json` |

Los recibos vinculados a la ejecución tienen identidades de invocación distintas incluso cuando las entradas no
han cambiado. Los resultados semánticos deterministas no hacen que dos ejecuciones sean la misma ejecución.

## 2. El agregador de paquete {#2-the-bundle-aggregator}

`verum audit --bundle` orquesta las compuertas de auditoría configuradas y registra sus
resultados de ejecución bajo un ID de ejecución nuevo y un hash de ejecutable. No importa
archivos de informes heredados, cuyas entradas e invocación no están vinculadas. `checks_passed`
informa la ejecución de compuertas configuradas; `l4_load_bearing` es falso. El paquete no es
evidencia de prueba ni una reproducción implícita de cada teorema de un repositorio. Véase
[reproducción nativa](../tooling/native-proof-replay.md) para recibos de prueba de ejecución exacta.

El significado de éxito es específico de cada compuerta. La resolución de dependencias, la
consistencia de metadatos, las muestras diagnósticas finitas y la reproducción de certificados
responden preguntas distintas. Un resultado positivo en una no descarga una
unverified obligation in another. `verum_kernel::verdict::VerificationVerdict::StructuralOnly`
mantiene esa distinción durante la agregación de veredictos.

Para un flujo de trabajo de admisión de pruebas, archive el enunciado fuente exacto, sus
supuestos explícitos, el recibo de elaboración y el resultado del certificado
nativo. Una auditoría arquitectónica en verde o una compilación externa exitosa de
un andamiaje generado no pueden sustituir esos artefactos.

## 3. Semántica compuerta por compuerta {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — la compuerta del catálogo {#3-1-arch-discharges-the-catalog-gate}

Despacha los 20 intrínsecos de descarga del núcleo ATS-V (8 base, 4
de superficie, 4 del motor operacional y 4 de cierre adversarial)
y enumera las 46 entradas del
[catálogo de 46 patrones](./anti-patterns/overview.md)
(`AP-001`..`AP-046`) con códigos RFC estables y URL de documentación,
escribiendo `target/audit-reports/arch-discharges.json`. La compuerta termina
con código distinto de cero si algún intrínseco listado falla al despacharse.

La comprobación de antipatrones por cog se ejecuta en `phase_ats_v` durante la compilación
y en todo el corpus bajo `--arch-corpus`. ATS-V **no** tiene
atributo de supresión ni sobrescritura global de supresión:
los cruces intencionales se declaran mediante puentes tipados o testigos (véase
[Puentes y testigos explícitos](./anti-patterns/overview.md#6-suppressions-and-exceptions)).

### 3.2 `--counterfactual` — batería de escenarios no destructivos {#3-2-counterfactual-non-destructive-scenario-battery}

La compuerta contrafactual ejecuta una batería sintética que cubre cada
producto cartesiano canónico de
[`ArchProposition`](./mtac.md)
con el [conjunto base de 11 métricas `ArchMetric`](./counterfactual.md).
Cada entrada de la batería pregunta:

> *Dado este Shape, si cambiamos una primitiva, ¿el
> invariante se sigue cumpliendo?*

La compuerta de CLI ejecuta una batería fija de anclajes de 5 entradas que
prueba intencionalmente los cuatro resultados de `InvariantStatus` (`HoldsBoth`
en la entrada 1, `HoldsNeither` en las entradas 2 y 3, `HoldsAltOnly` en la
entrada 4 y `HoldsBaseOnly` en la entrada 5), aprobando (`load_bearing: true`)
si y solo si cada entrada coincide con su `expected_status` (`pin_ok: true`).

El JSON de salida porta el `InvariantStatus` observado y el esperado de cada
entrada de la batería (cuatro ramas: `HoldsBoth` / `HoldsBaseOnly` /
`HoldsAltOnly` / `HoldsNeither`) para que los auditores puedan confirmar que
las cuatro ramas permanecen activas sin volver a ejecutar la compuerta.

### 3.3 `--differential-kernel` — concordancia de núcleo de tres ranuras {#3-3-differential-kernel-two-kernel-agreement}

Ejecuta la batería canónica de certificados a través del registro de **3 ranuras**
`verum_kernel::kernel_registry::KernelRegistry::default()`:

1. **`proof_checker`** (Algoritmo A) — comprobación de tipos bidireccional
   con sustitución explícita + WHNF (`verum_proof::proof_checker`,
   reexportado en `verum_kernel::proof_checker`), la base confiable
   de estilo LCF.
2. **`proof_checker_nbe`** (Algoritmo B) — implementación independiente de
   normalización por evaluación con clausuras + cita indexada por niveles
   (`verum_proof::proof_checker_nbe`, reexportado en
   `verum_kernel::proof_checker_nbe`).
3. **`kernel_v0`** (Ranura C) — envoltorio de consistencia de metadatos de
   arranque en torno al Algoritmo A (`verum_kernel::kernel_registry::KernelV0Kernel`),
   que comprueba la aceptación del certificado además de la limpieza del manifiesto,
   una huella fundacional acotada y el despacho estricto de intrínsecos (no es una
   implementación independiente de comprobación de términos).

Por certificado, la compuerta emite `verum_kernel::kernel_registry::AgreementVerdict`:

- `Unanimous` (etiqueta JSON `"unanimous_accept"`) — todos los núcleos
  registrados aceptan el certificado.
- `UnanimousReject` (etiqueta JSON `"unanimous_reject"`) — todos los núcleos
  registrados rechazan (control negativo intencional).
- `Disagreement` (etiqueta JSON `"disagreement"`) — los núcleos discrepan,
  listando los nombres de los núcleos `accepting` y `rejecting` (hace fallar la compuerta;
  indica un error de divergencia entre comprobadores).
- `Incomplete` (etiqueta JSON `"incomplete"`) — un comprobador no completó
  operacionalmente o se ejecutaron menos de dos núcleos distintos.

La concordancia concierne a los certificados suministrados. No significa que cada
teorema fuente haya sido elaborado y comprobado, y no constituye una prueba
de la propia solidez de los comprobadores. Una discrepancia hace fallar la auditoría.

### 3.4 `--differential-kernel-fuzz` — fuzzing de propiedades por mutación {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

Construido sobre `--differential-kernel`. Toma el registro de certificados
canónicos, aplica una gramática de mutación de 11 variantes
(elevaciones de universo, intercambios de subtérminos, reescrituras de ligadores, inyecciones
de aplicación, ...) y ejecuta cada mutante a través de cada núcleo.
El invariante de propiedad: cada mutante produce concordancia unánime
entre núcleos. Cualquier discrepancia es un error del núcleo.

La campaña está acotada (por defecto 500 iteraciones, semilla determinista
xorshift64*) para que las discrepancias sean reproducibles entre ejecuciones.

### 3.5 `--reflection-tower` — diagnósticos estructurales {#3-5-reflection-tower-structural-diagnostics}

Inspecciona las cuatro etapas nombradas del modelo: `Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible` y
`AbsoluteBoundaryEmpty`. Sus datos consisten en huellas de reglas declaradas,
muestras finitas de testigos y citas.

El informe lleva `proof_status: "structural_only"` y
`load_bearing: false`. Los recuentos positivos de etapas y muestras siguen disponibles como
diagnósticos; ambos recuentos de descarga de prueba son cero. El comando devuelve
un código distinto de cero porque no se reprodujo ninguna prueba de las obligaciones matemáticas nombradas.

Comparar índices cardinales declarados no establece una cota de consistencia.
Comprobar un número finito de índices de universo no establece una estabilización
universal. Véase [Torre de reflexión](../verification/reflection-tower.md)
para el contrato completo de campos.

### 3.6 `--codegen-attestation` — estado de descarga por pasada {#3-6-codegen-attestation-per-pass-discharge-status}

La tubería de generación de código de Verum es una cadena de pasadas (descenso a VBC,
construcción de SSA, asignación de registros, asignación de registros por barrido lineal,
emisión de LLVM, emisión de código máquina). Cada pasada tiene un invariante
de solidez publicado (p. ej., «la asignación de registros preserva la
semántica del programa»). La compuerta de atestación de codegen informa por
pasada:

- `Discharged` — el invariante tiene una prueba publicada interna a
  Verum.
- `DischargedByFramework` — el invariante se resuelve mediante una prueba
  previa citada en un marco registrado `(lemma_path, framework,
  citation)`.
- `AdmittedWithIou` — el invariante se admite con un IOU nombrado pero sin
  resolver que cita bibliografía externa publicada (CompCert, Vellvm,
  CompCertELF, ...) y una declaración coincidente en
  `core/verify/codegen_soundness/<tag>.vr`.
- `NotYetAttested` — el invariante es de confianza únicamente por revisión
  de código, sin ninguna atestación registrada.

Las seis pasadas de `verum_kernel::codegen_attestation::manifest()` llevan
`AdmittedWithIou` con citas bibliográficas y declaraciones `.vr`
coincidentes; cada entrada avanza a `DischargedByFramework` o `Discharged` a
medida que se mecanizan sus pruebas de simulación.

### 3.7 `--framework-axioms` — registro de citas {#3-7-framework-axioms-citation-roster}

Recorre cada marcador `@framework(name, "citation")` en axiomas,
teoremas y lemas; agrupa por marco; emite el inventario
estructurado. Este *es* el límite de confianza externo del proyecto.

Los auditores que lean el inventario deberían poder enumerar, por
cita, exactamente de qué corpus externos depende la solidez de las
pruebas del proyecto. Los desajustes entre fundamento y cita son detectados
por [`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)
(el fundamento declarado contradice el corpus `@framework` citado) y
[`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)
(el cuerpo de código utiliza construcciones de un fundamento ajeno sin un
puente), mientras que `--coord-consistency` señala los teoremas verificados que
carecen de citas `@framework(...)`.

### 3.8 `--kernel-soundness` — modelos de reglas externos {#3-8-kernel-soundness-external-rule-models}

Emite archivos de modelos de reglas bajo `target/audit-reports/kernel-soundness/`.
Estos modelos y sus supuestos deben revisarse por separado. Que un asistente
externo acepte una definición o axiomatización generada no demuestra
que represente fielmente la implementación de Verum ni un teorema fuente.
Esta auditoría es distinta del comando público `verum export`, que rechaza
exportaciones de teoremas extranjeros no soportadas. Véase
[Exportación de pruebas](../verification/proof-export.md).

## 4. Esquema JSON {#4-json-schema}

Las versiones de esquema pertenecen a los tipos de informe individuales. Los consumidores deben despachar
según el tipo de informe y su versión soportada, no asumir que todos los comandos de
auditoría comparten un único esquema.

| Informe | Versión | Campos de autoridad de prueba |
|---|---|---|
| `--proof-honesty` | `3` | Clasificación sintáctica en nueve categorías de cuerpos de prueba (`crates/verum_cli/src/commands/audit/proof_honesty.rs`); sin resultado de reproducción de pruebas. La honestidad de especificación (`ARH-001` proposición `true` vacía o por defecto, `ARH-002` poscondición vacua/tautología, `ARH-003` eco de supuestos `ensures ⊆ requires`, `ARH-004` precondición contradictoria) se aplica por separado en `crates/verum_verification/src/contract_honesty.rs` con recorrido acotado en profundidad (`MAX_ANALYSIS_DEPTH = 256`). |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models` cuenta derivaciones de esquemas de tipado abstractos. `external_replay` es `not_run`. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies` e `implementation_correspondence`. |
| `--trust-extension-report` | `2` | Clasificaciones de reglas, citas sin resolver y motivos. |
| `--soundness-iou` | `3` | Totales y filas separados para cada clase de regla sin resolver. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, recuentos diagnósticos positivos y recuentos de descarga separados en cero. |

El informe del grafo de aplicación expone `dependencies_resolved` para cada teorema
por separado de `proof_status` y del total `unverified_theorems`. Los esquemas
desconocidos requieren un adaptador explícito; no interprete silenciosamente la ausencia de
estado de prueba como una certificación exitosa.

Para los informes de intrínsecos, `computed`, `cited` y `needs_structural_args`
describen el origen de la evidencia. Para los informes de reflexión, `diagnostic_holds`
describe una observación y `discharges: false` indica su límite de prueba.
Conserve estas distinciones en paneles y archivos.

## 5. Integración con CI {#5-ci-integration}

Una tubería de CI típica ejecuta `verum audit --bundle` en cada PR
y en la punta de la rama principal:

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Instalar la CLI de Verum (crate verum_cli del espacio de trabajo)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

Dos patrones que conviene establecer:

1. **Archivar cada bundle.json en main.** Los archivos `bundle.json`
   forman la *crónica de auditoría* del proyecto: un
   registro ordenado cronológicamente del veredicto de cada revisión.
   Los auditores revisan la crónica, no solo la última instantánea.
2. **Comparar veredictos por compuerta entre PRs.** Una PR que cambia
   `arch-discharges` de `ok` a `violations` es más
   informativa que el recuento absoluto de violaciones. La CI
   debe mostrar las diferencias (*deltas*).

## 6. La superficie de veredicto dual {#6-the-dual-verdict-surface}

La salida en texto plano ofrece un resumen conciso para el desarrollador; JSON conserva las
observaciones detalladas para revisión y archivo. Ambas deben preservar el alcance del
resultado. Una interfaz de usuario no debe convertir `structural_only` en una insignia de
verificado simplemente porque todas las banderas diagnósticas sean positivas.

## 7. Qué significa «portante» (*load-bearing*) {#7-what-load-bearing-means}

Interprete `load_bearing` bajo el contrato del informe que lo produjo.
Una comprobación de consistencia arquitectónica no es una prueba de cada teorema del
proyecto. Una reproducción nativa exitosa establece un juicio formal concreto
bajo sus supuestos declarados; la correspondencia con el código fuente es una parte separada de
la certificación a nivel fuente.

Las auditorías de intrínsecos, de reflexión y del grafo de aplicación no portan los términos de
prueba necesarios para sus obligaciones matemáticas nombradas. Sus observaciones
estructurales siguen siendo útiles, pero no pueden adquirir autoridad de prueba mediante un
resumen de paquete, una cita o una comprobación exitosa de un enunciado diferente.

## 8. Anclajes de vivacidad — la auditoría de la auditoría {#8-liveness-pins-the-audit-s-audit}

Una pregunta natural: *«¿cómo sé que las compuertas de auditoría no están
aprobando silenciosamente?»* La respuesta de Verum son los **anclajes de vivacidad** (*liveness pins*): entradas
sintéticas diseñadas para *hacer fallar* la compuerta. Cada compuerta incluye al
menos un anclaje de vivacidad:

- El conjunto de pruebas unitarias de `verum_kernel` (`crates/verum_kernel/src/kernel_registry.rs`)
  ancla un `AlwaysAcceptKernel` sintético junto a los núcleos reales de modo
  que cualquier regresión de aceptación silenciosa en `KernelRegistry::verify_all`
  haga fallar la CI (mientras que la compuerta de CLI `--differential-kernel`
  ejecuta `KernelRegistry::default()` con las tres ranuras reales:
  `proof_checker`, `proof_checker_nbe` y `kernel_v0`).

Estos controles negativos detectan la aceptación silenciosa y los diagnósticos rotos en
los casos ejercitados. Refuerzan la evidencia de pruebas, pero no constituyen
una prueba de solidez del comprobador ni certifican declaraciones del corpus no probadas.

## 9. Intrínsecos diagnósticos adversariales {#9-adversarial-diagnostic-intrinsics}

El registro de intrínsecos incluye comprobaciones que abordan patrones de ataque sobre la
superficie declarativa de ATS-V. Sus resultados son diagnósticos estructurales, no
pruebas de las declaraciones de axiomas anotadas. Véase
[modelado de amenazas adversariales](./red-team.md) para el catálogo de ataques:

| Intrínseco | Patrón | Propósito diagnóstico |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | Cada `Capability.CustomCapability(tag)` debe tener su `tag` registrado antes de pasar la fase ATS-V. Bloquea la inyección de capacidades falsas de alto privilegio. |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)` requiere cierre CVE completo independientemente de la bandera `strict`: el estado Theorem implica semánticamente CVE+. |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | Un veredicto de equivalencia de Yoneda solo es vinculante cuando la lista `agreements` abarca todo el registro canónico de 5 elementos. Bloquea la fabricación con un único observador. |
| `kernel_arch_consumes_format_check`                | AT-5   | Las entradas del campo `consumes` deben coincidir con `<resource>/<positive_int> <unit>`. Las violaciones de formato aparecen como AP-025 DeclarationDrift. |

AT-4 (recorrido de rutas de composición en la resolución de `composes_with`)
se delega al cargador de módulos; se documenta por completitud en
[modelado de amenazas adversariales](./red-team.md).

## 10. La capa transitiva de resolución de pares {#10-the-transitive-peer-resolution-layer}

La mayoría de las comprobaciones ATS-V son *locales*: inspeccionan el shape declarado
de un único cog frente a su propio cuerpo. Dos comprobaciones operan a nivel
*entre cogs*: AP-019 `FoundationDowngrade` y AP-024
`TransitiveLifecycleRegression`. Ambas recorren el grafo
`composes_with`, pero los recorridos se comportan de manera diferente a
las comprobaciones locales en dos aspectos:

1. **El grafo se construye de forma incremental.** El `@arch_module(...)`
   shape analizado de cada cog se registra a medida que se compila,
   construyendo un registro de pares con ámbito de sesión. Un par no
   registrado cuando se ejecuta el resolvedor se omite silenciosamente (sin
   falsos positivos). Se preserva la arquitectura de una sola pasada.
2. **El recorrido tiene en cuenta la profundidad.** La deriva directa de un salto
   ya la detecta la comprobación estándar de resolución de pares. La
   capa transitiva recorre *más profundo* —únicamente profundidad `≥ 2`— de modo que
   produce una clase diagnóstica estrictamente diferente.

### 10.1 El recorredor transitivo {#10-1-the-transitive-walker}

Un recorredor en profundidad itera el grafo de pares desde un cog
inicial, visitando cada cog alcanzable con prevención de ciclos y un
fusible de profundidad de **32** saltos (suficiente para todo grafo
observado en el mundo real). Cada visita porta el `path` recorrido,
el `shape` del cog visitado y la `depth` actual; los llamadores
filtran por `depth ≥ 2` para aislar la clase transitiva.

Dos adaptadores de política utilizan el recorredor:

- `resolve_transitive_lifecycle_regressions` — informa cualquier
  par alcanzable cuyo `Lifecycle.rank()` sea estrictamente **menor que** el
  del cog inicial (`Theorem(6) > ... > Retracted(0)`), devolviendo la
  tupla `(intermediate, terminal, regressed_lifecycle)`.
- `resolve_transitive_foundation_downgrades` — informa cualquier
  par alcanzable cuya `foundation` sea distinta y mutuamente no
  subsumida respecto a la `foundation` del cog inicial, devolviendo la
  tupla `(peer, peer_foundation, self_foundation)`.

Ambos adaptadores son *funciones puras* sobre la instantánea del registro
de pares: reejecutables, deterministas e idempotentes.

### 10.2 Integración en la tubería de auditoría {#10-2-wiring-into-the-audit-pipeline}

La fase ATS-V de cada cog invoca ambos adaptadores contra el
registro de pares de la sesión, poblando dos nuevos campos del contexto
diagnóstico. Los emisores habituales de AP-019 y AP-024 consumen luego
estos campos junto con los hallazgos de arista directa, de modo que el informe de
auditoría de un único cog contiene tanto las violaciones inmediatas como las transitivas.

La ruta rápida por atributo (usada cuando no hay registro de pares
disponible) deja estos campos vacíos: las afirmaciones entre cogs solo se
soportan en el punto de entrada consciente del registro que toma una instantánea del
grafo de pares antes de resolver.

### 10.3 Verificación de la capa {#10-3-verifying-the-layer}

El conjunto de pruebas de anclaje cruzado incluye cuatro anclajes dedicados a esta
capa; véase
[Pruebas de anclaje cruzado §7](./cross-side-pin#7-transitive-peer-walker-pins)
para el contrato completo.

Tenga en cuenta que `verum audit --arch-discharges` despacha los 20
`arch_intrinsics` estáticos y enumera `AntiPatternCode::full_list()` sin
recorrer grafos por cog; la resolución transitiva de ciclo de vida y de
fundamentación se ejecuta mediante `verum_kernel::arch_transitive` durante las
pasadas de compilación conscientes de la sesión (`phase_ats_v`), mientras que
`verum audit --arch-corpus` informa resúmenes de violaciones por cog
(`{"code", "name", "summary"}`) sobre el corpus analizado.

### 10.4 Reutilización del recorredor {#10-4-reusing-the-walker}

Los antipatrones entre cogs que requieren recorrido consciente de la
profundidad pueden compartir este recorredor de modo que la prevención de
ciclos y el límite de profundidad de 32 saltos se mantengan uniformes en
todo el catálogo de auditoría:

- AP-018 `MissingHandoff` — inspecciona aristas directas en busca de
  capacidades de pares requeridas que falten en `exposes`; los
  traspasos transitivos de capacidades a través de cogs intermedios quedan
  fuera de su comprobación de arista directa.
- AP-022 `CapabilityLaundering` — realiza su propio recorrido multisalto
  sobre la cadena de privilegios en lugar de compartir el recorredor
  transitivo de pares.

Los adaptadores que solo necesitan la *primera* violación pueden cortocircuitar
el recorrido: una optimización útil para grafos de pares con alto grado de
ramificación.

## 11. Referencias cruzadas {#11-cross-references}

- [Descripción general de antipatrones](./anti-patterns/overview.md) —
  el catálogo de 46 patrones que consume la compuerta `--arch-discharges`.
- [Modelado de amenazas adversariales](./red-team.md) — exposición detallada
  de los vectores de ataque AT-1..AT-10 y sus cierres.
- [Pruebas de anclaje cruzado](./cross-side-pin.md) — disciplina de
  alineación núcleo ↔ Verum que evita derivas en el catálogo de
  descargas.
- [Superficie de operacionalización](./operationalisation.md) — los
  auxiliares de datos puros que citan los informes de auditoría.
- [Razonamiento contrafactual](./counterfactual.md) — el
  motor subyacente para la compuerta `--counterfactual`.
- [Adjunciones](./adjunctions.md) — el reconocedor para la
  compuerta `--adjunctions`.
- [Verificación → compuertas de solidez](../verification/soundness-gates.md)
  — la formalización a nivel de predicados de cada compuerta.
- [Verificación → núcleo confiable](../verification/trusted-kernel.md)
  — la base confiable contra la que verifican las compuertas kernel-recheck
  y differential-kernel.
- [Herramientas → CLI](../tooling/cli.md) — la superficie completa de CLI
  de `verum audit`.
