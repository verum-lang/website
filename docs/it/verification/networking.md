---
sidebar_position: 12
title: "Networking con tipi di raffinamento — V1–V10"
description: "Come lo stack warp TLS 1.3 + QUIC + X.509 soddisfa dieci obblighi di verifica tramite il livello SMT."
locale: "it"
canonicalId: "verification/networking"
canonicalSha256: "e31a8992e63afe61"
slug: "/it/docs/verification/networking"
---

# Networking con tipi di raffinamento — V1–V10 {#refinement-typed-networking-v1-v10}

Lo stack TLS 1.3 + QUIC + X.509 in puro Verum (nome in codice **warp**)
include **dieci** obblighi di verifica che il suo design richiede siano
soddisfatti. Ciascuno è espresso con tipi di raffinamento al sito di chiamata,
così il livello SMT li soddisfa in fase di compilazione — non sono
asserzioni a runtime né unit test.

I dieci obblighi derivano dal contratto di correttezza del protocollo che
lo stack deve rispettare nei confronti della rete circostante: buona
formazione della macchina a stati dell'handshake TLS 1.3, monotonicità
dei numeri di pacchetto QUIC, limiti non degeneri della finestra di
controllo della congestione, contabilità anti-amplificazione, monotonicità
stretta delle sequenze AEAD, limiti dei parametri di trasporto e validazione
della catena X.509. La matrice seguente nomina ciascun obbligo e rimanda
alla relativa prova.

Questa pagina associa ogni obbligo al suo file di teorema, al tipo che
porta il contratto e alla tattica di prova usata dal solver.

## Matrice di verifica {#discharge-matrix}

| Teorema | Oggetto | File | Tempo di prova |
|:------:|---------|------|:----------:|
| V1 | Distinzione delle etichette `derive_secret` di TLS 1.3 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | Monotonicità della generazione `KeyUpdate` | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | Preservazione dell'invariante di `AckRanges.insert` | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | `next_pn > largest_acked` per spazio PN | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | Conteggio CID attivi ≤ limite | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | Amplificazione di percorso ≤ 3× byte ricevuti | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | Monotonicità stretta di `seq` AEAD | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | Limiti dei parametri di trasporto | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | Validazione della catena X.509 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## Come viene soddisfatto un teorema {#how-a-theorem-is-discharged}

Prendiamo **V3** — l'invariante degli intervalli ACK — come pattern canonico.

Il tipo `AckRanges` porta il proprio invariante in un raffinamento:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // strettamente decrescente, gap ≥ 2
```

:::note{title="Sintassi quantificata `forall` rispetto alla verifica a coppie"}

I quantificatori universali usano la sintassi senza prefisso `forall i in 0..n. p`
all'interno di clausole `requires`, `ensures`, `where` sui tipi e blocchi `@verify(...)`
(mai `@forall`). Sebbene la forma quantificata venga analizzata e verificata dai tipi
direttamente, `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` esprime in modo
esplicito il passo invariante a coppie `(i, i + 1)` su intervalli adiacenti concreti,
così che il verificatore formale soddisfi l'obbligo in modo affidabile senza timeout
nell'istanziazione dei quantificatori.

:::

`AckRanges.insert(pn)` porta una postcondizione:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` dichiara l'obbligo:

```verum
@verify(formal)
theorem v3_insert_preserves_invariant
    (ranges: AckRanges, pn: UInt64) -> Bool
{
    let mut copy = ranges.clone();
    match copy.insert(pn) {
        Ok(_) => well_formed(&copy),
        Err(_) => true,
    }
}
```

`well_formed` è lo stesso predicato `forall` portato dal tipo. Il
verificatore prende l'AST di `insert` (che risiede in
`core/net/quic/ack_ranges.vr`), lo codifica tramite `verum_smt::backend`
ed emette la condizione di verifica (VC) su `(ranges, pn)`. Il compilatore
instrada l'obbligo tramite la strategia `refinement_reflection` descritta in
[`verification/smt-routing`](/it/docs/verification/smt-routing) e restituisce
`unsat` (la negazione della postcondizione è insoddisfacibile), che
costituisce la prova di validità.

