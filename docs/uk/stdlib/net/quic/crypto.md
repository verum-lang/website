---
sidebar_position: 4
title: "Криптографія QUIC (RFC 9001)"
description: "Виведення початкових секретів, попакетне запечатування й розпечатування AEAD, захист заголовка, тег цілісності Retry, оновлення ключів і повторне складання CRYPTO."
status: partial
status_detail: "Мітки шифрування QUIC, виведення ключів Initial, захист заголовка, тег цілісності Retry, оновлення ключів і повторне складання потоку CRYPTO мають часткове покриття тестами відповідності в інтерпретаторі у core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}; набір core-tests/net/quic/connection_sm/aead залишається неперевіреним."
locale: "uk"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/uk/docs/stdlib/net/quic/crypto"
---

# Криптографія QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` та `core.net.quic.connection_sm.keys` виводять окремі ключі захисту пакетів і захисту заголовків для кожного рівня шифрування й напрямку трафіку, які надаються через непрозорий дескриптор `QuicSpaceKeys`.

## Швидкий старт {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. Вивести клієнтські та серверні ключі Initial QUIC v1 із DCID за RFC 9001 §A.1.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Обчислити й перевірити тег цілісності Retry, а потім відхилити спотворення в 1 біт.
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

## Виведення початкових секретів (§5.2) {#initial-secret-derivation-5-2}

Початковий ідентифікатор з’єднання призначення клієнта (DCID) слугує зерном розкладу ключів Initial у QUIC v1:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Тестовий вектор RFC 9001 §A.1 для клієнтського DCID `0x8394c8f03e515708`:

| Вихід | Очікуваний hex |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` приймає початковий DCID і повертає `Result<InitialSecrets, HkdfError>`; викликайте `client_packet_keys()` або `server_packet_keys()` на розпакованому `InitialSecrets`, щоб отримати спрямований `Result<QuicSpaceKeys, QuicKeyError>`.

## Попакетний AEAD (§5.3) {#per-packet-aead-5-3}

Пакети Initial завжди використовують `AES-128-GCM`. Для трафіку Handshake і 1-RTT функція `derive_space_keys(&secret, &suite)` запозичує `&TrafficSecret` TLS 1.3 та узгоджений `&AeadKind`, підтримуючи `Aes128Gcm`, `Aes256Gcm` і `ChaCha20Poly1305` (інші алгоритми повертають `QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = plaintext header bytes (up through the packet number field)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = trailing 16 bytes of ciphertext
```

Після кожного вхідного пакета помпа з’єднання встановлює щойно доступні ключі Handshake ще до обробки наступних об’єднаних пакетів у тій самій датаграмі. Простори номерів пакетів (`Initial`, `Handshake`, `Application`) підтримують строго незалежні, монотонно зростаючі порядкові номери.

## Захист заголовка (§5.4) {#header-protection-5-4}

Після запечатування AEAD QUIC маскує перший байт заголовка та байти номера пакета 5-байтною маскою, виведеною з 16-байтної вибірки шифротексту:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 bytes
mask   = first 5 bytes of:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // набори AES
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // набір ChaCha20
```

- **Перший байт**: молодші 4 біти (`0x0F`, довгий заголовок) або молодші 5 бітів (`0x1F`, короткий заголовок) XOR `mask[0]`.
- **Байти номера пакета**: кожен байт на позиції `pn_offset + i` XOR `mask[1 + i]`.

`HpKey` несе `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])` або `ChaCha20Block([Byte; 32])`:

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
    // Повторне застосування XOR-маски відновлює заголовок
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert_eq(wire[0], orig_first);
    print("quic hp round-trip ok\n");
}
```

## Тег цілісності Retry (§5.8) {#retry-integrity-tag-5-8}

Останні 16 байтів пакета Retry автентифікують початковий DCID і заголовок Retry за допомогою фіксованих констант AES-128-GCM з RFC 9001 §5.8:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` повертає `[Byte; 16]`, а `verify_retry_integrity_tag(pseudo, &wire_tag)` повертає `Bool`. На рівні з’єднання `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)` валідує цільовий CID і тег та повертає `Result<RetryAcceptOutcome, RetryError>`, чий метод `into_parts()` видає `(server_scid, retry_token, client_keys, server_keys)`.

## Оновлення ключів (§6) {#key-update-6}

Ключі трафіку 1-RTT оновлюються через ланцюжок прикладних секретів TLS 1.3:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)` запозичує `&TrafficSecret` і `&QuicSpaceKeys`, повертаючи `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` зі збереженням ключа захисту заголовка. `core.net.quic.key_update.KeyUpdateSm` відстежує `KeyPhaseUsage`, межі конфіденційності та межі цілісності згідно з RFC 9001 §6.6.

## Повторне складання потоку `CRYPTO` {#crypto-stream-reassembly}

Кожен рівень шифрування підтримує незалежний `CryptoStream` у `core.net.quic.connection_sm.handshake_driver`. `insert(offset, bytes)` буферизує невпорядковані діапазони, об’єднує суміжні сегменти, допускає ідентичні повторні передавання й відхиляє суперечливі буферизовані байти або зсуви за 62-бітною межею з `TlsError.IllegalParameter`. `drain_readable()` видає суміжні байти для розбору рукостискання TLS, а `reserve_outbound(n)` виділяє перевірені вихідні зсуви.

## Див. також {#see-also}

- [Огляд `core.net.quic`](/uk/docs/stdlib/net/quic/) — карта модулів і статус.
- [Розклад ключів TLS 1.3](/uk/docs/stdlib/net/tls/keyschedule) — вхідні `TrafficSecret` для виведення ключів QUIC.
- [Пакети QUIC](/uk/docs/stdlib/net/quic/packets) — як AEAD і захист заголовка обгортають довгі та короткі заголовки.
