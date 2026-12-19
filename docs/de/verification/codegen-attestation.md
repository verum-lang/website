---
sidebar_position: 11
title: "Codegen-Attestierung — verifizierte Kompilierung nach CompCert-Art"
description: "Kernel-Entlastungsattestierung pro Pass für die 6 Codegen-Pässe. CompCert-Paritäts-Roadmap mit explizitem Status Discharged / AdmittedWithIou / NotYetAttested."
slug: "/de/docs/verification/codegen-attestation"
locale: "de"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "1535ea9687f9b639"
---

# Codegen-Attestierung — verifizierte Kompilierung nach CompCert-Art {#codegen-attestation-compcert-style-verified-compilation}

Ein Beweis von `theorem T` ist nur so weit fundiert, wie der
*Compiler*, der das laufende Binary erzeugt hat, selbst korrekt ist.
Verums Verifikationspipeline führt Beweise durch `verum_kernel`; die
Codegen-Pipeline (VBC → LLVM → Maschinencode) führt sie durch sechs
kanonische Pässe. **Codegen-Attestierung** ist die Audit-Oberfläche,
die *pro Pass* nachverfolgt, ob die Semantikerhaltungs-Invariante des
Passes vom Kernel entlastet, mit einem veröffentlichten IOU
zugelassen oder noch nicht attestiert ist.

Die Disziplin orientiert sich an **CompCert** (Leroy 2009) — dem
wegweisenden Projekt für verifizierte Kompilierung, das pro Pass
*Simulationstheoreme* mitliefert, die beweisen, dass jede
Compiler-Phase das beobachtbare Verhalten bewahrt. Verums V0-Basislinie
lautet „Vertrauen allein durch Code-Review“; die Entlastungsarbeit ist
auf mehrere Jahre angelegt, wobei einzelne Einträge umgeschaltet
werden, sobald kernel-seitige Beweise vorliegen.

Diese Seite dokumentiert die sechs Pass-Bezeichner, die
Attestierungsstatus, das Manifestformat und das Audit-Gate.

## 1. Die sechs kanonischen Codegen-Pässe {#1-the-six-canonical-codegen-passes}

Verums AOT-Codegen-Pipeline läuft in folgender Reihenfolge:

```text
   VBC bytecode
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
   │  RegisterAllocation      │  generic regalloc invariant
   └─[5]──────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  LinearScanRegalloc      │  the default allocator
   └──────────────────────────┘
        ↓
   ┌─[7]──────────────────────┐
   │  LlvmEmission            │  LLVM IR final shape
   └──────────────────────────┘
        ↓
   ┌─[8]──────────────────────┐
   │  MachineCodeEmission     │  LLVM black-box boundary
   └──────────────────────────┘
        ↓
   native binary
```

Sechs Einträge in `CodegenPassId` (die siebte und achte Beschriftung
oben sind Artefakte doppelter Nummerierung — die kanonische Liste
umfasst sechs Einträge). Die *Simulationsinvariante* jedes Passes
lautet „dieser Pass bewahrt das beobachtbare Verhalten“; jede
Invariante besitzt ein Kernel-Entlastungs-Intrinsic mit dem Namen
`kernel_<pass_tag>_preserves_semantics`.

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
| `AdmittedWithIou`       | `{ iou }` — der Bezeichner der benannten, aber ungelösten Verpflichtung. | Ehrlich eingeräumte Lücke; noch nicht audit-sauber. |
| `NotYetAttested`        | —        | Keine Attestierung erfasst; Vertrauen allein durch Code-Review. |

| Status | Audit-sauber | Bedeutung |
|--------|:------------:|-----------|
| `Discharged` | ✓ | Der Pass trägt einen *vom Kernel entlasteten* Simulationsbeweis. Die zugehörige Beweisverpflichtung wurde mechanisiert und über die vertrauenswürdige Basis erneut geprüft. |
| `DischargedByFramework` | ✓ | Das IOU des Passes ist durch einen geprüften vorgelagerten Beweis in einem registrierten Framework **aufgelöst** (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). Das Zitationstripel `(lemma_path, framework, citation)` fixiert ein konkretes vorgelagertes Artefakt, das ein Gutachter unabhängig prüfen kann. **L4-akzeptabel.** |
| `AdmittedWithIou { iou }` | ✗ | Der Pass ist mit einem *benannten, aber ungelösten* Struktur-Eigenschafts-IOU zugelassen. Die `iou`-Nutzlast benennt das fehlende Lemma — ehrlich gegenüber der Lücke, aber *noch nicht* L4-akzeptabel, da noch kein vorgelagertes Zitat fixiert wurde. |
| `NotYetAttested` | ✗ | Der Pass besitzt *keine* Attestierung — Vertrauen allein durch Code-Review. Ausgangsbasis vor der Attestierung. |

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

Aktuelle Oberfläche der Codegen-Pässe: Jeder Pass steht bei
`AdmittedWithIou` mit konkreten IOUs (CompCert §5.2 / Beringer-Stark
2002 §3 / George-Appel 1996 §6 / Poletto-Sarkar 1999 §3 /
Mössenböck-Pfeiffer 2002 §4 / Vellvm POPL 2012 §5 / Wang-Wilke-Leroy
POPL 2020 §6). Die Hochstufung zu `DischargedByFramework` erfordert die
Fixierung jeder vorgelagerten Zitation als strukturiertes Tripel —
dies ist die nächste Phase der Arbeiten zur CompCert-Parität.

