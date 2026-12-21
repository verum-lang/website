---
sidebar_position: 5
locale: "de"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/de/docs/stdlib/net/tls/record-layer"
title: "TLS 1.3 Record Layer (RFC 8446 §5)"
description: "Äußeres Klartext-Framing, inneres Klartext-Padding, AEAD-Versiegelung und -Entsiegelung sowie Monotonie des Sequenzzählers."
---

# TLS 1.3 Record Layer — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementiert die Record-Kapselung zwischen der Ausgabe
von Handshake-Nachrichten und dem Netzwerk. Sie kennt zwei Trägerformate:

- **TLSPlaintext** — unverschlüsselte Records (früher Handshake,
  Dummy-ChangeCipherSpec zur Middlebox-Kompatibilität).
- **TLSCiphertext** — AEAD-versiegelte Records nach der Schlüsselinstallation.

## Äußerer Record (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, one of {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

`ContentType`-Codepoints (`core.net.tls13.record.content_type`):

| Code | Name | Verwendung |
|:---:|------|------------|
| 0 | `Invalid` | Wird nie geschrieben; beim Empfang abgelehnt |
| 20 | `ChangeCipherSpec` | Legacy-Dummy, §D.4 Middlebox-Kompatibilität |
| 21 | `Alert` | Warnungen/fatale Alerts (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Äußerer Typ aller verschlüsselten Records |
| sonstige | `Unknown(UInt8)` | Unbekannter Wire-Codepoint |

Konstanten: `legacy_record_version` ist auf der Leitung immer `0x0303` (der
TLS-1.2-Sentinel — die tatsächliche Version wird über `supported_versions`
ausgehandelt).

Obergrenzen für Fragmentlängen in `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) und `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` lehnt Fragmente größer als
`MAX_PLAINTEXT_SIZE` mit `RecordEncodeError.FragmentTooLarge(Int)` ab.
Die Felder von `TlsPlaintext` sind `public(in core.net)`, sodass
Klartext-Records von den Handshake- und Sitzungsschichten innerhalb von
`core.net` konstruiert werden:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Byte-exaktes Layout für einen leeren Handshake-Record:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  type legacy ver. length = 0
```

Siehe [`tls_plaintext_encode_kat`](#references).

## Innerer Klartext (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Nach der Schlüsselinstallation überträgt die Leitung Geheimtext; der
entschlüsselte innere Datenblock hat folgende Struktur:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← real type
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

Der *äußere* `ContentType` ist unabhängig vom inneren Typ immer
`ApplicationData` (23). Nach der Entschlüsselung durchsucht
`parse_inner_plaintext` nachgestellte Nullbytes rückwärts, um das eigentliche
`ContentType`-Byte zu finden:

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

Ablehnungsbedingungen (`RecordDecodeError` in `core.net.tls13.record.plaintext`):

- **`RecordDecodeError.NoContentType`** — leerer oder vollständig aus Nullen
  bestehender Datenblock (ausschließlich Padding; kein Nicht-Null-Byte für den
  Inhaltstyp vorhanden).
- **`RecordDecodeError.InvalidInnerType`** — reservierte Fehlervariante, wenn
  der dekodierte innere Inhaltstyp `ContentType.Invalid` (`0`) ist.

Siehe [`inner_plaintext_roundtrip`](#references).

## AEAD-Seal / -Open (§5.2) {#aead-seal-open-5-2}

Ein richtungsbezogener `AeadState` hält den Traffic-Schlüssel, den statischen
IV und den monoton steigenden Sequenzzähler (die Felder sind privat; Konstruktion
über `AeadState.new(kind, key, iv)` und Abfrage des Zählers über `seq(&self)`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Record-spezifische Nonce (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` wird in Big-Endian-Byte-Reihenfolge per XOR mit den *letzten 8 Bytes* von
`iv` verknüpft; die ersten 4 Bytes von `iv` bleiben unverändert.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Gibt `Tls13RecordError.SequenceOverflow` zurück, wenn
   `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Erstellt den inneren Klartext (`content || content_type || zeros[padding_len]`).
   Lehnt mit `Tls13RecordError.PlaintextTooLarge(inner.len())` ab, wenn
   `inner.len() > MAX_PLAINTEXT_SIZE` (ein Record ohne Padding trägt daher
   höchstens `MAX_PLAINTEXT_SIZE - 1` Inhaltsbytes).
3. Berechnet AAD = 5-Byte-Außenheader `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`
   mit `ct_len = inner.len() + tag_len`.
4. Berechnet die Nonce wie oben beschrieben und versiegelt `inner` mit
   `(key, nonce, aad)`.
5. Erhöht `seq += 1` und gibt Außenheader + Geheimtext aus.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Lehnt mit `SequenceOverflow` ab, wenn `seq >= 0xFFFFFFFFFFFFFFFF_u64`, und
   mit `CiphertextTooShort`, wenn `record.len() < 5 + tag_len`.
2. Erfordert den äußeren Typ `ApplicationData` (andernfalls `BadContentType`).
   Prüft, dass die 16-Bit-Headerlänge `ct_len <= MAX_CIPHERTEXT_SIZE` und
   `record.len() == 5 + ct_len` gilt (andernfalls `CiphertextTooShort`).
3. Leitet die Nonce aus dem statischen IV und der aktuellen Sequenznummer ab und
   authentifiziert den Geheimtext mit dem 5-Byte-Außenheader als AAD. Ein
   ungültiges Tag oder ein falscher Schlüssel gibt
   `Tls13RecordError.AeadFailure` zurück und lässt `seq` unverändert.
4. Nach erfolgreicher Authentifizierung wird `seq += 1` erhöht und der innere
   Inhaltstyp samt Nutzlast geparst. Ein fehlerhafter innerer Klartext liefert
   nach dem Inkrement `Tls13RecordError.InnerPlaintextMalformed`.

Der Monotonie-Vertrag des Sequenzzählers wird in
[`v8_aead_seq_theorem`](#references) geprüft.

## Fehlerkatalog {#error-catalogue}

Binden Sie `Tls13RecordError` aus `core.net.tls13` (oder `core.net.tls13.record`)
ein, um Fehler der Record-Schicht auszuwerten:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — der Sequenzzähler hat das `UInt64`-Maximum (`2⁶⁴ − 1`)
  erreicht; der Aufrufer muss neue Schlüssel aushandeln (Rekey) oder die
  Verbindung schließen.
- `AeadFailure` — die Tag-Prüfung schlug fehl, die Schlüssellänge passte nicht
  zu `AeadKind` oder die Chiffrenfamilie wird zum Versiegeln/Entsiegeln nicht
  unterstützt. Sowohl Manipulations- als auch Falschschlüsselfälle sind in
  [`aead_state_roundtrip`](#references) abgedeckt.
- `PlaintextTooLarge(Int)` — die Länge des inneren Klartexts hat
  `MAX_PLAINTEXT_SIZE` überschritten.
- `CiphertextTooShort` — Record kürzer als `5 + tag_len`, Längenfeld über
  `MAX_CIPHERTEXT_SIZE` oder Abweichung zwischen äußerer Länge und Pufferlänge.
- `BadContentType` — der äußere Typ des empfangenen Records nach der
  Schlüsselinstallation ist ungleich `ApplicationData`.
- `InnerPlaintextMalformed` — die authentifizierte Nutzlast enthielt keinen
  gültigen inneren `ContentType`.

## AEAD-Chiffrenfamilien {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // Schlüssel 16, Tag 16 — verpflichtend §9.1
    | Aes256Gcm                  // Schlüssel 32, Tag 16 — empfohlen §9.1
    | ChaCha20Poly1305           // Schlüssel 32, Tag 16 — verpflichtend §9.1
    | Aes128Ccm                  // Schlüssel 16, Tag 16 — geparst, nicht ausgehandelt
    | Aes128Ccm8                 // Schlüssel 16, Tag 8  — geparst, nicht ausgehandelt
    | Unknown;
```

`AeadKind` stellt `key_len()`, `iv_len()` (immer `12`) und `tag_len()` (`8` für
`Aes128Ccm8`, sonst `16`) bereit; siehe [`aead_kind_sizes`](#references).
`AeadState.seal` und `AeadState.open` implementieren `Aes128Gcm`, `Aes256Gcm`
und `ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8` und `Unknown` werden für die
Cipher-Suite-Diagnose geparst und liefern `Tls13RecordError.AeadFailure`, wenn
sie an `seal` oder `open` übergeben werden.

## Fragmentierung (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` bietet zwei Hilfsbausteine:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  teilt `data` in Blöcke von bis zu `MAX_PLAINTEXT_SIZE` Bytes auf und
  versiegelt jeden ohne Padding (ein leeres Slice erzeugt null Bytes und erhöht
  `seq` nicht). Beachten Sie, dass `AeadState.seal` nach dem Anhängen des
  1-Byte-`ContentType` prüft, ob `inner.len() <= MAX_PLAINTEXT_SIZE` gilt; ein
  einzelner Record ohne Padding fasst daher bis zu `MAX_PLAINTEXT_SIZE - 1`
  Inhaltsbytes, und Blöcke mit vollen `MAX_PLAINTEXT_SIZE` Bytes lösen
  `PlaintextTooLarge` aus.
- `HandshakeReassembler` — puffert geöffnete Nutzlasten von `Handshake`-Records
  über `push(&mut self, bytes: &[Byte])`, meldet die gepufferte Länge über
  `buffered(&self) -> Int` und liefert vollständige 4-Byte-gerahmte
  Handshake-Nachrichten (1-Byte-Typ + 24-Bit-Big-Endian-Länge + Body) über
  `take_next(&mut self) -> Maybe<List<Byte>>`.

Siehe [`fragment_reassembler`](#references) und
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
