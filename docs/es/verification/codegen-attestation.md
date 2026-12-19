---
sidebar_position: 11
title: "Atestación de generación de código — compilación verificada al estilo CompCert"
description: "Atestación por pasada con descarga en el núcleo para las 6 pasadas de generación de código. Hoja de ruta de paridad con CompCert con estado explícito Discharged / AdmittedWithIou / NotYetAttested."
slug: "/es/docs/verification/codegen-attestation"
locale: "es"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "1535ea9687f9b639"
---

# Atestación de generación de código — compilación verificada al estilo CompCert {#codegen-attestation-compcert-style-verified-compilation}

Una demostración de `theorem T` solo es sólida en la medida en que el
*compilador* que produjo el binario en ejecución sea sólido. La
canalización de verificación de Verum lleva las demostraciones a través
de `verum_kernel`; la canalización de generación de código (VBC → LLVM →
código máquina) las lleva a través de seis pasadas canónicas. La
**atestación de generación de código** es la superficie de auditoría que
registra, *por pasada*, si el invariante de preservación semántica de la
pasada está descargado en el núcleo, admitido con un IOU publicado o aún
no atestado.

La disciplina refleja a **CompCert** (Leroy 2009) — el esfuerzo seminal
de compilación verificada que proporciona *teoremas de simulación* por
pasada que demuestran que cada fase del compilador preserva el
comportamiento observable. La línea base V0 de Verum es «confiado solo
mediante revisión de código»; el trabajo de descarga abarca varios años,
con entradas que cambian de estado individualmente a medida que aterrizan
las demostraciones en el lado del núcleo.

Esta página documenta los seis identificadores de pasada, los cuatro
estados de atestación, el formato de manifiesto y la puerta de auditoría.

## 1. Las seis pasadas canónicas de generación de código {#1-the-six-canonical-codegen-passes}

La canalización de generación de código AOT de Verum se ejecuta en este orden:

```text
   bytecode VBC
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  VBC IR → LLVM IR
   └─[2]──────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  RegisterAllocation      │  invariante genérico de regalloc
   └─[5]──────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  LinearScanRegalloc      │  el asignador predeterminado
   └──────────────────────────┘
        ↓
   ┌─[7]──────────────────────┐
   │  LlvmEmission            │  forma final de LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[8]──────────────────────┐
   │  MachineCodeEmission     │  frontera de caja negra de LLVM
   └──────────────────────────┘
        ↓
   binario nativo
```

Seis entradas en `CodegenPassId` (las etiquetas séptima y octava
anteriores son artefactos de listado duplicado — la nómina canónica es
de seis). El *invariante de simulación* de cada pasada es «esta pasada
preserva el comportamiento observable»; cada invariante tiene un
intrínseco de descarga en el núcleo denominado
`kernel_<pass_tag>_preserves_semantics`.

| Pasada | Etiqueta | Implementación | Intrínseco del núcleo |
|---|---|---|---|
| VBC Lowering | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA Construction | `ssa_construction` | LLVM `mem2reg` (delegado) | `kernel_ssa_construction_preserves_semantics` |
| Register Allocation | `register_allocation` | invariante genérico | `kernel_register_allocation_preserves_semantics` |
| Linear-Scan Regalloc | `linear_scan_regalloc` | el asignador predeterminado | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR Emission | `llvm_emission` | cola de la canalización AOT | `kernel_llvm_emission_preserves_semantics` |
| Machine-Code Emission | `machine_code_emission` | backend LLVM (caja negra) | `kernel_machine_code_emission_preserves_semantics` |

La frontera `MachineCodeEmission` es la *transición de confianza* —
a partir de este punto el trabajo ocurre dentro de LLVM, que queda fuera
de la TCB de Verum. Por lo tanto, la atestación en esta pasada es un
*marcador de frontera* (cuya carga dice «confiamos en LLVM en este punto»)
más que una demostración de descarga interna.

## 2. Los cuatro estados de atestación {#2-the-four-attestation-statuses}

`AttestationStatus` es un alias de tipo del enumerado canónico
[`DischargeStatus`](./trusted-kernel.md) compartido con el manifiesto
`kernel_v0`. Única fuente de verdad en todo manifiesto de Verum que
rastree la descarga de solidez.

`DischargeStatus` tiene cuatro constructores:

