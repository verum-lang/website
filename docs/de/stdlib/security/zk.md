---
sidebar_position: 9
title: "zk — Halo2 + STARK Zero-Knowledge"
description: "Halo2 + KZG10 (Plonk-artig über BLS12-381) und STARK + FRI (PQ-sicher, transparentes Setup). Zwei komplementäre Zero-Knowledge-Beweissysteme mit gemeinsamem Circuit-DSL-Design."
status: partial
status_detail: "Ring 5 (domain). Halo2 + KZG10- und STARK + FRI-Engines in reinem Verum; core-tests/security/zk/halo2/{circuit, prover, srs, verifier} und core-tests/security/zk/stark/{air, prover} bestehen im Interpreter, während core-tests/security/zk/stark/verifier unverifiziert bleibt und die native AOT-Parität separat nachverfolgt wird."
locale: "de"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/de/docs/stdlib/security/zk"
---

# `core.security.zk` — Zero-Knowledge-Beweissysteme {#core-security-zk-zero-knowledge-proof-systems}

**Ring 5 (`domain`) — Halo2 + KZG10- und STARK + FRI-Beweis-Engines in reinem Verum**

Das Modul liefert reine Verum-Engines für **Halo2 + KZG10** und **STARK + FRI**
(`core/security/zk/halo2/engine.vr` und `core/security/zk/stark/engine.vr`)
ohne C/C++-Shims und ohne unregistrierte Laufzeit-Intrinsics. Beide bieten
Circuit-/AIR-Builder, iterative Auswerter sowie Beweiserzeugung und
Verifikation. Die Tabelle zeigt die Eigenschaften der zugrundeliegenden
Beweissysteme.

| System | Setup | PQ-sicher | Beweisgröße | Verifikationszeit | Am besten geeignet für |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | universelles SRS (eine Zeremonie, beliebige Schaltung) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | Rollup-Beweise, rekursive Aggregation, kurzlebige Beweise |
| **STARK + FRI** | transparent (nur Wahl von Körper + Hash) | ✓ (nur Kollisionsresistenz) | ~50–200 KB | ~5–15 ms | langlebige Attestierungen, Post-Quantum-Deployments |

Beide Systeme teilen dasselbe **Circuit-DSL-Entwurfsmuster**: Der Benutzer
konstruiert eine unveränderliche Beschreibung der zu beweisenden Relation
(`Circuit` für Halo2, `Air` für STARK) und ruft anschließend den Prover mit
Zeugeneingaben (Witnesses) auf. Verifiziererseitige Artefakte (`VerifyingKey` /
`AirVk`) sind inhaltsadressiert.

---

## Wann welches System wählen {#choosing-a-proof-system}

### Halo2 wählen, wenn {#choose-halo2-if}

* Sie **winzige Beweise** auf der Leitung benötigen (1–2 KB statt 50–200 KB).
* Sie **rekursive Beweiskomposition** benötigen — das Beweisen von N Beweisen in
  einem einzigen kompakten äußeren Beweis, wie von Rollup-Aggregatoren genutzt.
* Ihr Vertrauensmodell eine einmalige universelle SRS-Zeremonie akzeptiert.
* Sie maximale Verifikationsgeschwindigkeit bei hohem Beweisvolumen benötigen.

### STARK wählen, wenn {#choose-stark-if}

* Sie **Post-Quantum-Sicherheit** von Grund auf benötigen. STARK beruht
  ausschließlich auf der Kollisionsresistenz der zugrundeliegenden Hashfunktion;
  Gitter- und Pairing-Annahmen greifen hier nicht.
* Sie ein **transparentes Setup** benötigen — keine Zeremonie, kein Toxic Waste.
* Sie auf maximalen Prover-Durchsatz auf Standard-GPUs optimieren.
* Ihr Verifizierer 50–200 KB pro Beweis aufnehmen kann.

Beide Systeme schließen einander nicht aus — ein hybrides Deployment
nutzt Halo2 für heiße Rollup-Pfade und STARK für langlebige
Archiv-Attestierungen.

---

## Halo2-Schaltungslayout {#halo2-circuit-layout}

`core.security.zk.halo2` exportiert `CircuitColumnType`, `GateConstraint`,
`ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` und `precompute`.
Die Konfiguration weist Advice-, Instance-, Fixed- und Selector-Spalten
unabhängig voneinander fortlaufende Indizes zu. `build(k)` konsumiert die
Konfiguration und liefert deren Spalten, Selectors, Gates und Lookups in
Deklarationsreihenfolge zurück. Die Zeilenanzahl beträgt `2^k` und muss in ein
vorzeichenbehaftetes `Int` passen.

