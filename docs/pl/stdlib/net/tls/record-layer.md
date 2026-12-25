---
sidebar_position: 5
title: "Warstwa rekordów TLS 1.3 (RFC 8446 §5)"
description: "Zewnętrzne ramkowanie tekstu jawnego, dopełnianie wewnętrznego tekstu jawnego, operacje AEAD seal/open oraz monotoniczność licznika sekwencji."
locale: "pl"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/pl/docs/stdlib/net/tls/record-layer"
---

# Warstwa rekordów TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

Moduł `core.net.tls13.record` implementuje obudowywanie rekordów znajdujące się
pomiędzy emisją komunikatów uzgadniania (handshake) a siecią. Posiada dwa
nośniki:

- **TLSPlaintext** — rekordy przed zaszyfrowaniem (wczesne uzgadnianie, fikcyjny
  komunikat ChangeCipherSpec dla zgodności z urządzeniami pośredniczącymi).
- **TLSCiphertext** — rekordy zapieczętowane za pomocą AEAD po zainstalowaniu kluczy.

## Rekord zewnętrzny (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, jedno z {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Punkty kodowe `ContentType` (`core.net.tls13.record.content_type`):

| Kod | Nazwa | Zastosowanie |
|:---:|------|-----|
| 0 | `Invalid` | Nigdy nie zapisywany; odrzucany przy odbiorze |
| 20 | `ChangeCipherSpec` | Historyczny rekord fikcyjny, §D.4 zgodność z urządzeniami pośredniczącymi |
| 21 | `Alert` | Alerty ostrzegawcze/krytyczne (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Zewnętrzny typ wszystkich zaszyfrowanych rekordów |
| inny | `Unknown(UInt8)` | Nierozpoznany punkt kodowy w strumieniu sieciowym |

Stałe: `legacy_record_version` w strumieniu sieciowym ma zawsze wartość `0x0303`
(wartość wartownicza TLS 1.2 — rzeczywista wersja jest negocjowana przez
`supported_versions`).

Limity długości fragmentów w `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) oraz `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` odrzuca fragmenty większe niż
`MAX_PLAINTEXT_SIZE` za pomocą `RecordEncodeError.FragmentTooLarge(Int)`.
Pola `TlsPlaintext` mają widoczność `public(in core.net)`, więc rekordy tekstu
jawnego są konstruowane przez warstwy uzgadniania i sesji wewnątrz `core.net`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Dokładny co do bajtu układ pustego rekordu Handshake:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  typ  starsza w.  długość = 0
```

Zobacz [`tls_plaintext_encode_kat`](#references).

## Wewnętrzny tekst jawny (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Po zainstalowaniu kluczy sieć przenosi szyfrogram; odszyfrowany
wewnętrzny blok danych ma następujący kształt:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← rzeczywisty typ
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

*Zewnętrznym* typem `ContentType` jest zawsze `ApplicationData` (23), niezależnie
od typu wewnętrznego. Po odszyfrowaniu funkcja `parse_inner_plaintext` skanuje
końcowe bajty zerowe wstecz, aby znaleźć rzeczywisty bajt `ContentType`:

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

Warunki odrzucenia (`RecordDecodeError` w `core.net.tls13.record.plaintext`):

- **`RecordDecodeError.NoContentType`** — pusty lub całkowicie wyzerowany blok
  (samo dopełnienie; brak niezerowego bajtu typu zawartości).
- **`RecordDecodeError.InvalidInnerType`** — zastrzeżony wariant błędu, gdy
  zdekodowany wewnętrzny typ zawartości to `ContentType.Invalid` (`0`).

Zobacz [`inner_plaintext_roundtrip`](#references).

## Operacje AEAD seal / open (§5.2) {#aead-seal-open-5-2}

Stan `AeadState` dla każdego kierunku przechowuje klucz ruchu, statyczny wektor IV
oraz monotonicznie rosnący licznik sekwencji (pola są prywatne; konstruuj za pomocą
`AeadState.new(kind, key, iv)` i sprawdzaj licznik przez `seq(&self)`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Jednorazowa wartość nonce na rekord (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

Wartość `seq` jest łączona operacją XOR w porządku bajtów big-endian z *ostatnimi
8 bajtami* `iv`; pierwsze 4 bajty `iv` przechodzą bez zmian.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Zwraca `Tls13RecordError.SequenceOverflow`, jeśli `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Buduje wewnętrzny tekst jawny (`content || content_type || zeros[padding_len]`).
   Odrzuca z błędem `Tls13RecordError.PlaintextTooLarge(inner.len())`, jeśli
   `inner.len() > MAX_PLAINTEXT_SIZE` (rekord bez dopełnienia mieści zatem co
   najwyżej `MAX_PLAINTEXT_SIZE - 1` bajtów zawartości).
3. Oblicza AAD = 5-bajtowy nagłówek zewnętrzny `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`,
   gdzie `ct_len = inner.len() + tag_len`.
4. Oblicza nonce zgodnie z powyższym i pieczętuje `inner` przy użyciu `(key, nonce, aad)`.
5. Zwiększa `seq += 1` i emituje nagłówek zewnętrzny wraz z szyfrogramem.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Odrzuca z błędem `SequenceOverflow`, jeśli `seq >= 0xFFFFFFFFFFFFFFFF_u64`, oraz
   `CiphertextTooShort`, jeśli `record.len() < 5 + tag_len`.
2. Wymaga typu zewnętrznego `ApplicationData` (w przeciwnym razie `BadContentType`).
   Sprawdza, czy 16-bitowa długość w nagłówku spełnia `ct_len <= MAX_CIPHERTEXT_SIZE`
   oraz `record.len() == 5 + ct_len` (w przeciwnym razie `CiphertextTooShort`).
3. Wyznacza nonce ze statycznego IV i bieżącego numeru sekwencji oraz uwierzytelnia
   szyfrogram z 5-bajtowym nagłówkiem zewnętrznym jako AAD. Nieprawidłowy znacznik
   lub błędny klucz zwraca `Tls13RecordError.AeadFailure` i pozostawia `seq`
   bez zmian.
4. Po pomyślnym uwierzytelnieniu zwiększa `seq += 1` i analizuje wewnętrzny typ
   zawartości oraz ładunek. Uszkodzony wewnętrzny tekst jawny zwraca
   `Tls13RecordError.InnerPlaintextMalformed` już po inkrementacji.

Kontrakt monotoniczności licznika sekwencji jest sprawdzany w
[`v8_aead_seq_theorem`](#references).

## Katalog błędów {#error-catalogue}

Zaimportuj `Tls13RecordError` z `core.net.tls13` (lub `core.net.tls13.record`), aby
dopasować awarie warstwy rekordów:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — licznik sekwencji osiągnął maksimum typu `UInt64` (`2⁶⁴ − 1`);
  wywołujący musi odnowić klucze lub zamknąć połączenie.
- `AeadFailure` — weryfikacja znacznika nie powiodła się, długość klucza nie
  odpowiadała `AeadKind` albo rodzina szyfrów nie jest obsługiwana do
  pieczętowania/otwierania. Przypadki manipulacji i błędnego klucza są objęte przez
  [`aead_state_roundtrip`](#references).
- `PlaintextTooLarge(Int)` — długość wewnętrznego tekstu jawnego przekroczyła
  `MAX_PLAINTEXT_SIZE`.
- `CiphertextTooShort` — rekord krótszy niż `5 + tag_len`, pole długości powyżej
  `MAX_CIPHERTEXT_SIZE` lub niezgodność długości zewnętrznej z długością bufora.
- `BadContentType` — typ odebranego rekordu zewnętrznego ≠ `ApplicationData`
  po zainstalowaniu kluczy.
- `InnerPlaintextMalformed` — uwierzytelniony ładunek nie zawierał poprawnego
  wewnętrznego `ContentType`.

## Rodziny szyfrów AEAD {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // klucz 16, znacznik 16 — obowiązkowy §9.1
    | Aes256Gcm                  // klucz 32, znacznik 16 — zalecany §9.1
    | ChaCha20Poly1305           // klucz 32, znacznik 16 — obowiązkowy §9.1
    | Aes128Ccm                  // klucz 16, znacznik 16 — parsowany, nienegocjowany
    | Aes128Ccm8                 // klucz 16, znacznik 8  — parsowany, nienegocjowany
    | Unknown;
```

`AeadKind` udostępnia metody `key_len()`, `iv_len()` (zawsze `12`) oraz `tag_len()`
(`8` dla `Aes128Ccm8`, `16` w pozostałych przypadkach); zobacz [`aead_kind_sizes`](#references).
`AeadState.seal` oraz `AeadState.open` implementują `Aes128Gcm`, `Aes256Gcm` i
`ChaCha20Poly1305`; warianty `Aes128Ccm`, `Aes128Ccm8` oraz `Unknown` są parsowane
na potrzeby diagnostyki zestawów szyfrów i zwracają `Tls13RecordError.AeadFailure`,
jeśli zostaną przekazane do `seal` lub `open`.

## Fragmentacja (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` udostępnia dwa narzędzia pomocnicze:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  dzieli `data` na porcje do `MAX_PLAINTEXT_SIZE` bajtów i pieczętuje każdą z
  zerowym dopełnieniem (pusty wycinek emituje zero bajtów i nie przesuwa
  `seq`). Zauważ, że `AeadState.seal` sprawdza `inner.len() <= MAX_PLAINTEXT_SIZE`
  po dopisaniu 1-bajtowego wewnętrznego `ContentType`, więc pojedynczy rekord bez
  dopełnienia mieści do `MAX_PLAINTEXT_SIZE - 1` bajtów zawartości; porcje o pełnym
  rozmiarze `MAX_PLAINTEXT_SIZE` bajtów wywołują `PlaintextTooLarge`.
- `HandshakeReassembler` — buforuje otwarte ładunki rekordów `Handshake` przez
  `push(&mut self, bytes: &[Byte])`, raportuje zbuforowaną długość za pomocą
  `buffered(&self) -> Int` i pobiera kompletne 4-bajtowo ramkowane komunikaty
  uzgadniania (1-bajtowy typ + 24-bitowa długość big-endian + ciało) za pomocą
  `take_next(&mut self) -> Maybe<List<Byte>>`.

Zobacz [`fragment_reassembler`](#references) oraz
[`seal_all_fragmenting`](#references).

## Odnośniki {#references}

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
