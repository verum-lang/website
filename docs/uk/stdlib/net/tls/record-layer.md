---
locale: "uk"
sidebar_position: 5
title: "Рівень записів TLS 1.3 (RFC 8446 §5)"
description: "Зовнішнє кадрування відкритого тексту, доповнення внутрішнього відкритого тексту, AEAD-запечатування й розпечатування та монотонність лічильника послідовності."
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/uk/docs/stdlib/net/tls/record-layer"
---

# Рівень записів TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` реалізує пакування записів, що розташовується між
генерацією повідомлень рукостискання та мережею. Він має два носії:

- **TLSPlaintext** — записи до шифрування (раннє рукостискання, фіктивний
  `ChangeCipherSpec` для сумісності з проміжними вузлами).
- **TLSCiphertext** — запечатані AEAD записи після встановлення ключів.

## Зовнішній запис (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, одне з {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Коди `ContentType` (`core.net.tls13.record.content_type`):

| Код | Назва | Призначення |
|:---:|------|-----|
| 0 | `Invalid` | Ніколи не записується; відхиляється при отриманні |
| 20 | `ChangeCipherSpec` | Застарілий фіктивний запис, сумісність із проміжними вузлами §D.4 |
| 21 | `Alert` | Попередження та фатальні сповіщення (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Зовнішній тип усіх зашифрованих записів |
| інший | `Unknown(UInt8)` | Невідомий дротовий код |

Константи: `legacy_record_version` у дротовому форматі завжди дорівнює `0x0303`
(сигнальне значення TLS 1.2 — реальна версія узгоджується через
`supported_versions`).

Обмеження довжини фрагмента в `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) та `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` відхиляє фрагменти, більші за
`MAX_PLAINTEXT_SIZE`, повертаючи `RecordEncodeError.FragmentTooLarge(Int)`.
Поля `TlsPlaintext` мають видимість `public(in core.net)`, тож записи
відкритого тексту конструюються рівнями рукостискання та сесії всередині
`core.net`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Побайтова структура порожнього запису `Handshake`:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  тип  застар. вер. довжина = 0
```

Див. [`tls_plaintext_encode_kat`](#references).

## Внутрішній відкритий текст (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Після встановлення ключів у дротовому потоці передається шифротекст;
розшифрований внутрішній блок має таку структуру:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← справжній тип
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

*Зовнішній* `ContentType` завжди дорівнює `ApplicationData` (23) незалежно від
внутрішнього типу. Після розшифрування `parse_inner_plaintext` сканує кінцеві
нульові байти у зворотному напрямку, щоб знайти справжній байт `ContentType`:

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

Умови відхилення (`RecordDecodeError` у `core.net.tls13.record.plaintext`):

- **`RecordDecodeError.NoContentType`** — порожній або цілком нульовий блок
  (лише доповнення; немає жодного ненульового байта типу вмісту).
- **`RecordDecodeError.InvalidInnerType`** — зарезервований варіант помилки,
  коли декодований внутрішній тип вмісту дорівнює `ContentType.Invalid` (`0`).

Див. [`inner_plaintext_roundtrip`](#references).

## AEAD-запечатування та розпечатування (§5.2) {#aead-seal-open-5-2}

Окремий для кожного напрямку `AeadState` зберігає ключ трафіку, статичний вектор
ініціалізації (IV) та монотонно зростаючий лічильник послідовності (поля є
приватними; створюйте через `AeadState.new(kind, key, iv)` і перевіряйте
лічильник через `seq(&self)`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Одноразове число (nonce) на кожен запис (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

Значення `seq` побітово додається за модулем 2 (XOR) у порядку байтів
big-endian до *останніх 8 байтів* `iv`; перші 4 байти `iv` залишаються без змін.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Повернути `Tls13RecordError.SequenceOverflow`, якщо `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Побудувати внутрішній відкритий текст (`content || content_type || zeros[padding_len]`).
   Відхилити з `Tls13RecordError.PlaintextTooLarge(inner.len())`, якщо
   `inner.len() > MAX_PLAINTEXT_SIZE` (отже, запис без доповнення вміщує
   щонайбільше `MAX_PLAINTEXT_SIZE - 1` байтів корисного вмісту).
3. Обчислити AAD = 5-байтовий зовнішній заголовок `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`,
   де `ct_len = inner.len() + tag_len`.
4. Обчислити `nonce` за формулою вище та запечатати `inner` із `(key, nonce, aad)`.
5. Збільшити `seq += 1` і видати зовнішній заголовок + шифротекст.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Відхилити з `SequenceOverflow`, якщо `seq >= 0xFFFFFFFFFFFFFFFF_u64`, і з
   `CiphertextTooShort`, якщо `record.len() < 5 + tag_len`.
2. Вимагати зовнішній тип `ApplicationData` (інакше `BadContentType`).
   Перевірити, що 16-бітна довжина в заголовку задовольняє
   `ct_len <= MAX_CIPHERTEXT_SIZE` і `record.len() == 5 + ct_len` (інакше
   `CiphertextTooShort`).
3. Вивести `nonce` зі статичного IV і поточного номера послідовності та
   автентифікувати шифротекст із 5-байтовим зовнішнім заголовком як AAD.
   Недійсний тег або неправильний ключ повертає `Tls13RecordError.AeadFailure`
   і залишає `seq` без змін.
4. Після успішної автентифікації збільшити `seq += 1` і розібрати внутрішній
   тип вмісту й корисне навантаження. Некоректний внутрішній відкритий текст
   повертає `Tls13RecordError.InnerPlaintextMalformed` вже після інкременту.

Контракт монотонності лічильника послідовності перевіряється у
[`v8_aead_seq_theorem`](#references).

## Каталог помилок {#error-catalogue}

Підключіть `Tls13RecordError` із `core.net.tls13` (або `core.net.tls13.record`),
щоб обробляти збої рівня записів:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — лічильник послідовності досяг максимуму `UInt64`
  (`2⁶⁴ − 1`); викликач повинен оновити ключі або закрити з'єднання.
- `AeadFailure` — перевірка тегу не вдалася, довжина ключа не відповідає
  `AeadKind` або сімейство шифрів не підтримується для запечатування чи
  розпечатування. Випадки підміни даних і неправильного ключа охоплено у
  [`aead_state_roundtrip`](#references).
- `PlaintextTooLarge(Int)` — довжина внутрішнього відкритого тексту перевищила
  `MAX_PLAINTEXT_SIZE`.
- `CiphertextTooShort` — запис коротший за `5 + tag_len`, поле довжини
  перевищує `MAX_CIPHERTEXT_SIZE` або зовнішня довжина не збігається з довжиною
  буфера.
- `BadContentType` — тип отриманого зовнішнього запису ≠ `ApplicationData`
  після встановлення ключів.
- `InnerPlaintextMalformed` — автентифіковане корисне навантаження не містить
  дійсного внутрішнього `ContentType`.

## Сімейства шифрів AEAD {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // ключ 16, тег 16 — обов'язковий §9.1
    | Aes256Gcm                  // ключ 32, тег 16 — рекомендований §9.1
    | ChaCha20Poly1305           // ключ 32, тег 16 — обов'язковий §9.1
    | Aes128Ccm                  // ключ 16, тег 16 — розпізнається, не узгоджується
    | Aes128Ccm8                 // ключ 16, тег 8  — розпізнається, не узгоджується
    | Unknown;
```

`AeadKind` надає методи `key_len()`, `iv_len()` (завжди `12`) і `tag_len()`
(`8` для `Aes128Ccm8`, `16` в інших випадках); див. [`aead_kind_sizes`](#references).
`AeadState.seal` і `AeadState.open` реалізують `Aes128Gcm`, `Aes256Gcm` і
`ChaCha20Poly1305`; варіанти `Aes128Ccm`, `Aes128Ccm8` і `Unknown`
розпізнаються для діагностики наборів шифрів і повертають
`Tls13RecordError.AeadFailure` при передаванні в `seal` або `open`.

## Фрагментація (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` надає два допоміжні засоби:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  розбиває `data` на фрагменти розміром до `MAX_PLAINTEXT_SIZE` байтів і
  запечатує кожен без доповнення (порожній зріз видає нуль байтів і не збільшує
  `seq`). Зверніть увагу, що `AeadState.seal` перевіряє
  `inner.len() <= MAX_PLAINTEXT_SIZE` після додавання 1-байтового внутрішнього
  `ContentType`, тому один запис без доповнення вміщує до
  `MAX_PLAINTEXT_SIZE - 1` байтів вмісту; фрагменти повної довжини
  `MAX_PLAINTEXT_SIZE` байтів спричиняють `PlaintextTooLarge`.
- `HandshakeReassembler` — буферизує корисне навантаження розпечатаних записів
  `Handshake` через `push(&mut self, bytes: &[Byte])`, повідомляє обсяг
  буферизованих даних через `buffered(&self) -> Int` і видобуває завершені
  повідомлення рукостискання з 4-байтовим заголовком (1 байт типу + 24-бітна
  довжина у big-endian + тіло) через `take_next(&mut self) -> Maybe<List<Byte>>`.

Див. [`fragment_reassembler`](#references) та
[`seal_all_fragmenting`](#references).

## Джерела {#references}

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
