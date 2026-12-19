---
sidebar_position: 5
title: "Kernel-Modulkarte — Inventar der vertrauenswürdigen Infrastruktur"
description: "Jedes Modul im Crate `kernel`, seine Funktion, welches Vertrauen es trägt und wie die Audit-Gates es verwenden."
slug: "/de/docs/verification/kernel-module-map"
locale: "de"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "db02cf88d0e0f1e6"
---

# Kernel-Modulkarte {#kernel-module-map}

Das Crate `verum_kernel` enthält Beweisprüfer (Proof Checker), Inferenzmechanismen,
Metadaten-Registries und diagnostische Audits. Die Zugehörigkeit zu diesem Crate verleiht
nicht jedem Modul Beweisautorität. Diese Karte unterscheidet ihre Rollen; eine
Vertrauensprüfung muss dem jeweiligen Zulassungspfad folgen, den ein Zertifikat nutzt.

Einen Überblick über die geschichtete Architektur finden Sie unter
[Vertrauenswürdiger Kernel](./trusted-kernel.md). Informationen zu den Audit-Gates, die
diese Module verwenden, finden Sie unter
[Audit-Protokoll](../architecture-types/audit-protocol.md).

---

## Einen Typisierungskontext in Verum inspizieren {#inspecting-a-typing-context-in-verum}

In der Standardbibliothek besitzt `core.verify.kernel_soundness.judgment.Context` eine geordnete Sequenz von Namens- und Typbindungen. Erstellen Sie einen leeren Kontext mit `Context.new()` und erweitern Sie ihn mit `bind`. Wenn zwei Bindungen denselben Namen teilen, leiht sich `context_lookup` den jüngsten Typ aus. Ein fehlender Name liefert `Maybe.None`. `context_length` zählt jede Bindung, einschließlich verdeckter (shadowed) Bindungen. Verwenden Sie `core_term_head`, um die äußere Form eines ausgeliehenen Terms zu inspizieren, während der Kontext seine Nutzlast behält.

## 1. Vertrauensschicht A — der irreduzible Kern {#1-trust-layer-a-the-irreducible-core}

Das Minimum, dem für die Korrektheit (Soundness) vertraut werden muss:

| Modul | Rolle |
|-------|-------|
| `proof_checker` | Substitutionsbasierter Π/Σ/Id-Prüfer: bidirektionales `infer` / `check`, Universumsbehandlung, Fuel-begrenztes `whnf` und vermeidungsfreie (capture-avoiding) Substitution. |
| `proof_checker_nbe` | Normalization-by-Evaluation-Prüfer mit Closures und ebenenindizierter Quotation. Siehe [Differenzialtests](./two-kernel-architecture.md) für Übereinstimmungsprüfungen bei bereitgestellten Urteilen (Judgments). |
| `kernel_registry::KernelV0Kernel` | Manifestgesteuerter Bootstrap-Verifizierer. Strukturelle Prüfungen, deklarierte Footprints und intrinsische Diagnosen ersetzen nicht das Replay eines nativen Beweisterms. |
| `proof_checker_meta` | Universums-Lift-Operationen, einschließlich `shift_universes` und `shift_universes_in_context`. Eine Termtransformation begründet kein Theorem zur Selbstkonsistenz. |
| `support` | Die gemeinsame CoreTerm-Normalisierer-Familie (`normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives` über einen durch `NORMALIZE_STEP_LIMIT` begrenzten Treiber), capture-avoiding `substitute`, `definitional_eq` / `definitional_eq_with_axioms`, die kubischen Face-/Intervall-Marker (`is_face_top` / `is_face_bot` / `is_interval_one`) sowie die SMT-Zertifikat-Replay-Oberfläche (`replay_smt_cert` / `replay_smt_cert_with_obligation`). Nicht Schicht-A-vertrauenswürdig im Π/Σ/Id-Sinne — aber Schicht-A-vertrauenswürdig für **jede** weitergehende Kernel-Regel, die einen Normalisierer verwendet. |
| `term` | Der Datentyp `CoreTerm` — Beweisterm-Repräsentation. 31 Konstruktoren, die Π/Σ + Kubisch (PathTy/Refl/PathOver/HComp/Transport/Glue) + Verfeinerung + Quotient (Quotient/QuotIntro/QuotElim) + Induktiv (Inductive/Elim) + SMT-Beweis + Framework-Axiom + Diakrisis (EpsilonOf/AlphaOf/ModalBox/ModalDiamond/ModalBigAnd/Shape/Flat/Sharp) abdecken. |
| `ctx` | Typisierungskontext (`Context`) + Framework-Axiom-Attribuierung (`FrameworkId`). Oberfläche: `extend` / `lookup` / `depth`; jedes registrierte Axiom trägt eine `FrameworkId`, sodass `verum audit --framework-axioms` die vollständige externe Vertrauensmenge aufzählen kann. |
| `errors` | `CheckError` / `KernelError` — die Fehleroberfläche des Kernels. |
| `verdict` | Kanonisches `VerificationVerdict`, einschließlich `StructuralOnly`. Die Aggregation bewahrt strukturelle Verpflichtungen; sie können durch Kombination mit unzusammenhängenden akzeptierten Urteilen nicht zu eingelösten Beweisen werden. |
| `canonical_battery` | Die kanonische 24-Zertifikate-Batterie — einzige Quelle der Wahrheit (Single Source of Truth), gemeinsam genutzt von `verum audit --differential-kernel` (In-Process-N-Kernel) und `--differential-lean-checker` (Rust ↔ Lean). Jedes `CanonicalCert` trägt sein eigenes `expected_outcome` (keine parallele Nachschlagetabelle). |

