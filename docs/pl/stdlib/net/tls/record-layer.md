---
sidebar_position: 5
title: "Warstwa rekordów TLS 1.3 (RFC 8446 §5)"
description: "Zewnętrzne ramkowanie tekstu jawnego, dopełnianie wewnętrznego tekstu jawnego, pieczętowanie/otwieranie AEAD, monotoniczność licznika sekwencji oraz ponowne składanie fragmentów uzgadniania."
status: partial
status_detail: "Wszystkie zestawy core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} oraz zbiorczy zestaw core-tests/net/tls13 przechodzą w interpreterze, obejmując ramkowanie TlsPlaintext/TLSInnerPlaintext, pieczętowanie/otwieranie oraz odrzucanie manipulacji w AeadState dla AES-128-GCM i ChaCha20-Poly1305, seal_all oraz HandshakeReassembler; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/pl/docs/stdlib/net/tls/record-layer"
---

# Warstwa rekordów TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementuje ramkowanie rekordów znajdujące się pomiędzy
ładunkami uzgadniania/aplikacji TLS 1.3 a strumieniem transportowym. Modeluje
dwa nośniki RFC 8446:

- **`TlsPlaintext`** — rekordy przed zaszyfrowaniem (początkowe przeloty uzgadniania oraz starsze rekordy zgodności `ChangeCipherSpec`).
- **`TLSCiphertext`** — rekordy chronione przez AEAD pieczętowane i otwierane przez `AeadState` po zainstalowaniu kluczy ruchu.

