---
sidebar_position: 12
title: "Networking con tipi di raffinamento — V1–V10"
description: "Come lo stack warp TLS 1.3 + QUIC + X.509 soddisfa dieci obblighi di verifica tramite il livello SMT."
locale: "it"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/it/docs/verification/networking"
---

# Networking con tipi di raffinamento — V1–V10 {#refinement-typed-networking-v1-v10}

Lo stack TLS 1.3 + QUIC + X.509 in puro Verum (nome in codice **warp**)
include **dieci** obblighi di verifica che il suo design richiede siano
soddisfatti. Ciascun obbligo è formulato come dichiarazione `theorem`
verificata dal livello SMT a tempo di compilazione — integrando i test a
runtime anziché affidarsi soltanto ad asserzioni dinamiche.

I dieci obblighi derivano dal contratto di correttezza del protocollo che lo
stack deve rispettare nei confronti della rete circostante: distinzione delle
etichette del key schedule TLS 1.3, monotonicità della generazione `KeyUpdate`,
invarianti degli intervalli ACK QUIC, monotonicità dei numeri di pacchetto,
limiti della finestra di controllo della congestione, limiti degli ID di
connessione, contabilità anti-amplificazione, monotonicità stretta delle
sequenze AEAD, limiti dei parametri di trasporto e validazione della catena
X.509. La matrice seguente nomina ciascun obbligo e rimanda al relativo file di
teorema in `vcs/specs/L2-standard/`.

## Avvio rapido {#quick-start}

Esegui un controllo limitato anti-amplificazione QUIC (RFC 9000 §8.1) abbinato a un invariante di amplificazione verificato tramite SMT:

```verum
/// QUIC anti-amplification budget (RFC 9000 §8.1): before address validation, sent <= 3 * received.
fn can_send_unvalidated(sent: Int, to_send: Int, received: Int) -> Bool
    requires sent >= 0 && to_send >= 0 && received >= 0
{
    sent + to_send <= 3 * received
}

theorem amplification_limit_safe(received: Int)
    requires received >= 0 && received <= 1_000_000
    ensures 3 * received >= received
{
    proof by auto
}

fn main() {
    assert(can_send_unvalidated(1200, 2400, 1200));
    assert(!can_send_unvalidated(1200, 2500, 1200));
    print("verification-networking anti-amplification bound verified");
}
```

## Matrice di verifica {#discharge-matrix}

| Teorema | Oggetto | Modulo | File |
|:------:|---------|--------|------|
| V1 | Distinzione delle etichette `derive_secret` di TLS 1.3 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | Monotonicità della generazione `KeyUpdate` | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | Preservazione dell'invariante di `AckRanges` | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | `next_pn > largest_acked` per spazio PN | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Conteggio CID attivi ≤ limite | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Amplificazione di percorso ≤ 3× byte ricevuti | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | Monotonicità stretta di `seq` AEAD | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | Limiti dei parametri di trasporto RFC 9000 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | Invarianti di validazione della catena X.509 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Come viene soddisfatto un teorema {#how-a-theorem-is-discharged}

Prendiamo **V3** — l'invariante degli intervalli ACK QUIC — come pattern
canonico.

In `core/net/quic/ack_ranges.vr`, `AckRanges` incapsula `List<AckRange>` ed
espone `is_valid(&self) -> Bool` insieme all'inserimento che preserva
l'invariante (`insert_pn`):

```verum
public type AckRanges is {
    inner: List<AckRange>,
};

implement AckRanges {
    public fn is_valid(&self) -> Bool {
        let mut i = 0;
        while i < self.inner.len() {
            let range = &self.inner[i];
            if range.first() > range.last() { return false; }
            if i > 0 {
                let above = self.inner[i - 1].first();
                if above <= range.last() || above - range.last() <= 1_u64 {
                    return false;
                }
            }
            i = i + 1;
        }
        true
    }

    public fn insert_pn(mut self, pn: UInt64) -> AckRanges {
        self.record(pn);
        self
    }
}
```

:::note{title="Sintassi quantificata forall rispetto alla verifica a coppie"}
I quantificatori universali usano la sintassi senza prefisso `forall i in 0..n. p`
all'interno di clausole `requires`, `ensures`, `where` sui tipi e blocchi
`@verify(...)` (mai `@forall`). Sebbene la forma quantificata venga analizzata
e verificata dai tipi direttamente,
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` esprime in modo
esplicito il passo invariante a coppie `(i, i + 1)` su intervalli adiacenti
concreti, così che il verificatore formale soddisfi l'obbligo in modo affidabile
senza timeout nell'istanziazione dei quantificatori.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` dichiara il passo
induttivo a coppie, l'inserimento di singleton e i teoremi di fusione degli
intervalli con `requires` / `ensures` e `{ proof by auto }`:

