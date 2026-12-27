---
sidebar_position: 12
title: Drei-Kernel-Differenzialprüfung
description: "N-Wege-Übereinstimmungs-Gate über die kanonische 24-Zertifikate-Batterie: Slot A (proof_checker bidirektional + WHNF), Slot B (proof_checker_nbe Normalisation by Evaluation), Slot C (kernel_v0 manifestgestützter Verifizierer). Zwei Term-Prüfalgorithmen und ein Direct-Checker-Policy-Wrapper werden Zertifikat für Zertifikat verglichen; jede Abweichung lässt das Audit fehlschlagen."
locale: "de"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "de39b92c1c53c450"
slug: "/de/docs/architecture/three-kernel-differential"
---

# Drei-Kernel-Differenzialprüfung {#three-kernel-differential}

> Status: tragendes CI-Gate. Die kanonische 24-Zertifikate-Batterie
> wird bei jedem Release durch alle drei registrierten In-Process-Verifikationsslots
> geführt; jede paarweise Abweichung des Urteils lässt das Audit fehlschlagen.

## Schnellstart {#quick-start}

Verifizieren Sie eine klare distributive arithmetische Identität, die alle drei Differenz-Kernel einheitlich prüfen:

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. Warum dieses Gate existiert {#1-why-this-gate-exists}

Das Kernel-Schema-Audit inventarisiert 38 Regeln. Das externe Replay prüft die
Teilmenge, die vom jeweils ausgewählten Beweiser kodiert wird. [Verifikation externer Beweiser](./external-prover-verification.md)

Das differenzielle Lean-Checker-Gate prüft **Laufzeit-Kernel-Urteile
gegen eine unabhängige Lean-Neuimplementierung
sprachübergreifend**
([differential-lean-checker](./differential-lean-checker.md)).

Keines von beiden beantwortet die Frage:

> *Sind die mehreren In-Process-Kernel-Implementierungen untereinander
> konsistent?*

Die vertrauenswürdige Basis (`crates/verum_proof/src/proof_checker.rs`, re-exportiert
durch `verum_kernel`, siehe [Kernel-Vertrauensgrenzen](./trusted-kernel.md)) führt
bidirektionale Typprüfung mit expliziter Substitution + WHNF durch.
Die Registry enthält außerdem zwei weitere Verifikationsslots:

* **`proof_checker_nbe.rs`** (`crates/verum_proof/src/proof_checker_nbe.rs`) —
  Normalisation by Evaluation. Closure-basierte semantische Auswertung +
  Level-indiziertes Quote. Anderer Algorithmus; dieselbe Ein-/Ausgaberelation.
* **`kernel_v0`-Manifest-Verifizierer** — verankert sich auf dem strukturellen
  Urteil der vertrauenswürdigen Basis und führt anschließend **orthogonale**
  Meta-Korrektheitsprüfungen aus: Jede `kernel_v0`-Regel muss audit-sauber sein,
  der Meta-Korrektheits-Footprint muss in `ZFC + 2 strongly-inaccessibles` passen,
  und jedes regelbezogene Strict-Intrinsic muss positiv über die kanonische
  Registry dispatchen.

Slot B kann Term-Prüfungsfehler in Slot A aufdecken, weil sich sein
Auswertungsalgorithmus unterscheidet. Slot C ruft Slot A auf und ergänzt
Policy-Prüfungen; er teilt jedes Term-Urteil aus diesem Aufruf. Eine
Übereinstimmung über alle drei Slots hinweg entspricht daher nicht drei
unabhängigen Herleitungen. Die Term-Algorithmen teilen sich außerdem Syntax-
und Universums-Level-Hilfsfunktionen.

Siehe [§4](#4-bug-class-this-gate-is-designed-to-catch) für die
repräsentative Fehlerklasse, die dieses Design zutage fördert.

## 2. Die drei Kernel {#2-the-three-kernels}

| Slot | Algorithmus |
|------|-------------|
| **A** | Bidirektionale Typprüfung mit expliziter Substitution + WHNF (`proof_checker.rs`). Die vertrauenswürdige Basis. |
| **B** | Normalisation by Evaluation mit Closures + Level-indiziertem Quote (`proof_checker_nbe.rs`). Strukturell verschieden von Slot A. |
| **C** | Manifestgestützter Meta-Korrektheits-Verifizierer (`kernel_v0`). Verankert auf dem strukturellen Urteil von Slot A und durchläuft dann die Bootstrap-Regel-Registry zur Prüfung von Audit-Sauberkeit + Meta-Korrektheits-Footprint + Strict-Intrinsic-Dispatch. |

Die standardmäßige `KernelRegistry` registriert alle drei. Ein neuer Slot muss seinen Kalkül, seine Vertrauensabhängigkeiten und sein Vervollständigungsverhalten
spezifizieren, bevor er sinnvoll in den Vergleich aufgenommen werden kann.

## 3. Die kanonische Batterie {#3-the-canonical-battery}

Eine einzige 24-Zertifikate-Bibliothek — die Registry der kanonischen Batterie — ist
die maßgebliche Quelle für **jedes** Kernel-Differenzialaudit.
Sowohl dieses Gate als auch `--differential-lean-checker` nutzen sie; Ersteres
führt sie durch Slot A / B / C, Letzteres durch den Rust-Kernel +
die Lean-`ReferenceChecker`-Programmdatei. Eine Batterie, zwei
Gates, komplementäre Abdeckung.

Die Batterie deckt ab:

| Abschnitt | Zertifikat-IDs | Geprüfte Kernel-Regeln |
|-----------|----------------|------------------------|
| Universumsbildung | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + Grenze der Universums-Turmspitze |
| Variablensuche | `var0-empty-ctx-fails` | T-Var (negativ) |
| Identität | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Polymorphe Identität | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (Tiefe 2) |
| Pi-Bildung | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Applikation | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Universums-Überlaufgrenze | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX)`-Ablehnung + Ausweichmechanismus an der Turmspitze |
| Validierung des behaupteten Typs | `defect-4-claimed-is-value` | `claimed_type` muss selbst ein Typ sein |
| Konstante Funktion | `const-fn` | T-Lam-Intro Tiefe 2 |
| Tiefer Binder | `deep-var` | T-Var Tiefe 3 |
| η-Redex | `eta-via-id-application` | T-Conv über η |
| Typabweichung | `id-claimed-as-universe` | T-Conv (negativ) |

Gesamt: 24 Zertifikate. Das Hinzufügen eines neuen Eintrags verankert eine Regression für jeden
Kernel — das Zertifikat durchläuft Slot A / B / C sowie den
Lean-`ReferenceChecker` automatisch.

## 4. Fehlerklasse, die dieses Gate aufspüren soll {#4-bug-class-this-gate-is-designed-to-catch}

Das differenzielle Muster erkennt algorithmische Fehler, die nur sichtbar werden, wenn
zwei strukturell unterschiedliche Kernel bei derselben Eingabe voneinander abweichen.
Zwei repräsentative Fälle, die das Gate aufgedeckt hat:

1. **Universums-Überlauf an der Turmspitze.** Der NbE-Kernel (Slot B)
   akzeptierte `Universe(u32::MAX) : Universe(0)`, weil sein
   `Term::Universe(n)`-Zweig naive `n + 1`-Arithmetik verwendete, die in
   Release-Builds auf 0 überlief — während der bidirektionale Kernel (Slot A)
   korrekt ablehnte. Beide Kernel laufen nun über
   `Level::checked_succ`, das `None` (→ `UniverseOverflow`) zurückgibt,
   sobald der konkrete Träger `u32::MAX` erreicht. Symbolische Träger
   (`Var`/`Succ`/`Max`) sind unbeschränkt, sodass ein Überlauf konstruktionsbedingt
   ausgeschlossen ist.

2. **App auf einem Nicht-Funktions-Kopf.** Der NbE-Kernel akzeptierte
   `App(Universe(MAX-1), x) ≡ Universe(MAX-1)`, weil der Fallback von
   `apply_value` die Applikation stillschweigend verwarf. Slot A
   lehnte über `NotAFunction` ab; das stille Kollabieren von Slot B führte zu einer
   fälschlichen Annahme. Behoben durch Einführung von `Neutral::NStuck(Box<Value>)`:
   Nicht-Funktions-Köpfe werden als `NApp(NStuck(f), x)` gekapselt, sodass `def_eq`
   die Applikation strukturell erkennt und `App(stuck, x)` niemals mit
   nacktem `stuck` gleichsetzt. Dasselbe Gate kapselt nun `Fst`/`Snd` sowie
   `J(_, _, scrutinee)` auf nicht-kanonischen Scrutinees.

In beiden Fällen wäre der Fehler im Release-Build von NbE unbemerkt ausgeliefert worden.
Das Differenzial-Gate deckte beide beim ersten Lauf gegen die
kanonische Batterie auf; beide Randfälle sind nun als Regressionstests
und Property-Fuzz-Invarianten festgeschrieben.

## 5. Lokale Ausführung {#5-running-locally}

```bash
# Standard — führt alle drei Kernel aus und gibt die Urteilsmatrix je Zertifikat aus.
verum audit --differential-kernel

# JSON-Ausgabe für maschinelle Weiterverarbeitung. Bericht wird nach
# target/audit-reports/differential-kernel.json geschrieben.
verum audit --differential-kernel --format json
```

Keine externen Abhängigkeiten — alle drei Kernel laufen In-Process in Rust.

## 6. Einbindung in der CI {#6-wiring-in-ci}

Teil von `verum audit --bundle` (dem Dach-Audit).

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

CI-Fehlerbild: Der Bericht zählt jedes abweichende Zertifikat auf und gibt an,
welche Kernel angenommen bzw. abgelehnt haben. Vorgehen bei der Fehlersuche:

1. `term` und `claimed_type` des Zertifikats in
   `crates/verum_kernel/src/canonical_battery.rs` nachlesen.
2. Die abweichenden Kernel unabhängig voneinander im Einzelschritt prüfen. Jeder Kernel besitzt
   seinen eigenen `verify`-Einstiegspunkt; den fehlschlagenden Reduktionsschritt markieren.
3. Der Kernel, der gemäß den Typisierungsregeln in
   `crates/verum_kernel/src/proof_tree.rs` und
   `crates/verum_proof/src/proof_checker.rs` das *falsche* Urteil liefert, enthält den Fehler.

## 7. Wartung {#7-maintenance}

Beim **Hinzufügen eines Zertifikats** zur kanonischen Batterie:

1. Ein `CanonicalCert::accept(id, term, claimed_type)` (oder
   `::reject(...)`) an `canonical_battery()` in
   `crates/verum_kernel/src/canonical_battery.rs` anhängen. Jedes Zertifikat trägt sein
   erwartetes Ergebnis im Feld `expected_outcome: ReplayOutcome`
   (`ReplayOutcome::Accepted`, `ReplayOutcome::Rejected` usw.), sodass
   keine parallele Urteilstabelle synchron gehalten werden muss.
2. `verum audit --differential-kernel` und
   `verum audit --differential-lean-checker` ausführen. Beide Gates müssen
   einstimmige Übereinstimmung erzielen, und die kernelbezogenen Plausibilitätstests
   müssen vor dem Merge mit `cert.expected_outcome` übereinstimmen.

Beim **Auffinden einer Kernel-Abweichung**:

1. Den Bericht prüfen, um festzustellen, *welcher* Slot abweicht.
2. Das Urteil von Slot A gegen die Typisierungsregeln abgleichen —
   Slot A ist die vertrauenswürdige Basis und sollte daher korrekt sein, sofern sich die
   Typisierungsregeln selbst nicht geändert haben.
3. Den fehlerhaften Slot korrigieren und die Fehlerklasse in den
   Kommentaren der kanonischen Batterie sowie in den Kernel-Unit-Tests dokumentieren.
4. Bestätigen, dass die Abweichung auf einstimmige Übereinstimmung wechselt.

## 8. Querverweise {#8-cross-references}

- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — Slot A.
- [Differenzieller Lean-Checker](./differential-lean-checker.md) —
  das sprachübergreifende Gegenstück (Kernel der vertrauenswürdigen Basis ↔ Lean-`ReferenceChecker`
  über dieselbe kanonische Batterie).
- Für die backend-spezifische Abdeckung der exportierten Regelschemata siehe [Verifikation externer Beweiser](./external-prover-verification.md).
- [`verum audit`-CLI-Oberfläche](../tooling/cli.md#kernel-soundness-band-13-gates)
  — vollständige Tabelle der Audit-Flags.
