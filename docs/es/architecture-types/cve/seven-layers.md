---
sidebar_position: 5
title: "CVE — siete capas (L0 .. L6)"
description: "Las mismas tres preguntas CVE arrojan respuestas distintas en las capas de objeto, prueba, método, fundamento, forma, comunicación y marco. La estratificación en siete capas organiza las compuertas de auditoría de Verum."
slug: "/es/docs/architecture-types/cve/seven-layers"
locale: "es"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — siete capas (L0 .. L6) {#cve-seven-layers-l0-l6}

## Autoaplicación CVE del documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definición de la estratificación en siete capas
(las capas se definen aquí; la revisión pasa por la
[crónica de revisiones arquitectónicas](./architectural-revisions.md)).

El marco CVE formula tres preguntas: *¿constructivo? ¿verificable?
¿ejecutable?* Formular estas preguntas sobre *el mismo artefacto* en
distintas capas de abstracción arroja respuestas distintas, y las
capas deben mantenerse diferenciadas para evitar errores de categoría.

La estratificación tiene significado operacional: una comprobación de
cierre CVE en una capa utiliza un conjunto de herramientas y en otra
capa un conjunto distinto. **Mezclar capas** es una fuente típica de
defectos elusivos que se ocultan en la falta de claridad sobre *en qué
nivel* habita una afirmación. El conjunto de siete capas es un
**conjunto de trabajo** que proporciona una separación limpia entre los
tipos de artefacto que aborda cada herramienta operacional;
estratificaciones más gruesas mezclan clases de herramientas dentro de
una misma capa y estratificaciones más finas generan duplicados entre
capas. La elección es operacional, no dogmática; una revisión del
número de capas se registra a través de la
[crónica de revisiones arquitectónicas](./architectural-revisions.md)
cuando observaciones sistemáticas muestran que la estratificación
actual genera fugas entre capas o duplicación de herramientas.

Verum estratifica la aplicación de CVE en **siete capas**, desde L0
hasta L6. Cada compuerta de auditoría apunta a una capa específica;
`verum audit --bundle` orquesta las compuertas configuradas y registra
diagnósticos de ejecución por compuerta sin confundir obligaciones
específicas de capa (véase la §9 más abajo).

Esta página expone las siete capas, qué pregunta cada capa y qué
compuerta de auditoría opera en cada una.

## 1. Las siete capas de un vistazo {#1-the-seven-layers-at-a-glance}

| Capa | Sujeto de la pregunta CVE | Ejemplo de pregunta |
|---|---|---|
| **L0** | El objeto en sí — código, valor, enunciado de teorema | «¿Es `add(2, 3) = 5` C-V-E?» |
| **L1** | La prueba — el término de prueba o certificado | «¿Es la *prueba* de `add(2, 3) = 5` C-V-E?» |
| **L2** | El método de prueba — la táctica / estrategia de verificación | «¿Es la *táctica* empleada C-V-E?» |
| **L3** | El fundamento del método de prueba — la metateoría | «¿Es ZFC + 2-inacc C-V-E?» |
| **L4** | La forma arquitectónica que porta la prueba | «¿Es la `Shape` del cog C-V-E?» |
| **L5** | La comunicación de la prueba a un lector | «¿Es el informe de auditoría C-V-E?» |
| **L6** | El marco en sí — CVE aplicado a CVE | «¿Es CVE C-V-E?» |

Cada compuerta de auditoría tiene una capa. Combinar el veredicto de una
compuerta con el de compuertas en capas distintas sin normalizar es un
error de categoría.

## 2. L0 — el objeto {#2-l0-the-object}

**Sujeto:** el artefacto cuya corrección está en juego: un cuerpo de
función, un valor, un enunciado de teorema, una constante de
configuración.

**Pregunta C:** ¿tiene constructor el artefacto? ¿Existe un
procedimiento que lo produzca?

**Pregunta V:** ¿tiene comprobación el artefacto? ¿Existe un
procedimiento que lo verifique?

**Pregunta E:** ¿se reduce el artefacto a código ejecutable?

**Compuerta de auditoría en esta capa:** `verum check` y `verum verify`
operan sobre L0. El verificador de tipos confirma C; el motor de
verificación formal comprueba V; el compilador AOT confirma E.

**Ejemplo:** una función `@verify(formal)` en un cog de procesamiento
de pagos. L0 pregunta: *¿está esta función definida constructivamente,
es comprobable formalmente y compilable mediante AOT?* El compilador
responde a las tres.

## 3. L1 — la prueba {#3-l1-the-proof}

**Sujeto:** no el artefacto, sino su prueba: el término de prueba, el
certificado de prueba, el testigo de descarga del núcleo.

**Pregunta C:** ¿tiene la prueba un término de prueba constructivo?

**Pregunta V:** ¿es recomprobable el término de prueba?

**Pregunta E:** ¿se reduce el término de prueba a un artefacto
computacional (típicamente una no-operación)?

**Compuerta de auditoría en esta capa:** `verum audit --kernel-recheck`
recorre cada elemento recomprobable por el núcleo en el conjunto de
módulos del proyecto y vuelve a comprobar su término de prueba frente a
la base confiable.

**Por qué esta capa es distinta de L0:** una función puede ser correcta
(L0) sin que se entregue una prueba explícita (L1). Una función puede
tener una prueba (L1 C-positivo) que el núcleo no vuelva a comprobar
(L1 V-ausente).

## 4. L2 — el método de prueba {#4-l2-the-proof-method}

**Sujeto:** *cómo* se produjo la prueba: la táctica, el backend de
verificación o la búsqueda de síntesis.

**Pregunta C:** ¿es constructiva la táctica?

**Pregunta V:** ¿es recomprobable la salida de la táctica con
independencia del motor de búsqueda específico?

**Pregunta E:** ¿se ejecuta la táctica?

**Compuerta de auditoría en esta capa:** `verum audit --kernel-soundness`
comprueba la deriva de la lista de reglas y emite archivos de modelo
abstracto de reglas para **Coq** (`kernel_soundness.v`) y **Lean 4**
(`KernelSoundness.lean`) bajo `target/audit-reports/kernel-soundness/`
(la bandera independiente `--external-prover-replay` acciona probadores
externos); `verum smt-stats` lee la telemetría de enrutamiento de
sesión (`smt-stats.json`) persistida por `verum build` (los subcomandos `check`
y `verify` no invocan actualmente `smt_stats::persist_stats`) e informa
conteos de objetivos, resultados, despacho anonimizado de estrategias
(`Single-engine routing`, `Parallel (thorough)`, `Cross-validated`) y
desgloses por teoría.

**Por qué esta capa es distinta de L1:** un certificado de prueba (L1)
puede ser recomprobable (L1 V-positivo) con independencia de si el
backend de verificación de origen (L2 E-positivo) sigue estando
disponible. Si cambia el backend de búsqueda, el veredicto L1 no se ve
afectado mientras el veredicto L2 cambia.

## 5. L3 — la metateoría {#5-l3-the-meta-theory}

**Sujeto:** la base metateórica bajo la cual el método de prueba es
sólido: ZFC, ZFC + N inaccesibles, HoTT, etc.

**Pregunta C:** ¿es constructiva la metateoría en sí (por ejemplo, CIC)
o clásica (por ejemplo, ZFC + LEM)?

**Pregunta V:** ¿es demostrable la consistencia de la metateoría desde
un sistema más fuerte?

**Pregunta E:** ¿admite la metateoría extracción de programas?

**Compuerta de auditoría en esta capa:** `verum audit --reflection-tower`
inspecciona las cuatro etapas nombradas de reflexión (`Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible`,
`AbsoluteBoundaryEmpty`) y emite diagnósticos estructurales
(`proof_status: "structural_only"`, `load_bearing: false`, cero
descargas de prueba — las pruebas de teoremas requieren reproducción
vinculada al enunciado). `verum audit --framework-axioms` enumera cada
cita `@framework(...)` hacia corpus externos.

**Por qué esta capa es distinta de L2:** una táctica (L2) puede usar
LEM internamente; la solidez de LEM es una cuestión L3 (¿lo admite la
metateoría?), no una cuestión L2 (¿se ejecuta la táctica?).

## 6. L4 — la forma arquitectónica {#6-l4-the-architectural-shape}

**Sujeto:** la `Shape` `@arch_module(...)` del cog: sus capacidades,
ciclo de vida, fundamento, nivel, estrato y declaraciones CVE.

**Pregunta C:** ¿está la `Shape` realizada constructivamente?

**Pregunta V:** ¿admite el verificador de tipos arquitectónico la
`Shape` frente al cuerpo?

**Pregunta E:** ¿se borra limpiamente la `Shape` en tiempo de
compilación sin artefactos en tiempo de ejecución?

**Compuertas de auditoría en esta capa:**

- `verum audit --arch-discharges` despacha los 20 intrínsecos del
  núcleo ATS-V en `audit.rs` (correspondientes a la nómina
  `ARCH_CLAIMS` de 28 entradas y al catálogo de 46 patrones
  `AP-001`..`AP-046`).
- `verum audit --arch-corpus` y la fase `phase_ats_v` del compilador
  comprueban los cogs anotados en todo el proyecto frente al subconjunto
  conectado del catálogo de 46 patrones (declaraciones por cog,
  capacidades inferidas, ciclos en aristas de montaje, comprobaciones de
  fundamento/ciclo de vida entre pares y reglas de honestidad de prueba;
  los predicados del núcleo no conectados siguen ejercitándose mediante
  `arch_probe` y las pruebas del núcleo).
- `verum audit --counterfactual` ejecuta la batería contrafactual de
  solidez de cinco entradas sobre la línea base de 11 métricas.
- `verum audit --adjunctions` verifica los cuatro reconocedores de
  adjunciones canónicas de refactorización.

**Por qué L4 es distinta:** L4 es donde los compromisos arquitectónicos
se encuentran con el cuerpo del cog. Superar las comprobaciones
estructurales de L4 confirma que las formas declaradas y los predicados
de antipatrones se alinean — no descarga obligaciones de prueba de
teoremas L0/L1, y `verum audit --bundle` establece explícitamente
`l4_load_bearing: false` (véase la §9 más abajo).

## 7. L5 — la comunicación {#7-l5-the-communication}

**Sujeto:** cómo se comunica el veredicto a un lector: la salida JSON de
auditoría, el texto emergente del LSP, el mensaje de diagnóstico.

**Pregunta C:** ¿es el informe producible de forma constructiva?

**Pregunta V:** ¿es el informe autoconsistente (válido según esquema,
campos referenciados de forma cruzada)?

**Pregunta E:** ¿se ejecuta el informe, en el sentido de ser analizable
por herramientas descendentes?

**Compuerta de auditoría en esta capa:** cada subcomando de auditoría
emite un informe JSON versionado bajo `target/audit-reports/`; los
consumidores descendentes despachan según el campo explícito
`schema_version` y los campos de autoridad de prueba de cada informe.

**Por qué importa esta capa:** un proyecto puede superar sus
comprobaciones L4 y aun así producir JSON de auditoría inconsistente
(campos faltantes, calificadores de alcance omitidos). L5 detecta
errores de informe y de esquema más que errores a nivel de objeto.

## 8. L6 — el marco en sí {#9-l6--the-frame-itself}

**Sujeto:** CVE aplicado a CVE. *¿Es el marco CVE C-V-E?*

**Pregunta C:** ¿puede realizarse el marco en código? (Sí — la
enumeración `Lifecycle` de Verum, el despachador de auditoría, el
ejecutor de compuertas.)

**Pregunta V:** ¿admite el marco recomprobación? (Sí — las pruebas de
anclaje entre lados comprueban la alineación de variantes, glifos y
auxiliares entre `core/architecture/*.vr` y
`crates/verum_kernel/src/arch*.rs`.)

**Pregunta E:** ¿se ejecuta el marco? (Sí — cada compuerta de auditoría
es un subcomando ejecutable.)

**Gobernanza en esta capa:** las prohibiciones de registro L6 sirven
como criterios de revisión de articulación sobre afirmaciones y
crónicas de auditoría, complementadas a nivel del sistema de tipos por
la banda CVE de higiene de articulación (`AP-033`..`AP-040`).
`verum audit --bundle` ejecuta diagnósticos de ejecución configurados
(`l4_load_bearing: false`) y no implementa una prueba automatizada
universal de autoaplicación L6 (véase
[Higiene de articulación §3](./articulation-hygiene.md#3-the-l6-audit-gate)).

## 9. La afirmación portante en L4 {#9-the-l4-load-bearing-claim}

Las siete capas describen obligaciones distintas; una salida exitosa del
proceso no las descarga. `verum audit --bundle` emite diagnósticos de
ejecución ligados a la ejecución y establece `l4_load_bearing` en falso.
Ni importa artefactos heredados como evidencia actual ni demuestra una
afirmación universal sobre todas las capas del corpus. La admisión de
pruebas exige el enunciado exacto, los supuestos y el testigo
comprobado para cada obligación. Véase
[reproducción nativa](../../tooling/native-proof-replay.md).

## 10. ¿Por qué estratificar en absoluto? {#10-why-a-stratification-at-all}

Una objeción natural: *«si cada capa formula las mismas tres preguntas,
¿por qué no aplanar?»* Las razones:

1. **Veredictos distintos en capas distintas.** Una función puede ser
   sólida en L0 (el cuerpo es correcto) mientras carece de un
   certificado de prueba recomprobado en L1. Aplanar perdería la
   distinción.
2. **Compuertas distintas en capas distintas.** La entrada y salida de
   cada compuerta son específicas de la capa. Un marco aplanado no
   sabría cómo combinar `--kernel-recheck` (L1) con `--arch-discharges`
   (L4).
3. **Responsabilidades distintas en capas distintas.** L0 es
   responsabilidad del desarrollador; L1 es del verificador; L3 es de la
   metateoría; L6 es del diseñador del marco. Aplanar confundiría las
   responsabilidades.

Como se señala en la introducción y se registra en el
[Defecto 6 de la crónica de revisiones arquitectónicas](./architectural-revisions.md#first-entry),
la estratificación en siete capas es un **conjunto de trabajo**
operacional más que un dogma: mantiene limpiamente separadas estas
clases de herramientas y responsabilidades, y el número de capas
permanece revisable a través de la crónica si se observan fugas
sistemáticas entre capas o duplicaciones de herramientas.

## 11. Mapeo a la estratificación universal de la arquitectura CVE {#11-mapping-to-the-universal-cve-architecture-stratification}

> **Declaraciones de sección.** `FormalAnchoring`:
> `CurryHowardLawvere` — la estratificación universal se enmarca en
> términos categóricos CHL. `Substrate`: `AnalyticDecompositional`.
> `Lifecycle`: `[D]` Definición (define el mapeo; no es un teorema).

Las siete capas de Verum anteriores son un **refinamiento operacional**
de la estratificación universal en siete capas de la arquitectura CVE.
La estratificación universal, aplicable a todo sistema de conocimiento
(teorías matemáticas, corpus científicos, sistemas jurídicos,
arquitecturas neuronales), distingue siete clases de objetos por nivel
de abstracción:

| Capa CVE universal | Clase de objeto | Qué habita aquí |
|---|---|---|
| **CVE-L0 — Objeto** | afirmaciones concretas con contenido temático | teoremas, definiciones, programas ejecutables con especificaciones comprobadas, modelos físicos con predicciones enunciadas, leyes vigentes, modelos entrenados con pesos fijos |
| **CVE-L1 — Metalenguaje** | afirmaciones SOBRE objetos L0 | metateoremas (Gödel, Tarski, Lawvere), clasificaciones de sistemas formales, teoremas de imposibilidad, teoremas sobre los límites del aprendizaje algorítmico |
| **CVE-L2 — Metodológica** | protocolos para producir L0/L1 | la [taxonomía de estado de siete símbolos](./seven-symbols.md), higiene de articulación, disciplina de propósito declarado, protocolos de revisión de código, estándares de revisión por pares |
| **CVE-L3 — Metametodológica** | disciplina para construir L2 | procedimiento de revisión arquitectónica, la crónica de revisiones, especificaciones anticipatorias para disciplinas aún no existentes |
| **CVE-L4 — Arquitectónica** | el anclaje formal de CVE en sí | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure), invariancia de Yoneda, anclajes paralelos por dominio (teoría de autómatas, teoría de control, protocolos distribuidos, sistemas funcionales, diseño institucional) |
| **CVE-L5 — Estructural** | invariantes a nivel de corpus | regenerabilidad, antifragilidad, minimalidad, acceso estratificado, la crónica de auditoría como propiedad del corpus |
| **CVE-L6 — Antifilosófica** | prohibiciones estructurales de registro | ontodeclaraciones, apelaciones tradicionales como justificaciones, apelaciones fenomenológicas, apelaciones de autoridad, gestos interpretativos (véase [higiene de articulación](./articulation-hygiene.md)) |

Las dos estratificaciones son **refinamientos compatibles** de la misma
ley arquitectónica:

| Capa de Verum | Capa CVE universal dentro de la que opera | Relación |
|---|---|---|
| Verum L0 (el objeto — código, valor, enunciado de teorema) | CVE-L0 | refinamiento de afirmación concreta |
| Verum L1 (el término de prueba / certificado) | CVE-L0 | refinamiento de afirmación concreta (la prueba también es un objeto) |
| Verum L2 (el método de prueba — táctica / estrategia de verificación) | CVE-L2 (metodológica) | la táctica de Verum ES un protocolo metodológico |
| Verum L3 (la metateoría) | CVE-L4 (arquitectónica) | la metateoría forma parte del anclaje formal |
| Verum L4 (la forma arquitectónica) | CVE-L4 (arquitectónica) | coincidencia de nombre: la forma de Verum es la ley arquitectónica operacionalizada |
| Verum L5 (el informe de auditoría) | CVE-L5 (estructural) | el informe ES un artefacto estructural a nivel de corpus |
| Verum L6 (el marco en sí) | CVE-L6 (antifilosófica) | coincidencia de nombre: autoaplicación de CVE a sí mismo |

Ambas estratificaciones se alinean en L4 como la capa de *forma
arquitectónica*; los diagnósticos arquitectónicos por compuerta
informan las comprobaciones de forma L4 por separado de la reproducción
de pruebas L0/L1, y `verum audit --bundle` conserva
`l4_load_bearing: false` para que los resúmenes de diagnóstico nunca se
confundan con pruebas formales. Las discrepancias en otros puntos son
convenciones de presentación, no desacuerdos arquitectónicos.

Para la mayor parte del trabajo de ingeniería en Verum, la
estratificación local es el vocabulario operacional; para el trabajo de
arquitectura CVE entre dominios (por ejemplo, aplicar CVE a un sistema
de conocimiento ajeno a Verum), el mapeo universal es canónico.

## 12. Subcapas propias L0..L7 de ATS-V — aclaración {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V utiliza *subcapas internas* L0..L7 (por ejemplo, L0 primitivas
arquitectónicas, L1 anotaciones a nivel de cog, L2 comprobaciones entre
cogs, L3 patrones de catálogo, ...) para organizar su propia
implementación. Estas subcapas habitan *íntegramente dentro de* CVE-L4:
son granularidad a nivel de implementación para la capa de forma
arquitectónica.

La colisión de nombres se desambigua mediante prefijo:

- Al hablar del marco CVE universal, anteponer `CVE-Ln`: CVE-L0,
  CVE-L4, CVE-L6.
- Al hablar de la pila de verificación de Verum (la estratificación
  principal de esta página), anteponer `Verum-Ln`: Verum-L0, Verum-L4
  (coincide con CVE-L4 por nombre).
- Al hablar de la organización interna de ATS-V (subcapas dentro de
  Verum-L4 = CVE-L4), anteponer `ATS-V-Ln`: ATS-V-L0, ATS-V-L4.

La documentación que mezcla las convenciones sin prefijo es candidata
para la comprobación de higiene de articulación L6:
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
en la banda CVE de higiene de articulación (`CveAh`).

## 13. Referencias cruzadas {#13-cross-references}

Marcadores de relación según la convención introducida en
[tres ejes §5](./three-axes.md#5-cross-references):

- *marco:* [Resumen CVE](./overview.md) — ley arquitectónica universal
  CVE.
- *marco:* [Tres ejes](./three-axes.md) — ejes C/V/E que organiza esta
  estratificación.
- *refinamiento:* [Siete configuraciones](./seven-configurations.md) —
  tabla de verdad que especializa los mismos ejes.
- *refinamiento:* [Siete símbolos canónicos](./seven-symbols.md) —
  taxonomía de glifos que especializa los mismos ejes.
- *especialización:* [Higiene de articulación](./articulation-hygiene.md)
  — disciplina de prohibiciones de registro CVE-L6 en la capa superior.
- *operacionalización:* [Protocolo de auditoría](../audit-protocol.md) —
  ejecutor de compuertas que combina diagnósticos entre capas.
