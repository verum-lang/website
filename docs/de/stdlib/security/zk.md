---
sidebar_position: 9
title: "zk — Halo2 + STARK Zero-Knowledge"
description: "Halo2 + KZG10 (Plonk-artig über BLS12-381) und STARK + FRI (PQ-sicher, transparentes Setup). Zwei komplementäre Zero-Knowledge-Beweissysteme mit gemeinsamem Circuit-DSL-Design."
locale: "de"
canonicalId: "stdlib/security/zk"
canonicalSha256: "dac80dd68c652cd4"
slug: "/de/docs/stdlib/security/zk"
---

# `core.security.zk` — Zero-Knowledge-Beweissysteme {#core-security-zk-zero-knowledge-proof-systems}

Das Modul deklariert Halo2- und STARK-Schnittstellen. Der STARK-Builder prüft
und friert eine algebraische Zwischendarstellung (AIR) ein. Das Erzeugen eines
Beweises, das Berechnen eines Verifiziererschlüssel-Digests und das Verifizieren
eines Beweises erfordern separate kryptographische Operationen. Die Tabelle
zeigt die Eigenschaften der zugrundeliegenden Beweissysteme.

| System | Setup | PQ-sicher | Beweisgröße | Verifikationszeit | Am besten geeignet für |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | universelles SRS (eine Zeremonie, beliebige Schaltung) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | Rollup-Beweise, rekursive Aggregation, kurzlebige Beweise |
| **STARK + FRI** | transparent (nur Wahl von Körper + Hash) | ✓ (nur Kollisionsresistenz) | ~50–200 KB | ~5–15 ms | langlebige Attestierungen, Deployments mit PQ-Roadmap |

Beide Systeme teilen dasselbe **Circuit-DSL-Entwurfsmuster**: Der Benutzer
konstruiert eine unveränderliche Beschreibung der zu beweisenden Relation
(`Circuit` für Halo2, `Air` für STARK) und ruft anschließend den Prover mit
Zeugeneingaben (Witnesses) auf. Verifiziererseitige Artefakte (`VerifyingKey` /
`AirVk`) sind inhaltsadressiert.

---

## Wann welches System wählen {#when-to-choose-which}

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
`precompute` vergleicht diesen Exponenten mit der Schaltung, bevor ein
Proving Key und ein Verifying Key angefordert werden. Setup, Schlüsselgenerierung,
Beweiserzeugung und Verifikation erfordern kryptographische Operationen, die
im ausgelieferten Backend nicht verfügbar sind.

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
    | Custom { modulus: List<Byte> };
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

Alternativ können explizit `(blowup_factor, num_queries, grinding_factor)` übergeben werden.

### Beweiserzeugung und Verifikation {#proof-generation-and-verification}

Ein wohlgeformter Trace benötigt weiterhin den STARK-Prover. Die registrierten
VBC-Operationen implementieren `verum.crypto.stark_prove`,
`verum.crypto.stark_air_digest` oder `verum.crypto.stark_verify` nicht. Ein
Aufruf, der eine dieser Operationen erreicht, kann weder einen Beweis noch ein
Verifikationsergebnis erzeugen. Der Builder und seine Eingabeprüfungen laufen
unabhängig von diesen Operationen.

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
