---
sidebar_position: 5
locale: "ru"
title: "Уровень записей TLS 1.3 (RFC 8446 §5)"
description: "Внешнее кадрирование открытого текста, выравнивание внутреннего открытого текста, запечатывание и открытие AEAD, монотонность счётчика последовательности и повторная сборка фрагментов рукопожатия."
status: partial
status_detail: "Все наборы core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} и зонтичный набор core-tests/net/tls13 проходят в интерпретаторе, охватывая кадрирование TlsPlaintext/TLSInnerPlaintext, запечатывание/открытие AeadState для AES-128-GCM и ChaCha20-Poly1305 и отклонение подделки, seal_all и HandshakeReassembler; паритет нативного AOT отслеживается отдельно."
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/ru/docs/stdlib/net/tls/record-layer"
---

# Уровень записей TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` реализует кадрирование записей, располагающееся между
полезными нагрузками рукопожатия/приложения TLS 1.3 и транспортным потоком. Он
моделирует два носителя RFC 8446:

- **`TlsPlaintext`** — записи до шифрования (начальные пролёты рукопожатия и
  устаревшие записи `ChangeCipherSpec` для совместимости).
- **`TLSCiphertext`** — защищённые AEAD записи, запечатываемые и открываемые
  через `AeadState` после установки ключей трафика.

