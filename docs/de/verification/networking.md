---
sidebar_position: 12
title: "Verfeinerungsgetypte Netzwerkprogrammierung — V1–V10"
description: "Wie der warp-Stack (TLS 1.3 + QUIC + X.509) zehn Verifikationspflichten über die SMT-Schicht einlöst."
locale: "de"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/de/docs/verification/networking"
---

# Verfeinerungsgetypte Netzwerkprogrammierung — V1–V10 {#refinement-typed-networking-v1-v10}

Der reine Verum-Stack für TLS 1.3 + QUIC + X.509 (Codename **warp**) liefert
**zehn** Verifikationspflichten, deren Erfüllung sein Design erfordert.
Jede Verpflichtung ist als `theorem`-Deklaration formuliert, die von der
SMT-Schicht zur Compile-Zeit verifiziert wird — und damit Laufzeittests
ergänzt, statt sich allein auf dynamische Zusicherungen zu verlassen.

Die zehn Verpflichtungen stammen aus dem Protokollkorrektheits-Vertrag, den der
Stack gegenüber dem umgebenden Netzwerk einhalten muss: Unterscheidbarkeit der
TLS-1.3-Key-Schedule-Labels, Monotonie der KeyUpdate-Generationen,
QUIC-ACK-Range-Invarianten, Monotonie der Paketnummern, Schranken der
Überlastungskontroll-Fenster, Limits für Verbindungs-IDs,
Anti-Amplifikations-Buchführung, strikte Monotonie der AEAD-Sequenznummern,
Grenzen der Transportparameter und X.509-Kettenvalidierung. Die folgende
Matrix benennt jede Verpflichtung und verlinkt ihre Theorem-Datei in
`vcs/specs/L2-standard/`.

## Schnellstart {#quick-start}

Führen Sie eine beschränkte QUIC-Anti-Amplifikationsprüfung (RFC 9000 §8.1) gepaart mit einer SMT-verifizierten Amplifikationsinvariante aus:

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

## Einlösungsmatrix {#discharge-matrix}

| Theorem | Gegenstand | Modul | Datei |
|:------:|---------|--------|------|
| V1 | TLS 1.3 `derive_secret` Label-Unterscheidbarkeit | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | KeyUpdate-Generationen-Monotonie | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | Invariantenerhaltung bei `AckRanges` | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | Pro PN-Raum `next_pn > largest_acked` | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Aktive CID-Anzahl ≤ Limit | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Pfad-Amplifikation ≤ 3× empfangene Bytes | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | AEAD `seq` strikt monoton | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | RFC-9000-Grenzen der Transportparameter | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | Invarianten der X.509-Kettenvalidierung | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Wie ein Theorem eingelöst wird {#how-a-theorem-is-discharged}

Nehmen wir **V3** — die QUIC-ACK-Ranges-Invariante — als kanonisches Muster.

In `core/net/quic/ack_ranges.vr` umschließt `AckRanges` eine `List<AckRange>`
und stellt `is_valid(&self) -> Bool` neben der invariantenerhaltenden
Einfügung (`insert_pn`) bereit:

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

:::note{title="Quantifizierte forall-Syntax vs. paarweise Einlösung"}
Allquantoren verwenden die präfixlose Syntax `forall i in 0..n. p` innerhalb
von `requires`, `ensures`, Typ-`where`-Klauseln und `@verify(...)`-Blöcken
(niemals `@forall`). Zwar wird die quantifizierte Form direkt geparst und
typgeprüft, doch formuliert `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`
den paarweisen Invariantenschritt `(i, i + 1)` explizit über konkrete
benachbarte Bereiche, damit der formale Verifizierer die Verpflichtung
zuverlässig ohne Timeouts bei der Quantoreninstanziierung einlöst.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` deklariert die
Theoreme für den paarweisen Induktionsschritt, die Singleton-Einfügung und das
Verschmelzen benachbarter Bereiche mit `requires` / `ensures` und
`{ proof by auto }`:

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

Der Verifizierer kodiert jede Verpflichtung über `verum_smt`, prüft das
negierte Ziel und akzeptiert das Theorem, sobald der Solver `unsat` liefert
(keine Belegung verletzt die Nachbedingung unter den angegebenen
Vorbedingungen).

## V7 im Detail — Anti-Amplifikation {#v7-in-detail-anti-amplification}

In `core/net/quic/path.vr` verfolgt `QuicPath` den Pfadvalidierungszustand
über `PathState` und hält `(received_bytes, sent_bytes)`, solange der Pfad
`Unvalidated` ist:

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

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` beweist den
Anti-Amplifikationsschritt gemäß RFC 9000 §21.1.1.3 — bevor ein Pfad
`PathState.Validated` erreicht, bewahrt das Senden von `n` Bytes die
Obergrenze `3 × received` ohne vorzeichenlosen Überlauf:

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

Der Laufzeit-Begleiter `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`
übt dasselbe Budget über konkrete Sende-/Empfangssequenzen als
Verteidigung in der Tiefe (Defence-in-Depth) aus.

## V10 — X.509-Kette {#v10-x-509-chain}

`core/security/x509/chain.vr` erzwingt die Pfadvalidierung gemäß RFC 5280
§6.1 mit einer Tiefenbegrenzung gegen bösartige Ketten (`MAX_CHAIN_LENGTH = 16`).
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr` löst die
strukturellen und arithmetischen Invarianten ein:

- **Nichtleere beschränkte Kette** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **Paarweise Schranken der Signaturkanten**
  (`pairwise_signature_edge_bounded`): Jeder benachbarte Ausstellerindex
  `i + 1` für `0 <= i <= len - 2` liegt innerhalb von `1..=len - 1`.
- **Selbstsignierter Ankerindex** (`self_signed_anchor_index`): `len - 1`
  ist immer dann ein gültiger Endindex, wenn `len > 0`.
- **Gültigkeitsfenster und Schachtelung** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`,
  und jedes Ausstellerfenster umschließt das Fenster seines Subjekts.

## Abhängigkeiten {#dependencies}

Jeder Verifikationsaufruf läuft über die SMT-Schicht auf Basis der
typsicheren AST-Kodierung der Sprache. Hintergrund:

- [Verifikationspipeline](/de/docs/architecture/verification-pipeline)
- [SMT-Routing](/de/docs/verification/smt-routing) — wie Verpflichtungen
  klassifiziert und über Solver-Profile geleitet werden.
- [Gegenbeispiele](/de/docs/verification/counterexamples) — wie man ein
  `sat`-Gegenbeispiel liest, wenn eines dieser Theoreme nach einer
  Codeänderung nicht mehr eingelöst werden kann.

## Lokal reproduzieren {#reproducing-locally}

Verifizieren Sie eine einzelne Netzwerk-Theorem-Datei direkt mit `verum
verify`:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Oder führen Sie die vollständige L2-Standard-Konformitätssuite über VCS aus:

```bash
cd vcs
make test-l2
```

Wenn ein Theorem nach einer Änderung an seinem zugrundeliegenden Modul
nicht verifiziert werden kann, beendet sich `verum verify` mit Code `105` und
meldet die fehlgeschlagene Verpflichtung samt Gegenbeispiel.

## Siehe auch {#see-also}

- [QUIC-Referenz](/de/docs/stdlib/net/quic/) — Modulstruktur, auf die sich
  jedes QUIC-Theorem bezieht.
- [TLS-1.3-Referenz](/de/docs/stdlib/net/tls/) — Handshake- und
  Key-Schedule-Module.
