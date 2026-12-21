---
sidebar_position: 4
title: "QUIC-Kryptographie (RFC 9001)"
description: "Ableitung des Initial-Secrets, paketweises AEAD-Seal/Open, Header-Schutz, Retry-Integritäts-Tag und Schlüsselaktualisierung."
locale: "de"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/de/docs/stdlib/net/quic/crypto"
---

# QUIC-Kryptographie — RFC 9001 {#quic-cryptography-rfc-9001}

Der QUIC-v1-Schlüsselplan leitet für jede Verkehrsrichtung eigene Schlüssel ab.
Paketoperationen erwarten einen opaken `QuicSpaceKeys`-Wert.

## Ableitung des Initial-Secrets (§5.2) {#initial-secret-derivation-5-2}

Die Ziel-CID des Clients dient als Seed für den Initial-Schlüsselplan:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

RFC 9001 §A.1 Known-Answer für Client-DCID `0x8394c8f03e515708`:

| Ausgabe | Erwartet |
|---------|----------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` übernimmt die ursprüngliche Ziel-Verbindungs-ID
aus dem Initial-Paket des Clients. Rufen Sie `client_packet_keys()` auf dem
Ergebnis für Pakete auf, die vom Client gesendet werden, oder
`server_packet_keys()` für Pakete vom Server. Beide Methoden geben
`Result<QuicSpaceKeys, QuicKeyError>` zurück.

Siehe [`rfc9001_initial_secret_kat`](#references) und
[`initial_salt_label_kat`](#references).

## Paketweises AEAD (§5.3) {#per-packet-aead-5-3}

Die Verbindung verwendet AES-128-GCM für Initial-Pakete. Für Handshake- und
Anwendungsverkehr nimmt `derive_space_keys(secret, suite)` ein TLS-`TrafficSecret`
sowie die ausgehandelte `AeadKind` entgegen. Unterstützt werden AES-128-GCM,
AES-256-GCM und ChaCha20-Poly1305. Andere Verfahren geben
`QuicKeyError.UnsupportedAlgorithm` zurück.

Nach jedem empfangenen Paket installiert der Connection Pump alle von TLS
bereitgestellten Handshake-Schlüssel, bevor er das nächste Paket in demselben
Datagramm öffnet. Der Client sendet mit dem Client-Handshake-Traffic-Secret und
der Server sendet mit dem Server-Handshake-Traffic-Secret.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = plaintext header bytes (up through PN field)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = last 16 bytes of ciphertext
```