### Schnellstart {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "gültiges Layout erwartet"),
    }
}
```

Jedes Gate benötigt mindestens eine Nebenbedingung. Ein Lookup benötigt einen
allozierten Selector und eine Fixed-Tabellenspalte für jeden Eingabeausdruck.
`set_membership_constraint` fügt ein einspaltiges Lookup hinzu und weist eine
Tabelle falschen Typs zurück. `gate_count()`, `lookup_count()`,
`selector_count()` und `column_count()` inspizieren das gespeicherte Layout.

`UniversalSrs.capacity_exponent()` liefert den unterstützten Exponenten.
`precompute` prüft diesen Exponenten gegen die Schaltung, bevor Proving Key und
Verifying Key abgeleitet werden. Die reine Verum-Halo2-Engine
(`core/security/zk/halo2/engine.vr`) implementiert BLS12-381-`F_r`-Radix-2-Cooley-Tukey-NTT/INTT
und Coset-LDE, die universelle KZG10-SRS-Zeremonie (`setup`,
`setup_with_entropy`, `verify`, `serialize`, `load`) über BLS12-381-`G1`/`G2`,
einen iterativen (rekursionsfreien) `GateConstraint`-Flattener und -Auswerter,
benutzerdefinierte Gates, Selektor-Booleschheit, Plonk-Copy-Constraint-Permutationsargumente,
Halo2-Lookup-Argumente, Quotienten-Chunking sowie gebündelte Mehrpunkt-KZG10-Öffnung
und Batch-Verifikation.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

Reed-Solomon-IOP mit FRI-Low-Degree-Test. Post-Quantum-sicher unter der
Kollisionsresistenz der Hashfunktion. Transparentes Setup. Verwendet von
StarkWare, RISC Zero, Plonky3 sowie in rekursiven zk-VM-Designs.

### Untermodule {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR-DSL: Expr (Polynom über Trace-Zellen) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — STARK + FRI-Engine in reinem Verum (Körper, NTT, Merkle, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Algebraische Zwischendarstellung {#air-algebraic-intermediate-representation}

Bei einem STARK lautet die Behauptung des Provers: „Es existiert ein *Trace*
(eine Folge von N Zeilen mit jeweils K Körperelementen), sodass:

1. jede Zeile außer der letzten die *Übergangsbedingung* (Transition Constraint)
   gegenüber ihrem Nachfolger erfüllt;
2. bestimmte Zellen die *Randbedingungen* (Boundary Constraints) erfüllen.“

Die AIR ist die *Sprache*, in der beide Arten von Bedingungen ausgedrückt werden:
multivariate Polynome niedrigen Grades über den Trace-Spalten.

### Körperwahl {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — SIMD-freundlich, M31-Familie
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — NTT-freundlich, Plonky3
    | Custom { public modulus: List<Byte> };
```

### API-Oberfläche {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` konsumiert den Builder. Es prüft die Zweierpotenz-Zeilenanzahl, eine
positive Spaltenanzahl, eine darstellbare Byte-Länge und die Stelligkeit der
öffentlichen Eingaben. Jede Transition kann auf die aktuelle oder nächste Zeile
verweisen. Spalten, Randzeilen und Polynomexponenten werden geprüft, bevor die
AIR zurückgegeben wird. `prove()` prüft Eingabeanzahl und Trace-Form, bevor
die Beweiserzeugung angefordert wird. Eine unvollständige Abschlusszeile meldet
die tatsächliche Trace-Länge in Bytes und die erforderlichen Bytes pro Zeile.


### Beweisparameter {#proof-params}

`ProofParams.{fast, production}` sind voreingestellte Budgets für den
Kompromiss zwischen Soundness und Größe:

* `fast()` — 100-Bit-Soundness, schneller Prover. Geeignet für Testnet,
  Entwicklungsumgebungen und Beweise mit geringem Risiko.
* `production()` — 128-Bit-Soundness, langsamerer Prover, größere Beweise.

Oder konstruieren Sie direkt ein Record-Literal (`ProofParams { blowup_factor, num_queries, grinding_factor }`; alle drei Felder sind `public`).

### Beweiserzeugung und Verifikation {#proof-generation-and-verification}

Die reine Verum-STARK-Engine (`core/security/zk/stark/engine.vr`) implementiert
die vollständige Beweis- und Verifikationspipeline direkt in Verum ohne externe
Prover-Bindings:

- **Endliche Körper**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), quadratische Erweiterung Mersenne31 `F_{p^2}` (2-Adizität 32) sowie beliebige benutzerdefinierte Primmoduli über `BigUint`.
- **Polynom- und Trace-Arithmetik**: Iterative Radix-2-Cooley-Tukey-NTT/INTT, Coset-Low-Degree-Extension sowie iterative `AirTerm`-Auswertung und Gradbegrenzung in Präfixreihenfolge (ohne Rekursion).
- **Commitments & FRI**: Domänengetrennte BLAKE3-Merkle-Bäume nach RFC 6962, Fiat-Shamir-Sponge-Transkript, DEEP-ALI-Kompositionspolynom, FRI-Folding, Proof-of-Work-Grinding sowie Einzel- und Batch-Verifikation.

## Verwandte Module {#related-modules}

* [`core.security.ecc.bls12_381`](/de/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — Pairing-Backend für Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/de/docs/stdlib/hash#blake3) —
  Merkle-Commitment-Backend für STARK.

---

## Referenzen {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
