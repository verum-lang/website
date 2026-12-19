---
sidebar_position: 5
title: "Уровень записей TLS 1.3 (RFC 8446 §5)"
description: "Внешнее кадрирование открытого текста, заполнение внутреннего открытого текста, AEAD seal/open и теорема V8 о монотонности порядковых номеров."
locale: "ru"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "bbc5e125eed1c6ac"
slug: "/ru/docs/stdlib/net/tls/record-layer"
---

# Уровень записей TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

Модуль `core.net.tls13.record` реализует упаковку записей, расположенную
между излучением сообщений рукопожатия и сетью. У него два
носителя:

- **TLSPlaintext** — записи до шифрования (раннее рукопожатие, фиктивный
  ChangeCipherSpec для совместимости с промежуточными узлами).
- **TLSCiphertext** — записи, запечатанные AEAD, после установки ключей.

## Внешняя запись (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, одно из {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Кодовые точки ContentType:

| Код | Имя | Назначение |
|:---:|-----|------------|
| 20 | `ChangeCipherSpec` | Устаревшая заглушка, совместимость с middlebox по §D.4 |
| 21 | `Alert` | Предупреждающие/фатальные предупреждения (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Внешний тип всех зашифрованных записей |

Константы: `legacy_record_version` ВСЕГДА равно `0x0303` на проводе
(маркер TLS 1.2 — реальная версия согласуется через
`supported_versions`).

Ограничение длины фрагмента: `MAX_PLAINTEXT_SIZE = 16384` (2¹⁴). Кодировщик
отклоняет более крупные фрагменты с ошибкой `RecordEncodeError.FragmentTooLarge`.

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

Побайтово точный формат пустой записи Handshake:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  тип  устар. вер. длина = 0
```

См. [`tls_plaintext_encode_kat`](#references).

## Внутренний открытый текст (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

После установки ключей по сети передаётся шифротекст; расшифрованный
внутренний блок имеет следующую структуру:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← реальный тип
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

*Внешний* ContentType всегда равен `ApplicationData` (23) независимо
от внутреннего типа. После расшифровки парсер просматривает завершающие нулевые байты
с конца, чтобы найти байт реального ContentType:

```verum
public fn build_inner_plaintext(content: &[Byte],
                                 content_type: ContentType,
                                 padding_len: Int) -> List<Byte>;

public fn parse_inner_plaintext(inner: &[Byte])
    -> Result<(ContentType, List<Byte>), RecordDecodeError>;
```

Условия отклонения (последний абзац §5.1):

- **Полностью нулевой блок** → `NoContentType` (кроме заполнения ничего нет).
- **Завершающий ContentType = 0 (Invalid)** → `InvalidInnerType`.

См. [`inner_plaintext_roundtrip`](#references).

## Запечатывание и открытие AEAD (seal / open, §5.2) {#aead-seal-open-5-2}

Состояние `AeadState` для каждого направления хранит ключ трафика + IV + монотонно
возрастающий счётчик последовательности:

```verum
public type AeadState is {
    kind: AeadKind,              // Aes128Gcm | Aes256Gcm | ChaCha20Poly1305 | ...
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Позаписный nonce (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 байт)
```

`seq` объединяется операцией XOR с *последними 8 байтами* `iv`; первые 4 байта
`iv` проходят без изменений.

`AeadState.seal(content, content_type, padding_len)`:

1. Построить внутренний открытый текст.
2. Вычислить AAD = 5-байтовый внешний заголовок `[23, 0x03, 0x03, len_hi, len_lo]`,
   где `len = inner.len() + tag_len`.
3. Вычислить nonce, как описано выше.
4. `ciphertext = AEAD_seal(key, nonce, aad, inner_plaintext)`.
5. Выдать внешний заголовок + шифротекст.
6. `seq += 1`.

`AeadState.open(record)`:

1. Проверить внешний тип и закодированную длину, затем отделить пятибайтовый заголовок
   от шифротекста и тега.
2. Вывести nonce из статического IV и текущего порядкового номера.
3. Аутентифицировать шифротекст с полученным заголовком в качестве ассоциированных данных.
   Неверный тег возвращает `Tls13RecordError.AeadFailure` и сохраняет
   порядковый номер.
4. После успешной аутентификации увеличить порядковый номер и разобрать
   внутренний тип содержимого и полезную нагрузку. Некорректный внутренний открытый текст возвращает
   `Tls13RecordError.InnerPlaintextMalformed` после инкремента.

Арифметика последовательностей специфицирована в [`v8_aead_seq_theorem`](#references).

## Каталог ошибок {#error-catalogue}

Импортируйте `Tls13RecordError` из `core.net.tls13` для сопоставления ошибок уровня записей.

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `AeadFailure` — проверка тега не удалась: либо подмена данных, либо неверный ключ. Оба
  теста в [`aead_state_roundtrip`](#references) покрывают это.
- `BadContentType` — тип полученной внешней записи ≠ `ApplicationData`
  после установки ключей.

## Семейства шифров AEAD {#aead-cipher-families}

```verum
public type AeadKind is
    | Aes128Gcm                  // ключ 16, тег 16 — обязательный §9.1
    | Aes256Gcm                  // ключ 32, тег 16 — рекомендуемый §9.1
    | ChaCha20Poly1305           // ключ 32, тег 16 — обязательный §9.1
    | Aes128Ccm                  // ключ 16, тег 16 — опциональный
    | Aes128Ccm8                 // ключ 16, тег 8  — опциональный (IoT)
    | Unknown;
```

`AeadKind.{key_len,iv_len,tag_len}` предоставляют параметры размеров; `iv_len`
для TLS 1.3 всегда равен 12. См. [`aead_kind_sizes`](#references).

## Фрагментация (§5.1) {#fragmentation-5-1}

Сообщение рукопожатия размером больше `MAX_PLAINTEXT_SIZE` разбивается на
несколько записей; получатель собирает его заново, буферизуя записи `Handshake`
до совпадения с полем внутренней длины. См.
[`fragment_reassembler`](#references) и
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
