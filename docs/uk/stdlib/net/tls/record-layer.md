---
locale: "uk"
sidebar_position: 5
title: "Рівень записів TLS 1.3 (RFC 8446 §5)"
description: "Зовнішнє кадрування відкритого тексту, доповнення внутрішнього відкритого тексту, AEAD-запечатування й розпечатування, монотонність лічильника послідовності та повторне збирання фрагментів рукостискання."
status: partial
status_detail: "Усі набори core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} та парасольковий набір core-tests/net/tls13 проходять під інтерпретатором, охоплюючи кадрування TlsPlaintext/TLSInnerPlaintext, запечатування/розпечатування AeadState для AES-128-GCM та ChaCha20-Poly1305 і відхилення підробки, seal_all та HandshakeReassembler; паритет нативного AOT відстежується окремо."
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/uk/docs/stdlib/net/tls/record-layer"
---

# Рівень записів TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` реалізує кадрування записів між корисним навантаженням
рукостискання / прикладних даних TLS 1.3 і транспортним потоком. Модуль
моделює два носії RFC 8446:

- **`TlsPlaintext`** — записи до шифрування (початкові обміни рукостискання та
  застарілі записи сумісності `ChangeCipherSpec`).
- **`TLSCiphertext`** — захищені AEAD записи, які запечатує та розпечатує
  `AeadState` після встановлення ключів трафіку.

