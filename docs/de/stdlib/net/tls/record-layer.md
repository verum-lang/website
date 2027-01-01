---
sidebar_position: 5
title: "TLS 1.3 Record Layer (RFC 8446 §5)"
description: "Äußeres Klartext-Framing, inneres Klartext-Padding, AEAD-Versiegelung und -Entsiegelung, Monotonie des Sequenzzählers sowie Reassemblierung von Handshake-Fragmenten."
status: partial
status_detail: "Alle Suiten core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} und die Dach-Suite core-tests/net/tls13 bestehen im Interpreter und decken TlsPlaintext-/TLSInnerPlaintext-Framing, AeadState-Versiegelung/-Entsiegelung sowie Manipulationszurückweisung für AES-128-GCM und ChaCha20-Poly1305, seal_all und HandshakeReassembler ab; die native AOT-Parität wird separat nachverfolgt."
locale: "de"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/de/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 Record Layer — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementiert das Record-Framing zwischen
TLS-1.3-Handshake-/Anwendungsnutzlasten und dem Transport-Stream. Es modelliert
zwei RFC-8446-Trägerformate:

- **`TlsPlaintext`** — unverschlüsselte Records (initiale Handshake-Flights und
  Legacy-`ChangeCipherSpec`-Kompatibilitätsrecords).
- **`TLSCiphertext`** — AEAD-geschützte Records, die nach Installation der
  Traffic-Schlüssel von `AeadState` versiegelt und entsiegelt werden.

## Schnellstart {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{AeadKind};
mount core.net.tls13.keyschedule.schedule.{SecretBytes};
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.aead.{AeadState, Tls13RecordError};