Der Sequenzzähler ist streng monoton steigend — jedes erfolgreiche `seal` /
`open` erhöht den Next-PN-Zähler des Bereichs um genau eins (Theorem V8,
[`v8_aead_seq_theorem`](#references)). Das Überschreiten von PN-Grenzen über
PN-Räume hinweg koppelt diese nicht aneinander: Initial, Handshake und
Application sind unabhängig (Theorem V4,
[`v4_pn_monotonic_theorem`](#references)).

## Header-Schutz (§5.4) {#header-protection-5-4}

Nach dem Versiegeln der Nutzdaten schützt QUIC das erste Byte und die
Paketnummer-Bytes mit einer Maske, die aus dem Geheimtext-Sample abgeleitet wird:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 Bytes)
mask   = erste 5 Bytes von:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — AES-128- / AES-256-Suite
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — ChaCha20-Suite
```

Angewandte Bits:

- **Erstes Byte:** die unteren 4 Bits (Long-Header) bzw. unteren 5 Bits
  (Short-Header) XOR `mask[0]`.
- **Paketnummer-Bytes:** jedes Byte im PN-Feld wird per XOR mit `mask[1 + i]`
  verknüpft.

Die Variante des HP-Schlüssels wird als `HpKey.AesEcb128([Byte;16])`,
`HpKey.AesEcb256([Byte;32])` oder `HpKey.ChaCha20Block([Byte;32])` kodiert —
erzeugt zum Zeitpunkt der Schlüsselableitung entsprechend der AEAD-Familie.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KATs:

- [`hp_mask_aes_roundtrip`](#references) — AES-128- / AES-256-Masken
  deterministisch + Anwendung ist XOR-invers + Klemmung des ersten Bytes (`0x0F`
  Long, `0x1F` Short).
- [`rfc9001_chacha20_hp_kat`](#references) — ChaCha20-HP-Ableitung.

## Retry-Integritäts-Tag (§5.8) {#retry-integrity-tag-5-8}

Das Retry-Paket trägt keine verschlüsselten Nutzdaten; seine abschließenden 16
Bytes authentifizieren den gesamten Retry-Header zusammen mit der ursprünglichen
DCID:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Feste Konstanten:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Übergeben Sie die längenpräfixierte ursprüngliche Ziel-ID und die empfangenen
Retry-Bytes vor dem Tag als ein einziges Slice an
`compute_retry_integrity_tag(pseudo)`, das den `[Byte; 16]`-Tag direkt zurückgibt.
`verify_retry_integrity_tag(pseudo, &wire_tag)` gibt nach der Prüfung des
16-Byte-Tags `Bool` zurück.

Rufen Sie auf der Verbindungsebene (`core.net.quic.connection_sm.retry`)
`accept_retry(wire, original_dcid, client_scid)` mit dem gesamten empfangenen
Paket auf. Es gibt `Result<RetryAcceptOutcome, RetryError>` zurück, prüft die
Ziel-ID und authentifiziert die ursprünglichen Header-Bytes einschließlich der
unteren vier Bits des ersten Bytes. Bei Erfolg liefert `into_parts()`
`(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` — die Quell-ID des
Servers, das Retry-Token, die Client-Schreibschlüssel und die
Server-Schreibschlüssel. Verwenden Sie diese ID als Ziel für das nächste
Initial-Paket. Die opaken Schlüssel-Handles unterstützen QUIC-Paketschutz in
ihren jeweiligen Richtungen.
[RFC 9001 Anhang A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Schlüsselaktualisierung (§6) {#key-update-6}

RFC 9001 §6 rotiert die 1-RTT-Traffic-Schlüssel über die TLS-1.3-Kette für
Application-Traffic-Secrets:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`)
gibt `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` zurück, das das
nächste gerichtete Traffic-Secret, den Paketschlüssel und den IV enthält. Die
zurückgegebenen Paketschlüssel behalten den Header-Schutzschlüssel bei. Das
Key-Phase-Bit eines Short-Headers unterscheidet aufeinanderfolgende
Generationen. Der Sender kann eine weitere Aktualisierung einleiten, nachdem ein
ACK ein Paket der aktuellen Generation bestätigt hat.
[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## CRYPTO-Stream-Reassemblierung {#crypto-stream-reassembly}

Jede Verschlüsselungsstufe besitzt einen eigenen `CryptoStream` in
`core.net.quic.connection_sm.handshake_driver`. Dessen Methode
`insert(offset, bytes)` liefert ein Ergebnis zurück. Sie puffert
Out-of-Order-Bereiche, fügt angrenzende Bereiche zusammen und akzeptiert
übereinstimmende Neuübertragungen. Widersprüchliche gepufferte Überlappungen und
Offsets jenseits des 62-Bit-Stream-Limits geben `TlsError.IllegalParameter`
zurück. Bytes unterhalb des Lesecursors wurden bereits zugestellt.
`drain_readable()` liefert das zusammenhängende Präfix, und
`reserve_outbound(n)` reserviert einen geprüften Bereich für ausgehende Bytes.

Der Handshake-Treiber wartet auf den vollständigen TLS-Handshake-Header samt
Rumpf, bevor er den TLS-Zustand fortschreibt. `completion()` leiht das
abgeschlossene Client- oder Server-Handshake-Ergebnis aus. Der Pump leitet
Anwendungs-Sende- und -Empfangsschlüssel entsprechend der Endpunktrolle ab.

## Referenzen {#references}

- `vcs/specs/L2-standard/net/kat/rfc9001_client_initial.vr`
- `vcs/specs/L2-standard/net/kat/rfc9001_server_initial.vr`
- `vcs/specs/L2-standard/net/quic/initial_salt_label_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_initial_secret_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_chacha20_hp_kat.vr`
- `vcs/specs/L2-standard/net/quic/hp_mask_aes_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/retry_constants_surface.vr`
- `vcs/specs/L2-standard/net/quic/key_update_actions.vr`
- `vcs/specs/L2-standard/net/quic/key_update_limits.vr`
- `vcs/specs/L2-standard/net/quic/key_update_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
