---
sidebar_position: 13
title: Property-Fuzz
description: "Mutationsbasiertes + generatives Property-Fuzzing über den Seed-Bestand der kanonischen Batterie. Jede Iteration wählt einen Seed, zieht eine 1–3-elementige Mutationskette, wendet sie an und führt den Mutanten durch das Standard-Kernel-Register (Slot A / B / C). Abweichungen werden automatisch auf einen minimalen Fehlerfall geschrumpft; Sampling-Bias ist über Pro-Mutation-, Pro-Seed- und Kettenlängenverteilungs-Abdeckungsinstrumentierung sichtbar."
locale: "de"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/de/docs/architecture/property-fuzz"
---

# Property-Fuzz {#property-fuzz}

> Status: tragendes CI-Gate. 500 Fuzz-Iterationen bei jedem Release.
> Abweichungen werden zur Triage automatisch auf den minimalen Fehlerfall
> geschrumpft; Abdeckungsinstrumentierung deckt Sampling-Bias auf, wenn das
> Gate besteht.

## Schnellstart {#quick-start}

Führen Sie eine deterministische algebraische Involutions-Eigenschaft (`reverse(reverse(xs)) == xs`) aus, die repräsentativ für Verums Property-Testing- und Fuzzing-Invarianten ist:

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. Warum dieses Gate existiert {#1-why-this-gate-exists}

Die kanonische 24-Zertifikat-Batterie prüft die kuratierte Oberfläche — jene
Formen, an deren Test der Kernel-Autor gedacht hat. Doch ein Kernel kann bei
jedem kuratierten Zertifikat übereinstimmen und dennoch bei einem Grenzfall
divergieren, den der Kurator nie bedacht hat. Zwei algorithmisch verschiedene
Kernel, die einen Schnellablehnungspfad teilen, sind der klassische blinde
Fleck: Beide lehnen früh bei derselben Familie fehlerhafter Terme ab und
wirken identisch, während sie sich bei nahezu wohlgetypten Formen subtil
unterscheiden.

**Property-Fuzz** ist das Long-Tail-Komplement: Es nimmt die kanonischen
Zertifikate des Akzeptanzpfads als **Seeds**, wendet strukturelle Mutationen an
(1–3 pro Iteration) und führt jeden Mutanten durch jeden registrierten Kernel.
Die Property-Invariante lautet:

> *Für jeden Mutanten gelangt jeder registrierte Kernel zu demselben Urteil
> (Akzeptieren oder Ablehnen).*

Eine Abweichung ist das Audit-Fehlersignal — ein Implementierungsfehler im
Kernel ist genau dieser Fall. Alle 500 Iterationen laufen vollständig
in-process ohne externe Abhängigkeiten, was das Gate in der CI leichtgewichtig
hält.

Das Gate ergänzt [`--differential-kernel`](./three-kernel-differential.md)
(das die *kuratierte* kanonische Batterie durch dasselbe Register führt) und
[`--differential-lean-checker`](./differential-lean-checker.md) (das die
kuratierte Batterie sprachübergreifend Rust↔Lean ausführt).

## 2. Architektur {#2-architecture}

```
        seed_certificates() (15 Akzeptanzpfad-Zertifikate der kanonischen Batterie +
                             1 handgebauter tieferer K-Kombinator-Seed = 16 Seeds)
                       ↓
     [Iteration N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 Mutationen aus einer Grammatik von 11
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (verdicts + shrink reports + coverage)
```

## 3. Seed-Bestand {#3-seed-roster}

Die Seed-Menge stammt aus den **Akzeptanzpfad-Zertifikaten der kanonischen
Batterie** — den 15 Zertifikaten, die jeder registrierte Kernel akzeptiert.
Damit wird derselbe Seed-Bestand wie bei `--differential-kernel` genutzt:
Eine Regression in einem der beiden Gates prüft dieselbe Termoberfläche.

Ergänzt um einen zusätzlichen handgebauten Seed — den **K-Kombinator**
(`λA. λB. λa. λ_. a` mit Typ `ΠA. ΠB. Πa. Π_. A`) —, der eine
4-Binder-Verschachtelung aufweist, tiefer als alles in der kanonischen
Batterie. Dies gibt Mutationsketten Raum, neuartige Formen zu erreichen, die
flache kanonische Seeds allein nicht hervorbringen könnten.

Insgesamt: 16 Seeds. Das Hinzufügen eines neuen Akzeptanzpfad-Zertifikats zur
kanonischen Batterie nimmt es automatisch in den Fuzz-Seed-Bestand auf.

## 4. Mutationsgrammatik {#4-mutation-grammar}

11 Mutationen decken die tragenden Kanten des Kernels ab:

| Mutation | Was sie tut | Typischer Effekt |
|----------|-------------|------------------|
| `LiftAllUniverses { delta }` | Addiert `delta` zu jedem `Universe(level)` in SOWOHL Term als auch Typ, indem `Concrete`-Summanden von `Level::Succ`/`Max` durchlaufen werden | Bewahrt meist Typisierbarkeit (Kumulativitätstest) |
| `LiftTermUniversesOnly { delta }` | Hebt nur Universen auf der Termseite an | Bricht meist — beide Kernel MÜSSEN identisch ablehnen |
| `LiftClaimedTypeUniversesOnly { delta }` | Hebt nur Universen auf der Typseite an | Bricht meist — ebenso |
| `ReplaceTermWithUniverseZero` | Ersetzt Term durch `Universe(Concrete(0))` | Bricht meist |
| `ReplaceClaimedTypeWithUniverseZero` | Ersetzt Typ durch `Universe(Concrete(0))` | Bricht meist |
| `ReplaceTermWithFreeVariable { idx }` | Ersetzt Term durch `Var(idx)` (frei im leeren Kontext) | MUSS als `UnboundVariable` ablehnen |
| `AppToNonFunction` | Umschließt Term mit `App(term, Universe(0))` | MUSS ablehnen (`App` auf Nicht-Funktion) |
| `WrapTermInExtraLam { domain }` | Umschließt Term in zusätzlicher Lambda-Schicht | Bricht meist (Termtyp ändert sich) |
| `SwapTermAndType` | Vertauscht die Felder `term` und `claimed_type` | Bricht meist |
| `PiDomainToUniverseZero` | Ersetzt Domäne des obersten Pi-Binders durch `Universe(0)` | Bricht oft Rumpfkompatibilität |
| `LamDomainToUniverseZero` | Ersetzt Domäne des obersten Lam-Binders durch `Universe(0)` | Bricht oft |

Eine **Mutationskette** besteht aus 1–3 nacheinander angewendeten Mutationen.
Ketten > 3 sättigen (Mutationen erzeugen keine neuartigen Formen mehr) und
verschwenden CI-Budget. `MAX_MUTATION_CHAIN_LEN = 3` ist die Konstante.

## 5. Determinismus + Reproduzierbarkeit {#5-determinism-reproducibility}

Der PRNG ist xorshift64*, initialisiert mit der Konstanten `base_seed` der
Kampagne (`0xA174_F022_5EE7_DEAD`). Keine Abhängigkeit vom Crate `rand` — der
Kernel hält seine Abhängigkeitsfläche minimal.

**Gleicher Seed → gleiche Mutantenfolge.** Eine in der CI gefundene
Abweichung lässt sich durch lokale Wiederausführung mit dem aufgezeichneten
Seed eingrenzen; das exakte Tripel `(iteration, seed_index, chain_tags)` im
Audit-Bericht identifiziert den fehlschlagenden Mutanten eindeutig.

## 6. Schrumpfen (Shrinking) {#6-shrinking}

Wird eine Abweichung gefunden, **schrumpft** der Testrahmen die Kette
**automatisch** auf einen minimalen Fehlerfall.

Algorithmus: gieriges Entfernen einzelner Elemente, wiederholt bis zum Fixpunkt.
In jedem Schritt wird versucht, eine Mutation aus der Kette zu entfernen (an
jeder Position) und erneut durch das Register zu führen. Die erste Entfernung,
die die Abweichung *bewahrt*, wird zur neuen Kette; anschließend Iteration.
Terminiert, sobald keine Entfernung eines einzelnen Elements die Abweichung
bewahrt.

Bei `MAX_MUTATION_CHAIN_LEN = 3` erfordert dies höchstens 6 Registeraufrufe pro
Schrumpfvorgang — vernachlässigbare Kosten gegenüber dem CI-Laufzeitbudget.

Eine auf leer geschrumpfte Kette ist die Fehlerklasse höchster Priorität: Der
Seed allein weicht bereits ab, was bedeutet, dass die Implementierungsabweichung
zwischen Kerneln auf der *unmutierten* kuratierten Oberfläche existiert. Dies
wird im Audit-Output gesondert gemeldet.

## 7. Abdeckungsinstrumentierung {#7-coverage-instrumentation}

Für jede Kampagne werden drei Abdeckungsachsen aufgezeichnet:

* **`per_mutation_hits`** — Anzahl pro Mutations-Tag. Eine Mutation mit null
  Treffern über 500 Iterationen ist verdächtig (wahrscheinlich ein
  `sample_mutation`-Fehler oder eine Tag-Umbenennung).
* **`per_seed_hits`** — Anzahl pro Seed-Index. In einer Kampagne mit 500
  Iterationen über 16 Seeds sollte jeder Seed ≈ 31 Treffer haben
  (Round-Robin-Planung).
* **`chain_length_distribution`** — Histogramm der beobachteten Kettenlängen.
  Index `i` enthält die Anzahl der Iterationen, deren Kette die Länge `i+1`
  hatte. Die Verteilung sollte über `1..=MAX_MUTATION_CHAIN_LEN` annähernd
  gleichförmig sein.

Wird in der Plain-Format-Ausgabe sichtbar gemacht, wenn das Gate **besteht** —
deckt Sampling-Bias auf, bevor er einen Kernel-Fehler verbirgt.

## 8. Fehlerklassen, die dieses Gate aufdecken soll {#8-defects-this-gate-is-designed-to-catch}

Die Fehlerklassen, die dieses Gate aufdeckt und die `--differential-kernel`
(kuratierte Batterie) nicht erfassen kann:

* **Fehlerhafter de-Bruijn-Shift in einem Kernel** — ein Shift, der mit sich
  selbst übereinstimmt, aber mit einem Closure-basierten Kernel divergiert.
  Mutationsketten, die Universen tief anheben, prüfen die Shift-Kaskade.
* **Off-by-one in der Universen-Arithmetik** — jede von `LiftAllUniverses`
  angeführte Kette testet die Universen-Leiter.
* **η-Äquivalenz-Drift** — `WrapTermInExtraLam` erzeugt η-Redex-Formen; ein
  Kernel ohne η-Äquivalenz divergiert.
* **Substitutions-Capture bei überschatteten Bindern** — verkettete
  Domänen-Umschreibungen (`PiDomainToUniverseZero`, dann `WrapTermInExtraLam`)
  bauen das Überschattungsmuster auf.

## 9. Lokale Ausführung {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# JSON-Ausgabe (vollständige Abweichungsdetails + Abdeckungsmatrix).
verum audit --differential-kernel-fuzz --format json
```

Ausgabe (Auszug — bestandenes Gate):

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. Einbindung in die CI {#10-wiring-in-ci}

Teil von `verum audit --bundle`. Keine externen Abhängigkeiten — vollständig
in-process Rust.

```yaml
- name: Property-Fuzz über das Kernel-Register
  run: verum audit --differential-kernel-fuzz
```

## 11. Wartung {#11-maintenance}

**Seed hinzufügen**: Hängen Sie ein Akzeptanzpfad-Zertifikat an die kanonische
Batterie an. Der Fuzz-Seed-Bestand übernimmt es automatisch.

**Mutation hinzufügen**:

1. Fügen Sie dem `Mutation`-Enum im Differential-Fuzz-Modul eine Variante hinzu.
2. Implementieren Sie ihren `apply_mutation`-Zweig.
3. Erweitern Sie das stabile Diagnose-Tag der Variante.
4. Erweitern Sie `sample_mutation`, um sie zu ziehen.
5. Führen Sie `verum audit --differential-kernel-fuzz` aus; das neue Tag sollte
   in der Abdeckungsmatrix mit einer Trefferzahl ungleich null erscheinen.

**Abweichung triagieren**:

1. Lesen Sie die Abweichungsdetails + geschrumpfte minimale Kette aus dem
   Audit-Bericht.
2. Rekonstruieren Sie den Mutanten, indem Sie die minimale Kette auf
   `seed_certificates()[seed_index]` anwenden.
3. Gehen Sie die abweichenden Kernel unabhängig schrittweise durch — der
   Kernel, der gemäß den Typisierungsregeln in
   `crates/verum_kernel/src/proof_tree.rs` und
   `crates/verum_proof/src/proof_checker.rs` das falsche Urteil fällt, ist
   der Fehler.
4. Fügen Sie der kanonischen Batterie ein Regressionszertifikat hinzu, das den
   minimalen Mutanten widerspiegelt, damit der Fehler niemals stillschweigend
   wieder auftritt.

## 12. Querverweise {#12-cross-references}

- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — Slot A.
- [Drei-Kernel-Differentialprüfung](./three-kernel-differential.md) —
  das Schwester-Gate der kuratierten Batterie (gleiches Register, andere
  Eingabeverteilung).
- [Differentieller Lean-Prüfer](./differential-lean-checker.md) —
  sprachübergreifendes Komplement.
- [`verum audit`-CLI-Oberfläche](../tooling/cli.md#kernel-soundness-band-13-gates)
  — vollständige Audit-Flag-Tabelle.