fn main() {
    let key: List<Byte> = [
        0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8, 0x05_u8, 0x06_u8, 0x07_u8, 0x08_u8,
        0x09_u8, 0x0A_u8, 0x0B_u8, 0x0C_u8, 0x0D_u8, 0x0E_u8, 0x0F_u8, 0x10_u8,
    ];
    let iv: [Byte; 12] = [0xAA_u8; 12];

    let mut tx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key.clone()), iv);
    let mut rx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key), iv);

    // Versiegelt mit 3 Bytes innerem Padding; der äußere Inhaltstyp ist immer 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Ein manipuliertes Tag schlägt mit AeadFailure fehl und erhöht rx.seq() nicht.
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Das Wiederherstellen des Tags authentifiziert den inneren Klartext und erhöht rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Äußerer Record (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 in {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // auf dem Wire immer 0x0303
    uint16          length;
    opaque          fragment[length];
}
```

`ContentType`-Codepoints (`core.net.tls13.record.content_type`):

| Code | Variante | Verwendung |
| :---: | --- | --- |
| `0` | `Invalid` | Niemals geschrieben; bei Empfang abgelehnt |
| `20` | `ChangeCipherSpec` | Legacy-Middlebox-Kompatibilität (§D.4) |
| `21` | `Alert` | Warn- und fatale Alerts (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` und weitere Handshake-Nachrichten |
| `23` | `ApplicationData` | Äußerer Record-Typ für alle verschlüsselten TLS-1.3-Records |
| sonstige | `Unknown(UInt8)` | Nicht erkannter Wire-Codepoint |

Längengrenzen in `core.net.tls13.record.plaintext`: `MAX_PLAINTEXT_SIZE = 16384`
(2¹⁴) und `MAX_CIPHERTEXT_SIZE = 16640` (2¹⁴ + 256). `TlsPlaintext.encode`
lehnt Fragmente oberhalb von `MAX_PLAINTEXT_SIZE` mit
`RecordEncodeError.FragmentTooLarge(Int)` ab. Felder auf `TlsPlaintext`
tragen die Sichtbarkeit `public(in core.net)`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Ein leerer `Handshake`-Record kodiert als der 5-Byte-Header `[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Innerer Klartext (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Verschlüsselte Records tragen außen stets den Inhaltstyp `ApplicationData` (`23`).
Innerhalb des AEAD-Geheimtextes besitzt die entschlüsselte innere Nutzlast
folgendes Layout:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // tatsächlicher innerer ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` scannt rückwärts über nachgestellte Null-Padding-Bytes,
um den tatsächlichen `ContentType` zu finden:

```verum
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext, RecordDecodeError,
};

fn roundtrip_inner() -> Result<Int, RecordDecodeError> {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice())?;
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
    Result.Ok(payload.len())
}

fn main() {
    let n = roundtrip_inner().unwrap();
    print(f"tls13 record inner ok: {n}B\n");
}
```

Fehlervarianten in `RecordDecodeError`:

- `RecordDecodeError.NoContentType` — leerer oder vollständig genullter
  entschlüsselter Puffer ohne Content-Type-Byte ungleich null.
- `RecordDecodeError.InvalidInnerType` — dekodierter innerer Inhaltstyp ist
  `ContentType.Invalid` (`0`).

## AEAD-Versiegelung und -Entsiegelung (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Jede Verkehrsrichtung besitzt einen `AeadState`, initialisiert über
`AeadState.new(kind, key, iv)` (lesen Sie den Sequenzzähler über
`seq(&self) -> UInt64`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

12-Byte-Nonce pro Record (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` wird in Big-Endian-Bytefolge in die letzten 8 Bytes von `iv` ge-XORt;
die führenden 4 Bytes von `iv` bleiben unverändert.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Gibt `Tls13RecordError.SequenceOverflow` zurück, falls `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Erstellt den inneren Klartext (`content || content_type || zeros[padding_len]`). Gibt `Tls13RecordError.PlaintextTooLarge(inner.len())` zurück, falls `inner.len() > MAX_PLAINTEXT_SIZE` (ein ungepaddeter Record fasst höchstens `MAX_PLAINTEXT_SIZE - 1` Inhaltsbytes).
3. Bildet den 5-Byte-Außenheader `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) als AAD.
4. Versiegelt `inner` unter `(key, nonce, aad)`, erhöht `seq += 1` und gibt `header || ciphertext` zurück.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Lehnt mit `SequenceOverflow` beim Maximum von `UInt64` ab oder mit `CiphertextTooShort`, falls `record.len() < 5 + tag_len`.
2. Verlangt den äußeren Typ `ApplicationData` (sonst `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE` und `record.len() == 5 + ct_len` (sonst `CiphertextTooShort`).
3. Prüft das AEAD-Tag unter Verwendung des 5-Byte-Außenheaders als AAD; bei Tag-Fehler wird `Tls13RecordError.AeadFailure` zurückgegeben, ohne `seq` zu erhöhen.
4. Erhöht `seq += 1` und entfernt inneres Padding/Typ; fehlerhafter innerer Klartext liefert `Tls13RecordError.InnerPlaintextMalformed`.

## Fehlerkatalog (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Variante | Ursache |
| --- | --- |
| `SequenceOverflow` | Sequenzzähler hat `2⁶⁴ − 1` erreicht; Aufrufer muss Schlüssel erneuern (`KeyUpdate`) oder schließen |
| `AeadFailure` | AEAD-Tag-Prüfung fehlgeschlagen, Schlüssellänge passte nicht zu `AeadKind` oder nicht unterstützte Chiffrenfamilie |
| `PlaintextTooLarge(Int)` | Innerer Klartext überschritt `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Record kürzer als `5 + tag_len`, Länge über `MAX_CIPHERTEXT_SIZE` oder Abweichung der äußeren Länge |
| `BadContentType` | Äußerer Record-Typ war nach Aktivierung der Verschlüsselung nicht `ApplicationData` (`23`) |
| `InnerPlaintextMalformed` | Authentifizierter Klartext enthielt keinen gültigen inneren `ContentType` |

## AEAD-Chiffrenfamilien (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // Schlüssel 16, Tag 16 — verpflichtend §9.1
    | Aes256Gcm                  // Schlüssel 32, Tag 16 — empfohlen §9.1
    | ChaCha20Poly1305           // Schlüssel 32, Tag 16 — verpflichtend §9.1
    | Aes128Ccm                  // Schlüssel 16, Tag 16 — geparst, nicht ausgehandelt
    | Aes128Ccm8                 // Schlüssel 16, Tag 8  — geparst, nicht ausgehandelt
    | Unknown;
```

`AeadKind` stellt `key_len()`, `iv_len()` (`12`) und `tag_len()` (`8` für
`Aes128Ccm8`, sonst `16`) bereit. `AeadState.seal` und `AeadState.open` führen
`Aes128Gcm`, `Aes256Gcm` und `ChaCha20Poly1305` aus; `Aes128Ccm`, `Aes128Ccm8`
und `Unknown` liefern `Tls13RecordError.AeadFailure`.

## Fragmentierung und Handshake-Reassemblierung (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — zerlegt `data` in Stücke und versiegelt jedes Stück ohne Padding (ein leerer Slice erzeugt null Bytes und lässt `seq` unverändert). Da `AeadState.seal` nach dem Anhängen des 1-Byte-`ContentType` `inner.len() <= MAX_PLAINTEXT_SIZE` erzwingt, lösen Stücke von vollen `MAX_PLAINTEXT_SIZE` Bytes `PlaintextTooLarge` aus.
- `HandshakeReassembler` — puffert entschlüsselte `Handshake`-Record-Fragmente über `push(&mut self, bytes: &[Byte])`, meldet die gepufferte Länge über `buffered(&self) -> Int` und extrahiert vollständige, 4-Byte-gerahmte Handshake-Nachrichten über `take_next(&mut self) -> Maybe<List<Byte>>`.

## Siehe auch {#see-also}

- [`core.net.tls13`-Überblick](/de/docs/stdlib/net/tls/) — Modulkarte und Konformitätsstatus.
- [Schlüsselableitung](/de/docs/stdlib/net/tls/keyschedule) — Ableiten von Schlüsseln und IVs für `AeadState`.
- [`core.net.tls`](/de/docs/stdlib/net#tls-transport) — `TlsStream` und Linux-kTLS-Offload (`enable_ktls`).
