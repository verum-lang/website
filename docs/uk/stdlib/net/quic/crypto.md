---
sidebar_position: 4
title: "Криптографія QUIC (RFC 9001)"
description: "Виведення початкових секретів, попакетне шифрування/розшифрування AEAD, захист заголовка, тег цілісності Retry та оновлення ключів."
locale: "uk"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/uk/docs/stdlib/net/quic/crypto"
---

# Криптографія QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

Розклад ключів QUIC v1 виводить окремі ключі для кожного напрямку трафіку. Пакетні операції приймають непрозоре значення `QuicSpaceKeys`.

## Виведення початкових секретів (§5.2) {#initial-secret-derivation-5-2}

Ідентифікатор з'єднання призначення (DCID) клієнта слугує початковим зерном для розкладу ключів Initial:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Тест із відомими відповідями RFC 9001 §A.1 для клієнтського DCID `0x8394c8f03e515708`:

| Вихід | Очікуване значення |
|--------|----------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` приймає початковий ідентифікатор з'єднання призначення з клієнтського пакета Initial. Викличте `client_packet_keys()` на її результаті для пакетів, які надсилає клієнт, або `server_packet_keys()` для пакетів, які надсилає сервер. Обидва методи повертають `Result<QuicSpaceKeys, QuicKeyError>`.

Див. [`rfc9001_initial_secret_kat`](#references) та [`initial_salt_label_kat`](#references).

## Попакетне шифрування AEAD (§5.3) {#per-packet-aead-5-3}

Для пакетів Initial з'єднання використовує AES-128-GCM. Для трафіку узгодження (handshake) та прикладного трафіку функція `derive_space_keys(secret, suite)` приймає `TrafficSecret` із TLS та узгоджений набір `AeadKind`. Вона підтримує AES-128-GCM, AES-256-GCM і ChaCha20-Poly1305. Інші набори повертають `QuicKeyError.UnsupportedAlgorithm`.

Після кожного отриманого пакета помпа з'єднання встановлює будь-які ключі Handshake, які надав TLS, перш ніж відкривати наступний пакет у тій самій датаграмі. Клієнт надсилає дані з клієнтським секретом трафіку узгодження, а сервер — із серверним секретом трафіку узгодження.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = plaintext header bytes (up through PN field)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = last 16 bytes of ciphertext
```

Лічильник послідовності є строго монотонно зростаючим — кожне успішне `seal` / `open` збільшує лічильник наступного PN у просторі рівно на одиницю (теорема V8, [`v8_aead_seq_theorem`](#references)). Перетин меж PN між просторами PN не пов'язує їх між собою: Initial, Handshake та Application є незалежними (теорема V4, [`v4_pn_monotonic_theorem`](#references)).

## Захист заголовка (§5.4) {#header-protection-5-4}

Після запечатування корисного навантаження QUIC захищає перший байт і байти номера пакета маскою, виведеною з вибірки шифротексту:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 bytes)
mask   = first 5 bytes of:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — набір AES-128 / AES-256
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — ChaCha20 suite
```

Застосовувані біти:

- **Перший байт:** молодші 4 біти (довгий заголовок) або молодші 5 бітів (короткий заголовок) XOR `mask[0]`.
- **Байти номера пакета:** кожен байт у полі PN виконує XOR із `mask[1 + i]`.

Варіант ключа HP кодується як `HpKey.AesEcb128([Byte;16])`, `HpKey.AesEcb256([Byte;32])` або `HpKey.ChaCha20Block([Byte;32])` — і конструюється під час виведення ключів залежно від сімейства AEAD.

Програмний інтерфейс:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

Тести KAT:

- [`hp_mask_aes_roundtrip`](#references) — детермінованість масок AES-128 / AES-256 + застосування є оберненим через XOR + обмеження першого байта (0x0F довгий, 0x1F короткий).
- [`rfc9001_chacha20_hp_kat`](#references) — виведення HP для ChaCha20.

## Тег цілісності Retry (§5.8) {#retry-integrity-tag-5-8}

Пакет Retry не містить зашифрованого корисного навантаження; його останні 16 байтів автентифікують увесь заголовок Retry разом із початковим DCID:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Фіксовані константи:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Передайте початковий ідентифікатор призначення з префіксом довжини та отримані байти Retry перед тегом як один зріз до `compute_retry_integrity_tag(pseudo)`, яка безпосередньо повертає тег `[Byte; 16]`. Функція `verify_retry_integrity_tag(pseudo, &wire_tag)` повертає `Bool` після перевірки 16-байтового тега.

На рівні з'єднання (`core.net.quic.connection_sm.retry`) викличте `accept_retry(wire, original_dcid, client_scid)` із повним отриманим пакетом. Вона повертає `Result<RetryAcceptOutcome, RetryError>`, перевіряє ідентифікатор призначення й автентифікує початкові байти заголовка, включно з молодшими чотирма бітами першого байта. У разі успіху `into_parts()` повертає `(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` — вихідний ідентифікатор сервера, токен повтору (retry token), ключі запису клієнта та ключі запису сервера. Використовуйте цей ідентифікатор як призначення для наступного пакета Initial. Непрозорі дескриптори ключів підтримують захист пакетів QUIC у відповідних напрямках. [RFC 9001, додаток A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Оновлення ключів (§6) {#key-update-6}

RFC 9001 §6 ротує ключі трафіку 1-RTT через ланцюжок секретів прикладного трафіку TLS 1.3:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`) повертає `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>`, що містить наступний спрямований секрет трафіку, пакетний ключ та IV. Повернуті пакетні ключі зберігають ключ захисту заголовка. Біт Key Phase у короткому заголовку розрізняє послідовні покоління. Відправник може ініціювати наступне оновлення після того, як ACK підтвердить пакет із поточного покоління. [RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## Повторне збирання потоку CRYPTO {#crypto-stream-reassembly}

Кожен рівень шифрування має окремий `CryptoStream` у `core.net.quic.connection_sm.handshake_driver`. Його метод `insert(offset, bytes)` повертає результат. Він буферизує невпорядковані діапазони, об'єднує суміжні діапазони та приймає ідентичні повторні передачі. Конфліктне перекриття в буфері та зміщення поза межами 62-бітового ліміту потоку повертають `TlsError.IllegalParameter`. Байти нижче курсора читання вже доставлено. `drain_readable()` повертає неперервний префікс, а `reserve_outbound(n)` резервує перевірений діапазон для вихідних байтів.

Драйвер узгодження чекає на повний заголовок і тіло повідомлення узгодження TLS, перш ніж просунути стан TLS. `completion()` запозичує завершений результат узгодження клієнта або сервера. Помпа виводить ключі надсилання й приймання прикладного рівня відповідно до ролі кінцевої точки.

## Посилання {#references}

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
