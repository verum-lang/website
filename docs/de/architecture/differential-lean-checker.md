---
sidebar_position: 11
title: Differentieller Lean-Checker
description: "Zertifikat-für-Zertifikat-Übereinstimmungs-Gate zwischen Verums Trusted-Base-Kernel und einer unabhängigen ausführbaren Lean-Datei (`verum_replay_checker`). Eine kanonische Batterie aus 24 Zertifikaten wird durch beide ausgeführt; die Urteile pro Zertifikat müssen übereinstimmen. Wo das Tri-Prover-Replay die metatheoretische Form des Korrektheitsexports prüft, prüft dieses Gate den operationalen Kernel – dieselben Akzeptanz-/Ablehnungsurteile wie bei einer Neuimplementierung."
locale: "de"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "af94458ade3c550b"
slug: "/de/docs/architecture/differential-lean-checker"
---

# Differentieller Lean-Checker {#differential-lean-checker}

> Status: tragendes CI-Gate. Die kanonische 24-Zertifikate-Batterie wird bei
> jedem Release sowohl durch den Trusted-Base-Kernel als auch durch den Lean
> ReferenceChecker ausgeführt; eine Nichtübereinstimmung der Urteile bei einem
> einzelnen Zertifikat lässt das Audit fehlschlagen.

## 1. Warum dieses Gate existiert {#1-why-this-gate-exists}

Das Schema-Audit prüft das deklarierte Regelverzeichnis und exportiert abstrakte
Typisierungsurteile. Lean und Coq können die unterstützten Regelschemata
wiedergeben (Beweis-Replay). Isabelle prüft das strukturelle Fragment. Agda
zeichnet das Verzeichnis auf.
[Verifikation mit externen Beweisern](./external-prover-verification.md)

Der differentielle Checker fragt, ob der native Checker und sein Lean-Gegenstück
dasselbe Zertifikat akzeptieren oder ablehnen.

Ein Fehler in einem der beiden Kernel, der nicht als metatheoretische
Formabweichung sichtbar wird – ein falscher De-Bruijn-Shift, ein übersehener
Eta-Fall, eine fehlerhafte Substitution, ein Off-by-one-Fehler in der
Universumsarithmetik –, ist genau die Art von Fehler, die der Metatheorie-Checker
nicht abfangen kann. Die tragende Lösung besteht darin, **dasselbe Zertifikat
durch beide Implementierungen laufen zu lassen und die Urteile zu vergleichen**.

Das ist `--differential-lean-checker`. Siehe
[§5](#5-bug-class-this-gate-is-designed-to-catch) für die repräsentative
Fehlerklasse, die dieses Entwurfsmuster aufdeckt.

## 2. Die beiden Kernel {#2-the-two-kernels}

| Kernel | Implementierung |
|--------|-----------------|
| **Trusted-Base** | Der bidirektionale Typprüfer des Kernels über einem De-Bruijn-`Term`-Kalkül. Die Urteilsautorität. |
| **Lean-Referenz** | Unabhängige Neuimplementierung in Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) über einem strukturell identischen `Term`-ADT. Spiegelt alle vier DEFECT-Korrekturen wider (η-Vollständigkeit, Schutz vor Universumsüberlauf, WHNF-Fuel-Obergrenze, Validierung, dass der beanspruchte Typ selbst ein Typ ist). |

Die beiden Implementierungen wurden getrennt auf Basis derselben abstrakten
Spezifikation verfasst (den Typisierungsregeln in
`docs/research/proof-tree-formalization.md`, einem Dokument, das in keinem der
beiden Repositories existiert – die Spezifikation wird stattdessen von
`crates/verum_kernel/src/proof_tree.rs` getragen) – sie sollen nur dann
voneinander abweichen, wenn eine von ihnen einen Fehler aufweist.

## 3. Die kanonische 24-Zertifikate-Batterie {#3-the-24-cert-canonical-battery}

Die Batterie
(`canonical_battery` im Kernel-Crate)
wurde manuell entworfen, um jeden tragenden Kernel-Pfad abzudecken, und liegt
als Single Source of Truth im Kernel-Crate: Dieselben 24 Zertifikate
durchlaufen dieses Gate (sprachübergreifend Rust↔Lean) **und** das
prozessinterne N-Kernel-Gate
([three-kernel-differential](./three-kernel-differential.md)).
Änderungen an der Batterie erfolgen an einer einzigen Stelle; beide Gates
übernehmen die neue Abdeckung automatisch.

Sie deckt vier orthogonale Achsen ab:

### Strukturelles Fragment (die Teile, die beide Kernel akzeptieren müssen) {#structural-fragment-the-parts-both-kernels-must-accept}