Der portable native Zulassungspfad in `verum_proof` verwendet den Substitutions-
und den Normalisierungsprüfer für ein exaktes Urteil. Die Quell-Zertifizierung fügt
diesem Pfad den Parser und den bereichsgebundenen (scoped) Elaborator hinzu. Andere `CoreTerm`-Regeln, Solver-Adapter
und Bootstrap-Manifeste unterliegen eigenen Vertrauensverpflichtungen; das Zitieren eines
nativen Prüfers belegt nicht die Korrektheit dieser Adapter.

---

## 2. Vertrauensschicht B — die Differenzial- und Registry-Schicht {#2-trust-layer-b-the-differential-and-registry-layer}

| Modul | Rolle |
|-------|-------|
| `differential` | Differenzial-Kernel-Test-Harness — führt jedes Zertifikat durch jeden registrierten Kernel aus. |
| `differential_fuzz` | Eigenschaftsbasierter Mutations-Fuzzer über die Kernel-Registry (Mutationsgrammatik mit 11 Varianten). |
| `kernel_registry` | N-Kernel-Registry-Trait `KernelChecker` (`name` + `description` + `verify`) + `KernelV0Kernel` (Algorithmus C) + `verify_all`-Aggregator, der ein `AgreementVerdict` erzeugt. |

Diese Module machen das Vertrauen in die *Kernel-Implementierung* zur Audit-Zeit sichtbar
(`verum audit --differential-kernel{,-fuzz}`).

---

## 3. Vertrauensschicht C — die Audit-Registry & Meta-Korrektheit {#3-trust-layer-c-the-audit-registry-meta-soundness}

| Modul | Rolle |
|-------|-------|
| `zfc_self_recognition` | Die 7-Regel-`KernelRuleId`-Audit-Registry + ZFC-Zerlegung pro Regel + unzugängliche (inaccessible) Zerlegung. |
| `reflection_tower` | Deklarierte Footprints und endliche Reflexionsdiagnosen; `StructuralOnly`, keine Beweiseinlösung ([Reflexionsturm](./reflection-tower.md)). |
| `reflection` | Reflexionsprimitive auf Meta-Ebene (Gödel-Kodierung, Term-Reflexion). |
| `godel_coding` | Gödel-Nummerierung für Beweismanipulation auf Meta-Ebene. |
| `proof_checker_meta` | Universumsverschiebender Wrapper; seine exakten Term- und Kontexttransformationen erfordern eigene Prüfungen. |

Diese Module organisieren die beabsichtigte Metatheorie und ihre Diagnosen. Eine
endliche Stichprobe, ein deklarierter Kardinalzahl-Footprint oder ein Literaturverweis ist kein
Beweis für das genannte mathematische Theorem. Insbesondere begründet diese Registry
keinen Weg an Gödels Unvollständigkeitssätzen vorbei.

---

## 4. Architekturtypsystem (ATS-V) {#4-architectural-type-system-ats-v}