| Estado                  | Carga útil | Significado |
|-------------------------|------------|-------------|
| `Discharged`            | —          | Demostrado internamente por el núcleo. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — p. ej. `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Resuelto por un marco previo registrado. |
| `AdmittedWithIou`       | `{ iou }` — el identificador de la obligación nombrada pero no resuelta. | Brecha admitida honestamente; aún no apta para auditoría limpia. |
| `NotYetAttested`        | —          | Ninguna atestación registrada; confiado solo mediante revisión de código. |

| Estado | Auditoría limpia | Significado |
|--------|:----------------:|-------------|
| `Discharged` | ✓ | La pasada porta una demostración de simulación *descargada en el núcleo*. La obligación de prueba asociada ha sido mecanizada y reverificada a través de la base confiable. |
| `DischargedByFramework` | ✓ | El IOU de la pasada está **resuelto** mediante una demostración previa verificada en un marco registrado (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). La terna de cita `(lemma_path, framework, citation)` fija un artefacto previo específico que un revisor puede verificar de forma independiente. **Aceptable en L4.** |
| `AdmittedWithIou { iou }` | ✗ | La pasada se admite con un IOU de propiedad estructural *nombrado pero no resuelto*. La carga `iou` nombra el lema faltante — honesto respecto a la brecha, pero *todavía no* aceptable en L4 porque no se ha fijado ninguna cita previa. |
| `NotYetAttested` | ✗ | La pasada *no* tiene atestación — confiada solo mediante revisión de código. Línea base previa a la atestación. |

### 2.1 El ciclo de vida de la descarga {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (sin prueba)       (IOU nombrado       (resuelto por prueba      (demostrado,
                       sin resolver)       previa citada)            comprobado por núcleo)
   confiado por       brecha honesta con  delegación de confianza   paridad CompCert
   revisión código    lema faltante       aceptable en L4           estructural
```

Cada transición reduce en un nivel la superficie de extensión de
confianza. El predicado `is_audit_clean()` devuelve `true` para los dos
estados más a la derecha; ambos son aceptables en L4 para el veredicto
*limpio* de la puerta de auditoría.

Superficie actual de pasadas de generación de código: cada pasada en
`AdmittedWithIou` con IOUs concretos (CompCert §5.2 / Beringer-Stark 2002
§3 / George-Appel 1996 §6 / Poletto-Sarkar 1999 §3 / Mössenböck-Pfeiffer
2002 §4 / Vellvm POPL 2012 §5 / Wang-Wilke-Leroy POPL 2020 §6). La
promoción a `DischargedByFramework` exige fijar cada cita previa como
una terna estructurada — esta es la siguiente fase del trabajo de
paridad con CompCert.

(Para un ejemplo práctico de la promoción: el manifiesto `kernel_v0` ya
ha promovido las 6 reglas `AdmittedWithIou` — K-Pi-Form, K-Lam-Intro,
K-App-Elim, K-Beta, K-Eta, K-Sub — a `DischargedByFramework` con citas
de `mathlib4` / `lean4_stdlib`. Véase [kernel_v0](./kernel-v0.md) §7.)

## 3. El registro `PassAttestation` {#3-the-passattestation-record}

El registro completo por pasada:

Un `PassAttestation` contiene cuatro campos:

| Campo               | Rol |
|---------------------|-----|
| `pass_id`           | Identificador de la pasada de generación de código atestada. |
| `status`            | El estado de atestación (el alias de `DischargeStatus` definido arriba). |
| `proof_obligation`  | El invariante semántico que la pasada se compromete a preservar. |
| `kernel_intrinsic`  | Nombre del intrínseco del núcleo que descarga la obligación. |

`proof_obligation` es el *invariante semántico* al que se compromete la
pasada. Ejemplos:

- VBC Lowering: «la traza de observación externa del IR reducido
  concuerda con la traza de observación externa del IR VBC, salvo
  diferencias triviales de ABI (ajuste de convención de llamada,
  disposición de marco de pila).»
- SSA Construction: «para cada variable `v`, las lecturas al estilo de
  definición alcanzante de la forma SSA concuerdan con las cargas
  previas a SSA.»
- Register Allocation: «para cada punto de programa y cada observación,
  el valor observado bajo la asignación es el valor que observaría el IR
  sin asignar.»

Las obligaciones aparecen *literalmente* en el informe de auditoría —
los auditores las leen directamente sin traducción.

