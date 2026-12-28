---
sidebar_position: 11
title: "Codegen-Attestierung — verifizierte Kompilierung nach CompCert-Art"
description: "Kernel-Entlastungsattestierung pro Pass für die sechs Codegen-Pässe mit Erfassung des Status Discharged, DischargedByFramework, AdmittedWithIou und NotYetAttested."
slug: "/de/docs/verification/codegen-attestation"
locale: "de"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Codegen-Attestierung — verifizierte Kompilierung nach CompCert-Art {#codegen-attestation-compcert-style-verified-compilation}

Ein Beweis von `theorem T` ist nur so weit fundiert, wie der
*Compiler*, der das laufende Binary erzeugt hat, selbst korrekt ist.
Verums Verifikationspipeline führt Beweise durch `verum_kernel`; die
Codegen-Pipeline (VBC → LLVM → Maschinencode) führt sie durch sechs
kanonische Pässe. **Codegen-Attestierung** ist die Audit-Oberfläche,
die *pro Pass* nachverfolgt, ob die Semantikerhaltungs-Invariante des
Passes vom Kernel entlastet, mit einem veröffentlichten IOU
zugelassen oder unattestiert (`NotYetAttested`) ist.

Die Disziplin orientiert sich an **CompCert** (Leroy 2009), das pro Pass
*Simulationstheoreme* anfügt, die beweisen, dass jede Compiler-Phase das
beobachtbare Verhalten bewahrt. Verums Attestierungsmanifest in
`verum_kernel::codegen_attestation` erfasst für jeden Pass Invariante,
Beweisverpflichtung und Entlastungsstatus, sodass Pässe einzeln von
zugelassenen IOUs zu zitierten Framework-Beweisen oder vom Kernel
entlasteten Beweisen voranschreiten können.

Diese Seite dokumentiert die sechs Pass-Bezeichner, die vier
Attestierungsstatus, den `PassAttestation`-Record samt JSON-Schema und das
Audit-Gate.

## Schnellstart {#quick-start}

Modellieren Sie den pro Pass erfassten Attestierungsstatus über Verums kanonische Codegen-Pässe hinweg:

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

## 1. Die sechs kanonischen Codegen-Pässe {#1-the-six-canonical-codegen-passes}

Verums AOT-Codegen-Pipeline durchläuft sechs kanonische Pässe:

```text
   VBC bytecode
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
   │  RegisterAllocation      │  generic regalloc invariant
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  linear-scan allocator
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  LLVM IR final shape
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  LLVM black-box boundary
   └──────────────────────────┘
        ↓
   native binary
```

Jeder Eintrag in `CodegenPassId` trägt eine *Simulationsinvariante*, die
zusichert, dass der Pass das beobachtbare Verhalten bewahrt, gekoppelt mit
einem Kernel-Entlastungs-Intrinsic namens
`kernel_<pass_tag>_preserves_semantics` und einem Zitationsmodul unter
`core/verify/codegen_soundness/<pass_tag>.vr`.

| Pass | Tag | Implementierung | Kernel-Intrinsic |
|------|-----|-----------------|------------------|
| VBC-Absenkung (VBC Lowering) | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA-Konstruktion (SSA Construction) | `ssa_construction` | LLVM `mem2reg` (delegiert) | `kernel_ssa_construction_preserves_semantics` |
| Registerzuweisung (Register Allocation) | `register_allocation` | generische Invariante | `kernel_register_allocation_preserves_semantics` |
| Linear-Scan-Regalloc | `linear_scan_regalloc` | der Standard-Allokator | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM-IR-Ausgabe | `llvm_emission` | Abschluss der AOT-Pipeline | `kernel_llvm_emission_preserves_semantics` |
| Maschinencode-Ausgabe | `machine_code_emission` | LLVM-Backend (Blackbox) | `kernel_machine_code_emission_preserves_semantics` |

Die Grenze `MachineCodeEmission` bildet den *Vertrauensübergang* —
jenseits dieses Punktes findet die Arbeit innerhalb von LLVM statt,
das außerhalb der TCB von Verum liegt. Die Attestierung an diesem
Pass ist daher ein *Grenzmarker* (dessen Nutzlast besagt: „ab diesem
Punkt vertrauen wir LLVM“) und kein interner Entlastungsbeweis.

## 2. Die vier Attestierungsstatus {#2-the-four-attestation-statuses}

`AttestationStatus` ist ein Typalias für das kanonische Enum
[`DischargeStatus`](./trusted-kernel.md), das gemeinsam mit dem
`kernel_v0`-Manifest genutzt wird. Es bildet die einzige
Wahrheitsquelle über jedes Verum-Manifest hinweg, das die
Korrektheitsentlastung verfolgt.

`DischargeStatus` besitzt vier Konstruktoren:

| Status                  | Nutzlast | Bedeutung |
|-------------------------|----------|-----------|
| `Discharged`            | —        | Intern vom Kernel bewiesen. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — z. B. `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Durch ein registriertes vorgelagertes Framework aufgelöst. |
| `AdmittedWithIou`       | `{ iou }` — der Bezeichner der benannten, aber ungelösten Verpflichtung. | Explizit eingeräumte Lücke; nicht audit-sauber. |
| `NotYetAttested`        | —        | Keine Attestierung erfasst; Vertrauen allein durch Code-Review. |

| Status | Audit-sauber | Bedeutung |
|--------|:------------:|-----------|
| `Discharged` | Ja | Der Pass trägt einen *vom Kernel entlasteten* Simulationsbeweis. Die zugehörige Beweisverpflichtung wurde mechanisiert und über die vertrauenswürdige Basis erneut geprüft. |
| `DischargedByFramework` | Ja | Das IOU des Passes ist durch einen geprüften vorgelagerten Beweis in einem registrierten Framework **aufgelöst** (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). Das Zitationstripel `(lemma_path, framework, citation)` fixiert ein konkretes vorgelagertes Artefakt, das ein Gutachter unabhängig prüfen kann. **L4-akzeptabel.** |
| `AdmittedWithIou { iou }` | Nein | Der Pass ist mit einem *benannten, aber ungelösten* Struktur-Eigenschafts-IOU zugelassen. Die `iou`-Nutzlast benennt das fehlende Lemma — explizit gegenüber der Lücke und ohne fixiertes vorgelagertes Zitat oder Kernel-Beweis nicht L4-akzeptabel. |
| `NotYetAttested` | Nein | Der Pass besitzt *keine* Attestierung — Vertrauen allein durch Code-Review. |

### 2.1 Der Entlastungs-Lebenszyklus {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (no proof)         (named but           (resolved by cited        (proven,
                       unresolved IOU)      upstream proof)            kernel-checked)
   trusted by         honest gap with      L4-acceptable trust       load-bearing
   code review        missing lemma        delegation                CompCert parity
```

Jeder Übergang verkleinert die Oberfläche der Vertrauenserweiterung um
eine Stufe. Das Prädikat `is_audit_clean()` gibt für die beiden
rechten Zustände `true` zurück; beide sind für das *Clean*-Urteil des
Audit-Gates L4-akzeptabel.

Jeder Pass in `verum_kernel::codegen_attestation::manifest()` trägt
`AdmittedWithIou` mit einem konkreten Literatur-IOU (CompCert §5.2,
Beringer-Stark 2002 §3, George-Appel 1996 §6, Poletto-Sarkar 1999 §3,
Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5 und Wang-Wilke-Leroy
POPL 2020 §6) sowie einer passenden Deklaration unter
`core/verify/codegen_soundness/<tag>.vr`. Die Hochstufung zu
`DischargedByFramework` erfordert die Fixierung jeder vorgelagerten
Zitation als strukturiertes Tripel `(lemma_path, framework, citation)`.

Als ausgearbeitetes Beispiel für `DischargedByFramework`-Einträge verzeichnet
das `kernel_v0`-Manifest seine sechs über ein Framework entlasteten Regeln —
`K-Pi-Form`, `K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta` und `K-Sub` — mit
`mathlib4`- / `lean4_stdlib`-Zitationen. Siehe [kernel_v0](./kernel-v0.md) §7.

## 3. Der `PassAttestation`-Record {#3-the-passattestation-record}

Jeder Eintrag in `verum_kernel::codegen_attestation::manifest()` ist eine
`PassAttestation` mit vier Feldern (wobei `kernel_intrinsic` über
`pass.kernel_intrinsic_name()` abgeleitet und im JSON-Audit-Bericht
mitgeführt wird):

| Feld                 | Rolle |
|----------------------|-------|
| `pass`               | `CodegenPassId`-Bezeichner des attestierten Codegen-Passes (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant` | Einzeilige Aussage über das beobachtbare Verhalten, das der Pass bewahrt. |
| `proof_obligation`   | Konkretes Simulationstheorem oder Grenzverpflichtung zur Entlastung der Invariante. |
| `status`             | Der Attestierungsstatus (`AttestationStatus`, Alias für `DischargeStatus`). |

`proof_obligation` formuliert das formale Simulationsziel wortwörtlich im
Audit-Bericht:

- **VBC Lowering**: Für jeden wohlgetypten AST-Term `e` und Auswertungskontext
  `K` gilt `K[e] ⇓ v` genau dann, wenn `lower(K)[lower(e)] ⇓ lower(v)` in der
  operationalen VBC-Semantik.
- **SSA Construction**: Für jede in einen SSA-Wert `v` angehobene
  `alloca`-Stelle `a` werten Lesezugriffe, die vom definierenden Store von
  `a` dominiert werden, nach `mem2reg` zu `store(v)` aus.
- **Register Allocation**: Die Live-Range-/Intervall-Überdeckung jedes
  virtuellen Registers stimmt an jedem Programmpunkt mit dem Eingabe-Datenfluss
  überein.

Die Invarianten und Verpflichtungen erscheinen wortwörtlich in der
Audit-Ausgabe, sodass Gutachter sie direkt ohne Übersetzung prüfen können.

## 4. Das Audit-Gate — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` liest
`verum_kernel::codegen_attestation::manifest()`, prüft per Gegenkontrolle,
dass jeder nicht ausstehende Eintrag sowohl über eine passende Zitationsdatei
`core/verify/codegen_soundness/<tag>.vr` als auch über einen registrierten
Intrinsic-Dispatcher `kernel_<tag>_preserves_semantics` verfügt, gibt eine
Klartext- oder JSON-Zusammenfassung aus (`--format plain|json`) und schreibt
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

Der JSON-Bericht erfasst `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed` sowie das vollständige
Array pro Pass (`pass`, `display_name`, `kernel_intrinsic`,
`semantic_invariant`, `proof_obligation`, `status`, `iou`). Fehlende
`.vr`-Zitationen oder fehlende Kernel-Dispatcher lassen die Gegenkontrolle
fehlschlagen.

## 5. Das Vertrauensdelegationsdiagramm {#5-the-trust-delegation-diagram}

Die Schicht der Codegen-Attestierung liegt *zwischen* dem
kernel-seitigen Beweis von `theorem T` und dem laufenden Binary:

```text
   theorem T ─[ kernel re-check ]─────► proof admitted
                                              │
                                              │ user invokes verum build
                                              ▼
   VBC bytecode of T's program
                │
                │  six codegen passes, each carrying a
                │  semantic-preservation attestation
                ▼
                ┌──────────────────────────────────────┐
                │  Discharged            → kernel proof│
                │  DischargedByFramework → cited proof │
                │  AdmittedWithIou       → IOU named   │
                │  NotYetAttested        → review-only │
                └──────────────────────────────────────┘
                │
                ▼
   running binary that operationally satisfies T
```

Ein Binary ist genau dann vollständig verifiziert, wenn *jeder* Pass
entlastet wird. Andernfalls hält die Audit-Chronik die Lücke explizit
fest — welche Pässe entlastet sind, welche an zitierte Frameworks delegieren,
welche IOUs tragen und welche nur durch Review abgedeckt sind — sodass die
Vertrauensgrenze aufzählbar bleibt.

## 6. Warum dies in der Praxis wichtig ist {#6-why-this-matters-in-practice}

Ohne Codegen-Attestierung bleibt die Lücke „der Kernel hat `T`
zugelassen, aber LLVM könnte es fehlerhaft kompilieren“ in der
Audit-Chronik unsichtbar. Ein Fehler etwa in der SSA-Konstruktion
würde stillschweigend ein Binary erzeugen, das `T` verletzt, obwohl
`verum verify` Erfolg meldet.

CompCert hat gezeigt, dass sich diese Lücke für einen realistischen
C-Compiler pro Pass verfolgen und schließen lässt. Verum wendet dieselbe
passweise Attestierungsdisziplin auf die Pipeline VBC → LLVM → Maschinencode
an.

Die Rolle des Audit-Gates ist die explizite Buchführung über die
Vertrauensgrenze: Gutachter, die die Chronik eines mit Verum gebauten Binarys
lesen, sehen, welche Pässe über entlastete Beweise verfügen, welche benannte
IOUs tragen und welche auf Code-Review beruhen.

## 7. Zugehörige Mechanisierungs-Audit-Gates {#7-the-mechanisation-roadmap}

Die bereichsweise Mechanisierungsverfolgung liegt in
`verum_kernel::mechanisation_roadmap` und `verum_kernel::codegen_attestation`
und wird über drei Audit-Flags offengelegt:

- `verum audit --htt-roadmap` — Abdeckungstabelle der Mechanisierung von
  Luries Higher Topos Theory (`Mechanised`, `Partial`, `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — Abdeckungstabelle der Mechanisierung lokal
  präsentierbarer Kategorien nach Adámek-Rosický.
- `verum audit --codegen-attestation` — passweiser Codegen-Attestierungs-Tracker
  (dieses Gate).

## 8. Querverweise {#8-cross-references}

- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — die
  Kernel-Entlastungsschicht, auf der die Codegen-Attestierung
  aufbaut.
- [Drei-Kernel-Architektur](./two-kernel-architecture.md) — die
  differenzielle Prüfung des Kernels.
- [Reflexionsturm](./reflection-tower.md) — die
  Metakorrektheitsschicht.
- [Korrektheits-Gates](./soundness-gates.md) — die Formalisierung auf
  Prädikatsebene.
- [Audit-Protokoll](../architecture-types/audit-protocol.md) — der
  vollständige Katalog der Audit-Gates.
- [Architektur → Codegen](../architecture/codegen.md) — die
  Codegen-Pipeline auf Implementierungsebene.
- [Architektur → VBC-Bytecode](../architecture/vbc-bytecode.md) — die
  Eingabe für `VbcLowering`.