## Быстрый старт {#quick-start}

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

    // Запечатать с 3 байтами внутреннего дополнения; внешний тип содержимого всегда 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Подделанный тег завершается ошибкой AeadFailure и не увеличивает rx.seq().
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Восстановление тега аутентифицирует внутренний открытый текст и увеличивает rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Внешняя запись (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 в {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // всегда 0x0303 в сети
    uint16          length;
    opaque          fragment[length];
}
```

Кодовые точки `ContentType` (`core.net.tls13.record.content_type`):

| Код | Вариант | Применение |
| :---: | --- | --- |
| `0` | `Invalid` | Никогда не записывается; отклоняется при получении |
| `20` | `ChangeCipherSpec` | Совместимость с устаревшими промежуточными узлами (§D.4) |
| `21` | `Alert` | Предупреждающие и фатальные оповещения (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` и другие сообщения рукопожатия |
| `23` | `ApplicationData` | Внешний тип записи для всех зашифрованных записей TLS 1.3 |
| прочее | `Unknown(UInt8)` | Нераспознанная сетевая кодовая точка |

Ограничения длины в `core.net.tls13.record.plaintext`: `MAX_PLAINTEXT_SIZE =
16384` (2¹⁴) и `MAX_CIPHERTEXT_SIZE = 16640` (2¹⁴ + 256). `TlsPlaintext.encode`
отклоняет фрагменты, превышающие `MAX_PLAINTEXT_SIZE`, с ошибкой
`RecordEncodeError.FragmentTooLarge(Int)`. Поля `TlsPlaintext` имеют видимость
`public(in core.net)`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Пустая запись `Handshake` кодируется в виде 5-байтового заголовка
`[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Внутренний открытый текст (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Зашифрованные записи всегда несут внешний тип содержимого `ApplicationData`
(`23`). Внутри шифротекста AEAD расшифрованная внутренняя полезная нагрузка
имеет следующую раскладку:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // реальный внутренний ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` сканирует назад мимо завершающих нулевых байтов
дополнения, чтобы найти реальный `ContentType`:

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

Варианты ошибок в `RecordDecodeError`:

- `RecordDecodeError.NoContentType` — пустой или полностью нулевой
  расшифрованный буфер без ненулевого байта типа содержимого.
- `RecordDecodeError.InvalidInnerType` — декодированный внутренний тип
  содержимого равен `ContentType.Invalid` (`0`).

## Запечатывание и открытие AEAD (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Каждое направление трафика владеет экземпляром `AeadState`, инициализируемым
через `AeadState.new(kind, key, iv)` (счётчик последовательности доступен через
`seq(&self) -> UInt64`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

12-байтовый nonce для каждой записи (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 байт)
```

`seq` складывается по модулю 2 (XOR) в порядке байтов big-endian с последними
8 байтами `iv`; первые 4 байта `iv` проходят без изменений.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Возвращает `Tls13RecordError.SequenceOverflow`, если `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Строит внутренний открытый текст (`content || content_type || zeros[padding_len]`). Возвращает `Tls13RecordError.PlaintextTooLarge(inner.len())`, если `inner.len() > MAX_PLAINTEXT_SIZE` (запись без дополнения вмещает не более `MAX_PLAINTEXT_SIZE - 1` байтов содержимого).
3. Формирует 5-байтовый внешний заголовок `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) в качестве AAD.
4. Запечатывает `inner` с `(key, nonce, aad)`, увеличивает `seq += 1` и возвращает `header || ciphertext`.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Отклоняет с `SequenceOverflow` при максимуме `UInt64` или с `CiphertextTooShort`, если `record.len() < 5 + tag_len`.
2. Требует внешний тип `ApplicationData` (иначе `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE` и `record.len() == 5 + ct_len` (иначе `CiphertextTooShort`).
3. Проверяет тег AEAD, используя 5-байтовый внешний заголовок в качестве AAD; ошибка проверки тега возвращает `Tls13RecordError.AeadFailure` без продвижения `seq`.
4. Увеличивает `seq += 1` и снимает внутреннее дополнение и тип; некорректный внутренний открытый текст возвращает `Tls13RecordError.InnerPlaintextMalformed`.

## Каталог ошибок (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Вариант | Причина |
| --- | --- |
| `SequenceOverflow` | Счётчик последовательности достиг `2⁶⁴ − 1`; вызывающая сторона должна сменить ключи (`KeyUpdate`) или закрыть соединение |
| `AeadFailure` | Проверка тега AEAD не удалась, длина ключа не соответствует `AeadKind` или семейство шифров не поддерживается |
| `PlaintextTooLarge(Int)` | Внутренний открытый текст превысил `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Запись короче `5 + tag_len`, длина превышает `MAX_CIPHERTEXT_SIZE` или внешняя длина не совпадает |
| `BadContentType` | Внешний тип записи не равен `ApplicationData` (`23`) после включения шифрования |
| `InnerPlaintextMalformed` | Аутентифицированный открытый текст не содержит допустимого внутреннего `ContentType` |

## Семейства шифров AEAD (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // ключ 16, тег 16 — обязательный §9.1
    | Aes256Gcm                  // ключ 32, тег 16 — рекомендуемый §9.1
    | ChaCha20Poly1305           // ключ 32, тег 16 — обязательный §9.1
    | Aes128Ccm                  // ключ 16, тег 16 — разбирается, не согласуется
    | Aes128Ccm8                 // ключ 16, тег 8  — разбирается, не согласуется
    | Unknown;
```

`AeadKind` предоставляет `key_len()`, `iv_len()` (`12`) и `tag_len()` (`8` для
`Aes128Ccm8`, `16` в остальных случаях). `AeadState.seal` и `AeadState.open`
выполняют `Aes128Gcm`, `Aes256Gcm` и `ChaCha20Poly1305`; `Aes128Ccm`,
`Aes128Ccm8` и `Unknown` возвращают `Tls13RecordError.AeadFailure`.

## Фрагментация и повторная сборка рукопожатия (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — разбивает `data` на фрагменты и запечатывает каждый фрагмент с нулевым дополнением (пустой срез выдаёт ноль байтов и оставляет `seq` без изменений). Поскольку `AeadState.seal` проверяет `inner.len() <= MAX_PLAINTEXT_SIZE` после добавления 1-байтового внутреннего `ContentType`, фрагменты длиной ровно `MAX_PLAINTEXT_SIZE` байтов вызывают `PlaintextTooLarge`.
- `HandshakeReassembler` — буферизует расшифрованные фрагменты записей `Handshake` через `push(&mut self, bytes: &[Byte])`, сообщает буферизованную длину через `buffered(&self) -> Int` и извлекает полные сообщения рукопожатия с 4-байтовым заголовком через `take_next(&mut self) -> Maybe<List<Byte>>`.

## См. также {#see-also}

- [Обзор `core.net.tls13`](/ru/docs/stdlib/net/tls/) — карта модулей и статус соответствия.
- [Расписание ключей](/ru/docs/stdlib/net/tls/keyschedule) — выработка ключей и IV для `AeadState`.
- [`core.net.tls`](/ru/docs/stdlib/net#tls-transport) — `TlsStream` и аппаратная разгрузка kTLS в Linux (`enable_ktls`).
