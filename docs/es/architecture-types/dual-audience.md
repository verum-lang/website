---
sidebar_position: 14
title: "Superficie para doble audiencia"
description: "Cada artefacto de ATS-V se renderiza simultáneamente para dos audiencias: ergonomía concisa para desarrolladores + superficie exhaustiva legible por máquina para auditores."
slug: "/es/docs/architecture-types/dual-audience"
locale: "es"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "cdd20fbe82b83d4d"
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

Un cog declara su `Shape` una sola vez. El compilador renderiza el
Shape en dos vistas:

### 1.1 Vista del desarrollador: el código fuente {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    exposes:       [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with: ["payment.fraud", "payment.audit"],
    strict:        true,
)
module payment.settlement;
```

La anotación es lo que lee el desarrollador mientras edita. Tiene ≤ 10
líneas, cada campo lleva nombre y los valores predeterminados son
implícitos. El LSP muestra un resumen de una línea al pasar el cursor.

### 1.2 Vista del auditor: el JSON {#1-2-auditor-view-the-json}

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
    "at_tier":        "Aot",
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
      "constructive":        null,
      "verifiable_strategy": null,
      "executable":          null
    },
    "strict":         true
  }
}
```

El JSON es lo que consume el auditor. Es verboso, cada campo es
explícito, cada valor predeterminado se materializa y cada valor lleva
sus metadatos asociados (rango, glifo, etiqueta).

## 2. Dos vistas del mismo diagnóstico {#2-two-views-of-the-same-diagnostic}

Las siguientes representaciones ilustrativas muestran la información
que un diagnóstico de capacidades debe preservar. La consulta actual de
capacidades legible por máquina está documentada en
[el contrato de consulta](./ats-v2-direction.md#what-ships-today).

### 2.1 Vista del desarrollador: el mensaje {#2-1-developer-view-the-message}

```text
error[ATS-V-AP-001]: capability escalation
  --> src/payment.vr:42:5
   |
42 |     net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                     does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(Database("ledger"))])
help: add `Capability.Network(Tcp, Outbound)` to `requires`,
      or move the network call into a child cog whose Shape
      encapsulates the capability.
```

Compacto, señalado por rango de texto, con texto de ayuda. El
desarrollador lo corrige en segundos.

### 2.2 Vista del auditor: el JSON {#2-2-auditor-view-the-json}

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
      "span_length":  19
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Network(Tcp, Outbound)",
      "required":  ["Read(Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(Tcp, Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Cada campo es enumerable. Los auditores pueden filtrar por código, por
cog o por fase. Pueden calcular deltas entre revisiones. Pueden
archivar el JSON como registro permanente.

## 3. Dos vistas de la misma puerta de auditoría {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` produce ambas vistas simultáneamente.

### 3.1 Vista del desarrollador: el resumen {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Una sola línea para la descripción del PR.

### 3.2 Vista del auditor: el paquete {#3-2-auditor-view-the-bundle}

```text
target/audit-reports/
├── arch-discharges.json
├── arch-coverage.json
├── arch-corpus.json
├── counterfactual.json
├── adjunctions.json
├── framework-axioms.json
├── kernel-rules.json
├── kernel-recheck.json
├── kernel-soundness/
│   ├── kernel.thy        # Exportación a Isabelle
│   ├── kernel.lean       # Exportación a Lean
│   └── kernel.v          # Exportación a Coq
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── codegen-attestation.json
└── bundle.json           # el agregado
```

El paquete transporta recibos de ejecución actuales, identificados por
ejecución y puerta. Los archivos por puerta son diagnósticos separados;
el paquete no los lee como evidencia de prueba porque carecen de
vinculación exacta entre entrada y ejecución. Su campo
`l4_load_bearing` es falso. Véase el
[protocolo de auditoría](./audit-protocol.md) para la frontera de
confianza.

## 4. La disciplina: una fuente, dos renderizados {#4-the-discipline-one-source-two-renderings}

Tres principios hacen que funcione la superficie para doble audiencia:

1. **Una única fuente de verdad.** Ambas vistas se calculan a partir
   del *mismo* Shape compilado. No existe un «formato de desarrollador»
   y un «formato de auditor» paralelos con posibilidad de divergencia.
2. **Códigos estables.** Cada diagnóstico, cada Lifecycle, cada
   capacidad y cada antipatrón lleva un código RFC estable o una
   etiqueta de variante. Los códigos sobreviven a reescrituras en prosa;
   las herramientas dependen de ellos como identificadores permanentes.
3. **JSON con versión de esquema.** Toda salida legible por máquina
   porta un campo `schema_version`. Los cambios de esquema están
   versionados; los esquemas anteriores cuentan con adaptadores
   publicados.

El resultado: los desarrolladores leen texto conciso, los auditores leen
JSON estructurado y ambas vistas describen el *mismo* artefacto
subyacente.

## 5. Los renderizadores {#5-the-renderers}

El compilador incluye dos familias de renderizadores:

- **Renderizador de texto** — produce salida para desarrolladores con
  color ANSI, texto emergente para LSP y diagnósticos en terminal.
- **Renderizador JSON** — produce JSON para auditores con el esquema
  completo.

Ambos son funciones puras sobre el Shape compilado y el contexto de
diagnóstico. No existe estado mutable compartido. Un error en el
renderizador de texto no puede corromper el JSON; un error en el
renderizador JSON no puede corromper el texto.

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

La descripción del PR recibe el resumen de una línea más los veredictos
por puerta. Los revisores ven el veredicto de un vistazo.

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
  para desarrolladores seguiría produciendo texto; los auditores quieren
  JSON. Un indicador `--format=json` en la salida JSON no satisfaría a
  los desarrolladores; el JSON es demasiado verboso para diagnósticos en
  línea.
- **Garantías de estabilidad diferentes.** El formato de texto está
  optimizado para la legibilidad humana y puede reformatearse entre
  versiones (tipografía, colores, estilo de punteros de rango). El
  formato JSON está *bloqueado por esquema*: no se pueden eliminar ni
  renombrar campos sin incrementar la versión del esquema.

Los dos formatos son intencionadamente distintos *en sus garantías de
estabilidad*. La vista del desarrollador evoluciona libremente; la vista
del auditor evoluciona únicamente con versionado explícito de esquema.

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
- [Descripción general de antipatrones](./anti-patterns/overview.md) —
  el catálogo cuyos diagnósticos se renderizan de forma dual.
- [Autoaplicación](./self-application.md) — la autocertificación de
  ATS-V, también renderizada de forma dual.
- [Descripción general de CVE — divulgación del sustrato cognitivo](./cve/overview.md#substrate-disclosure)
  — la primitiva de especificación que acota la zona CVE.
