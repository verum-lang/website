---
sidebar_position: 32
title: verify
description: "Erstklassige Verifikations-API für Benutzercode — compilerinterne Verifikation als ergonomische Typen, Makros und Abfragen in Verum-Programme einbetten."
status: regression-only
locale: "de"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/de/docs/stdlib/verify"
---

# `core.verify` — Einbettungs-API für die Verifikation {#core-verify-verification-embedding-api}

`core.verify` ist der benutzerseitige Einstiegspunkt zur Einbettung von
Verifikation in Verum-Programme. Es bildet das Standardbibliotheks-Gegenstück
zur internen Verifikationspipeline des Compilers (SMT-Dispatch,
Beweisextraktion, Kernel-Replay, Zertifikatsexport).

## Designphilosophie {#design-philosophy}

Die Verifikationspipeline gehört dem Compiler; dieses Modul stellt darauf
aufbauend eine schlanke, ergonomische API bereit, sodass Benutzercode:

1. **Verifikation auf Wertebene aufrufen kann** — `assert_verified!(x > 0)`
   prüft zur Kompilierzeit unter `@verify(proof)`-Semantik.
2. **Zeugen für den Verifikationsstatus in Typen mitführen kann** —
   `Verified<T>`- / `Proven<P>`-Annotationen kodieren „für diesen Wert wurde
   bewiesen, dass er P erfüllt“.
3. **Die aktuelle Verifikationsstufe / -strategie abfragen kann** —
   Bibliothekscode, der sich auf Beweisebene anders verhalten soll als auf
   Laufzeitebene, kann darauf verzweigen.
4. **Verifikationsdirektiven an Wertpositionen anheften kann** —
   `@verify(strategy)` / `@trigger(pattern)` / Attribute, die aus
   Benutzercode heraus zusammensetzbar sind.

## Aufbau {#layout}