## Szybki start {#quick-start}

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

    // Zapieczętuj z 3 bajtami wewnętrznego dopełnienia; zewnętrzny typ zawartości to zawsze 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Zmodyfikowany znacznik kończy się błędem AeadFailure i nie zwiększa rx.seq().
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Przywrócenie znacznika uwierzytelnia wewnętrzny tekst jawny i zwiększa rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Rekord zewnętrzny (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 z {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // w komunikacji przewodowej zawsze 0x0303
    uint16          length;
    opaque          fragment[length];
}
```

Punkty kodowe `ContentType` (`core.net.tls13.record.content_type`):

| Kod | Wariant | Zastosowanie |
| :---: | --- | --- |
| `0` | `Invalid` | Nigdy nie zapisywany; odrzucany przy odbiorze |
| `20` | `ChangeCipherSpec` | Zgodność ze starszymi urządzeniami pośredniczącymi (§D.4) |
| `21` | `Alert` | Alerty ostrzegawcze i krytyczne (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` oraz inne komunikaty uzgadniania |
| `23` | `ApplicationData` | Zewnętrzny typ rekordu dla wszystkich zaszyfrowanych rekordów TLS 1.3 |
| inny | `Unknown(UInt8)` | Nierozpoznany punkt kodowy na poziomie przewodowym |

Limity długości w `core.net.tls13.record.plaintext`: `MAX_PLAINTEXT_SIZE = 16384` (2¹⁴)
oraz `MAX_CIPHERTEXT_SIZE = 16640` (2¹⁴ + 256). `TlsPlaintext.encode` odrzuca
fragmenty przekraczające `MAX_PLAINTEXT_SIZE` błędem
`RecordEncodeError.FragmentTooLarge(Int)`. Pola w `TlsPlaintext` mają
widoczność `public(in core.net)`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Pusty rekord `Handshake` koduje się jako 5-bajtowy nagłówek `[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Wewnętrzny tekst jawny (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Zaszyfrowane rekordy zawsze niosą zewnętrzny typ zawartości `ApplicationData` (`23`).
Wewnątrz szyfrogramu AEAD odszyfrowany ładunek wewnętrzny ma układ:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // rzeczywisty wewnętrzny ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` skanuje wstecz poza końcowe zerowe bajty dopełnienia,
aby odnaleźć rzeczywisty `ContentType`:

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

Warianty błędów w `RecordDecodeError`:

- `RecordDecodeError.NoContentType` — pusty lub całkowicie wyzerowany odszyfrowany bufor bez niezerowego bajtu typu zawartości.
- `RecordDecodeError.InvalidInnerType` — zdekodowany wewnętrzny typ zawartości to `ContentType.Invalid` (`0`).

## Pieczętowanie i otwieranie AEAD (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Każdy kierunek ruchu posiada własny stan `AeadState` inicjalizowany przez
`AeadState.new(kind, key, iv)` (odczytuj licznik sekwencji przez
`seq(&self) -> UInt64`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

12-bajtowy nonce dla pojedynczego rekordu (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` jest łączone operacją XOR w kolejności bajtów big-endian z ostatnimi 8
bajtami `iv`; pierwsze 4 bajty `iv` przechodzą bez zmian.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Zwraca `Tls13RecordError.SequenceOverflow`, jeśli `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Buduje wewnętrzny tekst jawny (`content || content_type || zeros[padding_len]`). Zwraca `Tls13RecordError.PlaintextTooLarge(inner.len())`, jeśli `inner.len() > MAX_PLAINTEXT_SIZE` (rekord bez dopełnienia mieści co najwyżej `MAX_PLAINTEXT_SIZE - 1` bajtów zawartości).
3. Tworzy 5-bajtowy nagłówek zewnętrzny `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) jako AAD.
4. Pieczętuje `inner` pod `(key, nonce, aad)`, inkrementuje `seq += 1` i zwraca `header || ciphertext`.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Odrzuca z `SequenceOverflow` przy maksimum `UInt64` lub `CiphertextTooShort`, jeśli `record.len() < 5 + tag_len`.
2. Wymaga zewnętrznego typu `ApplicationData` (w przeciwnym razie `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE` oraz `record.len() == 5 + ct_len` (w przeciwnym razie `CiphertextTooShort`).
3. Weryfikuje znacznik AEAD używając 5-bajtowego nagłówka zewnętrznego jako AAD; błąd znacznika zwraca `Tls13RecordError.AeadFailure` bez zwiększania `seq`.
4. Zwiększa `seq += 1` i zdejmuje wewnętrzne dopełnienie/typ; zniekształcony wewnętrzny tekst jawny zwraca `Tls13RecordError.InnerPlaintextMalformed`.

## Katalog błędów (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Wariant | Przyczyna |
| --- | --- |
| `SequenceOverflow` | Licznik sekwencji osiągnął `2⁶⁴ − 1`; wywołujący musi wymienić klucze (`KeyUpdate`) lub zamknąć połączenie |
| `AeadFailure` | Weryfikacja znacznika AEAD nie powiodła się, długość klucza nie pasuje do `AeadKind` lub rodzina szyfrów jest nieobsługiwana |
| `PlaintextTooLarge(Int)` | Wewnętrzny tekst jawny przekroczył `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Rekord krótszy niż `5 + tag_len`, długość powyżej `MAX_CIPHERTEXT_SIZE` lub niezgodność długości zewnętrznej |
| `BadContentType` | Zewnętrzny typ rekordu nie był `ApplicationData` (`23`) po włączeniu szyfrowania |
| `InnerPlaintextMalformed` | Uwierzytelniony tekst jawny nie zawierał poprawnego wewnętrznego `ContentType` |

## Rodziny szyfrów AEAD (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // klucz 16, znacznik 16 — obowiązkowy §9.1
    | Aes256Gcm                  // klucz 32, znacznik 16 — zalecany §9.1
    | ChaCha20Poly1305           // klucz 32, znacznik 16 — obowiązkowy §9.1
    | Aes128Ccm                  // klucz 16, znacznik 16 — parsowany, nie negocjowany
    | Aes128Ccm8                 // klucz 16, znacznik 8  — parsowany, nie negocjowany
    | Unknown;
```

`AeadKind` udostępnia `key_len()`, `iv_len()` (`12`) oraz `tag_len()` (`8` dla
`Aes128Ccm8`, `16` w pozostałych przypadkach). `AeadState.seal` oraz
`AeadState.open` wykonują `Aes128Gcm`, `Aes256Gcm` i `ChaCha20Poly1305`;
`Aes128Ccm`, `Aes128Ccm8` oraz `Unknown` zwracają `Tls13RecordError.AeadFailure`.

## Fragmentacja i ponowne składanie uzgadniania (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — dzieli `data` na porcje i pieczętuje każdą porcję z zerowym dopełnieniem (pusty wycinek emituje zero bajtów i pozostawia `seq` bez zmian). Ponieważ `AeadState.seal` wymusza `inner.len() <= MAX_PLAINTEXT_SIZE` po dopisaniu 1-bajtowego wewnętrznego `ContentType`, porcje o pełnym rozmiarze `MAX_PLAINTEXT_SIZE` bajtów wyzwalają `PlaintextTooLarge`.
- `HandshakeReassembler` — buforuje odszyfrowane fragmenty rekordów `Handshake` przez `push(&mut self, bytes: &[Byte])`, raportuje długość bufora przez `buffered(&self) -> Int` i wyodrębnia kompletne 4-bajtowo ramkowane komunikaty uzgadniania przez `take_next(&mut self) -> Maybe<List<Byte>>`.

## Zobacz także {#see-also}

- [Przegląd `core.net.tls13`](/pl/docs/stdlib/net/tls/) — mapa modułów i status zgodności.
- [Harmonogram kluczy](/pl/docs/stdlib/net/tls/keyschedule) — wyprowadzanie kluczy i wektorów IV dla `AeadState`.
- [`core.net.tls`](/pl/docs/stdlib/net#tls-transport) — `TlsStream` oraz odciążanie kTLS w systemie Linux (`enable_ktls`).
