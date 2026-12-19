---
sidebar_position: 12
title: Drei-Kernel-Differentialprüfung
description: "N-Wege-Übereinstimmungs-Gate über die kanonische 24-Zertifikate-Batterie: Slot A (proof_checker bidirektional + WHNF), Slot B (proof_checker_nbe Normalisation by Evaluation), Slot C (manifestgesteuerter Verifizierer kernel_v0). Zwei Term-Prüfalgorithmen und ein Policy-Wrapper um den direkten Checker werden Zertifikat für Zertifikat verglichen; jede Abweichung lässt das Audit fehlschlagen."
locale: "de"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "60e4adbfc1c0e050"
slug: "/de/docs/architecture/three-kernel-differential"
---

# Drei-Kernel-Differentialprüfung {#three-kernel-differential}

> Status: tragendes CI-Gate. Die kanonische 24-Zertifikate-Batterie wird
> bei jedem Release durch die drei registrierten In-Process-Verifikationsslots
> ausgeführt; paarweise Abweichungen im Urteil lassen das Audit fehlschlagen.

## 1. Warum dieses Gate existiert {#1-why-this-gate-exists}

Das Kernel-Schema-Audit inventarisiert 38 Regeln. Das externe Replay prüft die
Teilmenge, die von jedem ausgewählten Prover kodiert wird. [Verifikation durch externe Prover](./external-prover-verification.md)

Das Differential-Lean-Checker-Gate prüft **Laufzeit-Kernel-Urteile
sprachübergreifend gegen eine unabhängige Lean-Reimplementierung**
([Differential-Lean-Checker](./differential-lean-checker.md)).

Keines dieser beiden Verfahren prüft die Frage:

> *Sind die mehreren In-Process-Kernel-Implementierungen untereinander
> konsistent?*

Die vertrauenswürdige Basis ([`proof_checker.rs`](./trusted-kernel.md)) führt
eine bidirektionale Typprüfung mit expliziter Substitution + WHNF durch.
Die Registry enthält außerdem zwei weitere Verifikationsslots:

* **`proof_checker_nbe.rs`** — Normalisation by Evaluation.
  Closure-basierte semantische Auswertung + Level-indiziertes Quote.
  Anderer Algorithmus; gleiche Eingabe-/Ausgaberelation.
* **`kernel_v0`-Manifest-Verifizierer** — stützt sich auf das strukturelle
  Urteil der vertrauenswürdigen Basis und führt anschließend **orthogonale**
  Meta-Korrektheitsprüfungen durch: jede `kernel_v0`-Regel muss audit-sauber sein,
  der Meta-Korrektheits-Footprint muss in `ZFC + 2 strongly-inaccessibles` passen,
  und jedes regelbezogene Strict-Intrinsic muss positiv über die kanonische
  Registry aufgelöst werden.

Slot B kann Fehler in der Termprüfung von Slot A aufdecken, da sich sein
Auswertungsalgorithmus unterscheidet. Slot C ruft Slot A auf und ergänzt
anschließend Policy-Prüfungen; er teilt daher jedes Term-Urteil aus diesem
Aufruf. Übereinstimmung über alle drei Slots bedeutet folglich nicht drei
unabhängige Herleitungen. Die Term-Algorithmen teilen sich zudem Syntax- und
Universen-Level-Hilfsfunktionen.

