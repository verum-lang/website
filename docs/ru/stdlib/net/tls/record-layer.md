---
sidebar_position: 5
locale: "ru"
title: "Уровень записей TLS 1.3 (RFC 8446 §5)"
description: "Внешнее кадрирование открытого текста, выравнивание внутреннего открытого текста, запечатывание и открытие AEAD и монотонность счётчика последовательности."
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/ru/docs/stdlib/net/tls/record-layer"
---

# Уровень записей TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

Модуль `core.net.tls13.record` реализует упаковку записей, располагающуюся между
формированием сообщений рукопожатия и сетью. В нём используются два носителя:

- **TLSPlaintext** — записи до включения шифрования (раннее рукопожатие,
  фиктивная запись ChangeCipherSpec для совместимости с промежуточными
  узлами).
- **TLSCiphertext** — записи, защищённые AEAD после установки ключей.

## Внешняя запись (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, одно из {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Коды типов `ContentType` (`core.net.tls13.record.content_type`):

| Код | Имя | Назначение |
|:---:|------|-----|
| 0 | `Invalid` | Никогда не записывается; отклоняется при получении |
| 20 | `ChangeCipherSpec` | Фиктивная запись совместимости (§D.4, middlebox compat) |
| 21 | `Alert` | Предупреждения и фатальные оповещения (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello и др. |
| 23 | `ApplicationData` | Внешний тип всех зашифрованных записей |
| иной | `Unknown(UInt8)` | Нераспознанный код типа из сети |

Константы: `legacy_record_version` в сетевом представлении всегда равен `0x0303`
(маркер TLS 1.2 — фактическая версия согласуется через расширение
`supported_versions`).

Ограничения длины фрагмента в `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) и `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` отклоняет фрагменты длиннее
`MAX_PLAINTEXT_SIZE` с ошибкой `RecordEncodeError.FragmentTooLarge(Int)`.
Поля `TlsPlaintext` имеют видимость `public(in core.net)`, поэтому открытые
записи конструируются уровнями рукопожатия и сеанса внутри `core.net`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Побайтовая раскладка пустой записи `Handshake`:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  тип  устар. вер. длина = 0
```

См. [`tls_plaintext_encode_kat`](#references).

## Внутренний открытый текст (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

После установки ключей по сети передаётся шифротекст; расшифрованный внутренний
блок имеет следующую структуру:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← истинный тип
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

*Внешний* `ContentType` всегда равен `ApplicationData` (23), независимо от
внутреннего типа. После расшифрования `parse_inner_plaintext` сканирует
завершающие нулевые байты с конца, чтобы найти истинный байт `ContentType`:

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

Условия отклонения (`RecordDecodeError` в `core.net.tls13.record.plaintext`):

- **`RecordDecodeError.NoContentType`** — пустой блок или блок из одних нулей
  (только байты заполнения; нет ни одного ненулевого байта типа содержимого).
- **`RecordDecodeError.InvalidInnerType`** — зарезервированный вариант ошибки
  для случая, когда декодированный внутренний тип равен `ContentType.Invalid`
  (`0`).

См. [`inner_plaintext_roundtrip`](#references).

## Шифрование и расшифрование AEAD (§5.2) {#aead-seal-open-5-2}

Структура `AeadState` (отдельная для каждого направления) хранит ключ трафика,
статический IV и монотонно возрастающий счётчик последовательности (поля
приватные; создавайте экземпляр через `AeadState.new(kind, key, iv)` и
читайте счётчик через `seq(&self)`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Одноразовый вектор (nonce) для каждой записи (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

Значение `seq` в сетевом порядке байтов (big-endian) объединяется операцией XOR
с *последними 8 байтами* `iv`; первые 4 байта `iv` проходят без изменений.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Вернуть `Tls13RecordError.SequenceOverflow`, если `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Сформировать внутренний открытый текст (`content || content_type || zeros[padding_len]`).
   Отклонить с ошибкой `Tls13RecordError.PlaintextTooLarge(inner.len())`, если
   `inner.len() > MAX_PLAINTEXT_SIZE` (следовательно, запись без заполнения
   вмещает не более `MAX_PLAINTEXT_SIZE - 1` байтов содержимого).
3. Вычислить AAD — 5-байтовый внешний заголовок `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`,
   где `ct_len = inner.len() + tag_len`.
4. Вычислить nonce по формуле выше и зашифровать `inner` с параметрами `(key, nonce, aad)`.
5. Увеличить `seq += 1` и выдать внешний заголовок вместе с шифротекстом.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Отклонить с `SequenceOverflow`, если `seq >= 0xFFFFFFFFFFFFFFFF_u64`, и с
   `CiphertextTooShort`, если `record.len() < 5 + tag_len`.
2. Потребовать внешний тип `ApplicationData` (иначе `BadContentType`). Проверить,
   что 16-битная длина из заголовка удовлетворяет `ct_len <= MAX_CIPHERTEXT_SIZE`
   и `record.len() == 5 + ct_len` (иначе `CiphertextTooShort`).
3. Вывести nonce из статического IV и текущего номера последовательности, затем
   аутентифицировать шифротекст с 5-байтовым внешним заголовком в роли AAD.
   Неверный тег или неподходящий ключ возвращает `Tls13RecordError.AeadFailure` и
   оставляет `seq` без изменений.
4. После успешной аутентификации увеличить `seq += 1` и разобрать внутренний тип
   содержимого и полезную нагрузку. Некорректный внутренний открытый текст
   возвращает `Tls13RecordError.InnerPlaintextMalformed` уже после инкремента.

Контракт монотонности счётчика последовательности проверяется в
[`v8_aead_seq_theorem`](#references).

## Каталог ошибок {#error-catalogue}

Подключите `Tls13RecordError` из `core.net.tls13` (или `core.net.tls13.record`)
для обработки сбоев уровня записей:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — счётчик последовательности достиг максимума `UInt64`
  (`2⁶⁴ − 1`); вызывающий код обязан сменить ключи или закрыть соединение.
- `AeadFailure` — проверка тега завершилась неудачей, длина ключа не
  соответствует `AeadKind`, либо семейство шифров не поддерживается для
  `seal`/`open`. Случаи искажения данных и неверного ключа покрыты в
  [`aead_state_roundtrip`](#references).
- `PlaintextTooLarge(Int)` — длина внутреннего открытого текста превысила
  `MAX_PLAINTEXT_SIZE`.
- `CiphertextTooShort` — запись короче `5 + tag_len`, поле длины превышает
  `MAX_CIPHERTEXT_SIZE` или заявленная внешняя длина не совпадает с длиной
  буфера.
- `BadContentType` — внешний тип принятой записи отличается от
  `ApplicationData` после установки ключей.
- `InnerPlaintextMalformed` — аутентифицированная полезная нагрузка не содержит
  допустимого внутреннего `ContentType`.

## Семейства шифров AEAD {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // ключ 16, тег 16 — обязательный §9.1
    | Aes256Gcm                  // ключ 32, тег 16 — рекомендуемый §9.1
    | ChaCha20Poly1305           // ключ 32, тег 16 — обязательный §9.1
    | Aes128Ccm                  // ключ 16, тег 16 — разбирается, не согласуется
    | Aes128Ccm8                 // ключ 16, тег 8  — разбирается, не согласуется
    | Unknown;
```

`AeadKind` предоставляет методы `key_len()`, `iv_len()` (всегда `12`) и
`tag_len()` (`8` для `Aes128Ccm8`, `16` для остальных); см.
[`aead_kind_sizes`](#references). Методы `AeadState.seal` и `AeadState.open`
реализованы для `Aes128Gcm`, `Aes256Gcm` и `ChaCha20Poly1305`; варианты
`Aes128Ccm`, `Aes128Ccm8` и `Unknown` разбираются для диагностики наборов шифров
и возвращают `Tls13RecordError.AeadFailure` при передаче в `seal` или `open`.

## Фрагментация (§5.1) {#fragmentation-5-1}

Модуль `core.net.tls13.record.fragment` предоставляет два вспомогательных
средства:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  разбивает `data` на фрагменты до `MAX_PLAINTEXT_SIZE` байтов и запечатывает
  каждый с нулевым заполнением (пустой срез выдаёт ноль байтов и не продвигает
  `seq`). Обратите внимание: `AeadState.seal` проверяет
  `inner.len() <= MAX_PLAINTEXT_SIZE` после добавления 1-байтового внутреннего
  `ContentType`, поэтому одна запись без заполнения вмещает не более
  `MAX_PLAINTEXT_SIZE - 1` байтов данных; фрагмент ровно в `MAX_PLAINTEXT_SIZE`
  байтов вызывает `PlaintextTooLarge`.
- `HandshakeReassembler` — буферизует полезную нагрузку открытых записей
  `Handshake` через `push(&mut self, bytes: &[Byte])`, сообщает объём данных в
  буфере через `buffered(&self) -> Int` и извлекает полные сообщения
  рукопожатия с 4-байтовым заголовком (1 байт типа + 24-битная длина big-endian
  + тело) через `take_next(&mut self) -> Maybe<List<Byte>>`.

См. [`fragment_reassembler`](#references) и
[`seal_all_fragmenting`](#references).

## Ссылки {#references}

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