## Швидкий старт {#quick-start}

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

    // Запечатати з 3 байтами внутрішнього доповнення; зовнішній тип вмісту завжди 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Підроблений тег завершується помилкою AeadFailure і не просуває rx.seq().
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Відновлення тегу автентифікує внутрішній відкритий текст і просуває rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Зовнішній запис (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 із множини {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // на дроті завжди 0x0303
    uint16          length;
    opaque          fragment[length];
}
```

Коди точок `ContentType` (`core.net.tls13.record.content_type`):

| Код | Варіант | Призначення |
| :---: | --- | --- |
| `0` | `Invalid` | Ніколи не записується; відхиляється при отриманні |
| `20` | `ChangeCipherSpec` | Сумісність зі старими проміжними вузлами (§D.4) |
| `21` | `Alert` | Попередження та фатальні сповіщення (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` та інші повідомлення рукостискання |
| `23` | `ApplicationData` | Зовнішній тип запису для всіх зашифрованих записів TLS 1.3 |
| інше | `Unknown(UInt8)` | Нерозпізнаний код у мережевому потоці |

Обмеження довжини в `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) та `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` відхиляє фрагменти, що перевищують
`MAX_PLAINTEXT_SIZE`, з помилкою `RecordEncodeError.FragmentTooLarge(Int)`.
Поля `TlsPlaintext` мають видимість `public(in core.net)`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Порожній запис `Handshake` кодується як 5-байтовий заголовок
`[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Внутрішній відкритий текст (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Зашифровані записи завжди мають зовнішній тип вмісту `ApplicationData` (`23`).
Усередині шифротексту AEAD розшифроване внутрішнє корисне навантаження має
таку структуру:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // справжній внутрішній ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` сканує назад повз кінцеві нульові байти доповнення,
щоб знайти справжній `ContentType`:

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

Варіанти помилок у `RecordDecodeError`:

- `RecordDecodeError.NoContentType` — порожній або повністю нульовий
  розшифрований буфер без жодного ненульового байта типу вмісту.
- `RecordDecodeError.InvalidInnerType` — декодований внутрішній тип вмісту
  дорівнює `ContentType.Invalid` (`0`).

## AEAD-запечатування і розпечатування (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Кожен напрямок трафіку володіє екземпляром `AeadState`, ініціалізованим
через `AeadState.new(kind, key, iv)` (перевірити лічильник послідовності можна
через `seq(&self) -> UInt64`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Позаписний 12-байтовий nonce (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` поєднується через XOR у порядку big-endian з останніми 8 байтами `iv`;
перші 4 байти `iv` залишаються без змін.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Повернути `Tls13RecordError.SequenceOverflow`, якщо `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Побудувати внутрішній відкритий текст (`content || content_type || zeros[padding_len]`). Повернути `Tls13RecordError.PlaintextTooLarge(inner.len())`, якщо `inner.len() > MAX_PLAINTEXT_SIZE` (недоповнений запис уміщує щонайбільше `MAX_PLAINTEXT_SIZE - 1` байтів вмісту).
3. Сформувати 5-байтовий зовнішній заголовок `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) як AAD.
4. Запечатати `inner` із `(key, nonce, aad)`, збільшити `seq += 1` і повернути `header || ciphertext`.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Відхилити з `SequenceOverflow` при максимумі `UInt64`, або з `CiphertextTooShort`, якщо `record.len() < 5 + tag_len`.
2. Вимагати зовнішній тип `ApplicationData` (інакше `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE` та `record.len() == 5 + ct_len` (інакше `CiphertextTooShort`).
3. Перевірити тег AEAD, використовуючи 5-байтовий зовнішній заголовок як AAD; збій перевірки тегу повертає `Tls13RecordError.AeadFailure`, не просуваючи `seq`.
4. Збільшити `seq += 1` і прибрати внутрішнє доповнення/тип; некоректний внутрішній відкритий текст повертає `Tls13RecordError.InnerPlaintextMalformed`.

## Каталог помилок (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Варіант | Причина |
| --- | --- |
| `SequenceOverflow` | Лічильник послідовності досяг `2⁶⁴ − 1`; викликач має оновити ключі (`KeyUpdate`) або закрити з’єднання |
| `AeadFailure` | Помилка перевірки тегу AEAD, невідповідність довжини ключа типу `AeadKind` або непідтримуване сімейство шифрів |
| `PlaintextTooLarge(Int)` | Внутрішній відкритий текст перевищив `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Запис коротший за `5 + tag_len`, довжина перевищує `MAX_CIPHERTEXT_SIZE` або невідповідність зовнішньої довжини |
| `BadContentType` | Зовнішній тип запису не дорівнював `ApplicationData` (`23`) після ввімкнення шифрування |
| `InnerPlaintextMalformed` | Автентифікований відкритий текст не містив дійсного внутрішнього `ContentType` |

## Сімейства AEAD-шифрів (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // ключ 16, тег 16 — обов’язковий §9.1
    | Aes256Gcm                  // ключ 32, тег 16 — рекомендований §9.1
    | ChaCha20Poly1305           // ключ 32, тег 16 — обов’язковий §9.1
    | Aes128Ccm                  // ключ 16, тег 16 — розбирається, не узгоджується
    | Aes128Ccm8                 // ключ 16, тег 8  — розбирається, не узгоджується
    | Unknown;
```

`AeadKind` надає `key_len()`, `iv_len()` (`12`) та `tag_len()` (`8` для
`Aes128Ccm8`, `16` для решти). `AeadState.seal` і `AeadState.open` виконують
`Aes128Gcm`, `Aes256Gcm` і `ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8` та
`Unknown` повертають `Tls13RecordError.AeadFailure`.

## Фрагментація і повторне збирання рукостискання (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — розбиває `data` на фрагменти і запечатує кожен без доповнення (порожній зріз видає нуль байтів і не змінює `seq`). Оскільки `AeadState.seal` вимагає `inner.len() <= MAX_PLAINTEXT_SIZE` після додавання 1-байтового внутрішнього `ContentType`, фрагменти повного розміру `MAX_PLAINTEXT_SIZE` байтів спричиняють `PlaintextTooLarge`.
- `HandshakeReassembler` — буферизує фрагменти розшифрованих записів `Handshake` через `push(&mut self, bytes: &[Byte])`, повідомляє довжину в буфері через `buffered(&self) -> Int` та видобуває повні повідомлення рукостискання із 4-байтовим обрамленням через `take_next(&mut self) -> Maybe<List<Byte>>`.

## Див. також {#see-also}

- [Огляд `core.net.tls13`](/uk/docs/stdlib/net/tls/) — мапа модулів і статус відповідності.
- [Розклад ключів](/uk/docs/stdlib/net/tls/keyschedule) — виведення ключів та векторів ініціалізації для `AeadState`.
- [`core.net.tls`](/uk/docs/stdlib/net#tls-transport) — `TlsStream` і розвантаження kTLS на Linux (`enable_ktls`).