| Zertifikat-ID | Term | Beanspruchter Typ | Warum |
|---------------|------|-------------------|-------|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ auf dem niedrigsten Universum |
| `univ-3-in-4` | `Universe(3)` | `Universe(4)` | T-Univ in der Turmmitte |
| `id-at-univ0` | `λ.0` | `Π Universe(0). Universe(0)` | Identität auf Typ 0 |
| `id-at-univ1` | `λ.0` | `Π Universe(1). Universe(1)` | Identität auf Typ 1 |
| `polymorphic-id-shape` | `λ. λ. 0` | `Π Universe(0). Π 0. 0` | Polymorphe Identität |
| `pi-form-univ0` | `Π Universe(0). Universe(0)` | `Universe(1)` | T-Pi-Form |
| `app-elim-correct` | `(λ.0) Universe(0)` | `Universe(0)` | T-App-Elim mit korrektem Argument |
| `nested-binders-deep4` | 4-fach verschachteltes λ | passende Π-Kette | Tiefer De-Bruijn-Shift |
| `const-function` | `λ. λ. 1` | Konstantfunktionstyp | Variablenverschattung |
| `eta-redex-via-app` | `(λ.0) (λ.0)` bei `Π U(0).U(0)` | `λ.0`-Form | η-Äquivalenz |

### Negative Fälle (die beide Kernel ablehnen müssen) {#negative-cases-both-kernels-must-reject}

| Zertifikat-ID | Grund der Ablehnung |
|---------------|---------------------|
| `univ-mismatch` | T-Univ verletzt: `Universe(0) : Universe(2)` (überspringt eine Ebene) |
| `app-on-non-function` | T-App auf eine Nicht-Funktion angewendet |
| `app-elim-domain-mismatch` | T-App-Elim mit falschem Domain-Typ |
| `unbound-var-deep` | De-Bruijn-Index jenseits der Länge von Γ |
| `claimed-not-a-type` | `claimed_type` besitzt selbst keinen Universums-Kind |

### Grenzfall-Pin-Zertifikate (Regressionsbatterie) {#boundary-pin-certs-regression-battery}

| Zertifikat-ID | Was es festpinnt |
|---------------|------------------|
| `defect-1-mirror` | Substitutions-Capture im abhängigen Codomain |
| `defect-2-univ-max-overflows` | Universumsüberlauf bei `u32::MAX` |
| `defect-2-univ-max-minus-one-ok` | Obere Turmgrenze: `MAX-1 : MAX` akzeptiert |
| `defect-3-mirror` | Pi-Einführung ohne Kind-Prüfung des Bindungstyps |
| `defect-4-claimed-is-value` | `claimed_type`-Validierung: muss selbst ein Typ sein |
| `defect-4-claimed-is-pi-of-value` | `claimed_type`-Validierung, verschachtelter Fall |

### Polymorphe / Cross-Instantiierungs-Formen {#polymorphic-cross-instantiation-shapes}

| Zertifikat-ID | Warum |
|---------------|-------|
| `polymorphic-id-applied` | Identität instantiiert bei `Universe(0)` |
| `polymorphic-id-instantiated-at-univ1` | Identität instantiiert bei `Universe(1)` |
| `nested-app-pipeline` | 3-fach verschachtelte App durch das strukturelle Fragment |

Gesamt: 24 Zertifikate. Die Batterie ist abgeschlossen unter Regression – jeder
neu gegen den Kernel gefundene Defekt fügt ein `defect-N-mirror`-Zertifikat
hinzu.

## 4. Das Protokoll {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  load_differential_battery()     │
        │  → 24 BatteryCert-Structs        │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌──────────────────┐             ┌──────────────────────┐
  │  Trusted-Base-   │             │  Batterie serialis.  │
  │  Kernel          │             │  → JSON-Datei        │
  │                  │             └──────────┬───────────┘
  │  Certificate::   │                        │
  │  verify(cert)    │                        ▼
  │  für jedes Cert  │             ┌──────────────────────┐
  │                  │             │  lake build          │
  │  → Vec<Verdict>  │             │  verum_replay_       │
  └────────┬─────────┘             │  checker (Lean-Exe)  │
           │                       └──────────┬───────────┘
           │                                  │
           │                                  ▼
           │                       ┌──────────────────────┐
           │                       │  Lean-Exe ausführen  │
           │                       │    Binärpfad:        │
           │                       │    .lake/build/      │
           │                       │    bin/verum_        │
           │                       │    replay_checker    │
           │                       │  → JSON-Urteile      │
           │                       └──────────┬───────────┘
           │                                  │
           └─────────────────┬────────────────┘
                             ▼
                  ┌──────────────────────┐
                  │  Gegenprüfung        │
                  │  Zertifikat-Parität  │
                  │  des Felds ok        │
                  └──────────┬───────────┘
                             │
                             ▼
                ┌──────────────────────────┐
                │  Total: 24, Agreements:  │
                │  24, Disagreements: 0    │
                └──────────────────────────┘
