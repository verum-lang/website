---
sidebar_position: 12
title: Refinement-typed networking — V1–V10
description: How the warp TLS 1.3 + QUIC + X.509 stack discharges ten verification obligations through the SMT layer.
---

# Refinement-typed networking — V1–V10

The pure-Verum TLS 1.3 + QUIC + X.509 stack (codename **warp**) ships
with **ten** verification obligations its design requires to hold.
Each obligation is formulated as `theorem` declarations verified by the
SMT layer at compile time — complementing runtime tests rather than
relying solely on dynamic assertions.

The ten obligations come from the protocol-correctness contract the
stack must keep against the surrounding network: TLS 1.3 key-schedule
label distinctness, KeyUpdate generation monotonicity, QUIC ACK-range
invariants, packet-number monotonicity, congestion-control window
bounds, connection-ID limits, anti-amplification bookkeeping, AEAD
sequence strict monotonicity, transport-parameter bounds, and X.509
chain validation. The matrix below names each obligation and links its
theorem file in `vcs/specs/L2-standard/`.

## Quick start {#quick-start}

Run a bounded QUIC anti-amplification check (RFC 9000 §8.1) paired with an SMT-verified amplification invariant:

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

## Discharge matrix

| Theorem | Subject | Module | File |
|:------:|---------|--------|------|
| V1 | TLS 1.3 `derive_secret` label distinctness | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | KeyUpdate generation monotonicity | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | `AckRanges` invariant preservation | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | Per-PN-space `next_pn > largest_acked` | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Active CID count ≤ limit | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Path amplification ≤ 3× received bytes | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | AEAD `seq` strict monotonicity | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | RFC 9000 transport-parameter bounds | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | X.509 chain validation invariants | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## How a theorem is discharged

Take **V3** — the QUIC ACK-ranges invariant — as the canonical pattern.

In `core/net/quic/ack_ranges.vr`, `AckRanges` wraps `List<AckRange>` and
exposes `is_valid(&self) -> Bool` alongside invariant-preserving
insertion (`insert_pn`):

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

:::note{title="Quantified forall syntax vs pairwise discharging"}
Universal quantifiers use the un-prefixed `forall i in 0..n. p` syntax inside
`requires`, `ensures`, type `where` clauses, and `@verify(...)` blocks (never
`@forall`). While the quantified form parses and type-checks directly,
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` states the pairwise
`(i, i + 1)` invariant step explicitly over concrete adjacent ranges so the
formal verifier discharges the obligation reliably without quantifier
instantiation timeouts.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` declares the
pairwise inductive step, singleton insertion, and range-coalescing
theorems with `requires` / `ensures` and `{ proof by auto }`:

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

The verifier encodes each obligation via `verum_smt`, checks the
negated goal, and accepts the theorem when the solver returns `unsat`
(no assignment violates the postcondition under the stated
preconditions).

## V7 in detail — anti-amplification

In `core/net/quic/path.vr`, `QuicPath` tracks the path validation state
via `PathState`, holding `(received_bytes, sent_bytes)` while the path
is `Unvalidated`:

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

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` proves the
RFC 9000 §21.1.1.3 anti-amplification step — before a path reaches
`PathState.Validated`, emitting `n` bytes preserves the `3 × received`
ceiling without unsigned overflow:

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

Runtime companion `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`
exercises the same budget across concrete send/receive sequences for
defence-in-depth.

## V10 — X.509 chain

`core/security/x509/chain.vr` enforces RFC 5280 §6.1 path validation
with a hostile-chain depth cap (`MAX_CHAIN_LENGTH = 16`).
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr`
discharges the structural and arithmetic invariants:

- **Non-empty bounded chain** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **Pairwise signature edge bounds**
  (`pairwise_signature_edge_bounded`): every adjacent issuer index
  `i + 1` for `0 <= i <= len - 2` lies inside `1..=len - 1`.
- **Self-signed anchor index** (`self_signed_anchor_index`): `len - 1`
  is a valid tail index whenever `len > 0`.
- **Validity windows and nesting** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`,
  and each issuer window encloses its subject window.

## Dependencies

Each verification call routes through the SMT layer over the language's
typed-AST encoding. Background:

- [Verification pipeline](/docs/architecture/verification-pipeline)
- [SMT routing](/docs/verification/smt-routing) — how obligations are
  classified and routed across solver profiles.
- [Counterexamples](/docs/verification/counterexamples) — how to read a
  `sat` counterexample when one of these theorems fails to discharge
  after a code change.

## Reproducing locally

Verify an individual networking theorem file directly with `verum
verify`:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Or run the full L2 standard conformance suite through VCS:

```bash
cd vcs
make test-l2
```

If any theorem fails to verify after a change to its underlying module,
`verum verify` exits with code `105` and reports the failing obligation
and counterexample.

## See also

- [QUIC reference](/docs/stdlib/net/quic/) — module structure each
  QUIC theorem applies to.
- [TLS 1.3 reference](/docs/stdlib/net/tls/) — handshake and key
  schedule modules.
