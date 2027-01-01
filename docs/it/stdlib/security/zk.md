---
sidebar_position: 9
title: "zk — Halo2 + STARK a conoscenza zero"
description: "Halo2 + KZG10 (stile Plonk su BLS12-381) e STARK + FRI (sicurezza post-quantistica, setup trasparente). Due sistemi di prova a conoscenza zero complementari che condividono un design circuit-DSL."
status: partial
status_detail: "Ring 5 (domain). Motori Halo2 + KZG10 e STARK + FRI in puro Verum; core-tests/security/zk/halo2/{circuit, prover, srs, verifier} e core-tests/security/zk/stark/{air, prover} passano sotto l'interprete, mentre core-tests/security/zk/stark/verifier resta non verificato e la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/it/docs/stdlib/security/zk"
---

# `core.security.zk` — sistemi di prova a conoscenza zero {#core-security-zk-zero-knowledge-proof-systems}

**Ring 5 (`domain`) — Motori di prova Halo2 + KZG10 e STARK + FRI in puro Verum**

Il modulo fornisce motori **Halo2 + KZG10** e **STARK + FRI** in puro Verum
(`core/security/zk/halo2/engine.vr` e `core/security/zk/stark/engine.vr`),
senza shim C/C++ e senza intrinsic di runtime non registrati. Entrambi offrono
builder per circuiti/AIR, valutatori iterativi, generazione delle prove e
verifica. La tabella riporta le caratteristiche dei sistemi di prova
sottostanti.

| Sistema | Setup | Sicuro PQ | Dimensione prova | Tempo di verifica | Ideale per |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | SRS universale (una cerimonia, qualsiasi circuito) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | prove rollup, aggregazione ricorsiva, prove a vita breve |
| **STARK + FRI** | trasparente (solo scelta di campo + hash) | ✓ (solo resistenza alle collisioni) | ~50–200 KB | ~5–15 ms | attestazioni a lungo termine, deployment post-quantistici |

Entrambi i sistemi condividono il **pattern di design circuit-DSL**: l'utente
costruisce una descrizione immutabile della relazione da provare (`Circuit` per
Halo2, `Air` per STARK), quindi invoca il prover con gli input di witness. Gli
artefatti lato verificatore (`VerifyingKey` / `AirVk`) sono indirizzati per
contenuto (content-addressed).

---

## Quando scegliere l'uno o l'altro {#choosing-a-proof-system}

### Scegliere Halo2 se {#choose-halo2-if}

* Occorrono **prove minuscole** su rete (1–2 KB contro 50–200 KB).
* Occorre **composizione ricorsiva delle prove** — provare N prove in
  un'unica prova esterna succinta, usata dagli aggregatori rollup.
* Il proprio modello di fiducia accetta una cerimonia SRS universale una tantum.
* Serve la massima velocità di verifica per volumi elevati di prove.

### Scegliere STARK se {#choose-stark-if}

* Serve **sicurezza post-quantistica** immediata. STARK si basa esclusivamente
  sulla resistenza alle collisioni dell'hash sottostante; non si applicano
  assunzioni su reticoli o pairing.
* Serve un **setup trasparente** — nessuna cerimonia, nessun toxic waste.
* Si ottimizza per il throughput del prover su GPU standard.
* Il verificatore può assorbire 50–200 KB per prova.

I due sistemi non si escludono a vicenda — un deployment ibrido usa Halo2 per i
percorsi rollup caldi e STARK per le attestazioni d'archivio a lungo termine.

---

## Layout del circuito Halo2 {#halo2-circuit-layout}

`core.security.zk.halo2` esporta `CircuitColumnType`, `GateConstraint`,
`ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` e `precompute`.
La configurazione assegna indici consecutivi in modo indipendente alle colonne
advice, instance, fixed e selector. `build(k)` consuma la configurazione e
restituisce colonne, selettori, gate e lookup nell'ordine di dichiarazione. Il
numero di righe è `2^k` e deve rientrare in un `Int` con segno.

### Avvio rapido {#quick-start}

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
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

Ogni gate necessita di almeno un vincolo. Un lookup richiede un selettore
allocato e una colonna di tabella fissa per ciascuna espressione di input.
`set_membership_constraint` aggiunge un lookup a colonna singola e rifiuta una
tabella del tipo errato. `gate_count()`, `lookup_count()`, `selector_count()`
e `column_count()` ispezionano il layout memorizzato.