| Modul | Rolle |
|-------|-------|
| `arch` | Sechs Architekturprimitive auf oberster Ebene — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape` (Kompositionsrelationen liegen in `arch_composition`, MSFS-Stratum-Klassifikation in `MsfsStratum`). |
| `arch_parse` | `@arch_module(...)`-benannte-Argumente → `Shape`-Parser. |
| `arch_phase` | Die Architektur-Typprüfungsphase — die in die Compiler-Pipeline eingebundene Architektur-Typprüfungsphase. |
| `arch_anti_pattern` | Der 40-Muster-Anti-Pattern-Katalog (AP-001..AP-040) mit stabilen RFC-Fehlercodes. |
| `arch_composition` | Kompositionsalgebra `Shape ⊗ Shape`. |
| `arch_corpus` | Cog-übergreifende Korpus-Invarianten (Zyklen-Erkennung, transitive Lebenszyklus-Regression). |
| `arch_mtac` | Primitive des Modal-Temporalen Architekturkalküls (Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_counterfactual` | Kontrafaktische Reasoning-Engine + Metrik-Extraktion. |
| `arch_adjunction` | Adjunktions-Analysator für Refactorings (4 kanonische Adjunktionen). |
| `arch_yoneda` | Yoneda-Äquivalenzprüfer gemäß ATS-V-Spezifikation §20.7. |
| `arch_capability_inference` | Capability-Ontologie — Primitiv-Aufruf → `Capability`-Resolver, der `PhaseInputs.inferred_used_capabilities` speist (AP-001 CapabilityEscalation). |
| `arch_transitive` | Transitive Peer-Graph-Traversierung für mehrstufige ATS-V-Prüfungen (AP-019 FoundationDowngrade usw.). |

Die Oberflächendokumentation finden Sie unter
[Architektur als Typen](../architecture-types/index.md).

---

## 5. Verifikationsziele & Dispatcher {#5-verification-goals-dispatchers}

| Modul | Rolle |
|-------|-------|
| `verification_goal` | Vereinheitlichter Typ `VerificationGoal` — die einheitliche Verifikationsoberfläche für Funktionsverträge, Theorem-Propositionen und Verfeinerungstyp-Prädikate. |
| `separation_logic` | Heap-bewusste Separationslogik-Primitive — die Verifikationsoberfläche für zustandsbehaftete Programme ([Separationslogik](./separation-logic.md)). |
| `cert` | Schema-versionierter Umschlag `SmtCertificate`, der einen Backend-spezifischen Beweis-Trace plus Verpflichtungs-Hash trägt; der Mechanismus, der Z3 / CVC5 / E / Vampire / Alt-Ergo **aus der TCB nimmt** — ein fehlerhafter Beweis eines fehlerhaften Solvers scheitert beim Replay, statt in akzeptierte Theoreme durchzusickern. |
| `intrinsic_dispatch` | Intrinsischer Diagnose-Dispatch. Berechnete Flags und Zitate liefern strukturelle Evidenz; sie beweisen nicht das durch eine Annotation benannte Theorem. |
| `inductive` | Registrierung induktiver Typen + Strict-Positivity-Walker (`K-Pos`). |
| `infer` | Typinferenz-Maschinerie für die erweiterte Kernel-Oberfläche. |

---

## 6. Kategorielle Infrastruktur {#6-categorical-infrastructure}

Ein wesentlicher Teil des Kernels liefert ∞-kategorielle Primitive,
die von den Beweiskorpora genutzt werden. Jedes Modul entspricht einer benannten
mathematischen Struktur:

| Modul | Mathematische Struktur |
|-------|------------------------|
| `adjoint_functor` | Adjungierter-Funktoren-Satz (HTT 5.5.2.9 / Special AFT) — algorithmische V0-Kernel-Regel zur Konstruktion adjungierter Paare L ⊣ R aus Lösungsmengenbedingungen. |
| `cartesian_fibration` | Cartesische / coCartesische Faserungen (HTT 3.1) + Straightening / Unstraightening (HTT 3.2.0.1) — algorithmische Kernel-Regeln. |
| `cofibration` | Kubischer Kofaserungskalkül — Intervall-Subsumption + Face-Formel-Algebra (M-VVA-FU Sub-2.4-cubical). |
| `factorisation` | Faktorisierungssysteme auf (∞,1)-Kategorien — algorithmische V0-Kernel-Regel (HTT 5.2.8). |
| `grothendieck` | ∞-Grothendieck-Konstruktion (HTT 5.1.4) — algorithmische Kernel-Regel. |
| `infinity_category` | Native (∞,n)-kategorielle Kernel-Infrastruktur. |
| `infinity_topos` | (∞,1)-Topos-Infrastruktur — algorithmische Kernel-Regel (Lurie HTT 6.1). |
| `limits_colimits` | Limites und Kolimites in (∞,1)-Kategorien — algorithmische Kernel-Regel (HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Pronks Bikategorie der Brüche (Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | Reflektive Unterkategorien (HTT 5.2.7) — algorithmische Kernel-Regel. |
| `truncation` | n-Trunkierung τ_{≤n} für (∞,1)-Kategorien — algorithmische V0-Kernel-Regel (HTT 5.5.6). |
| `universe_ascent` | Kategorielle Kohärenz-Kernel-Regel `K-Universe-Ascent` + `UniverseTier` — verifiziert, dass Anwendungen des Meta-Klassifikators `M_stack(α)` die Universumshierarchie korrekt aufsteigen. |
| `whitehead` | Whitehead-Kriterium für (∞,n)-Äquivalenz — algorithmische V0-Kernel-Regel (HTT 1.2.4.3 verallgemeinert). |
| `yoneda` | Yoneda-Einbettung + ∞-Kan-Erweiterungen — algorithmische Kernel-Regeln. |

Diese Module zitieren die veröffentlichte mathematische Literatur; ihr
Inhalt wird unter `@framework(...)`-Markern zugelassen, die für das
[Framework-Axiom-Audit](./framework-axioms.md) sichtbar sind.

---

## 7. Korrektheitsadapter {#7-soundness-adapters}

| Modul | Rolle |
|-------|-------|
| `axiom` | Konstruktor `CoreTerm::Axiom` — der einzige Pfad von einem externen Zitat in einen vom Kernel prüfbaren Term. |
| `framework_citation` | `@framework(name, "...")` → Datenschicht `FrameworkCitation` + Manifest-Sammler. |
| `accessibility` | Adámek-Rosický 1.26 — algorithmischer λ-filtrierter Kolimes-Abschluss κ-zugänglicher Kategorien (der zweite tragende MSFS-Drehpunkt nach der HTT-5.1.4-Grothendieck-Konstruktion; entsperrt MSFS §6.1 β-Teil Schritt 4 und die AR-AFT-basierte Lemma-10.3-(ι, r)-Konstruktion). |
| `foundation_profile` | Das Enum `FoundationProfile` — 10 Varianten über die ZFC-Familie (`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), die MLTT-Familie (`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical` und `Cic`. Steuert die korpusweise Grundlagenklassifikation + Audit-Filterung. |
| `foreign_system` | Das Enum `ForeignSystem` — einzige Quelle der Wahrheit für die 7 externen Beweissysteme, in die Verum exportiert bzw. gegen die es erneut prüft (`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`). |
| `diakrisis_bridge` | Zeichnet explizit angenommene Brückenergebnisse in einem `BridgeAudit` für Konsumenten der Round-Trip- und Kohärenz-Hilfsfunktionen auf. |
| `eps_mu` | Prüft Bedingungen auf bereitgestellten Artikulations- und Vollzugstermen (Enactment). Der allgemeine τ-Zeuge bleibt eine Brückenannahme. Das Schema-Inventar lässt die allgemeine Typisierungsregel `K_Eps_Mu` daher aus. |
| `depth` | M-Iterationstiefen-Zeugen für die Verfeinerungsfamilie — sowohl `m_depth` (endlichwertig, Diakrisis T-2f*, genutzt vom Basis-`K-Refine`) als auch `m_depth_omega` (ordinalwertig über Cantor-Normalform-Präfix unterhalb ε₀, Theorem 136.T transfinite Stratifikation, genutzt von `K-Refine-omega`). |

### 7a. Das Submodul `soundness/` {#7a-the-soundness-submodule}

Das Submodul `soundness/` enthält Regelmodell-Emitter für externe
Beweisassistenten. Diese sind von der nativen Quell-Zertifizierung getrennt. Ein generiertes
Modell kann seine eigenen Typisierungsregeln annehmen, ein Ergebnis postulieren oder eine Aussage
über eine vereinfachte Repräsentation beweisen; die Akzeptanz durch einen externen Beweiser allein
belegt weder die Korrektheit (Soundness) der Verum-Implementierung noch die Entsprechung
zu einem ursprünglichen Korpus-Theorem. Zu den Modulen gehören:

| Modul | Rolle |
|-------|-------|
| `soundness::mod` | Besitzt das kanonische Regelstatus-Inventar, registrierte IOU-Annahmen und Drift-Prüfungen. Zeichnet native Zurückweisungen und fehlende Modellurteile getrennt auf. |
| `soundness::lean` | Gibt die unterstützten abstrakten `Typing`-Schemata und ihre Konstruktorbeweise in Lean aus. |
| `soundness::coq` | Gibt die unterstützten abstrakten `Typing`-Schemata und ihre Konstruktorbeweise in Coq aus. |
| `soundness::isabelle` | Gibt einen Beweis für das strukturelle Fragment aus, das Variablen, Universen, abhängige Funktionen und abhängige Paare abdeckt. |
| `soundness::agda` | Gibt ein Regelinventar in Cubical Agda aus. Das Artefakt zeichnet Zitate und Auslassungen auf und liefert keine Typisierungsbeweise. |
| `soundness::discharge_status` | Definiert das separate `DischargeStatus`, das von den Bootstrap- und Codegen-Attestationsmanifesten verwendet wird. |
| `soundness::kernel_v0_manifest` | Die Verifizierertabelle des `kernel_v0`-Manifests (10 Bootstrap-Regeln: K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | Abhängigkeitsauflösungs-Walker. Meldet `dependencies_resolved` getrennt von `proof_status` und `unverified_theorems`; führt keine Typprüfung von Beweisanwendungen durch. |
| `soundness::corpus_export` | Korpus-Serialisierer pro Grundlage (Foundation). |
| `soundness::expr_translate` + `soundness::proof_body_translate` | AST → grundlagenspezifische Ausdrucks- / Taktikskript-Übersetzer. |

`verum audit --trust-extension-report` klassifiziert die Regeln in
`canonical_rules()` als `Proved`, `UnverifiedFrameworkReference`,
`Admitted`, `Unsupported` oder `ModelUnavailable`. Die Klassifikation `Proved`
betrifft das abstrakte Regelschema. [Framework-Axiome](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. Codegen-Attestation {#8-codegen-attestation}

| Modul | Rolle |
|-------|-------|
| `codegen_attestation` | Pro-Pass-Kernel-Einlösungsmanifest für Codegen (Simulationstheoreme im CompCert-Stil). |

Das Audit-Gate `verum audit --codegen-attestation` durchläuft die
Pro-Pass-Invariante jedes Codegen-Passes.

---

## 9. Taktik- + Beweisinfrastruktur {#9-tactic-proof-infrastructure}

| Modul | Rolle |
|-------|-------|
| `tactic_elaborator` | Taktik-zu-Beweisterm-Elaboration — verbindet Verum-Beweiskörper (`proof { ... }`-Blöcke) über `CoreTerm` mit vom Kernel prüfbaren `Certificate`-Werten. |
| `tactics_industrial` | Taktik-Infrastruktur in Industriequalität — Produktionstaktiken (`lia` / `decide` / `induction` / `congruence` / `eauto` / …), die Teilziele mittels Entscheidungsverfahren oder struktureller Rekursion schließen, **nicht** durch SMT-Delegation. |
| `proof_tree` | `KernelProofNode` + Phase-2-Beweisbaum-Replay-Fundament für die Verarbeitung von Z3 `(proof …)` und CVC5 ALETHE-Beweisformaten. |
| `proof_view` | Interaktiver Beweiszustands-Explorer — aktuelle Oberfläche zum schrittweisen Durchgehen des Inferenzbaums des Kernels. |
| `mechanisation_roadmap` | Die Manifeste der HTT- + Adámek-Rosický-Mechanisierungs-Roadmap — algorithmische V0-Kernel-Regel, die den Pfad von zitierten Admits zu vollständig vom Kernel geprüften Einlösungen festschreibt. |

---

## 10. Round-Trip + Formatübergreifend {#10-round-trip-cross-format}

| Modul | Rolle |
|-------|-------|
| `round_trip` | Vergleicht bereitgestellte Terme durch strukturelle und kanonische Form-Operationen. `check_round_trip_v2` zeichnet die verwendeten Brückenannahmen auf. Das Schema-Inventar lässt die allgemeine Typisierungsregel `K_Round_Trip` aus. |
| `cross_format_gate` | Formatübergreifendes hartes CI-Gate — Abdeckungsmatrix, die verfolgt, welche Beweise in welchen Beweiser exportiert werden, und Lücken an die Audit-Pipeline meldet. |

Diese Module zeichnen Übersetzungs- und Abdeckungsprüfungen auf. Die öffentliche
Zulassungsgrenze für den [Beweisexport](./proof-export.md) bleibt separat: Ein verlustbehafteter
Export eines fremden Theorems wird zurückgewiesen, statt als Zertifikat ausgegeben zu werden.

---

## 11. Leistung + Caching {#11-performance-caching}

| Modul | Rolle |
|-------|-------|
| `normalize_cache` | `NormalizeCache` — DashMap-Memo für `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives`, geschlüsselt nach einem stabilen strukturellen Hash; der `definitional_eq`-Fast-Path. |
| `ordinal` | Native Ordinalzahlarithmetik für den Kernel — Cantor-Normalform mit Große-Kardinalzahl-Erweiterungen; verwendet von der Modaltiefen-Maschinerie (`depth::m_depth_omega`) und dem Reflexionsturm. |

(`support` war zuvor hier aufgeführt; es befindet sich nun in Schicht A —
der vereinheitlichte `normalize_core`-Treiber macht es für
jede Kernel-Regel, die einen Normalisierer verwendet, tragend.)

---

## 12. Der Bibliotheks-Einstiegspunkt {#12-the-library-entry-point}

| Modul | Rolle |
|-------|-------|
| `lib` | Die `lib.rs` des Crates — re-exportiert die öffentliche API plus Integrationscode (die Konstante `KERNEL_RULE_NAMES`, der öffentliche API-Re-Export `KernelProofNode`, die Hilfsfunktion `record_inference` usw.). |

---

## 13. Zusammenfassung der Modulanzahl {#13-module-count-summary}

```
Schicht A — irreduzibler Kern          : 10 Module
Schicht B — Differenzial / Registry     :  3 Module
Schicht C — Meta-Korrektheit            :  4 Module (enthält proof_checker_meta)
ATS-V                                   : 12 Module (inkl. arch_capability_inference + arch_transitive)
Verifikationsziele / Dispatcher         :  6 Module
Kategorielle Infrastruktur              : 14 Module
Korrektheitsadapter                     :  8 Module + Submodul soundness/ (12 Dateien)
Codegen-Attestation                     :  1 Modul
Taktiken / Beweisbaum                   :  5 Module
Round-Trip / Formatübergreifend         :  2 Module
Leistung / Caching                      :  2 Module
Bibliotheks-Einstiegspunkt              :  1 Modul (lib.rs)
                                        ─────
                                          79 Dateien insgesamt
```

Der irreduzible Kern der Schicht A (`proof_checker.rs` + der unterstützende
Treiber `support.rs`, den jede Kernel-Regel für Normalisierung und
definitorische Gleichheit nutzt) ist die für Auditoren lesbare
vertrauenswürdige Basis. Alles andere zitiert entweder Schicht A oder konsumiert
deren Ausgabe. `cargo test -p verum_kernel --lib` sichert eine umfangreiche
Lib-Test-Suite sowie Integrationstests gegen diese Grenze ab.

---

## 14. Querverweise {#14-cross-references}

- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — die dreischichtige
  Regelarchitektur.
- [Drei-Kernel-Architektur](./two-kernel-architecture.md) — Schicht B.
- [Reflexionsturm](./reflection-tower.md) — Schicht C.
- [Separationslogik](./separation-logic.md) — die Benutzerschnittstelle
  des Moduls `separation_logic`.
- [Framework-Axiome](./framework-axioms.md) — das Zitatinventar,
  das `framework_citation` nutzt.
- [Architektur als Typen](../architecture-types/index.md) — die
  `arch_*`-Module.
- [Audit-Protokoll](../architecture-types/audit-protocol.md) —
  die Gates, die all das oben Genannte konsumieren.
