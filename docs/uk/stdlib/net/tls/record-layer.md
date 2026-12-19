---
sidebar_position: 5
title: "Рівень записів TLS 1.3 (RFC 8446 §5)"
description: "Зовнішнє обрамлення відкритого тексту, доповнення внутрішнього відкритого тексту, AEAD seal/open і теорема V8 про монотонність послідовності."
locale: "uk"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "bbc5e125eed1c6ac"
slug: "/uk/docs/stdlib/net/tls/record-layer"
---

# Рівень записів TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` реалізує обгортання записів, що розташовується
між формуванням повідомлень рукостискання та мережею. Воно має два
носії:

- **TLSPlaintext** — незашифровані записи до шифрування (раннє рукостискання, фіктивний
  ChangeCipherSpec для сумісності з проміжними пристроями).
- **TLSCiphertext** — запечатані через AEAD записи після встановлення ключів.

## Зовнішній запис (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, одне зі значень {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Кодові точки ContentType:

| Код | Назва | Призначення |
|:---:|-------|-------------|
| 20 | `ChangeCipherSpec` | Застарілий фіктивний запис, сумісність із проміжними пристроями §D.4 |
| 21 | `Alert` | Попередження / фатальні сповіщення (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Зовнішній тип усіх зашифрованих записів |

Константи: `legacy_record_version` ЗАВЖДИ дорівнює `0x0303` у дроті
(сигнальне значення TLS 1.2 — справжня версія узгоджується через
`supported_versions`).

Обмеження довжини фрагмента: `MAX_PLAINTEXT_SIZE = 16384` (2¹⁴). Кодер
відхиляє більші фрагменти з помилкою `RecordEncodeError.FragmentTooLarge`.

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

Побайтово точний формат порожнього запису Handshake:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  тип  заст. вер.  довжина = 0
```

Див. [`tls_plaintext_encode_kat`](#references).

## Внутрішній відкритий текст (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Після встановлення ключів дротом передається шифротекст; розшифрований
внутрішній блок має таку форму:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← справжній тип
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

*Зовнішнім* ContentType завжди є `ApplicationData` (23) незалежно
від внутрішнього типу. Після розшифрування парсер сканує кінцеві нульові байти
у зворотному напрямку, щоб знайти байт справжнього ContentType:

```verum
public fn build_inner_plaintext(content: &[Byte],
                                 content_type: ContentType,
                                 padding_len: Int) -> List<Byte>;

public fn parse_inner_plaintext(inner: &[Byte])
    -> Result<(ContentType, List<Byte>), RecordDecodeError>;
```

Умови відхилення (останній абзац §5.1):

- **Блок із самих нулів** → `NoContentType` (нічого, крім заповнення).
- **Кінцевий ContentType = 0 (Invalid)** → `InvalidInnerType`.

Див. [`inner_plaintext_roundtrip`](#references).

## AEAD seal / open (§5.2) {#aead-seal-open-5-2}

Однонапрямковий `AeadState` зберігає ключ трафіку + IV + монотонно
зростаючий лічильник послідовності:

```verum
public type AeadState is {
    kind: AeadKind,              // Aes128Gcm | Aes256Gcm | ChaCha20Poly1305 | ...
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce на запис (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 байтів)
```

`seq` поєднується операцією XOR з *останніми 8 байтами* `iv`; перші 4 байти
`iv` проходять без змін.

`AeadState.seal(content, content_type, padding_len)`:

1. Побудувати внутрішній відкритий текст.
2. Обчислити AAD = 5-байтовий зовнішній заголовок `[23, 0x03, 0x03, len_hi, len_lo]`,
   де `len = inner.len() + tag_len`.
3. Обчислити nonce, як описано вище.
4. `ciphertext = AEAD_seal(key, nonce, aad, inner_plaintext)`.
5. Видати зовнішній заголовок + шифротекст.
6. `seq += 1`.

`AeadState.open(record)`:

1. Перевірити зовнішній тип і закодовану довжину, а потім відокремити п'ятибайтовий заголовок
   від шифротексту й тегу.
2. Вивести nonce зі статичного IV та поточного номера послідовності.
3. Автентифікувати шифротекст з отриманим заголовком як асоційованими даними.
   Невалідний тег повертає `Tls13RecordError.AeadFailure` і зберігає
   номер послідовності.
4. Після успішної автентифікації збільшити номер послідовності та розібрати
   внутрішній тип умісту й корисне навантаження. Некоректний внутрішній відкритий текст повертає
   `Tls13RecordError.InnerPlaintextMalformed` після збільшення лічильника.

Арифметику послідовності специфіковано в [`v8_aead_seq_theorem`](#references).

## Каталог помилок {#error-catalogue}

Імпортуйте `Tls13RecordError` із `core.net.tls13` для зіставлення помилок рівня записів.

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `AeadFailure` — перевірка тегу не пройшла; або підміна, або неправильний ключ. Обидва
  випадки перевіряються тестами у [`aead_state_roundtrip`](#references).
- `BadContentType` — тип отриманого зовнішнього запису ≠ `ApplicationData`
  після встановлення ключів.

## Сімейства шифрів AEAD {#aead-cipher-families}

```verum
public type AeadKind is
    | Aes128Gcm                  // ключ 16, тег 16 — обов'язковий §9.1
    | Aes256Gcm                  // ключ 32, тег 16 — рекомендований §9.1
    | ChaCha20Poly1305           // ключ 32, тег 16 — обов'язковий §9.1
    | Aes128Ccm                  // ключ 16, тег 16 — необов'язковий
    | Aes128Ccm8                 // ключ 16, тег 8  — необов'язковий (IoT)
    | Unknown;
```

`AeadKind.{key_len,iv_len,tag_len}` надають параметри розмірів; `iv_len`
завжди дорівнює 12 для TLS 1.3. Див. [`aead_kind_sizes`](#references).

## Фрагментація (§5.1) {#fragmentation-5-1}

Повідомлення рукостискання, більше за `MAX_PLAINTEXT_SIZE`, розбивається на
кілька записів; отримувач повторно збирає його, буферизуючи записи `Handshake`,
доки внутрішнє поле довжини не збігатиметься. Див.
[`fragment_reassembler`](#references) та
[`seal_all_fragmenting`](#references).

## Посилання {#references}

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
