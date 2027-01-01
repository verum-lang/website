---
sidebar_position: 4
title: "Криптография QUIC (RFC 9001)"
description: "Выработка начальных секретов, AEAD-запечатывание и открытие на уровне пакетов, защита заголовка, тег целостности Retry, обновление ключей и сборка потока CRYPTO."
status: partial
status_detail: "Метки криптографии QUIC, выработка ключей Initial, защита заголовка, тег целостности Retry, обновление ключей и сборка потока CRYPTO имеют частичное покрытие тестами соответствия в интерпретаторе в core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}; набор core-tests/net/quic/connection_sm/aead остаётся непроверенным."
locale: "ru"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/ru/docs/stdlib/net/quic/crypto"
---

# Криптография QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

Модули `core.net.quic.crypto` и `core.net.quic.connection_sm.keys` вырабатывают
отдельные ключи защиты пакетов и защиты заголовка для каждого уровня шифрования
и направления трафика, предоставляемые через непрозрачный дескриптор
`QuicSpaceKeys`.

## Быстрый старт {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. Вывести клиентские и серверные ключи Initial QUIC v1 из DCID по RFC 9001 §A.1.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Вычислить и проверить тег целостности Retry, затем отклонить искажение в 1 бит.
    let pseudo: [Byte; 16] = [
        0x08_u8, 0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8, 0x3e_u8, 0x51_u8, 0x57_u8,
        0x08_u8, 0xf0_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8,
    ];
    let tag = compute_retry_integrity_tag(&pseudo[..]);
    assert(verify_retry_integrity_tag(&pseudo[..], &tag));

    let mut bad = tag;
    bad[0] = bad[0] ^ 0x01_u8;
    assert(!verify_retry_integrity_tag(&pseudo[..], &bad));
    print("quic initial keys + retry tag ok\n");
}
```

## Выработка начальных секретов (§5.2) {#initial-secret-derivation-5-2}

Исходный идентификатор соединения назначения (DCID) клиента задаёт начальную
схему выработки ключей QUIC v1:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Тестовый вектор RFC 9001 §A.1 для клиентского DCID `0x8394c8f03e515708`:

| Выход | Ожидаемый hex |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` принимает исходный DCID и возвращает
`Result<InitialSecrets, HkdfError>`; вызовите `client_packet_keys()` или
`server_packet_keys()` на извлечённом `InitialSecrets` для получения направленного
`Result<QuicSpaceKeys, QuicKeyError>`.

## Попакетный AEAD (§5.3) {#per-packet-aead-5-3}

Пакеты Initial всегда используют `AES-128-GCM`. Для трафика Handshake и 1-RTT
функция `derive_space_keys(&secret, &suite)` заимствует `&TrafficSecret` из TLS 1.3
и согласованный `&AeadKind`, поддерживая `Aes128Gcm`, `Aes256Gcm` и
`ChaCha20Poly1305` (другие алгоритмы возвращают `QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 байт)
aad        = открытые байты заголовка (вплоть до поля номера пакета)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = завершающие 16 байт шифротекста
```

После каждого входящего пакета цикл соединения устанавливает вновь ставшие
доступными ключи Handshake до обработки последующих склеенных пакетов в той же
дейтаграмме. Пространства номеров пакетов (`Initial`, `Handshake`, `Application`)
поддерживают строго независимые, монотонно возрастающие порядковые номера.

## Защита заголовка (§5.4) {#header-protection-5-4}

После запечатывания AEAD QUIC маскирует первый байт заголовка и байты номера
пакета 5-байтовой маской, выведенной из 16-байтового образца шифротекста:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 байт
mask   = первые 5 байт от:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // комплекты AES
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // комплект ChaCha20
```

- **Первый байт**: младшие 4 бита (`0x0F`, длинный заголовок) или младшие
  5 бит (`0x1F`, короткий заголовок) XOR `mask[0]`.
- **Байты номера пакета**: каждый байт по смещению `pn_offset + i` XOR `mask[1 + i]`.

`HpKey` хранит `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])` или
`ChaCha20Block([Byte; 32])`:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

fn protect_header(
    hp_key: &HpKey,
    sample: &[Byte; 16],
    wire: &mut List<Byte>,
    pn_offset: Int,
    pn_len: Int,
) {
    let mask: HpMask = compute_hp_mask(hp_key, sample);
    apply_hp_mask(wire.as_mut_slice(), true, pn_offset, pn_len, &mask);
}

fn main() {
    let key = HpKey.AesEcb128([0x1f as Byte; 16]);
    let sample: [Byte; 16] = [0xaa as Byte; 16];
    let mut wire: List<Byte> = [0xc3_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8, 0x02_u8];
    let orig_first = wire[0];
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert(wire[0] != orig_first || wire[4] != 0x01_u8);
    // Applying the XOR mask a second time restores the header
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert_eq(wire[0], orig_first);
    print("quic hp round-trip ok\n");
}
```

## Тег целостности Retry (§5.8) {#retry-integrity-tag-5-8}

Завершающие 16 байт пакета Retry аутентифицируют исходный DCID и заголовок
Retry с помощью фиксированных констант AES-128-GCM из RFC 9001 §5.8:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` возвращает `[Byte; 16]`, а
`verify_retry_integrity_tag(pseudo, &wire_tag)` возвращает `Bool`. На уровне
соединения `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)`
проверяет целевой CID и тег и возвращает `Result<RetryAcceptOutcome, RetryError>`,
чей метод `into_parts()` даёт `(server_scid, retry_token, client_keys, server_keys)`.

## Обновление ключей (§6) {#key-update-6}

Ключи трафика 1-RTT обновляются через цепочку прикладных секретов TLS 1.3:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)`
заимствует `&TrafficSecret` и `&QuicSpaceKeys`, возвращая
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` с сохранением ключа
защиты заголовка. `core.net.quic.key_update.KeyUpdateSm` отслеживает
`KeyPhaseUsage`, пределы конфиденциальности и пределы целостности согласно
RFC 9001 §6.6.

## Сборка потока `CRYPTO` {#crypto-stream-reassembly}

Каждый уровень шифрования поддерживает независимый `CryptoStream` в
`core.net.quic.connection_sm.handshake_driver`. Метод `insert(offset, bytes)`
буферизует неупорядоченные диапазоны, объединяет смежные сегменты, допускает
идентичные повторные передачи и отклоняет конфликтующие буферизованные байты
или смещения за пределами 62-битного лимита с ошибкой `TlsError.IllegalParameter`.
`drain_readable()` выдаёт непрерывные байты для разбора рукопожатия TLS, а
`reserve_outbound(n)` выделяет проверяемые исходящие смещения.

## См. также {#see-also}

- [Обзор `core.net.quic`](/ru/docs/stdlib/net/quic/) — карта модулей и статус.
- [Схема выработки ключей TLS 1.3](/ru/docs/stdlib/net/tls/keyschedule) — входные `TrafficSecret` для выработки ключей QUIC.
- [Пакеты QUIC](/ru/docs/stdlib/net/quic/packets) — как AEAD и защита заголовка оборачивают длинные и короткие заголовки.