`UniversalSrs.capacity_exponent()` fornisce l'esponente dimensionale supportato.
`precompute` valida tale esponente rispetto al circuito prima di derivare le
chiavi di prova e di verifica. Il motore Halo2 in puro Verum
(`core/security/zk/halo2/engine.vr`) implementa NTT/INTT radix-2 di
Cooley-Tukey su `F_r` di BLS12-381 e LDE coset, cerimonia SRS KZG10 universale
(`setup`, `setup_with_entropy`, `verify`, `serialize`, `load`) su `G1`/`G2` di
BLS12-381, un flattener e valutatore iterativo (a zero ricorsione) per
`GateConstraint`, gate personalizzati, boleanità dei selettori, argomenti di
permutazione copy-constraint Plonk, argomenti di lookup Halo2, suddivisione del
quoziente in chunk e apertura KZG10 multi-punto in batch con verifica in batch.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

Reed-Solomon IOP con test di basso grado FRI. Sicuro in ambito post-quantistico
sotto resistenza alle collisioni della funzione hash. Setup trasparente. Usato
da StarkWare, RISC Zero, Plonky3 e design di zk-VM ricorsive.

### Sottomoduli {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr (polinomio sulle celle di traccia) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — Motore STARK + FRI in puro Verum (campi, NTT, Merkle, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Algebraic Intermediate Representation {#air-algebraic-intermediate-representation}

In uno STARK, l'asserzione del prover è «esiste una *traccia* (una sequenza di
N righe di K elementi di campo ciascuna) tale che:

1. ogni riga tranne l'ultima soddisfa il *vincolo di transizione* rispetto
   alla successiva;
2. alcune celle specifiche soddisfano i *vincoli al contorno* (boundary
   constraints)».

L'AIR è il *linguaggio* in cui vengono espressi entrambi i tipi di vincolo:
polinomi multivariati di basso grado sulle colonne della traccia.

### Scelta del campo {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — adatto a SIMD, famiglia M31
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — adatto a NTT, Plonky3
    | Custom { public modulus: List<Byte> };
```

### Superficie API {#api-surface}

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

`build()` consuma il builder. Verifica il numero di righe potenza di due, il
numero positivo di colonne, la lunghezza rappresentabile in byte e l'arità
degli input pubblici. Ogni transizione può fare riferimento alla riga corrente o
a quella successiva. Colonne, righe al contorno ed esponenti polinomiali vengono
controllati prima che l'AIR venga restituito. `prove()` verifica il numero di
input e la forma della traccia prima di richiedere la generazione della prova.
Una riga finale parziale segnala la lunghezza effettiva della traccia in byte e
i byte richiesti per riga.


### Parametri della prova {#proof-params}

`ProofParams.{fast, production}` sono budget preimpostati per il compromesso
tra solidità (soundness) e dimensione:

* `fast()` — solidità a 100 bit, prover rapido. Adatto a testnet, ambienti
  di sviluppo e prove a basso impatto.
* `production()` — solidità a 128 bit, prover più lento, prove più grandi.

In alternativa, costruire direttamente un letterale record (`ProofParams { blowup_factor, num_queries, grinding_factor }`; tutti e tre i campi sono `public`).

### Generazione e verifica delle prove {#proof-generation-and-verification}

Il motore STARK in puro Verum (`core/security/zk/stark/engine.vr`) implementa
l'intera pipeline di generazione e verifica direttamente in Verum senza binding
a prover esterni:

- **Campi finiti**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), estensione quadratica di Mersenne31 `F_{p^2}` (2-adicità 32) e moduli primi arbitrari tramite `BigUint`.
- **Aritmetica dei polinomi e della traccia**: NTT/INTT radix-2 iterativa di Cooley-Tukey, estensione a basso grado su coset e valutazione iterativa in ordine prefisso di `AirTerm` con limitazione del grado (a zero ricorsione).
- **Commitment e FRI**: alberi di Merkle BLAKE3 con separazione di dominio RFC 6962, trascrizione sponge Fiat-Shamir, polinomio di composizione DEEP-ALI, folding FRI, grinding proof-of-work e verifica singola/in batch.

## Moduli correlati {#related-modules}

* [`core.security.ecc.bls12_381`](/it/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — backend di pairing per Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/it/docs/stdlib/hash#blake3) —
  backend di commitment Merkle per STARK.

---

## Riferimenti {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