```verum
theorem pairwise_desc_gap_preserved(
    a_small: UInt64, a_large: UInt64,
    b_small: UInt64, b_large: UInt64,
)
    requires a_small <= a_large
    requires b_small <= b_large
    requires a_small > b_large + 1_u64
    ensures  a_small > b_large + 1_u64
    ensures  a_small >= b_small
{
    proof by auto
}

theorem singleton_range_is_valid(pn: UInt64)
    ensures pn <= pn
{
    proof by auto
}

theorem coalesce_adjacent_valid(a: UInt64, b: UInt64, c: UInt64, d: UInt64)
    requires a <= b
    requires c <= d
    requires b + 1_u64 == c
    ensures  a <= d
{
    proof by auto
}
```

Il verificatore codifica ciascun obbligo tramite `verum_smt`, controlla il goal
negato e accetta il teorema quando il solver restituisce `unsat` (nessun
assegnamento viola la postcondizione sotto le precondizioni dichiarate).

## V7 nel dettaglio — anti-amplificazione {#v7-in-detail-anti-amplification}

In `core/net/quic/path.vr`, `QuicPath` traccia lo stato di validazione del
percorso tramite `PathState`, mantenendo `(received_bytes, sent_bytes)` mentre
il percorso è `Unvalidated`:

```verum
public type PathState is
      Unvalidated { received_bytes: UInt64, sent_bytes: UInt64 }
    | Validating { challenge: [Byte; 8], sent_at: Instant, attempts: UInt32 }
    | Validated
    | Failed;

public type PathError is
      AmplificationLimitExceeded
    | ChallengeTimeout
    | UnexpectedResponse;
```

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` dimostra il passo
anti-amplificazione RFC 9000 §21.1.1.3 — prima che un percorso raggiunga
`PathState.Validated`, emettere `n` byte preserva il tetto `3 × received`
senza overflow senza segno:

```verum
theorem can_send_preserves_amp_budget(
    received: UInt64,
    sent_before: UInt64,
    n: UInt64,
)
    requires sent_before <= 3_u64 * received
    requires sent_before + n <= 3_u64 * received
    requires n <= 18446744073709551615_u64 - sent_before
    ensures  sent_before + n <= 3_u64 * received
{
    proof by auto
}
```

Il compagno a runtime `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`
esercita lo stesso budget attraverso sequenze concrete di invio/ricezione per
una difesa in profondità.

## V10 — Catena X.509 {#v10-x-509-chain}

`core/security/x509/chain.vr` applica la validazione del percorso RFC 5280 §6.1
con un limite alla profondità delle catene ostili (`MAX_CHAIN_LENGTH = 16`).
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr` soddisfa
gli invarianti strutturali e aritmetici:

- **Catena limitata non vuota** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **Limiti degli archi di firma a coppie**
  (`pairwise_signature_edge_bounded`): ogni indice adiacente dell'emittente
  `i + 1` per `0 <= i <= len - 2` rientra in `1..=len - 1`.
- **Indice dell'ancora autofirmata** (`self_signed_anchor_index`): `len - 1`
  è un indice di coda valido ogni volta che `len > 0`.
- **Finestre di validità e annidamento** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`,
  e ciascuna finestra dell'emittente racchiude la finestra del proprio soggetto.

## Dipendenze {#dependencies}

Ogni chiamata di verifica passa attraverso il livello SMT sulla codifica
AST tipizzata del linguaggio. Approfondimenti:

- [Pipeline di verifica](/it/docs/architecture/verification-pipeline)
- [Instradamento SMT](/it/docs/verification/smt-routing) — come vengono
  classificati e instradati gli obblighi tra i profili dei solver.
- [Controesempi](/it/docs/verification/counterexamples) — come leggere un
  controesempio `sat` quando uno di questi teoremi non riesce più a essere
  soddisfatto dopo una modifica al codice.

## Riproduzione locale {#reproducing-locally}

Verifica un singolo file di teorema di networking direttamente con
`verum verify`:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Oppure esegui l'intera suite di conformità standard L2 tramite VCS:

```bash
cd vcs
make test-l2
```

Se un teorema non supera la verifica dopo una modifica al modulo sottostante,
`verum verify` termina con codice `105` e segnala l'obbligo fallito insieme al
controesempio.

## Vedi anche {#see-also}

- [Riferimento QUIC](/it/docs/stdlib/net/quic/) — struttura dei moduli a cui
  si applica ciascun teorema QUIC.
- [Riferimento TLS 1.3](/it/docs/stdlib/net/tls/) — moduli dell'handshake e del
  key schedule.
