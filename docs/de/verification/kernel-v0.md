---
sidebar_position: 6
title: "kernel_v0 — Verums Bootstrap-Metatheorie"
description: "Verum-seitige Bootstrap-Regelbeschreibungen, ihr Manifest und die Grenze zwischen Audit-Richtlinie und einem ausführbaren selbstgehosteten Checker."
slug: "/de/docs/verification/kernel-v0"
locale: "de"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — Verums Bootstrap-Metatheorie {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` ist das **Verum-sprachige** Spiegelbild des
Beweisterm-Prüfers der vertrauenswürdigen Basis der Host-Implementierung. Es liegt
unter `core/verify/kernel_v0/` und liefert eine von Hand auditierbare
10-Regel-Beschreibung, die vom Bootstrap-Manifest und seinen Audits verwendet wird. Seine
Existenz belegt nicht jede andere Kernel-Regel oder eine selbstgehostete
Prüf-Implementierung.

Das architektonische Ziel ist ein ausführbarer Verum-Checker mit einer verifizierbaren
Bootstrap-Kette. Der aktuelle Registry-Slot ist ein Rust-Wrapper: Er ruft
den direkten Checker auf und inspiziert anschließend Regelmanifeste und Richtlinien. Self-Hosting
erfordert eine zusätzliche Implementierung und ein Compiler-Vertrauensargument.

Für die geschichtete Architektur mit drei Regelebenen siehe
[Vertrauenswürdiger Kernel](./trusted-kernel.md). Für die Drei-Kernel-Differenzialtests —
einschließlich `kernel_v0` als drittem algorithmischen Slot — siehe
[Drei-Kernel-Architektur](./two-kernel-architecture.md).

## Schnellstart {#quick-start}

Verifizieren Sie ein minimales Lemma zur Ordnungserhaltung, das sauber unter der Vertrauensgrenze des Kernels geprüft wird:

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. Das Architekturbild {#1-the-architectural-picture}

```text
Verum-seitige Regelbeschreibungen → Bootstrap-Manifest und Zitate
                                           ↓
.vproof → direktes Certificate::verify → Manifest-/Richtlinienprüfungen
                                           ↓
                              Urteil des kernel_v0-Registry-Slots
```

Das Manifest klassifiziert Regeln als strukturell eingelöst, einem
Framework zugeordnet oder mit einer offenen Verpflichtung behaftet. Eine leere Liste offener
IOUs ist eine Eigenschaft dieser Klassifikation. Sie bedeutet nicht, dass jedes zitierte
Ergebnis als lokaler Beweis wiederholt (replayed) wurde oder dass die Korrektheit (Soundness) der Implementierung
aus dieser Liste folgt.

## 2. Die 10 Minimalregeln {#2-the-10-minimal-rules}

| Regel | Datei | Status | Beschreibung |
|-------|-------|--------|--------------|
| K-Var | `rules/k_var.vr` | Proved | Variablennachschlagen im Kontext: `Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — Universums-Stratifikation, polymorph über Ebenenausdrücke (`Concrete`/`Var`/`Succ`/`Max`) |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Π-Typ-Bildung: `(A:U(n)) → (B:U(m))` in `U(max(n,m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | λ-Einführung: der Typ des Rumpfs unter dem Binder ergibt den Π-Typ |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | Applikationselimination + Substitution |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | β-Reduktion `(λx.M) N ⤳ M[N/x]` ist typerhaltend |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | η-Äquivalenz `λx.(f x) ≡ f`, wenn `x ∉ FV(f)` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | Subtyping (Universums-Kumulativität) |
| K-FwAx | `rules/k_fwax.vr` | Proved | Grundlagenbewusste Axiom-Zulassung (nur Prop) |
| K-Pos | `rules/k_pos.vr` | Proved | Positivitätsprüfung (Berardi 1998 — nicht-positiv ⇒ ⊥) |

Das Bootstrap-Manifest mit zehn Regeln verwendet ein eigenes `DischargeStatus`.
Es klassifiziert vier Regeln als strukturell eingelöst und sechs als
`DischargedByFramework`. Dieses Label hält ein Zitat fest. Das separate
Kernel-Regelschema-Inventar verwendet `UnverifiedFrameworkReference` für
unverifizierte Zitate und erfasst fehlende Modellurteile explizit.
[Framework-Axiome](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Das Audit-Gate `verum audit --kernel-v0-roster` durchläuft das
Manifest und bestätigt, dass jede Regel ihre zugehörige `.vr`-Datei
besitzt. Eine Abweichung zwischen Manifest und Dateisystem führt zu einem Build-Fehler.

## 3. Vertrauensbasis — was der Auditor liest {#3-trust-base-what-the-auditor-reads}

Die vertrauenswürdige Basis ist klein genug, damit ein Auditor sie
durchgehend lesen kann:

| Komponente | Vertrauensbeitrag |
|---|---|
| Modul `proof_checker` | Extended-CoC-Prüfer (Π/Σ/Id, indizierte Induktivtypen erster Ordnung und transparente lokale Definitionen mit Universumspolymorphie) — 17 Regeln, bidirektionales `infer` + `check` |
| Verum-Quelle `kernel_v0/` | von Hand auditierbares 10-Regel-Spiegelbild; eine Datei pro Regel plus Korrektheits-Lemmata |
| Manifest-Verifizierer | strukturelle Typprüfung + Manifest-Audit-Sauberkeit + Meta-Korrektheits-Footprint + strikter intrinsischer Dispatch pro Regel |

Die Verum-seitigen Beschreibungen machen Urteile und Verpflichtungen in der
Sprache inspizierbar. Ein vollständiger Self-Hosting-Anspruch erfordert zusätzlich die Ausführung
des Checkers, Erhaltung durch seinen Compiler sowie eine explizite Bootstrap-Vertrauenskette.
Allein der Wechsel der Implementierungssprache löst diese Verpflichtungen nicht ein.

## 4. Die Differenzial-Kernel-Rolle {#4-the-differential-kernel-role}

`kernel_v0` ist der **dritte Slot** in
`verum audit --differential-kernel`:

| Slot | Implementierung | Status |
|------|-----------------|--------|
| 1 | `proof_checker` (Algorithmus A — bidirektional + WHNF) | aktiv |
| 2 | `proof_checker_nbe` (Algorithmus B — NbE) | aktiv |
| 3 | `KernelV0Kernel` (Algorithmus C — manifestgesteuerter Verifizierer, der das Verum-Quell-Manifest `kernel_v0/` verwendet) | aktiv |

Die Invariante des Differenzial-Gates verstärkt sich: Jedes Zertifikat
wird über die ausgewählten Registry-Slots hinweg verglichen. Der dritte Slot hängt
vom ersten ab; Abweichungen erfordern die Inspektion sowohl der Termprüfung
als auch der Richtlinien-Ergebnisse.

## 5. Das Dateilayout {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← Architekturüberblick
├── mod.vr                    ← Modul-Aggregator
├── core_term.vr              ← CoreTerm-Induktivtyp (spiegelt proof_checker::Term)
├── context.vr                ← Context (de-Bruijn-indizierter Typ-Stack)
├── judgment.vr               ← Γ ⊢ t : T Urteil (Wohlgetyptheit)
├── soundness.vr              ← Top-Level-Korrektheits-Lemma
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← Lemma-Überblick
    ├── mod.vr                ← Lemma-Aggregator
    ├── beta.vr               ← β-Konfluenz (Newmans Lemma)
    ├── eta.vr                ← η-Konfluenz
    ├── sub.vr                ← Subtyping Refl/Trans
    ├── subst.vr              ← Substitutions-Lemma
    └── cartesian.vr          ← Cartesische Abgeschlossenheit von Kontexten
```

Jede Datei ist von Hand lesbarer Verum-Quellcode.

## 6. Ausführlichkeit pro Regel — ausgearbeitetes Beispiel `K-Var` {#6-per-rule-verbosity-k-var-worked-example}

Eine repräsentative Datei (`rules/k_var.vr`) liefert:

- Das Urteil: `Γ ⊢ Var(n) : Γ[n]` für einen wohlgeformten Kontext.
- Die Verum-Kodierung `introduce_var` (definiert in `judgment.vr` und
  re-exportiert von `rules/k_var.vr`), die `Maybe<Derivation>` zurückgibt —
  eine Variablenableitung bei erfolgreichem Nachschlagen und andernfalls `None`.
- Das arithmetische Indexgrenzen-Korrektheitstheorem `k_var_sound`
  (`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`),
  annotiert mit `@verify(formal)` und `@kernel_discharge("kernel_var_strict")`
  und eingelöst über `proof by auto;`.

Jede der 10 Regeldateien hat dieselbe Struktur — Urteil +
Kodierung + Lemma + Einlösung oder Admit. Auditoren lesen die Datei
durchgehend ohne externe Abhängigkeiten.

## 7. Das Bootstrap-Roster lesen {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json` listet für jeden Manifest-Eintrag
Regelname, Lemma-Symbol, Quelldatei und Bootstrap-Status auf. Zeilen, die als
`discharged_by_framework` klassifiziert sind, enthalten außerdem den lokalen Lemma-Pfad,
den Framework-Bezeichner und das Upstream-Zitat. Das Audit prüft das Roster gegen die
Quelldateien. Die Prüfung des zitierten Beweises und seiner Entsprechung zur
Bootstrap-Regel erfordert separate Evidenz.

## 8. Warum ein separates Verum-seitiges Spiegelbild {#8-why-a-separate-verum-side-mirror}

Das Spiegelbild legt die beabsichtigten Urteile, ihre Abhängigkeiten und ihre
Darstellung auf Quellebene offen. Es unterstützt Manifest-Drift-Prüfungen und bietet
eine Schnittstelle für einen künftigen ausführbaren Verum-Checker.

Das bestehende Differenzial-Gate vergleicht den direkten und den NbE-Algorithmus;
sein Bootstrap-Slot fügt Prüfungen auf dem Manifest des Spiegelbilds hinzu und nutzt dabei das
direkte Urteil weiter. Dies ist eine nützliche Audit-Infrastruktur mit einer klaren Grenze,
kein Beleg dafür, dass bereits eine zweite Implementierung in Verum läuft.

## 9. Querverweise {#9-cross-references}

- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — die dreischichtige
  Regelarchitektur.
- [Drei-Kernel-Architektur](./two-kernel-architecture.md) —
  die Differenzialschicht, in der `kernel_v0` als dritter
  algorithmischer Slot (Algorithmus C) registriert ist.
- [Reflexionsturm](./reflection-tower.md) — die Meta-Korrektheitsschicht
  über den Kernels.
- [Korrektheits-Gates](./soundness-gates.md) — die Formalisierung auf
  Prädikatebene.
- [Audit-Protokoll](../architecture-types/audit-protocol.md) —
  die Gates `--kernel-v0-roster` und `--soundness-iou`.