Siehe [§4](#4-bug-class-this-gate-is-designed-to-catch) für die repräsentative
Fehlerklasse, die dieses Design sichtbar macht.

## 2. Die drei Kernel {#2-the-three-kernels}

| Slot | Algorithmus |
|------|-------------|
| **A** | Bidirektionale Typprüfung mit expliziter Substitution + WHNF (`proof_checker.rs`). Die vertrauenswürdige Basis. |
| **B** | Normalisation by Evaluation mit Closures + Level-indiziertem Quote (`proof_checker_nbe.rs`). Strukturell verschieden von Slot A. |
| **C** | Manifestgesteuerter Meta-Korrektheits-Verifizierer (`kernel_v0`). Stützt sich auf das strukturelle Urteil von Slot A und durchläuft dann die Bootstrap-Regel-Registry zur Prüfung von Audit-Sauberkeit + Meta-Korrektheits-Footprint + Strict-Intrinsic-Dispatch. |

Die Standard-`KernelRegistry` registriert alle drei. Ein neuer Slot muss seinen
Kalkül, seine Vertrauensabhängigkeiten und sein Terminierungsverhalten angeben,
bevor er sinnvoll am Vergleich teilnehmen kann.

## 3. Die kanonische Testbatterie {#3-the-canonical-battery}

Eine einzige 24-Zertifikate-Bibliothek — die Registry der kanonischen Batterie —
ist die maßgebliche Quelle für **jedes** Kernel-Differential-Audit.
Sowohl dieses Gate als auch `--differential-lean-checker` nutzen sie;
ersteres führt sie durch Slot A / B / C aus, letzteres durch den Rust-Kernel +
das Lean-`ReferenceChecker`-Programm. Eine Batterie, zwei Gates,
komplementäre Abdeckung.

Die Batterie deckt ab:

| Bereich | Zertifikat-IDs | Geprüfte Kernel-Regeln |
|---------|----------------|------------------------|
| Universenbildung | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + Grenze der Universenhierarchie-Spitze |
| Variablenauflösung | `var0-empty-ctx-fails` | T-Var (negativ) |
| Identität | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Polymorphe Identität | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (Tiefe 2) |
| Pi-Bildung | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Applikation | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Grenze für Universen-Überlauf | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | Ablehnung von `Universe(u32::MAX)` + Ausweichpfad an der Turmspitze |
| Validierung des behaupteten Typs | `defect-4-claimed-is-value` | `claimed_type` muss selbst ein Typ sein |
| Konstante Funktion | `const-fn` | T-Lam-Intro Tiefe 2 |
| Tiefer Binder | `deep-var` | T-Var Tiefe 3 |
| η-Redex | `eta-via-id-application` | T-Conv über η |
| Typfehler | `id-claimed-as-universe` | T-Conv (negativ) |

Insgesamt: 24 Zertifikate. Das Hinzufügen eines neuen Eintrags verankert eine
Regression für jeden Kernel — das Zertifikat durchläuft Slot A / B / C sowie
den Lean ReferenceChecker automatisch.

## 4. Fehlerklasse, die dieses Gate abfängt {#4-bug-class-this-gate-is-designed-to-catch}

Das Differential-Muster fängt algorithmische Fehler ab, die nur sichtbar werden,
wenn zwei strukturell verschiedene Kernel bei derselben Eingabe zu
unterschiedlichen Ergebnissen kommen. Zwei repräsentative Fälle, die das Gate
gefunden hat:

1. **Universen-Überlauf an der Turmspitze.** Der NbE-Kernel (Slot B) akzeptierte
   `Universe(u32::MAX) : Universe(0)`, weil sein `Term::Universe(n)`-Zweig
   naive `n + 1`-Arithmetik verwendete und in Release-Builds auf 0 überlief —
   während der bidirektionale Kernel (Slot A) korrekt ablehnte. Beide Kernel
   laufen nun über `Level::checked_succ`, das `None` (→ `UniverseOverflow`)
   zurückgibt, wenn der konkrete Träger `u32::MAX` erreicht. Symbolische Träger
   (`Var`/`Succ`/`Max`) sind unbeschränkt, sodass ein Überlauf konstruktionsbedingt
   ausgeschlossen ist.

2. **Applikation auf einen Nicht-Funktions-Kopf.** Der NbE-Kernel akzeptierte
   `App(Universe(MAX-1), x) ≡ Universe(MAX-1)`, weil der Fallback von
   `apply_value` die Applikation stillschweigend verwarf. Slot A lehnte über
   `NotAFunction` ab; der stille Kollaps von Slot B führte zu einer falschen
   Akzeptanz. Behoben durch Einführung von `Neutral::NStuck(Box<Value>)`:
   Nicht-Funktions-Köpfe werden als `NApp(NStuck(f), x)` verpackt, sodass
   `def_eq` die Applikation strukturell sieht und `App(stuck, x)` niemals mit
   bloßem `stuck` gleichsetzt. Derselbe Schutz umhüllt nun auch `Fst`/`Snd` und
   `J(_, _, scrutinee)` auf nicht-kanonischen Scrutinees.

In beiden Fällen wäre der Fehler im Release-Build von NbE unbemerkt ausgeliefert
worden. Das Differential-Gate hat beide beim ersten Lauf gegen die kanonische
Batterie abgefangen; beide Randfälle sind nun als Regressionstests +
Property-Fuzz-Invarianten festgeschrieben.

## 5. Lokale Ausführung {#5-running-locally}

```bash
# Standard — führt alle drei Kernel aus und gibt die Urteilsmatrix je Zertifikat aus.
verum audit --differential-kernel

# JSON-Ausgabe für maschinelle Weiterverarbeitung. Bericht wird nach
# target/audit-reports/differential-kernel.json geschrieben.
verum audit --differential-kernel --format json
```

Keine externen Abhängigkeiten — alle drei Kernel laufen als In-Process-Rust.
Läuft auf der kanonischen Batterie in ~5ms.

## 6. Einbindung in CI {#6-wiring-in-ci}

Teil von `verum audit --bundle` (dem übergeordneten Gesamt-Audit).

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

CI-Fehlermodus: Der Bericht listet jedes abweichende Zertifikat auf und zeigt,
welche Kernel akzeptiert bzw. abgelehnt haben. Fehlersuche:

1. `term` und `claimed_type` des Zertifikats aus der kernel-seitigen Batterie
   (der Registry der kanonischen Batterie) auslesen.
2. Die abweichenden Kernel unabhängig im Einzelschritt prüfen. Jeder Kernel
   besitzt seinen eigenen `verify`-Einstiegspunkt; den fehlschlagenden
   Reduktionsschritt markieren.
3. Der Kernel, der gemäß den Typisierungsregeln
   (`docs/research/proof-tree-formalization.md`) das *falsche* Urteil liefert,
   enthält den Fehler.

## 7. Wartung {#7-maintenance}

Beim **Hinzufügen eines Zertifikats** zur kanonischen Batterie:

1. Ein `CanonicalCert::accept(id, term, claimed_type)` (oder `::reject(...)`)
   an die Registry der kanonischen Batterie anhängen. Jedes Zertifikat trägt
   sein erwartetes Ergebnis im Feld `expected_outcome: bool`, sodass keine
   parallele Urteilstabelle synchron gehalten werden muss.
2. `verum audit --differential-kernel` und
   `verum audit --differential-lean-checker` ausführen. Beide Gates müssen
   einstimmige Übereinstimmung erreichen UND die Per-Kernel-Sanity-Tests
   müssen vor dem Merge mit `cert.expected_outcome` übereinstimmen.

Beim **Auffinden einer Kernel-Abweichung**:

1. Den Bericht prüfen, um zu sehen, *welcher* Slot abweicht.
2. Das Urteil von Slot A gegen die Typisierungsregeln gegenprüfen —
   Slot A ist die vertrauenswürdige Basis und sollte korrekt sein, sofern sich
   nicht die Typisierungsregeln selbst geändert haben.
3. Den fehlerhaften Slot korrigieren. Den Defekt im Audit-Register
   (`docs/architecture/verum-kernel-audit.md` — noch nicht geschrieben)
   dokumentieren.
4. Bestätigen, dass die Abweichung auf einstimmige Übereinstimmung umschlägt.

## 8. Querverweise {#8-cross-references}

- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — Slot A.
- [Differential-Lean-Checker](./differential-lean-checker.md) —
  das sprachübergreifende Gegenstück (Kernel der vertrauenswürdigen Basis ↔
  Lean ReferenceChecker über dieselbe kanonische Batterie).
- Für die Abdeckung der exportierten Regel-Schemata je Backend siehe [Verifikation durch externe Prover](./external-prover-verification.md).
- [`verum audit`-CLI-Oberfläche](../tooling/cli.md#kernel-soundness-band-13-gates)
  — vollständige Tabelle der Audit-Flags.
