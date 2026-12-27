---
sidebar_position: 11
title: Differentieller Lean-Checker
description: "Zertifikat-für-Zertifikat-Übereinstimmungs-Gate zwischen Verums Trusted-Base-Kernel und einer unabhängigen Lean-Ausführbaren (verum_replay_checker). Eine kanonische 24-Zertifikat-Batterie wird durch beide ausgeführt; die Urteile pro Zertifikat müssen übereinstimmen. Während das Tri-Prover-Replay die Metatheorie-Form des Korrektheitsexports prüft, prüft dieses Gate den operativen Kernel — dieselben Annahme-/Ablehnungsurteile wie bei einer Neuimplementierung."
locale: "de"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/de/docs/architecture/differential-lean-checker"
---

# Differentieller Lean-Checker {#differential-lean-checker}

> Status: tragendes CI-Gate. Die kanonische 24-Zertifikat-Batterie wird bei
> jedem Release durch den Trusted-Base-Kernel und den Lean-`ReferenceChecker`
> ausgeführt; eine Abweichung im Urteil eines einzelnen Zertifikats lässt
> das Audit fehlschlagen.

## Schnellstart {#quick-start}

Führen Sie ein begrenztes Assoziativitätsgesetz aus, das unabhängige Beweis-Checker neben seiner Laufzeitprüfung identisch verifizieren:

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. Warum dieses Gate existiert {#1-why-this-gate-exists}

Das Schema-Audit prüft das deklarierte Regel-Inventar und exportiert
abstrakte Typurteile. Lean und Coq können die unterstützten Regel-Schemata
nachspielen (Replay). Isabelle prüft das strukturelle Fragment. Agda
zeichnet das Inventar auf.
[Verifikation mit externen Beweisern](./external-prover-verification.md)

Der differentielle Checker fragt, ob der native Checker und sein
Lean-Gegenstück dasselbe Zertifikat akzeptieren oder ablehnen.

Ein Fehler in einem der beiden Kernel, der sich nicht als Abweichung der
Metatheorie-Form bemerkbar macht — ein falscher De-Bruijn-Shift, ein
übersehener Eta-Fall, eine fehlerhafte Substitution, ein Off-by-one-Fehler
in der Universen-Arithmetik — ist genau die Art von Fehler, die der
Metatheorie-Checker nicht abfangen kann. Die tragende Lösung besteht darin,
**dasselbe Zertifikat durch beide Implementierungen laufen zu lassen und
die Urteile zu vergleichen**.

Genau das leistet `--differential-lean-checker`. Siehe
[§5](#5-bug-class-this-gate-is-designed-to-catch) für die repräsentative
Fehlerklasse, die dieses Entwurfsmuster aufdeckt.

## 2. Die beiden Kernel {#2-the-two-kernels}

| Kernel | Implementierung |
|--------|-----------------|
| **Trusted-Base** | Der bidirektionale Type-Checker des Kernels über einem De-Bruijn-`Term`-Kalkül. Die maßgebliche Instanz für das Urteil. |
| **Lean-Referenz** | Unabhängige Neuimplementierung in Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) über einem strukturell identischen `Term`-ADT. Spiegelt die vier gehärteten Kernel-Invarianten wider: η-Vollständigkeit, Universen-Überlaufschutz, WHNF-Fuel-Obergrenze und Validierung des beanspruchten Typs. |

Die beiden Implementierungen wurden getrennt voneinander gegen dieselbe
Typregel-Spezifikation (`crates/verum_kernel/src/proof_tree.rs` und
`crates/verum_proof/src/proof_checker.rs`) verfasst — sie sollen nur dann
voneinander abweichen, wenn eine der beiden einen Fehler enthält.

## 3. Die kanonische 24-Zertifikat-Batterie {#3-the-24-cert-canonical-battery}

Die Batterie
(`canonical_battery()` in `crates/verum_kernel/src/canonical_battery.rs`)
wurde von Hand erstellt, um jeden tragenden Kernel-Pfad auszuüben, und
liegt als Single Source of Truth im Kernel-Crate: Dieselben 24 Zertifikate
durchlaufen dieses Gate (sprachübergreifend Rust↔Lean) **und** das
prozessinterne N-Kernel-Gate
([Drei-Kernel-Differentialprüfung](./three-kernel-differential.md)).
Änderungen an der Batterie erfolgen an einer einzigen Stelle; beide Gates
übernehmen die neue Abdeckung automatisch.

### Akzeptanzpfad-Zertifikate (15 Zertifikate — beide Kernel müssen akzeptieren) {#accept-path-certificates-15-certs-both-kernels-must-accept}

| Cert-ID | Term | Beanspruchter Typ | Geprüfte Kernel-Regeln |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ im niedrigsten Universum |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | T-Univ im mittleren Universenturm |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | T-Lam-Intro + T-Var bei `U(0)` |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | T-Lam-Intro + T-Var bei `U(3)` |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Polymorphe Identität (Tiefe 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form (`max` von Definitions- und Zielbereich) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | Obere Grenze des Universenturms |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + Suche nach äußerem Binder |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | T-Pi-Form auf höherem Universum |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | Identitätspfeil bei `U(0)` |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | Tiefe Bindersuche (Tiefe 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | T-Conv über β/η-Reduktion |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | Geschachtelte T-Pi-Form (Tiefe 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Geschachtelte T-Lam-Intro (Tiefe 2) |

### Ablehnungspfad-Zertifikate (9 Zertifikate — beide Kernel müssen ablehnen) {#reject-path-certificates-9-certs-both-kernels-must-reject}

| Cert-ID | Term | Beanspruchter Typ | Grund der Ablehnung |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | T-Univ verletzt (überspringt eine Universenstufe) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | T-Var ungebundene Variable in leerem Kontext |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | T-Conv-Nichtübereinstimmung (Funktion als `U(0)` beansprucht) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | T-App-Elim Nichtübereinstimmung im Definitionsbereich (`U(5)` vs `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | T-App-Elim auf Nicht-Funktion angewendet |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | Exakter Universen-Nachfolger darf niemals auf `0` überlaufen |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | Validierung von `claimed_type`: muss selbst ein Typ sein |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | Geschachtelte T-App-Elim Nichtübereinstimmung im Definitionsbereich |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | T-Conv-Nichtübereinstimmung (Funktion als `U(1)` beansprucht) |

Gesamt: 24 Zertifikate (15 Akzeptanz + 9 Ablehnung). Die Batterie ist unter
Regressionen abgeschlossen — jeder neu entdeckte Defekt am Kernel fügt
einen Regressionseintrag zu `canonical_battery()` hinzu.

## 4. Das Protokoll {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 CanonicalCert-Einträge     │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ Trusted-Base-Kernel│           │ Batterie serialis. │
  │                    │           │ → JSON-Datei       │
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ für jedes Zert.    │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (Lean exe) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Lean exe ausführen │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → JSON-Urteile     │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ Gegenprüfung         │
                 │ Parität des Felds ok │
                 │ je Zertifikat        │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Gesamt: 24,              │
               │ Übereinstimmungen: 24,   │
               │ Abweichungen: 0          │
               └──────────────────────────┘
```

Die ausführbare Lean-Datei (`verum_replay_checker`) ist ein Lake-Target,
das in `verification/external/lean/lakefile.toml` definiert ist. Der
Rust-Audit-Harness (`load_differential_battery()` in
`crates/verum_cli/src/commands/audit.rs`) baut sie bei Bedarf (nach dem
ersten Build zwischengespeichert) und ruft sie anschließend mit dem
Pfad zur Batterie-JSON-Datei als erstem Kommandozeilenargument auf. Die
Ausgabe wird von `stdout` gelesen, geparst und gegen die Rust-Urteile
gegengeprüft.

Urteile werden ausschließlich über das Feld `ok : Bool` verglichen —
Fehler-Tags werden für Diagnosezwecke gespeichert, müssen aber zwischen
den Implementierungen **nicht** übereinstimmen (unterschiedliche
Fehlerkategorien sind eine Implementierungsentscheidung, keine
Korrektheitsaussage).

## 5. Fehlerklasse, die dieses Gate aufdecken soll {#5-bug-class-this-gate-is-designed-to-catch}

Das differentielle Muster deckt algorithmische Divergenzen auf, die erst
sichtbar werden, wenn zwei strukturell verschiedene Kernel bei derselben
Eingabe zu unterschiedlichen Ergebnissen kommen. Ein repräsentativer Fall
in der Regressionsbatterie: die obere Grenze des Universenturms. Wenn der
Zertifikatprüfer des Kernels den Kind von `claimed_type` inferiert, löst
ein `Universe(u32::MAX)` bei seinem Nachfolger `UniverseOverflow` aus —
obwohl `claimed_type` *ein gültiger Typ* an der Spitze des Universenturms
ist. Leans `Nat` ist unbeschränkt, sodass eine naive Lean-Implementierung
das Zertifikat akzeptiert, während der Trusted-Base-Kernel es korrekt
ablehnt.

Verums Lösung: Die Zertifikatverifikation behandelt `UniverseOverflow` aus
dem Kind-Prüfschritt als „`claimed_type` liegt an der Spitze des
Universenturms — weiterhin ein Typ“. Die anschließende Prüfung auf
definitionale Gleichheit zwischen inferiertem und beanspruchten Typ fängt
jede echte Typ-Nichtübereinstimmung nachgelagert ab. Das Grenzzertifikat
(`defect-2-univ-max-minus-one-ok`) ist dauerhafter Bestandteil der
Regressionsbatterie.

## Allgemeine Trace-Zertifikate {#general-trace-certificates}

Der portable Checker unterstützt vollständige Datentyp-Deklarationen
erster Ordnung, besitzende Konstruktoren, abhängige Konstruktorfelder,
indizierte Familien, abhängige Induktion und geprüfte lokale Definitionen.
Index-Domänen bilden ein abhängiges Teleskop; Konstruktor-Ergebnisindizes
und Indizes rekursiver Felder müssen dagegen geprüft werden.
`verification/certificates/check_indexed_induction.py` führt ein Replay
eines allgemeinen Theorems über indizierte Vektorlängen aus und weist
geänderte Indizes oder Induktionsevidenz zurück. Der unabhängige
Lean-Referenz-Checker konsumiert dasselbe serialisierte Zertifikat; er
wählt keine Beweisregel anhand des Theorem-Namens oder von Metadaten.

`verification/certificates/generate_conservative_refinement.py` konstruiert
abgeschlossene allgemeine Beweise für endliche Ausführung und
Beobachtungserhaltung. Sie quantifizieren über Zustands- und Aktionstypen,
Übergangsfunktionen, zustandsabhängiges Action-Lifting und Projektion.
Schritt-Kommutation ist bei jeder ausgeführten zulässigen Aktion
erforderlich. Die Konklusion erhält besuchte Zustände sowie die
unterschiedenen Ergebnisse `continue`, `stop` und `refuse`, einschließlich
Terminal- und Ablehnungs-Payloads. Beobachtungserhaltung erfordert
zusätzlich punktweise Beobachtungs-Kommutation.

Führen Sie die Akzeptanzprüfung vom Wurzelverzeichnis des
Verum-Repositorys aus:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

Der Runner nutzt den tatsächlichen begrenzten nativen Prozess und das
unabhängige Lean-Replay. Kontrollen verändern Fortsetzungszustand,
Ergebnisklassifizierung, Payloads, rekursive Zulässigkeit und
Beobachtungsevidenz, während die ursprüngliche formale Aussage erhalten
bleibt. Eine Ablehnung muss die Beweisprüfung erreichen; ein
Dekodierungsfehler oder ein erschöpftes Ressourcenbudget zählt nicht als
erfolgreiche Negativkontrolle.

Diese Beweise sind bedingte Ausführungsgesetze. Sie begründen weder Lern-,
Such- oder Auswahlqualität noch die allgemeine Verfügbarkeit eines
anfänglichen gelifteten Zustands oder die Implementierung der Übergangs-
und Auslieferungsprämissen durch eine konkrete Laufzeitumgebung. Die
Übereinstimmung mit dem unabhängigen Referenz-Checker stellt ebenfalls
keinen Beweis für die Implementierungskorrektheit des Rust-Checkers dar.

## 6. Lokale Ausführung {#6-running-locally}

Führen Sie die Befehle vom Wurzelverzeichnis des Verum-Repositorys aus.
`verification/external/lean/lean-toolchain` legt die exakte Lean-Version
fest; verwenden Sie dieses Pinning für lokale Prüfungen und CI, statt eine
zweite Version zu pflegen.


```bash
# Standard — führt Trusted-Base-Kernel + Lean-Binary aus, meldet Urteile pro Zertifikat.
verum audit --differential-lean-checker

# JSON-Ausgabe für maschinelle Weiterverarbeitung. Batterie + Rust-Urteile
# werden unter target/audit-reports/differential-lean/battery.json gespeichert;
# Lean-Urteile und Gesamturteil werden auf stdout ausgegeben.
verum audit --differential-lean-checker --format json
```

Voraussetzungen:
- Lean 4 über `elan`: <https://leanprover.github.io/get_started/>
- Der Lake-Build-Schritt ist inkrementell: Der erste Build kompiliert
  `verum_replay_checker`, nachfolgende Läufe verwenden die zwischengespeicherte
  Binärdatei wieder.

## 7. Einbindung in CI {#7-wiring-in-ci}

Das Gate ist Teil von `verum audit --bundle` (dem übergreifenden Audit).
Fügen Sie es der GitHub-Actions-Matrix neben dem Tri-Prover-Replay hinzu:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (für beide Gates erforderlich)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

CI-Fehlermodus: Wenn ein Zertifikat abweicht, beendet sich der Harness mit
einem Exit-Code ungleich null und gibt die abweichenden Cert-IDs samt
beiden Urteilen aus. Das Debug-Untersuchungsmuster lautet:

1. Lesen Sie `term` und `claimed_type` des Zertifikats aus der
   Batterie-JSON-Datei.
2. Gehen Sie beide Implementierungen schrittweise durch (den nativen
   Checker über `cargo test -p verum_proof` und
   `cargo test -p verum_kernel canonical_battery -- --nocapture`; Lean
   über `lake env lean` auf `ReferenceChecker.lean`).
3. Der Kernel, der gemäß den Typisierungsregeln in
   `crates/verum_kernel/src/proof_tree.rs` und
   `crates/verum_proof/src/proof_checker.rs` das *falsche* Urteil liefert,
   enthält den Fehler.

## 8. Wartung {#8-maintenance}

Beim **Hinzufügen eines neuen Zertifikats** zur Batterie:

1. Hängen Sie einen `CanonicalCert::accept(...)`- oder
   `CanonicalCert::reject(...)`-Eintrag an `canonical_battery()` in
   `crates/verum_kernel/src/canonical_battery.rs` an. Verwenden Sie eine
   stabile Kebab-Case-ID für zukünftige Regressionsreferenzen;
   `load_differential_battery()` in
   `crates/verum_cli/src/commands/audit.rs` projiziert direkt aus dieser
   Single Source of Truth.
2. Führen Sie `verum audit --differential-lean-checker` und
   `verum audit --differential-kernel` aus. Die aktualisierte Batterie muss
   vor dem Merge einstimmige Übereinstimmung erreichen.

Beim **Auffinden einer Kernel-Abweichung** (d. h. das Gate ist
fehlgeschlagen):

1. Fügen Sie ein minimales fehlschlagendes Regressionszertifikat zu
   `canonical_battery()` hinzu.
2. Beheben Sie den/die fehlerhaften Kernel und dokumentieren Sie die
   Defektklasse in den Kommentaren der kanonischen Batterie und in den
   Kernel-Unit-Tests.
3. Bestätigen Sie, dass das Zertifikat über alle Checker hinweg zu
   einstimmiger Übereinstimmung wechselt.

## 9. Querverweise {#9-cross-references}

- Umfang und Annahmen der generierten Regel-Schemata sind in
  [Verifikation mit externen Beweisern](./external-prover-verification.md)
  beschrieben.
- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — die TCB, für die
  dieses Gate eine Ebene differentieller Zweitmeinung bildet.
- [`verum audit`-CLI-Schnittstelle](../tooling/cli.md#kernel-soundness-band-13-gates)
  — vollständige Tabelle der Audit-Flags.