| Datei | Inhalt |
|---|---|
| `mod.vr` | Re-Exporte + benutzerseitige Oberfläche |
| `level.vr` | Enumeration `VerificationLevel` + stufenbewusste Prädikate |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + Policy-Dispatch und Ergebnisprädikate |
| `certificate.vr` | Beweiszertifikate (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | Prüfungen der Implementierungskohärenz (Überlappung, Orphan-Regel) |
| `kernel_v0/` | Deklarationen der Bootstrap-Regeln und geprüfte Herleitungskonstruktoren |
| `kernel_soundness/` | Meta-Theorem-Register — Korrektheitsbeweise der Kernel-Regeln selbst |
| `codegen_soundness/` | Meta-Theorem-Register — Korrektheitsbeweise der Codegen-Durchläufe |
| `separation_soundness/` | Meta-Theorem-Register — Korrektheit der Separationslogik |
| `kernel_self_soundness/` | Meta-Theorem-Register — Selbstkorrektheit des Kernels |
| `proof_term_examples/` | Korpus kanonischer Beweisterme |

## Verifikationsstufen {#verification-levels}

```verum
// Zwölf Stufen auf einer einzigen Ordinalleiter, nicht vier. Es gibt kein `Off`:
// `Runtime` (ν = 0) ist die Untergrenze und prüft dennoch — dynamisch.
public type VerificationLevel is
    | Runtime          // ν = 0     — dynamische Prüfung
    | Static           // ν = 1     — Datenfluss / CBGR / Const-Folding
    | Fast             // ν = 2     — begrenzter Einzel-Solver-SMT
    | Formal           // ν = ω     — vollständiges SMT-Portfolio
    | Proof            // ν = ω+1   — Taktikbeweis + erneute Kernel-Prüfung
    | Thorough         // ν = ω·2   — formal + Invarianten-Verpflichtungen
    | Reliable         // ν = ω·2+1 — gründlich + Solver-übergreifende Übereinstimmung
    | Certified        // ν = ω·2+2 — zuverlässig + Zertifikatsexport
    | CoherentStatic   // ν = ω·2+3 — α-Zertifikat + symbolische ε-Zusicherung
    | CoherentRuntime  // ν = ω·2+4 — α-Zertifikat + Laufzeit-ε-Monitor
    | Coherent         // ν = ω·2+5 — bidirektionale α/ε-Prüfung
    | Synthesize;      // ν ≤ ω·3+1 — inverse Suche über 𝔐
```

`Refinement` und `Termination` sind keine Stufen — die Verfeinerungsprüfung
erfolgt ab `Static` aufwärts, und Terminierungsverpflichtungen treten ab
`Thorough` hinzu.

Die Stufe wird auf Manifestebene festgelegt (`[verification].level = "proof"`).
Es gibt kein `current_level()`, um sie aus Benutzercode zurückzulesen; stattdessen
bietet `core.verify.level` eine Reihe von Prädikaten über einen Stufenwert, der
einer Bibliothek ÜBERGEBEN wird:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // die Ordinalzahl,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // als ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` gibt `true` für `Runtime` und `Static` zurück.
`Fast`, `Formal`, `Proof` sowie alle weiteren Beweis- oder Kohärenzstrategien
erfordern einen erfolgreichen Beweis. `is_stricter_than` vergleicht die
Ordinalränge; verwenden Sie `evaluate_attempt`, um zu entscheiden, was ein
bestimmtes Beweisergebnis zulässt.

## Zeugen auf Typebene {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` kodiert „ein nachweislich `> 0` geltender `Int`“.
Der Zeuge wird über `try_verify` konstruiert, was unter `@verify(proof)` an
das SMT-Backend delegiert. Programme, die `Verified<...>`-Argumente
entgegennehmen, können redundante Laufzeitprüfungen ÜBERSPRINGEN, weil der Typ
die Eigenschaft bezeugt.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` ist ein Phantom-Zeuge dafür, dass für `P` ein Beweis vorliegt. Der
zugrunde liegende Beweisterm wird im Zertifikatscache gespeichert; `proof_term`
stellt ihn zur weiteren Komposition wieder her; `replay` prüft ihn erneut gegen
den vertrauenswürdigen Kernel, ohne den SMT-Solver noch einmal zu durchlaufen.

## API für Verifikationsversuche {#verification-attempt-api}

```verum
// Was der BEWEISER gefunden hat:
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// Was der COMPILER damit tun soll. Nicht generisch und kein Bericht
// über den Beweis — sondern die Entscheidung.
public type VerificationOutcome is
    | ElideCheck                    // bewiesen; Laufzeitprüfung weglassen
    | EmitRuntimeCheck              // nicht bewiesen; Prüfung beibehalten
    | FallbackWithWarning(Text)     // nicht bewiesen; beibehalten und melden
    | HardFail(Text);               // nicht bewiesen, und die Stufe verbietet das

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Diese Typen und Funktionen stehen über `core.verify` und `core.verify.attempt`
zur Verfügung. `ProofAttempt` protokolliert das Ergebnis des Beweisers;
`evaluate_attempt` bildet dieses Ergebnis zusammen mit der übergebenen Stufe auf
ein Resultat ab.

| Stufe | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| Alle anderen Strategien, einschließlich `Fast` und Kohärenzmodi | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Ein fehlgeschlagener Beweis behält den übergebenen Grund bei. Ein nicht
versuchter Beweis erhält eine Diagnose, die erklärt, dass kein Solver-Versuch
stattgefunden hat. Diese Policy-Funktion ruft weder einen Solver auf noch prüft
sie einen Beweis; Aufrufer übergeben das Versuchsergebnis.

## Kohärenz {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Diese Funktionen spiegeln die Kohärenzdurchsetzung des Compilers wider und
werden für Werkzeuge (Lint-Regeln, IDE-Integration) bereitgestellt, die auf
dieselben Register zugreifen müssen.

## Zertifikatscache {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

Zertifikate werden über den Hash ihres Beweisterms inhaltsadressiert und für
die Archivierung sowie das maschinenübergreifende Beweis-Replay serialisiert.
`load_certificate + Proven::replay` ist der kanonische Weg, einen Beweis zur
Bereitstellungszeit erneut zu verifizieren, ohne den SMT-Solver noch einmal
auszuführen.

## Status {#status}

| Datei | Status | Hinweise |
|---|---|---|
| `mod.vr` | **undocumented** | Re-Exporte — noch keine Konformitätssuite |
| `level.vr` | **regression-only** | stufenbewusste Prädikate — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **undocumented** | `attempt_verify` stabil; Retry-Helfer noch offen — noch keine Konformitätssuite |
| `certificate.vr` | **undocumented** | vollständiges Speichern/Laden + Inhaltsadressierung — noch keine Konformitätssuite |
| `coherence.vr` | **unverified** | Überlappungs- + Orphan-Prüfung — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **unverified** | Bootstrap-Regelmodell mit opaken Herleitungen — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **unverified** | Meta-Theorem-Register (alle Korrektheitsbeweise registriert) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **undocumented** | Meta-Theorem-Register — noch keine Konformitätssuite |
| `separation_soundness/` | **undocumented** | Meta-Theorem-Register — noch keine Konformitätssuite |
| `kernel_self_soundness/` | **undocumented** | Selbstkorrektheitsbeweise — noch keine Konformitätssuite |
| `proof_term_examples/` | **undocumented** | kanonischer Korpus — noch keine Konformitätssuite |

## Referenzen auf Compiler-Seite {#compiler-side-reference}

`core.verify` stellt ergonomische Typen und Makros über der
Verifikationspipeline des Compilers bereit. Die Pipeline selbst ist implementiert
in:

  * `crates/verum_smt/` — solver-agnostischer formaler Verifikations-Dispatch
  * `crates/verum_kernel/` — minimaler vertrauenswürdiger Kernel für Beweis-Replay
  * `crates/verum_verification/` — Erzeugung von Verifikationsbedingungen (VCs), Kernel-Orchestrierung
  * `crates/verum_compiler/src/phases/verification_phase.rs` — Pipeline-Integration

Siehe `docs/verification/` für die Spezifikation; `core.verify` ist die zur
Laufzeit bzw. auf Bibliotheksebene sichtbare Projektion dieser Pipeline.