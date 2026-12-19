---
sidebar_position: 5
title: "TLS 1.3-Record-Schicht (RFC 8446 §5)"
description: "Äußeres Plaintext-Framing, inneres Plaintext-Padding, AEAD Seal/Open und das V8-Theorem zur Sequenzmonotonie."
locale: "de"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "bbc5e125eed1c6ac"
slug: "/de/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3-Record-Schicht — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementiert die Record-Kapselung, die zwischen
der Ausgabe von Handshake-Nachrichten und dem Netzwerk liegt. Sie besitzt zwei
Träger:

- **TLSPlaintext** — Records vor der Verschlüsselung (früher Handshake, Dummy-`ChangeCipherSpec`
  für Middlebox-Kompatibilität).
- **TLSCiphertext** — AEAD-versiegelte Records nach der Schlüsselinstallation.

## Äußerer Record (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, einer von {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

ContentType-Codepoints:

| Code | Name | Verwendung |
|:----:|------|------------|
| 20 | `ChangeCipherSpec` | Legacy-Dummy, §D.4 Middlebox-Kompatibilität |
| 21 | `Alert` | Warnungs-/Fatal-Alerts (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Äußerer Typ aller verschlüsselten Records |

Konstanten: `legacy_record_version` ist auf der Leitung IMMER `0x0303`
(TLS-1.2-Sentinel — die tatsächliche Version wird über
`supported_versions` ausgehandelt).

Obergrenze der Fragmentlänge: `MAX_PLAINTEXT_SIZE = 16384` (2¹⁴). Der Encoder
weist größere Fragmente mit `RecordEncodeError.FragmentTooLarge` zurück.

```verum
mount core.net.tls13.record.plaintext.{
    TlsPlaintext, MAX_PLAINTEXT_SIZE, MAX_CIPHERTEXT_SIZE,
};

let rec = TlsPlaintext {
    content_type: ContentType.Handshake,
    fragment:     hs_message_bytes,
};
let mut out: List<Byte> = [];
rec.encode(&mut out)?;
```

Bytegenaues Layout für einen leeren Handshake-Record:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  Typ  Legacy-Ver. Länge = 0
```

Siehe [`tls_plaintext_encode_kat`](#references).

## Innerer Plaintext (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Nach der Schlüsselinstallation trägt die Leitung Chiffretext; der entschlüsselte
innere Blob besitzt folgende Form:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← echter Typ
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

Der *äußere* ContentType ist unabhängig vom inneren Typ immer `ApplicationData` (23).
Nach der Entschlüsselung durchsucht der Parser nachfolgende Null-Bytes
rückwärts, um das echte ContentType-Byte zu finden:

```verum
public fn build_inner_plaintext(content: &[Byte],
                                 content_type: ContentType,
                                 padding_len: Int) -> List<Byte>;

public fn parse_inner_plaintext(inner: &[Byte])
    -> Result<(ContentType, List<Byte>), RecordDecodeError>;
```

Zurückweisungsbedingungen (§5.1 letzter Absatz):

- **Reiner Null-Blob** → `NoContentType` (nichts außer Padding).
- **Abschließender ContentType = 0 (Invalid)** → `InvalidInnerType`.

Siehe [`inner_plaintext_roundtrip`](#references).

## AEAD Seal / Open (§5.2) {#aead-seal-open-5-2}

Richtungsbezogener `AeadState` hält den Traffic-Schlüssel + IV + monoton
steigenden Sequenzzähler:

```verum
public type AeadState is {
    kind: AeadKind,              // Aes128Gcm | Aes256Gcm | ChaCha20Poly1305 | ...
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce je Record (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` wird in die *letzten 8 Bytes* von `iv` ge-XORt; die ersten 4 Bytes von
`iv` bleiben unverändert.

`AeadState.seal(content, content_type, padding_len)`:

1. Inneren Plaintext aufbauen.
2. AAD = 5-Byte-Außenheader `[23, 0x03, 0x03, len_hi, len_lo]` berechnen,
   wobei `len = inner.len() + tag_len`.
3. Nonce wie oben berechnen.
4. `ciphertext = AEAD_seal(key, nonce, aad, inner_plaintext)`.
5. Außenheader + Chiffretext ausgeben.
6. `seq += 1`.

`AeadState.open(record)`:

1. Äußeren Typ und kodierte Länge prüfen, anschließend den Fünf-Byte-Header
   vom Chiffretext und Tag trennen.
2. Die Nonce aus dem statischen IV und der aktuellen Sequenznummer ableiten.
3. Den Chiffretext mit dem empfangenen Header als Associated Data authentifizieren.
   Ein ungültiges Tag liefert `Tls13RecordError.AeadFailure` und erhält die
   Sequenznummer.
4. Nach erfolgreicher Authentifizierung die Sequenznummer inkrementieren und
   den inneren Content-Typ sowie die Nutzlast parsen. Ein fehlerhafter innerer Plaintext liefert
   nach dem Inkrement `Tls13RecordError.InnerPlaintextMalformed`.

Die Sequenzarithmetik ist in [`v8_aead_seq_theorem`](#references) spezifiziert.

## Fehlerkatalog {#error-catalogue}

Binden Sie `Tls13RecordError` aus `core.net.tls13` ein, um auf Fehler der Record-Schicht abzugleichen.

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `AeadFailure` — Tag-Prüfung fehlgeschlagen; entweder Manipulation oder falscher Schlüssel. Beide
  Tests in [`aead_state_roundtrip`](#references) decken dies ab.
- `BadContentType` — der Typ des empfangenen äußeren Records war ≠ `ApplicationData`
  nach der Schlüsselinstallation.

## AEAD-Chiffrenfamilien {#aead-cipher-families}

```verum
public type AeadKind is
    | Aes128Gcm                  // Schlüssel 16, Tag 16 — verpflichtend §9.1
    | Aes256Gcm                  // Schlüssel 32, Tag 16 — empfohlen §9.1
    | ChaCha20Poly1305           // Schlüssel 32, Tag 16 — verpflichtend §9.1
    | Aes128Ccm                  // Schlüssel 16, Tag 16 — optional
    | Aes128Ccm8                 // Schlüssel 16, Tag 8  — optional (IoT)
    | Unknown;
```

`AeadKind.{key_len,iv_len,tag_len}` stellen die Größenparameter bereit; `iv_len`
ist bei TLS 1.3 immer 12. Siehe [`aead_kind_sizes`](#references).

## Fragmentierung (§5.1) {#fragmentation-5-1}

Eine Handshake-Nachricht, die größer als `MAX_PLAINTEXT_SIZE` ist, wird über
mehrere Records aufgeteilt; der Empfänger setzt sie wieder zusammen, indem er `Handshake`-Records
puffert, bis das innere Längenfeld übereinstimmt. Siehe
[`fragment_reassembler`](#references) und
[`seal_all_fragmenting`](#references).

## Referenzen {#references}

- `vcs/specs/L2-standard/net/tls13/tls_plaintext_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/inner_plaintext_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_state_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_kind_sizes.vr`
- `vcs/specs/L2-standard/net/tls13/content_type_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/seal_all_fragmenting.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/alert_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/alert_close_notify.vr`
