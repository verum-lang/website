---
sidebar_position: 11
title: "Atestación de generación de código — compilación verificada al estilo CompCert"
description: "Atestación por pasada con descarga en el núcleo para las seis pasadas de generación de código, con seguimiento de los estados Discharged, DischargedByFramework, AdmittedWithIou y NotYetAttested."
slug: "/es/docs/verification/codegen-attestation"
locale: "es"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Atestación de generación de código — compilación verificada al estilo CompCert {#codegen-attestation-compcert-style-verified-compilation}

Una demostración de `theorem T` solo es sólida en la medida en que el
*compilador* que produjo el binario en ejecución sea sólido. La
canalización de verificación de Verum lleva las demostraciones a través
de `verum_kernel`; la canalización de generación de código (VBC → LLVM →
código máquina) las lleva a través de seis pasadas canónicas. La
**atestación de generación de código** es la superficie de auditoría que
registra, *por pasada*, si el invariante de preservación semántica de la
pasada está descargado en el núcleo, admitido con un IOU publicado o sin
atestar (`NotYetAttested`).

La disciplina refleja a **CompCert** (Leroy 2009), que asocia *teoremas de
simulación* por pasada para demostrar que cada fase del compilador preserva el
comportamiento observable. El manifiesto de atestación de Verum en
`verum_kernel::codegen_attestation` registra el invariante, la obligación de
prueba y el estado de descarga de cada pasada para que las pasadas puedan
avanzar individualmente desde IOUs admitidos hasta demostraciones de marcos
citados o demostraciones descargadas en el núcleo.

Esta página documenta los seis identificadores de pasada, los cuatro estados de
atestación, el registro `PassAttestation` junto con su esquema JSON y la puerta
de auditoría.

## Inicio rápido {#quick-start}

Modela el estado de atestación por pasada registrado a través de las pasadas canónicas de generación de código de Verum:

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. Las seis pasadas canónicas de generación de código {#1-the-six-canonical-codegen-passes}

La canalización de generación de código AOT de Verum recorre seis pasadas
canónicas:

```text
   bytecode VBC
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  invariante genérico de regalloc
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  asignador de barrido lineal
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  forma final de LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  frontera de caja negra de LLVM
   └──────────────────────────┘
        ↓
   binario nativo
```

Cada entrada de `CodegenPassId` porta un *invariante de simulación* que afirma
que la pasada preserva el comportamiento observable, emparejado con un
intrínseco de descarga en el núcleo denominado
`kernel_<pass_tag>_preserves_semantics` y un módulo de citas bajo
`core/verify/codegen_soundness/<pass_tag>.vr`.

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
| `AdmittedWithIou`       | `{ iou }` — el identificador de la obligación nombrada pero no resuelta. | Brecha admitida explícitamente; no apta para auditoría limpia. |
| `NotYetAttested`        | —          | Ninguna atestación registrada; confiado solo mediante revisión de código. |

| Estado | Auditoría limpia | Significado |
|--------|:----------------:|-------------|
| `Discharged` | Sí | La pasada porta una demostración de simulación *descargada en el núcleo*. La obligación de prueba asociada ha sido mecanizada y reverificada a través de la base confiable. |
| `DischargedByFramework` | Sí | El IOU de la pasada está **resuelto** mediante una demostración previa verificada en un marco registrado (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). La terna de cita `(lemma_path, framework, citation)` fija un artefacto previo específico que un revisor puede verificar de forma independiente. **Aceptable en L4.** |
| `AdmittedWithIou { iou }` | No | La pasada se admite con un IOU de propiedad estructural *nombrado pero no resuelto*. La carga `iou` nombra el lema faltante — explícito respecto a la brecha, y no aceptable en L4 sin una cita previa fijada o una demostración en el núcleo. |
| `NotYetAttested` | No | La pasada *no* tiene atestación — confiada solo mediante revisión de código. |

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

Cada pasada en `verum_kernel::codegen_attestation::manifest()` lleva el estado
`AdmittedWithIou` con un IOU concreto de la literatura (CompCert §5.2,
Beringer-Stark 2002 §3, George-Appel 1996 §6, Poletto-Sarkar 1999 §3,
Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5 y Wang-Wilke-Leroy
POPL 2020 §6) y una declaración coincidente en
`core/verify/codegen_soundness/<tag>.vr`. La promoción a
`DischargedByFramework` exige fijar cada cita previa como una terna
estructurada `(lemma_path, framework, citation)`.

Como ejemplo práctico de entradas `DischargedByFramework`, el manifiesto
`kernel_v0` registra sus seis reglas descargadas mediante marco —
`K-Pi-Form`, `K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta` y `K-Sub` — con
citas de `mathlib4` / `lean4_stdlib`. Véase [kernel_v0](./kernel-v0.md) §7.

## 3. El registro `PassAttestation` {#3-the-passattestation-record}

Cada entrada de `verum_kernel::codegen_attestation::manifest()` es un
`PassAttestation` con cuatro campos (mientras `kernel_intrinsic` se deriva
mediante `pass.kernel_intrinsic_name()` y se incluye en el informe de auditoría
JSON):

| Campo                | Rol |
|----------------------|-----|
| `pass`               | Identificador `CodegenPassId` de la pasada de generación de código atestada (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant` | Enunciado en una línea del comportamiento observable que la pasada preserva. |
| `proof_obligation`   | Teorema de simulación concreto u obligación de frontera necesaria para descargar el invariante. |
| `status`             | El estado de atestación (`AttestationStatus`, alias de `DischargeStatus`). |

`proof_obligation` expresa el objetivo formal de simulación literalmente en el
informe de auditoría:

- **VBC Lowering**: para todo término AST bien tipado `e` y contexto de
  evaluación `K`, `K[e] ⇓ v` si y solo si `lower(K)[lower(e)] ⇓ lower(v)` en la
  semántica operacional de VBC.
- **SSA Construction**: para todo sitio `alloca` `a` elevado a un valor SSA
  `v`, las cargas dominadas por el almacenamiento que define `a` evalúan a
  `store(v)` tras `mem2reg`.
- **Register Allocation**: el recubrimiento de rangos/intervalos de vida de
  cada registro virtual concuerda con el flujo de datos de entrada en cada
  punto del programa.

Los invariantes y las obligaciones aparecen literalmente en la salida de
auditoría para que los auditores puedan inspeccionarlos directamente sin
traducción.

## 4. La puerta de auditoría — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` lee
`verum_kernel::codegen_attestation::manifest()`, comprueba mediante verificación
cruzada que cada entrada no pendiente tenga tanto un archivo de citas
`core/verify/codegen_soundness/<tag>.vr` correspondiente como un despachador
intrínseco `kernel_<tag>_preserves_semantics` registrado, imprime un resumen en
texto plano o JSON (`--format plain|json`) y escribe
`target/audit-reports/codegen-attestation.json` (`schema_version: 2`):

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

El informe JSON registra `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`, `dispatchers_missing`,
`cross_check_passed` y la lista completa por pasada (`pass`, `display_name`,
`kernel_intrinsic`, `semantic_invariant`, `proof_obligation`, `status`, `iou`).
La ausencia de citas `.vr` o de despachadores del núcleo hace fallar la
verificación cruzada.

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
                ┌──────────────────────────────────────────┐
                │  Discharged            → prueba núcleo   │
                │  DischargedByFramework → prueba citada   │
                │  AdmittedWithIou       → IOU nombrado    │
                │  NotYetAttested        → solo revisión   │
                └──────────────────────────────────────────┘
                │
                ▼
   binario en ejecución que satisface operacionalmente T
```

Un binario está completamente verificado si y solo si *todas* las pasadas se
descargan. De lo contrario, la crónica de auditoría registra la brecha de forma
explícita — qué pasadas están descargadas, cuáles delegan en marcos citados,
cuáles portan IOUs y cuáles dependen solo de revisión — para que la frontera de
confianza siga siendo enumerable.

## 6. Por qué importa en la práctica {#6-why-this-matters-in-practice}

Sin atestación de generación de código, la brecha «el núcleo admitió `T` pero
LLVM podría compilarlo mal» resulta invisible para la crónica de auditoría. Un
error en (por ejemplo) la construcción SSA produciría silenciosamente un
binario que viola `T` aun cuando `verum verify` informe éxito.

CompCert demostró que esta brecha puede rastrearse y cerrarse pasada por pasada
para un compilador C realista. Verum aplica la misma disciplina de atestación
por pasada a la canalización VBC → LLVM → código máquina.

El papel de la puerta de auditoría es la contabilidad explícita de la frontera
de confianza: los auditores que leen la crónica de un binario compilado con
Verum ven qué pasadas tienen demostraciones descargadas, cuáles portan IOUs
nombrados y cuáles dependen de la revisión de código.

## 7. Puertas de auditoría de mecanización relacionadas {#7-the-mechanisation-roadmap}

El seguimiento de mecanización por área reside en
`verum_kernel::mechanisation_roadmap` y `verum_kernel::codegen_attestation`, y
se expone mediante tres opciones de auditoría:

- `verum audit --htt-roadmap` — tabla de cobertura de mecanización de la teoría
  de topos superiores (HTT) de Lurie (`Mechanised`, `Partial`, `SkeletonOnly`,
  `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — tabla de cobertura de mecanización de categorías
  localmente presentables de Adámek-Rosický.
- `verum audit --codegen-attestation` — rastreador de atestación de generación
  de código por pasada (esta puerta).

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
  el catálogo completo de puertas de auditoría.
- [Arquitectura → generación de código](../architecture/codegen.md) — la
  canalización de generación de código a nivel de implementación.
- [Arquitectura → bytecode VBC](../architecture/vbc-bytecode.md) — la
  entrada de `VbcLowering`.
