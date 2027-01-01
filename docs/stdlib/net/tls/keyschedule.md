---
sidebar_position: 4
title: TLS 1.3 key schedule (RFC 8446 §7)
description: HKDF-Expand-Label, Derive-Secret, and the typed EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret chain.
status: partial
status_detail: "core-tests/net/tls13/keyschedule and dedicated submodule suites keyschedule/{hkdf_label, derive_secret, schedule} pass under the interpreter covering HKDF-Expand-Label encoding, Derive-Secret, EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret derivation, derive_keys, finished_key, and KeyUpdate rotation across SHA-256 and SHA-384; native AOT parity is tracked separately."
---

# TLS 1.3 key schedule — RFC 8446 §7

`core.net.tls13.keyschedule` implements the full RFC 8446 §7.1 early → handshake → application secret chain using distinct types for each stage (`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`) backed by `SecretBytes`:

```text
PSK?                           DHE?
  │                             │
  ▼                             ▼
EarlySecret ──────► HandshakeSecret ──────► MasterSecret
  │                             │                │
  │ binder_key                  │ c_hs_traffic   │ c_ap_traffic
  │ res/ext binder              │ s_hs_traffic   │ s_ap_traffic
  │ c_e_traffic                 │                │ exporter_master
  │ e_exp_master                │                │ resumption_master
```

Stage transitions are explicit methods on the current-stage type: obtain the forwarding salt for `HandshakeSecret.derive(...)` via `EarlySecret.to_handshake_input()` and for `MasterSecret.derive(...)` via `HandshakeSecret.to_master_input()`. `SecretBytes` wraps `List<Byte>` as a typed secret carrier; automatic zeroization on drop is not yet emitted by the compiler, so callers should overwrite sensitive buffers explicitly when required.

## Quick start {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Early -> Handshake -> Master secret chain (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. Derive AES-128-GCM key (16B) + IV (12B), then rotate via KeyUpdate.
    assert(c_ap.derive_keys(16, 12).is_ok());
    let next_gen = c_ap.next_generation().unwrap();
    assert(next_gen.derive_keys(16, 12).is_ok());
    print("tls13 full key schedule ok\n");
}
```

## `HKDF-Expand-Label` (§7.1)

```text
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};
mount core.security.kdf.hkdf.{HkdfError};

fn derive_client_hs(
    secret_bytes: &[Byte],
    transcript_hash: &List<Byte>,
) -> Result<List<Byte>, HkdfError> {
    hkdf_expand_label(
        HashKind.Sha256,
        secret_bytes,
        &LABEL_CLIENT_HS_TRAFFIC,  // "c hs traffic"
        transcript_hash.as_slice(),
        32,
    )
}

fn main() {
    let secret: [Byte; 32] = [0x11 as Byte; 32];
    let mut hash: List<Byte> = [];
    let mut i = 0;
    while i < 32 {
        hash.push(0x22 as Byte);
        i = i + 1;
    }
    let key = derive_client_hs(&secret, &hash).unwrap();
    assert_eq(key.len(), 32);
    print(f"tls13 keyschedule ok: {key.len()}B\n");
}
```

Wire encoding of `HkdfLabel` for `"c hs traffic"` with a 32-byte SHA-256 transcript digest:

```text
[0x00 0x20]                                    // length = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 bytes
[0x20]                                         // context length = 32
[Hash(ClientHello || ServerHello)]             // 32 context bytes
```

## `Derive-Secret` (§7.1)

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Canonical labels defined in `core.net.tls13.keyschedule.derive_secret` (all mutually distinct for domain separation):

| Label | Purpose |
| --- | --- |
| `"ext binder"` | External PSK binder key |
| `"res binder"` | Resumption PSK binder key |
| `"c e traffic"` | Client early traffic (0-RTT) |
| `"e exp master"` | Early exporter master |
| `"c hs traffic"` | Client handshake traffic |
| `"s hs traffic"` | Server handshake traffic |
| `"c ap traffic"` | Client application traffic |
| `"s ap traffic"` | Server application traffic |
| `"exp master"` | Exporter master secret |
| `"res master"` | Resumption master secret |
| `"derived"` | Forwarding label between schedule stages |
| `"finished"` | `Finished` MAC key derivation |
| `"key"` / `"iv"` | Per-record AEAD key and static IV |
| `"traffic upd"` | `KeyUpdate` secret rotation |
| `"resumption"` | `NewSessionTicket` to PSK derivation |

## Early, handshake, and master secrets (§7.1)

### `EarlySecret`

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (all-zero PSK if none)
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Construct with `EarlySecret.derive_no_psk(hash)` or `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` accepts the transcript digest through the complete `ClientHello` (including PSK binders) and returns 32 bytes for SHA-256 or 48 bytes for SHA-384. `core.net.tls13.handshake.early_data.derive` computes both `client_early_traffic` and `early_exporter_master`.
- Derive PSK binder keys with `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` using `BinderFlavor.ResumptionBinder` or `BinderFlavor.ExternalBinder`.

### `HandshakeSecret`

```text
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared secret)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

### `MasterSecret`

```text
MasterSecret      = HKDF-Extract(derived_hs, 0x00..)
c_ap_traffic      = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic      = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master   = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Traffic secret to AEAD keys and `KeyUpdate`

`TrafficSecret.derive_keys(key_len, 12)` derives per-record AEAD key and 12-byte static IV:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` yields 16 bytes for AES-128-GCM / AES-128-CCM and 32 bytes for AES-256-GCM / ChaCha20-Poly1305. Actively negotiated suites (`CipherSuite.is_supported()`) are `TlsAes128GcmSha256`, `TlsAes256GcmSha384`, and `TlsChaCha20Poly1305Sha256`.

### `KeyUpdate` rotation (§4.6.3)

`TrafficSecret.next_generation()` advances an application traffic secret:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

RFC 8446 §4.6.3 key-update protocol invariants tracked by the session/caller (`TrafficSecret.next_generation()` derives the next secret without storing a generation counter):

- Each direction advances its generation monotonically (`generation + 1`).
- Transmit and receive generations remain within at most `1` of each other.
- Installing the new generation's `AeadState` via `AeadState.new` resets the per-record sequence counter to `0`.

### `Finished` MAC key and exporters (§4.4.4, §7.5)

- `TrafficSecret.finished_key()` expands `"finished"` to produce the HMAC key for `Finished` verification.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` and `EarlySecret.early_exporter_master(&transcript_after_ch)` expose RFC 8446 §7.5 exporter master secrets for RFC 5705 keying material exporters (`derive_secret_with_empty_transcript` + `hkdf_expand_label`).
- QUIC packet protection does **not** use RFC 5705 exporters: per RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` expands the TLS 1.3 `TrafficSecret` directly with `"quic key"`, `"quic iv"`, and `"quic hp"`, while `rotate_space_keys` advances the secret with `"quic ku"` before deriving the next key and IV.

## See also

- [`core.net.tls13` overview](/docs/stdlib/net/tls/) — module map and status.
- [Record layer](/docs/stdlib/net/tls/record-layer) — installing `TrafficKeys` into `AeadState`.
- [QUIC cryptography](/docs/stdlib/net/quic/crypto) — QUIC key derivation from TLS 1.3 traffic secrets.
