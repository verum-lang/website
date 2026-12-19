---
sidebar_position: 13
title: Property-Fuzzing
description: "Mutationsbasiertes und generatives Property-Fuzzing über das kanonische Seed-Portfolio. Jede Iteration wählt einen Seed, zieht eine 1–3-elementige Mutationskette, wendet sie an und lässt den Mutanten durch das Standard-Kernel-Register (Slot A / B / C) laufen. Abweichungen werden automatisch auf einen minimalen Fehlerfall geschrumpft; Sampling-Bias wird durch Coverage-Instrumentierung pro Mutation, pro Seed und über die Kettenlängenverteilung sichtbar."
locale: "de"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "3a512a5c00f4e72e"
slug: "/de/docs/architecture/property-fuzz"
---

# Property-Fuzzing {#property-fuzz}

> Status: tragendes CI-Gate. 500 Fuzz-Iterationen bei jedem Release.
> Abweichungen werden für die Triage automatisch auf den minimalen Fehlerfall
> geschrumpft; die Coverage-Instrumentierung macht Sampling-Bias sichtbar, wenn
> das Gate besteht.

## 1. Warum dieses Gate existiert {#1-why-this-gate-exists}

Die kanonische 24-Zertifikate-Batterie prüft die kuratierte Oberfläche — jene
Formen, an die der Kernel-Autor beim Testen gedacht hat. Ein Kernel kann jedoch
bei jedem kuratierten Zertifikat übereinstimmen und dennoch bei einem Grenzfall
abweichen, den der Kurator nie bedacht hat. Zwei algorithmisch verschiedene
Kernel, die sich einen schnellen Ablehnungspfad teilen, sind der klassische
blinde Fleck: Beide lehnen dieselbe Familie fehlgeformter Terme frühzeitig ab
und wirken identisch, unterscheiden sich aber subtil bei fast wohlgetypten
Formen.

**Property-Fuzzing** ist die Langschwanz-Ergänzung: Es nimmt die kanonischen
Akzeptanzpfad-Zertifikate als **Seeds**, wendet strukturelle Mutationen an (1–3
pro Iteration) und lässt jeden Mutanten durch jeden registrierten Kernel laufen.
Die Eigenschaftsinvariante lautet:

> *Für jeden Mutanten kommt jeder registrierte Kernel zum selben Urteil
> (Akzeptieren oder Ablehnen).*

Eine Abweichung ist das Audit-Fehlersignal — genau ein solcher Fall ist ein
Kernel-Implementierungsfehler. 500 Iterationen laufen in ~50 ms; günstig in der
CI und fehlerdicht.

Das Gate ergänzt
[`--differential-kernel`](./three-kernel-differential.md) (das die *kuratierte*
kanonische Batterie durch dasselbe Register laufen lässt)
und [`--differential-lean-checker`](./differential-lean-checker.md)
(das die kuratierte Batterie sprachübergreifend Rust↔Lean prüft).

## 2. Architektur {#2-architecture}

```
        seed_certificates() (16 kanonische Akzeptanzpfad-Zertifikate +
                             1 handgebauter tieferer K-Kombinator-Seed)
                       ↓
     [Iteration N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 Mutationen aus der Grammatik mit 11 Regeln
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Unanimous|UnanimousReject|Disagreement }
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
     FuzzCampaignReport (Urteile + Shrink-Berichte + Coverage)
```

## 3. Seed-Portfolio {#3-seed-roster}

Die Seed-Menge stammt aus den **Akzeptanzpfad-Zertifikaten der kanonischen
Batterie** — den 15 Zertifikaten, die jeder registrierte Kernel akzeptiert. Dadurch
wird dasselbe Seed-Portfolio mit `--differential-kernel` geteilt: Eine Regression
in einem der beiden Gates prüft dieselbe Term-Oberfläche.

Ergänzt wird sie durch einen zusätzlichen handgebauten Seed — den **K-Kombinator**
(`λA. λB. λa. λ_. a` vom Typ `ΠA. ΠB. Πa. Π_. A`) — der eine
4-Binder-Verschachtelung besitzt, tiefer als alles in der kanonischen Batterie.
Das gibt Mutationsketten Spielraum, neuartige Formen zu erreichen, die die
flachen kanonischen Seeds allein nicht hervorbringen könnten.

Gesamt: 16 Seeds. Das Hinzufügen eines neuen Akzeptanzpfad-Zertifikats zur
kanonischen Batterie nimmt es automatisch in das Fuzz-Seed-Portfolio auf.