```

Die ausführbare Lean-Datei (`verum_replay_checker`) ist ein Lake-Target, das in
`verification/external/lean/lakefile.toml` definiert ist. Der Rust-Audit-Harness
baut sie bei Bedarf (nach dem ersten Build zwischengespeichert) und ruft sie
dann mit dem Pfad zur Batterie-JSON als `argv[0]` auf. Die Ausgabe wird von
stdout gelesen, geparst und mit den Rust-Urteilen abgeglichen.

Urteile werden ausschließlich über das Feld `ok : Bool` verglichen – Fehler-Tags
werden zur diagnostischen Auswertung gespeichert, müssen aber zwischen den
Implementierungen **nicht** übereinstimmen (unterschiedliche Fehlerkategorien
sind eine Implementierungsentscheidung, keine Korrektheitsaussage).

## 5. Fehlerklasse, die dieses Gate aufdecken soll {#5-bug-class-this-gate-is-designed-to-catch}

Das differentielle Muster fängt algorithmische Abweichungen ab, die nur
sichtbar werden, wenn zwei strukturell unterschiedliche Kernel bei derselben
Eingabe zu unterschiedlichen Ergebnissen kommen. Ein repräsentativer Fall in der
Regressionsbatterie ist die obere Grenze des Universumsturms. Wenn der
Zertifikatsverifizierer des Kernels den Kind von `claimed_type` inferiert, löst
ein `Universe(u32::MAX)` bei seinem Nachfolger `UniverseOverflow` aus – obwohl
`claimed_type` *ein gültiger Typ* an der Spitze des Universumsturms ist.
Leans `Nat` ist unbeschränkt, sodass eine naive Lean-Implementierung das
Zertifikat akzeptiert, während der Trusted-Base-Kernel es fälschlicherweise
ablehnt.

Verums Lösung: Die Zertifikatsverifikation behandelt `UniverseOverflow` aus dem
Kind-Prüfungsschritt als „`claimed_type` lebt an der Spitze des Universumsturms
– immer noch ein Typ“. Die anschließende Prüfung der definitionalen Gleichheit
zwischen inferiertem und beanspruchtem Typ fängt jeden echten Typfehler im
weiteren Verlauf ab. Das Grenzzertifikat (`defect-2-univ-max-minus-one-ok`) ist
dauerhaft Teil der Regressionsbatterie.

## Allgemeine Trace-Zertifikate {#general-trace-certificates}

Der portable Checker unterstützt vollständige Datentypdeklarationen erster
Ordnung, eigene Konstruktoren, abhängige Konstruktorfelder, indizierte Familien,
abhängige Induktion und geprüfte lokale Definitionen. Index-Domains bilden ein
abhängiges Teleskop; Konstruktor-Ergebnisindizes und Indizes rekursiver Felder
müssen dagegen geprüft werden.
`verification/certificates/check_indexed_induction.py` führt ein Beweis-Replay
für ein allgemeines indiziertes Vektorlängen-Theorem aus und lehnt geänderte
Indizes oder Induktionsbelege ab. Der unabhängige Lean-Referenz-Checker
konsumiert dasselbe serialisierte Zertifikat; er wählt keine Beweisregel anhand
des Theorem-Namens oder von Metadaten aus.

`verification/certificates/generate_conservative_refinement.py` konstruiert
abgeschlossene allgemeine Beweise für endliche Ausführung und
Beobachtungserhaltung. Sie quantifizieren über Zustands- und Aktionstypen,
Übergangsfunktionen, zustandsabhängiges Aktions-Lifting und Projektion.
Schritt-Kommutation ist bei jeder ausgeführten zulässigen Aktion erforderlich.
Die Konklusion erhält besuchte Zustände sowie die getrennten Ergebnisse
Continue, Stop und Refuse einschließlich der Terminal- und Ablehnungs-Payloads.
Beobachtungserhaltung erfordert zusätzlich punktweise Beobachtungskommutation.

Führen Sie die Abnahmeprüfung aus dem Stammverzeichnis des Verum-Repositories
aus:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

Der Runner verwendet den tatsächlichen beschränkten nativen Prozess und ein
unabhängiges Lean-Replay. Kontrollen verändern Fortsetzungszustand,
Ergebnisklassifikation, Payloads, rekursive Zulässigkeit und Beobachtungsbelege,
während die ursprüngliche formale Aussage erhalten bleibt. Eine Ablehnung muss
die Beweisprüfung erreichen; ein Dekodierungsfehler oder ein erschöpftes
Ressourcenbudget zählt nicht als erfolgreiche Negativkontrolle.

Diese Beweise sind bedingte Ausführungsgesetze. Sie belegen weder Lern-, Such-
oder Auswahlqualität noch die universelle Verfügbarkeit eines initial
gelifteten Zustands oder die Implementierung der Übergangs- und
Zustellungsprämissen durch eine bestimmte Laufzeit. Die Übereinstimmung mit dem
unabhängigen Referenz-Checker stellt ebenfalls keinen Beweis für die
Implementierungskorrektheit des Rust-Checkers dar.

## 6. Lokale Ausführung {#6-running-locally}

Führen Sie die Befehle aus dem Stammverzeichnis des Verum-Repositories aus.
`verification/external/lean/lean-toolchain` wählt die exakte Lean-Version aus;
verwenden Sie diesen Pin für lokale Prüfungen und CI, anstatt eine zweite
Version zu pflegen.

```bash
# Standard — führt Trusted-Base-Kernel + Lean-Exe aus und meldet Urteile pro Zertifikat.
verum audit --differential-lean-checker