(Für ein ausgearbeitetes Beispiel der Hochstufung: Das
`kernel_v0`-Manifest hat bereits alle 6 seiner `AdmittedWithIou`-Regeln
— K-Pi-Form, K-Lam-Intro, K-App-Elim, K-Beta, K-Eta, K-Sub — mit
`mathlib4`- / `lean4_stdlib`-Zitationen zu `DischargedByFramework`
hochgestuft. Siehe [kernel_v0](./kernel-v0.md) §7.)

## 3. Der `PassAttestation`-Record {#3-the-passattestation-record}

Der vollständige Datensatz pro Pass:

Ein `PassAttestation` trägt vier Felder:

| Feld               | Rolle |
|--------------------|-------|
| `pass_id`          | Bezeichner des attestierten Codegen-Passes. |
| `status`           | Der Attestierungsstatus (der oben definierte Alias für `DischargeStatus`). |
| `proof_obligation` | Die semantische Invariante, zu deren Erhalt sich der Pass verpflichtet. |
| `kernel_intrinsic` | Name des Kernel-Intrinsics, das die Verpflichtung entlastet. |

`proof_obligation` ist die *semantische Invariante*, zu der sich der
Pass verpflichtet. Beispiele:

- VBC Lowering: „die externe Beobachtungsspur der abgesenkten IR
  stimmt mit der externen Beobachtungsspur der VBC-IR überein, bis
  auf ABI-triviale Unterschiede (Anpassung der Aufrufkonvention,
  Stack-Frame-Layout).“
- SSA Construction: „für jede Variable `v` stimmen die Lesezugriffe im
  Stil von Reaching-Definitions in der SSA-Form mit den Ladeoperationen
  vor der SSA-Konstruktion überein.“
- Register Allocation: „für jeden Programmpunkt und jede Beobachtung
  entspricht der unter der Zuweisung beobachtete Wert dem Wert, den
  die nicht-allozierte IR beobachten würde.“

Die Verpflichtungen stehen *wortwörtlich* im Audit-Bericht — Gutachter
lesen sie direkt ohne Übersetzung.

## 4. Das Audit-Gate — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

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

Der JSON-Bericht enthält die vollständige `PassAttestation` für jeden
Pass, gegebenenfalls einschließlich der `iou`-Nutzlasten. Das JSON ist
für die Archivierung schemaversioniert.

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
                ┌─────────────────────────────────┐
                │  Discharged passes  → proven    │
                │  AdmittedWithIou    → IOU named │
                │  NotYetAttested     → review-only │
                └─────────────────────────────────┘
                │
                ▼
   running binary that operationally satisfies T
```

Ein Binary ist genau dann vollständig verifiziert, wenn *jeder* Pass
entlastet wird. Bis dahin hält die Audit-Chronik die Lücke explizit
fest — welche Pässe entlastet sind, welche IOUs tragen und welche nur
durch Review abgedeckt sind. Die Vertrauensgrenze ist aufzählbar.

## 6. Warum dies in der Praxis wichtig ist {#6-why-this-matters-in-practice}

Ohne Codegen-Attestierung bleibt die Lücke „der Kernel hat T
zugelassen, aber LLVM könnte es fehlerhaft kompilieren“ in der
Audit-Chronik unsichtbar. Ein Fehler etwa in der SSA-Konstruktion
würde stillschweigend ein Binary erzeugen, das T verletzt, obwohl
`verum verify` Erfolg meldet.

CompCert hat bewiesen, dass sich diese Lücke für einen realen
C-Compiler schließen lässt. Verum arbeitet an demselben Vorhaben für
die Pipeline VBC → LLVM → Maschine.

Die Rolle des Audit-Gates ist *Ehrlichkeit über den aktuellen Stand*:
Gutachter, die die Chronik eines mit Verum gebauten Binarys lesen,
sehen genau, welche Pässe über entlastete Beweise verfügen und welche
auf reinem Review-Vertrauen beruhen.

## 7. Die Mechanisierungs-Roadmap {#7-the-mechanisation-roadmap}

Die vollständige Roadmap wird im Modul `mechanisation_roadmap`
geführt und über folgende Befehle ausgegeben:

- `verum audit --htt-roadmap` — Roadmap für die Mechanisierung von
  Lurie HTT.
- `verum audit --ar-roadmap` — Roadmap für die Mechanisierung von
  Arnold-Stability.
- `verum audit --codegen-attestation` — die Roadmap der Codegen-Pässe
  (dieses Gate).

Die drei Roadmap-Gates decken zusammen Verums gesamte Trajektorie zur
„Parität bei der verifizierten Kompilierung“ ab.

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
  vollständige Katalog mit rund 45 Gates.
- [Architektur → Codegen](../architecture/codegen.md) — die
  Codegen-Pipeline auf Implementierungsebene.
- [Architektur → VBC-Bytecode](../architecture/vbc-bytecode.md) — die
  Eingabe für `VbcLowering`.