## V7 nel dettaglio — anti-amplificazione {#v7-in-detail-anti-amplification}

`Path` tiene traccia di `bytes_sent` e `bytes_received` e controlla
l'emissione in uscita:

```verum
public type Path is {
    state:           PathState,
    bytes_sent:      UInt64,
    bytes_received:  UInt64,
    // ...
};

implement Path {
    public fn can_send(&self, requested: UInt64) -> Result<(), PathError>
        ensures match state {
            PathState.Validated => true,
            _ => self.bytes_sent + requested <= 3 * self.bytes_received,
        };
}
```

V7 stabilisce che: finché il percorso non è validato, nessuna chiamata a
`can_send` può restituire `Ok(_)` se ciò farebbe superare a `bytes_sent` il
tetto 3×. Il solver soddisfa questo obbligo dimostrando l'implicazione:
`requested ≤ 3*bytes_received - bytes_sent` (l'unico ramo che restituisce Ok).

Compagno a runtime: `path_anti_amp.vr` esercita la stessa proprietà tramite
decine di sequenze di inserimento per una difesa in profondità verificabile
anche tramite ispezione diretta.

## V10 — Catena X.509 {#v10-x-509-chain}

Il più strutturale dei dieci. `VerifiedChain` porta:

```verum
public type VerifiedChain is List<Certificate>
    where self.len() > 0
       && forall i in 0..self.len()-2.
              self[i+1].public_key.verify(
                  self[i].tbs_signed,
                  self[i].signature,
                  self[i].signature_alg)
       && (self[self.len()-1] in trust_store);
```

Tre sottocondizioni: non vuota, firma valida su ogni arco adiacente,
ancora presente nel trust store. `chain.validate(chain, &trust)` è la
funzione costruttiva il cui tipo di ritorno è il tipo di raffinamento
`VerifiedChain` — quindi chiamarla ed estrarne il valore costituisce
l'artefatto di prova.

## Dipendenze {#dependencies}

Ogni chiamata di verifica passa attraverso il livello SMT su QF_AUFLIA modulo
la codifica AST tipizzata del linguaggio. Approfondimenti:

- [Pipeline di verifica](/it/docs/architecture/verification-pipeline)
- [Instradamento SMT](/it/docs/verification/smt-routing) — quando usare SMT
  rispetto alla riflessione dei raffinamenti rispetto all'interprete astratto
  di fallback.
- [Controesempi](/it/docs/verification/counterexamples) — come leggere un
  fallimento di `unsat` quando uno di questi teoremi non viene più soddisfatto
  dopo una modifica al codice.

## Riproduzione locale {#reproducing-locally}

```bash
$ cd vcs
$ make test-l2-net
[…]
v1_derive_secret_theorem.vr      verify-pass   (2412 ms)
v2_key_update_theorem.vr         verify-pass   (2737 ms)
v3_ackranges_theorem.vr          verify-pass   (3104 ms)
v4_pn_monotonic_theorem.vr       verify-pass   (1851 ms)
v5_newreno_window_theorem.vr     verify-pass   (2189 ms)
v6_cid_cap_theorem.vr            verify-pass   (1923 ms)
v7_anti_amp_theorem.vr           verify-pass   (2037 ms)
v8_aead_seq_theorem.vr           verify-pass   (1647 ms)
v9_transport_params_theorem.vr   verify-pass   (2519 ms)
v10_chain_validation_theorem.vr  verify-pass   (3389 ms)
```

Se uno qualsiasi dei dieci passa a `verify-fail` dopo una modifica al
relativo modulo sottostante, la modifica viene rifiutata in fase di
compilazione — la stessa disciplina di un errore di tipo. Il gate CI
esegue ciascun obbligo sul corpus di networking `warp` a ogni commit.

## Vedi anche {#see-also}

- [Riferimento QUIC](/it/docs/stdlib/net/quic/) — struttura dei moduli a cui
  si applica ciascun teorema.
- [Riferimento TLS 1.3](/it/docs/stdlib/net/tls/) — lato handshake.