# JSON-Ausgabe für maschinelle Verarbeitung. Batterie + Rust-Urteile werden
# in target/audit-reports/differential-lean/battery.json gespeichert;
# Lean-Urteile und Endergebnis gehen nach stdout.
verum audit --differential-lean-checker --format json
```

Voraussetzungen:
- Lean 4 über elan: <https://leanprover.github.io/get_started/>
- Der Lake-Build-Schritt ist inkrementell – der erste Lauf dauert ca. 30 s,
  wiederholte Läufe dauern ca. 1 s.

## 7. Einbindung in CI {#7-wiring-in-ci}

Das Gate ist Teil von `verum audit --bundle` (dem übergreifenden Audit).
Fügen Sie es neben dem Tri-Prover-Replay in die GitHub-Actions-Matrix ein:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (für beide Gates erforderlich)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

CI-Fehlermodus: Wenn ein Zertifikat abweicht, beendet sich der Harness mit einem
Exit-Code ungleich Null und gibt die abweichenden Zertifikat-IDs zusammen mit
beiden Urteilen aus. Das Muster für die Fehleranalyse lautet:

1. Lesen Sie `term` und `claimed_type` des Zertifikats aus der Batterie-JSON.
2. Gehen Sie beide Implementierungen schrittweise durch (den Kernel über
   `cargo test -p verum_kernel proof_checker -- --nocapture`; Lean über die
   `lake env lean`-REPL auf `ReferenceChecker.lean`).
3. Der Kernel, der gemäß den Typisierungsregeln aus
   `docs/research/proof-tree-formalization.md` das *falsche* Urteil liefert, ist
   derjenige mit dem Fehler.

## 8. Wartung {#8-maintenance}

Beim **Hinzufügen eines neuen Zertifikats** zur Batterie:

1. Hängen Sie in `load_differential_battery()` ein `BatteryCert` an. Verwenden
   Sie eine stabile ID für zukünftige Verweise in der Regressionsbibliografie.
2. Führen Sie `verum audit --differential-lean-checker` aus. Das neue
   Zertifikat muss vor dem Merge eine einstimmige 24+1-Übereinstimmung
   erreichen.

Beim **Auffinden einer Kernel-Abweichung** (d. h. das Gate ist fehlgeschlagen):

1. Fügen Sie der Batterie ein `defect-N-mirror`-Zertifikat hinzu, das die
   minimale fehlschlagende Form festhält.
2. Beheben Sie den/die Kernel. Dokumentieren Sie den Defekt im Audit-Register
   (`docs/architecture/verum-kernel-audit-2026.md`).
3. Bestätigen Sie, dass das Zertifikat auf einstimmige Übereinstimmung wechselt.

## 9. Querverweise {#9-cross-references}

- Umfang und Annahmen der generierten Regelschemata sind in
  [Verifikation mit externen Beweisern](./external-prover-verification.md)
  beschrieben.
- [Vertrauenswürdiger Kernel](./trusted-kernel.md) – die TCB, für die dieses
  Gate eine Ebene der differentiellen Zweitmeinung bildet.
- [`verum audit` CLI-Oberfläche](../tooling/cli.md#kernel-soundness-band-13-gates)
  – vollständige Tabelle der Audit-Flags.
