---
sidebar_position: 14
title: "Superficie para doble audiencia"
description: "Cada artefacto de ATS-V se renderiza simultáneamente para dos audiencias: ergonomía concisa para desarrolladores + superficie exhaustiva legible por máquina para auditores."
slug: "/es/docs/architecture-types/dual-audience"
locale: "es"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Superficie para doble audiencia {#dual-audience-surface}

ATS-V atiende a dos audiencias con necesidades materialmente distintas:

- **Desarrolladores** — buscan sintaxis concisa y ergonómica,
  retroalimentación en una sola línea e iteración rápida. Leen y
  escriben código cientos de veces al día.
- **Auditores** — buscan JSON exhaustivo legible por máquina,
  afirmaciones enumerables con identificadores estables e informes de
  calidad archivística. Revisan el mismo código en hitos de aprobación
  separados por semanas o meses.

Una única superficie de anotación que satisficiera ambas necesidades
sería demasiado verbosa para el uso diario o demasiado escueta para la
aprobación formal. ATS-V resuelve la asimetría renderizando *cada
artefacto para ambas audiencias a partir de la misma fuente*. Esta
página documenta la disciplina.

## 1. Dos vistas del mismo Shape {#1-two-views-of-the-same-shape}

Un cog declara su `Shape` una sola vez. La cadena de herramientas
renderiza el `Shape` y su superficie de capacidades inferida en dos
vistas:

### 1.1 Vista del desarrollador — el código fuente {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

La anotación es lo que lee el desarrollador mientras edita. Cada campo
lleva nombre, los valores predeterminados son implícitos para los campos
opcionales omitidos y el modo estricto comprueba que estén presentes el
cierre CVE y las declaraciones CVE-AH.

### 1.2 Vista del auditor — el JSON {#1-2-auditor-view-the-json}

Una proyección JSON normalizada ilustrativa del mismo `Shape` compilado
(el contrato JSON activo de consulta de capacidades de archivo único se
emite mediante `verum arch query --at FILE --json` y está documentado en
el [contrato de consulta ATS-V-2](./ats-v2-direction.md#what-ships-today)):

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

El JSON es lo que consume el auditor. Cada campo es explícito, cada
valor predeterminado se materializa y cada variante lleva sus metadatos
asociados (rango, glifo, etiqueta estable).

## 2. Dos vistas del mismo diagnóstico {#2-two-views-of-the-same-diagnostic}

Las siguientes representaciones ilustrativas muestran la información
que un diagnóstico de capacidades debe preservar. La consulta actual de
capacidades legible por máquina está documentada en
[el contrato de consulta](./ats-v2-direction.md#what-ships-today).

### 2.1 Vista del desarrollador — el mensaje {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

Compacto, señalado por rango de texto, con guía de remediación y un
enlace de documentación estable. El desarrollador lo corrige en
segundos.

### 2.2 Vista del auditor — el JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Cada campo es enumerable. Los auditores pueden filtrar por código, por
cog o por fase, calcular deltas entre revisiones y archivar el JSON
como registro permanente.

## 3. Dos vistas de la misma puerta de auditoría {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` produce ambas vistas simultáneamente (use
`--format json` para imprimir la carga útil del paquete JSON
directamente por salida estándar).

### 3.1 Vista del desarrollador — el resumen {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Una sola línea de resumen junto con las filas de aprobación/fallo por
puerta para la descripción del PR.

### 3.2 Vista del auditor — el paquete {#3-2-auditor-view-the-bundle}

`verum audit --bundle` escribe `bundle.json` e invoca los ejecutores de
puertas subyacentes bajo `target/audit-reports/`:

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # recibo de ejecución agregado
```

Los indicadores independientes de auditoría (como `--arch-coverage`,
`--framework-axioms`, `--kernel-rules`, `--kernel-recheck` y
`--kernel-soundness`, que emite archivos de esquema de Coq y Lean bajo
`kernel-soundness/`) escriben informes adicionales en el mismo
directorio cuando se invocan directamente.

El paquete transporta recibos de ejecución actuales, identificados por
ejecución y puerta. Los archivos por puerta son diagnósticos separados;
el paquete no los lee como evidencia de prueba porque carecen de
vinculación exacta entre entrada y ejecución. Su campo
`l4_load_bearing` es `false`. Véase el
[protocolo de auditoría](./audit-protocol.md) para la frontera de
confianza.

## 4. La disciplina — una fuente, dos renderizados {#4-the-discipline-one-source-two-renderings}

Tres principios hacen que funcione la superficie para doble audiencia:

1. **Una única fuente de verdad.** Ambas vistas se calculan a partir
   del *mismo* `Shape` compilado y los resúmenes de inferencia
   resueltos por filas. No existe un «formato de desarrollador» y un
   «formato de auditor» paralelos con posibilidad de divergencia.
2. **Códigos estables.** Cada diagnóstico, cada `Lifecycle`, cada
   capacidad y cada antipatrón lleva un código RFC estable o una
   etiqueta de variante (`ATS-V-AP-001` .. `ATS-V-AP-046`). Los códigos
   sobreviven a reescrituras en prosa; las herramientas dependen de
   ellos como identificadores permanentes.
3. **JSON con versión de esquema.** Todo informe legible por máquina
   porta un campo `schema_version` (o un contrato únicamente aditivo
   como en `verum arch query --at <FILE> --json`). Los cambios de esquema se
   versionan explícitamente en lugar de romper silenciosamente a los
   consumidores descendentes.

El resultado: los desarrolladores leen texto conciso, los auditores
leen JSON estructurado y ambas vistas describen el *mismo* artefacto
subyacente.

## 5. Los renderizadores {#5-the-renderers}

El compilador y la CLI exponen ambas superficies de audiencia sobre los
mismos tipos del núcleo (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation` y
`verum_compiler::arch_query::ArchQueryReport`):

- **Superficie de texto plano / desarrollador** — diagnósticos del
  compilador emitidos por `phase_ats_v`, grafías `Display` canónicas
  para capacidades (que hacen viaje de ida y vuelta directamente hacia
  `@arch_module(...)`) y la salida `--format plain` de
  `verum arch check` / `catalog` / `explain` y `verum audit`
  (`verum arch query --at FILE` imprime texto plano por defecto y usa
  `--json`, no `--format`, para la salida JSON).
- **Superficie JSON / auditor** — `--format json` en `verum audit` y en
  `verum arch check` / `catalog` / `explain`, además de
  `verum arch query --at FILE --json`.

Ambas son proyecciones puras sobre el `Shape` compilado, las filas
inferidas y las estructuras de violación. No existe estado mutable de
renderizado compartido: un ajuste de formato en la salida de texto
plano no puede alterar el esquema JSON, y viceversa.

## 6. Patrones de integración en CI {#6-ci-integration-patterns}

Dos patrones de CI recomendados que aprovechan la doble superficie:

### 6.1 La descripción del PR recibe la vista del desarrollador {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

La descripción del PR recibe la línea de resumen más los veredictos por
puerta. Los revisores ven el veredicto de un vistazo.

### 6.2 La crónica de auditoría recibe la vista del auditor {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

El JSON estructurado se archiva por cada commit. La crónica de
auditoría forma un registro cronológico de los veredictos del proyecto;
los auditores comparan revisiones para ver cómo evolucionaron las
afirmaciones del proyecto.

## 7. ¿Por qué no un único formato? {#7-why-not-a-single-format}

Un instinto de diseño natural: *«¿por qué no un único formato con
indicadores opcionales de verbosidad?»* Dos razones:

- **Consumidores diferentes.** Un indicador `--verbose` en la salida
  para desarrolladores seguiría produciendo texto; los auditores
  quieren JSON. Un indicador `--format json` en la salida JSON no
  satisfaría a los desarrolladores; el JSON es demasiado verboso para
  diagnósticos en línea.
- **Garantías de estabilidad diferentes.** El formato de texto está
  optimizado para la legibilidad humana y puede reformatearse entre
  versiones (tipografía, colores, estilo de punteros de rango). El
  formato JSON está *bloqueado por esquema*: los campos son versionados
  o únicamente aditivos y no pueden eliminarse ni renombrarse sin
  incrementar la versión del esquema.

Los dos formatos son intencionadamente distintos *en sus garantías de
estabilidad*. La vista del desarrollador evoluciona libremente; la
vista del auditor evoluciona únicamente con versionado explícito de
esquema.

## 7.5. La frontera de la zona CVE {#7-5-the-cve-zone-boundary}

La superficie para doble audiencia mecaniza el **contorno articulable
transmisible** de cada artefacto. Todo artefacto de conocimiento tiene
una parte que sobrevive a la transferencia entre ejecutores sin pérdida
de identidad (la **zona CVE**) y una parte que surge únicamente en el
trabajo de un maestro individual y no es transmisible por instrucción
(**fuera de la zona CVE**); véase
[CVE — zona CVE frente a fuera de la zona CVE](./cve/overview.md#cve-zone)
para la distinción canónica.

| | Zona CVE | Fuera de la zona CVE |
|---|----------|----------------------|
| **Sustrato** | `AnalyticDecompositional` (predeterminado); más el contorno articulable de `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | La superficie no articulable de esos sustratos: gusto estético, estilo idiosincrásico, decisiones únicas en situaciones sin precedentes |
| **Qué audita ATS-V** | Disciplina de capacidades, ciclo de vida, cierre CVE, propósito declarado, sustrato declarado, anclaje declarado | Nada — estos aspectos son legítimos, pero quedan fuera de la auditoría de ATS-V por construcción |
| **Transmisibilidad** | Un segundo ejecutor puede reproducir el artefacto a partir del `Shape` declarado y del procedimiento documentado | La reproducción requiere trabajo de maestría individual; no es derivable únicamente del artefacto |
| **Postura de la práctica madura** | Sabe qué es transmisible (zona CVE) y qué está ligado a la maestría (fuera de la zona CVE) y no confunde los registros | — |

Un cog artesanal cuyo ciclo de vida declarado sea `[T]` Teorema debe
tener su zona CVE completamente cerrada (el protocolo, los marcadores
medibles, la superficie de certificación). Los aspectos situados fuera
de la zona CVE (la cadencia idiosincrásica del maestro, la calibración
estética única) son **legítimos**, pero no están sujetos a la auditoría
de ATS-V. La superficie para doble audiencia renderiza únicamente la
zona CVE: la vista del auditor no es deficiente cuando omite la maestría
no articulable; está correctamente acotada.

Confundir ambos registros —afirmar `[T]` mientras la identidad del
artefacto reside en realidad fuera de la zona CVE— dispara
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(si se omite el sustrato) o
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(si el artefacto es silenciosamente `[I]` pese a la afirmación `[T]`).

## 8. Referencias cruzadas {#8-cross-references}

- [Protocolo de auditoría](./audit-protocol.md) — el ejecutor de
  puertas que produce ambas vistas.
- [Contrato de consulta ATS-V-2](./ats-v2-direction.md#what-ships-today) —
  el contrato legible por máquina de `verum arch query --at <FILE> --json`.
- [Descripción general de antipatrones](./anti-patterns/overview.md) —
  el catálogo de 46 patrones cuyos diagnósticos se renderizan de forma
  dual.
- [Autoaplicación](./self-application.md) — la autocertificación de
  ATS-V, también renderizada de forma dual.
- [Descripción general de CVE — divulgación del sustrato cognitivo](./cve/overview.md#substrate-disclosure)
  — la primitiva de especificación que acota la zona CVE.