## 4. Mutationsgrammatik {#4-mutation-grammar}

11 Mutationen decken die tragenden Kanten des Kernels ab:

| Mutation | Was sie tut | Typische Wirkung |
|----------|-------------|------------------|
| `LiftAllUniverses { delta }` | Addiert `delta` zu jedem `Universe(level)` sowohl im Term als auch im Typ und schreitet dabei durch `Concrete`-Summanden von `Level::Succ`/`Max` | Bewahrt meist Typisierbarkeit (Kumulativitätstest) |
| `LiftTermUniversesOnly` | Hebt nur termseitige Universen an | Bricht meist — beide Kernel MÜSSEN identisch ablehnen |
| `LiftClaimedTypeUniversesOnly` | Hebt nur typseitige Universen an | Bricht meist — ebenso |
| `ReplaceTermWithUniverseZero` | Ersetzt Term durch `Universe(Concrete(0))` | Bricht meist |
| `ReplaceClaimedTypeWithUniverseZero` | Ersetzt Typ durch `Universe(Concrete(0))` | Bricht meist |
| `ReplaceTermWithFreeVariable { idx }` | Ersetzt Term durch `Var(idx)` (frei im leeren Kontext) | MUSS als `UnboundVariable` abgelehnt werden |
| `AppToNonFunction` | Hüllt Term in `App(term, Universe(0))` ein | MUSS ablehnen (App auf Nicht-Funktion) |
| `WrapTermInExtraLam { domain }` | Hüllt Term in eine zusätzliche Lambda-Schicht ein | Bricht meist (Termtyp ändert sich) |
| `SwapTermAndType` | Vertauscht die Felder `term` und `claimed_type` | Bricht meist |
| `PiDomainToUniverseZero` | Ersetzt die Domäne des obersten Pi-Binders durch `Universe(0)` | Bricht oft Rumpfkompatibilität |
| `LamDomainToUniverseZero` | Ersetzt die Domäne des obersten Lam-Binders durch `Universe(0)` | Bricht oft |

Eine **Mutationskette** besteht aus 1–3 nacheinander angewendeten Mutationen.
Ketten > 3 sättigen (Mutationen erzeugen keine neuartigen Formen mehr) und
verschwenden CI-Budget. `MAX_MUTATION_CHAIN_LEN = 3` ist die Konstante.

## 5. Determinismus + Reproduzierbarkeit {#5-determinism-reproducibility}

Der PRNG ist ein xorshift64*, initialisiert mit der `base_seed`-Konstante der
Kampagne (`0xA174_F022_5EE7_DEAD`). Keine Abhängigkeit vom `rand`-Crate — der
Kernel hält seine Abhängigkeitsfläche minimal.

**Gleicher Seed → gleiche Mutantenfolge.** Eine in der CI gefundene Abweichung
lässt sich lokal durch erneutes Ausführen mit dem protokollierten Seed eingrenzen;
das exakte Tripel `(iteration, seed_index, chain_tags)` im Audit-Bericht
identifiziert den fehlerhaften Mutanten eindeutig.

## 6. Shrinking {#6-shrinking}

Wird eine Abweichung gefunden, **schrumpft** der Testrahmen die Kette
**automatisch** auf einen minimalen Fehlerfall.

Algorithmus: gieriges Entfernen eines Elements, wiederholt bis zum Fixpunkt.
Versuchen Sie in jedem Schritt, eine Mutation aus der Kette zu entfernen (jede
Position), und lassen Sie den Lauf erneut durch das Register laufen. Die erste
Entfernung, die die Abweichung *erhält*, wird zur neuen Kette; iterieren. Terminiert,
wenn keine Entfernung eines einzelnen Elements die Abweichung erhält.

Für `MAX_MUTATION_CHAIN_LEN = 3` benötigt dies höchstens 6 Register-Aufrufe pro
Shrink — vernachlässigbare Kosten im Vergleich zum CI-Laufzeitbudget.

Eine auf leer geschrumpfte Kette ist die Fehlerklasse mit höchster Priorität:
Bereits der Seed allein weicht ab, was bedeutet, dass die Drift zwischen den
Kernel-Implementierungen schon auf der *unmutierten* kuratierten Oberfläche
besteht. Dies wird in der Audit-Ausgabe gesondert gemeldet.

## 7. Coverage-Instrumentierung {#7-coverage-instrumentation}

Für jede Kampagne werden drei Coverage-Achsen aufgezeichnet:

* **`per_mutation_hits`** — Zähler pro Mutations-Tag. Eine Mutation mit null
  Treffern über 500 Iterationen ist verdächtig (wahrscheinlich ein Fehler in
  `sample_mutation` oder eine Tag-Umbenennung).
* **`per_seed_hits`** — Zähler pro Seed-Index. In einer Kampagne mit 500
  Iterationen über 16 Seeds sollte jeder Seed ≈ 31 Treffer aufweisen
  (Round-Robin-Planung).
* **`chain_length_distribution`** — Histogramm der beobachteten Kettenlängen.
  Index `i` enthält die Anzahl der Iterationen, deren Kette die Länge `i+1`
  hatte. Die Verteilung sollte über `1..=MAX_MUTATION_CHAIN_LEN` annähernd
  gleichmäßig sein.

Wird im Klartext-Ausgabeformat angezeigt, wenn das Gate **besteht** — deckt
Sampling-Bias auf, bevor er einen Kernel-Fehler verdecken kann.

## 8. Fehlerklassen, die dieses Gate abfangen soll {#8-defects-this-gate-is-designed-to-catch}

Die Fehlerklassen, die dieses Gate abfängt und die `--differential-kernel`
(kuratierte Batterie) nicht erfassen kann:

* **Falsche de-Bruijn-Verschiebung in einem Kernel** — eine Verschiebung, die
  mit sich selbst übereinstimmt, aber von einem Closure-basierten Kernel
  abweicht. Mutationsketten, die Universen tief anheben, lösen die
  Verschiebungskaskade aus.
* **Off-by-one in der Universenarithmetik** — jede Kette, die mit
  `LiftAllUniverses` beginnt, tastet die Universenleiter ab.
* **η-Äquivalenz-Drift** — `WrapTermInExtraLam` erzeugt η-Redex-Formen; ein
  Kernel ohne η-Äquivalenz weicht ab.
* **Substitutions-Capture bei überschatteten Bindern** — verkettete
  Domänen-Umschreibungen (`PiDomainToUniverseZero`, dann `WrapTermInExtraLam`)
  bauen das Überschattungsmuster auf.

## 9. Lokal ausführen {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# JSON-Ausgabe (vollständige Abweichungsdetails + Coverage-Matrix).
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

## 10. Einbindung in CI {#10-wiring-in-ci}

Teil von `verum audit --bundle`. Keine externen Abhängigkeiten — vollständig
in-process Rust.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. Wartung {#11-maintenance}

**Einen Seed hinzufügen**: Fügen Sie ein Akzeptanzpfad-Zertifikat an die
kanonische Batterie an. Das Fuzz-Seed-Portfolio übernimmt es automatisch.

**Eine Mutation hinzufügen**:

1. Fügen Sie dem `Mutation`-Enum im Differential-Fuzz-Modul eine Variante hinzu.
2. Implementieren Sie ihren `apply_mutation`-Zweig.
3. Erweitern Sie das stabile Diagnose-Tag der Variante.
4. Erweitern Sie `sample_mutation`, damit sie gezogen wird.
5. Führen Sie `verum audit --differential-kernel-fuzz` aus; das neue Tag sollte
   in der Coverage-Matrix mit mehr als null Treffern erscheinen.

**Triage einer Abweichung**:

1. Lesen Sie die Abweichungsdetails + die geschrumpfte Minimalkette aus dem
   Audit-Bericht.
2. Rekonstruieren Sie den Mutanten, indem Sie die Minimalkette auf
   `seed_certificates()[seed_index]` anwenden.
3. Gehen Sie die abweichenden Kernel unabhängig schrittweise durch — der Kernel,
   der gemäß den Typisierungsregeln (`docs/research/proof-tree-formalization.md`)
   das falsche Urteil liefert, enthält den Fehler.
4. Fügen Sie ein Regressionszertifikat, das den minimalen Mutanten widerspiegelt,
   zur kanonischen Batterie hinzu, sodass der Fehler niemals stillschweigend
   wieder auftritt.

## 12. Querverweise {#12-cross-references}

- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — Slot A.
- [Drei-Kernel-Differentialprüfung](./three-kernel-differential.md) —
  das Schwester-Gate auf der kuratierten Batterie (gleiches Register, andere
  Eingabeverteilung).
- [Differentieller Lean-Checker](./differential-lean-checker.md) —
  sprachübergreifende Ergänzung.
- [`verum audit` CLI-Oberfläche](../tooling/cli.md#kernel-soundness-band-13-gates)
  — vollständige Tabelle der Audit-Flags.