## 4. La puerta de auditoría — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

```text
$ verum audit --codegen-attestation
        --> Codegen attestation · CompCert-parity tracker

  pass                       status
  ────────────────────────   ─────────────────
  VBC Lowering               not_yet_attested
  SSA Construction           not_yet_attested
  Register Allocation        not_yet_attested
  Linear-Scan Regalloc       not_yet_attested
  LLVM IR Emission           not_yet_attested
  Machine-Code Emission      not_yet_attested

  6 / 6 passes — 0 discharged, 0 admitted_with_iou, 6 not_yet_attested
  V0 baseline; CompCert-parity progression in flight.

  output: target/audit-reports/codegen-attestation.json
```

El informe JSON porta el `PassAttestation` completo de cada pasada, con
cargas `iou` cuando corresponda. El JSON tiene esquema versionado para
su archivo.

## 5. El diagrama de delegación de confianza {#5-the-trust-delegation-diagram}

La capa de atestación de generación de código se sitúa *entre* la
demostración en el lado del núcleo de `theorem T` y el binario en
ejecución:

```text
   theorem T ─[ reverificación en núcleo ]─► prueba admitida
                                                 │
                                                 │ usuario invoca verum build
                                                 ▼
   bytecode VBC del programa de T
                │
                │  seis pasadas de generación de código, cada una con una
                │  atestación de preservación semántica
                ▼
                ┌──────────────────────────────────────┐
                │  Pasadas Discharged  → demostrado    │
                │  AdmittedWithIou     → IOU nombrado  │
                │  NotYetAttested      → solo revisión │
                └──────────────────────────────────────┘
                │
                ▼
   binario en ejecución que satisface operacionalmente T
```

Un binario está completamente verificado si y solo si *todas* las pasadas
se descargan. Hasta entonces, la crónica de auditoría registra la brecha
explícitamente — qué pasadas están descargadas, cuáles portan IOUs y
cuáles dependen solo de revisión. La frontera de confianza es enumerable.

## 6. Por qué importa en la práctica {#6-why-this-matters-in-practice}

Sin atestación de generación de código, la brecha «el núcleo admitió T
pero LLVM podría compilarlo mal» resulta invisible para la crónica de
auditoría. Un error en (por ejemplo) la construcción SSA produciría
silenciosamente un binario que viola T aun cuando `verum verify` informe
éxito.

CompCert demostró que esta brecha puede cerrarse para un compilador C
real. Verum está en marcha en el mismo proyecto para la canalización
VBC → LLVM → máquina.

El papel de la puerta de auditoría es la *honestidad sobre el estado
actual*: los auditores que leen la crónica de un binario compilado con
Verum ven exactamente qué pasadas tienen demostraciones descargadas y
cuáles dependen de confianza por revisión de código.

## 7. La hoja de ruta de mecanización {#7-the-mechanisation-roadmap}

La hoja de ruta completa se rastrea en el módulo
`mechanisation_roadmap` y se expone mediante:

- `verum audit --htt-roadmap` — hoja de ruta de mecanización de Lurie HTT.
- `verum audit --ar-roadmap` — hoja de ruta de mecanización de estabilidad
  de Arnold.
- `verum audit --codegen-attestation` — la hoja de ruta de pasadas de
  generación de código (esta puerta).

Las tres puertas de hoja de ruta cubren conjuntamente la trayectoria
completa de Verum hacia la «paridad de compilación verificada».

## 8. Referencias cruzadas {#8-cross-references}

- [Núcleo confiable](./trusted-kernel.md) — la capa de descarga del
  núcleo sobre la que se construye la atestación de generación de
  código.
- [Arquitectura de tres núcleos](./two-kernel-architecture.md) — la
  comprobación diferencial sobre el núcleo.
- [Torre de reflexión](./reflection-tower.md) — la capa de metasolidez.
- [Puertas de solidez](./soundness-gates.md) — la formalización a nivel
  de predicados.
- [Protocolo de auditoría](../architecture-types/audit-protocol.md) —
  el catálogo completo de ~45 puertas.
- [Arquitectura → generación de código](../architecture/codegen.md) — la
  canalización de generación de código a nivel de implementación.
- [Arquitectura → bytecode VBC](../architecture/vbc-bytecode.md) — la
  entrada de `VbcLowering`.
