---
sidebar_position: 4
title: "Криптография QUIC (RFC 9001)"
description: "Выработка начальных секретов, AEAD-запечатывание и открытие на уровне пакетов, защита заголовка, тег целостности Retry и обновление ключей."
locale: "ru"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/ru/docs/stdlib/net/quic/crypto"
---

# Криптография QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

Схема выработки ключей QUIC v1 формирует отдельные ключи для каждого направления трафика. Операции над пакетами принимают непрозрачное значение `QuicSpaceKeys`.

## Выработка начальных секретов (§5.2) {#initial-secret-derivation-5-2}

Идентификатор соединения назначения (DCID) клиента служит исходным значением для начальной схемы ключей:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Контрольный вектор (known-answer) из RFC 9001 §A.1 для клиентского DCID `0x8394c8f03e515708`:

| Выход | Ожидаемое значение |
|--------|----------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` принимает исходный идентификатор соединения назначения из пакета Initial клиента. Вызовите `client_packet_keys()` у полученного результата для пакетов, отправляемых клиентом, или `server_packet_keys()` для пакетов, отправляемых сервером. Оба метода возвращают `Result<QuicSpaceKeys, QuicKeyError>`.

См. [`rfc9001_initial_secret_kat`](#references) и [`initial_salt_label_kat`](#references).

## Попакетный AEAD (§5.3) {#per-packet-aead-5-3}

Для пакетов Initial соединение использует AES-128-GCM. Для трафика рукопожатия и прикладного трафика `derive_space_keys(secret, suite)` принимает `TrafficSecret` из TLS и согласованный `AeadKind`. Поддерживаются AES-128-GCM, AES-256-GCM и ChaCha20-Poly1305. Остальные наборы шифров возвращают `QuicKeyError.UnsupportedAlgorithm`.

После каждого принятого пакета конвейер обработки соединения (connection pump) устанавливает ключи рукопожатия (Handshake), ставшие доступными от TLS, ещё до открытия следующего пакета в той же дейтаграмме. Клиент отправляет пакеты с клиентским секретом трафика рукопожатия, а сервер — с серверным секретом трафика рукопожатия.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = открытые байты заголовка (вплоть до поля PN включительно)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = последние 16 байт шифротекста
```

Счётчик последовательности является строго монотонно возрастающим — каждый успешный вызов `seal` / `open` увеличивает счётчик следующего номера пакета (PN) в данном пространстве ровно на единицу (теорема V8, [`v8_aead_seq_theorem`](#references)). Пересечение границ PN между пространствами номеров пакетов не связывает их между собой: Initial, Handshake и Application независимы (теорема V4, [`v4_pn_monotonic_theorem`](#references)).

## Защита заголовка (§5.4) {#header-protection-5-4}

После запечатывания полезной нагрузки QUIC защищает первый байт и байты номера пакета с помощью маски, вычисленной по выборке из шифротекста:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 байт)
mask   = первые 5 байт от:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — набор AES-128 / AES-256
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — набор ChaCha20
```

Применение битов маски:

- **Первый байт:** младшие 4 бита (длинный заголовок) или младшие 5 бит (короткий заголовок) XOR `mask[0]`.
- **Байты номера пакета:** к каждому байту поля PN применяется операция XOR с `mask[1 + i]`.

Вариант ключа защиты заголовка представлен как `HpKey.AesEcb128([Byte;16])`, `HpKey.AesEcb256([Byte;32])` или `HpKey.ChaCha20Block([Byte;32])` и конструируется при выработке ключей в зависимости от семейства AEAD.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

Контрольные тесты (KAT):

- [`hp_mask_aes_roundtrip`](#references) — детерминированность масок AES-128 / AES-256, инволюция XOR при применении и ограничение маски первого байта (0x0F для длинного заголовка, 0x1F для короткого).
- [`rfc9001_chacha20_hp_kat`](#references) — выработка маски защиты заголовка ChaCha20.

## Тег целостности Retry (§5.8) {#retry-integrity-tag-5-8}

Пакет Retry не несёт зашифрованной полезной нагрузки; его завершающие 16 байт аутентифицируют весь заголовок Retry вместе с исходным DCID:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Фиксированные константы:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Передайте исходный идентификатор назначения с префиксом длины и полученные байты Retry, предшествующие тегу, единым срезом в `compute_retry_integrity_tag(pseudo)`, которая напрямую возвращает тег `[Byte; 16]`. `verify_retry_integrity_tag(pseudo, &wire_tag)` возвращает `Bool` после проверки 16-байтового тега.

На уровне соединения (`core.net.quic.connection_sm.retry`) вызовите `accept_retry(wire, original_dcid, client_scid)`, передав весь полученный пакет целиком. Функция возвращает `Result<RetryAcceptOutcome, RetryError>`, проверяет идентификатор назначения и аутентифицирует исходные байты заголовка, включая младшие четыре бита первого байта. При успехе `into_parts()` возвращает `(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` — исходный идентификатор сервера, токен Retry, ключи записи клиента и ключи записи сервера. Используйте этот идентификатор в качестве назначения для следующего пакета Initial. Непрозрачные дескрипторы ключей обеспечивают защиту пакетов QUIC в соответствующих направлениях. [RFC 9001, приложение A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Обновление ключей (§6) {#key-update-6}

RFC 9001 §6 выполняет ротацию ключей трафика 1-RTT через цепочку секретов прикладного трафика TLS 1.3:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`) возвращает `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>`, содержащий следующий направленный секрет трафика, ключ пакета и вектор инициализации (IV). Возвращаемые ключи пакета сохраняют исходный ключ защиты заголовка. Бит фазы ключа (Key Phase) короткого заголовка различает последовательные поколения ключей. Отправитель может инициировать следующее обновление после того, как ACK подтвердит пакет текущего поколения. [RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## Повторная сборка потока CRYPTO {#crypto-stream-reassembly}

Для каждого уровня шифрования предусмотрен отдельный `CryptoStream` в `core.net.quic.connection_sm.handshake_driver`. Его метод `insert(offset, bytes)` возвращает результат. Он буферизует диапазоны, пришедшие с нарушением порядка, объединяет смежные диапазоны и принимает совпадающие повторные передачи. Конфликтующее перекрытие в буфере и смещения за пределами 62-битного лимита потока возвращают `TlsError.IllegalParameter`. Байты ниже курсора чтения уже были доставлены. `drain_readable()` возвращает непрерывный префикс, а `reserve_outbound(n)` резервирует проверенный диапазон для исходящих байтов.

Драйвер рукопожатия ожидает полный заголовок и тело рукопожатия TLS перед продвижением состояния TLS. `completion()` заимствует завершённый результат клиентского или серверного рукопожатия. Конвейер вырабатывает прикладные ключи отправки и приёма в соответствии с ролью конечной точки.

## Ссылки {#references}

- `vcs/specs/L2-standard/net/kat/rfc9001_client_initial.vr`
- `vcs/specs/L2-standard/net/kat/rfc9001_server_initial.vr`
- `vcs/specs/L2-standard/net/quic/initial_salt_label_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_initial_secret_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_chacha20_hp_kat.vr`
- `vcs/specs/L2-standard/net/quic/hp_mask_aes_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/retry_constants_surface.vr`
- `vcs/specs/L2-standard/net/quic/key_update_actions.vr`
- `vcs/specs/L2-standard/net/quic/key_update_limits.vr`
- `vcs/specs/L2-standard/net/quic/key_update_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
