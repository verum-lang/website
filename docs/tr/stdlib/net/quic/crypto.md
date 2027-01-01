---
sidebar_position: 4
title: "QUIC kriptografisi (RFC 9001)"
description: "Initial sırrı türetme, paket başına AEAD mühürleme ve açma, başlık koruması, Retry bütünlük etiketi, anahtar güncellemesi ve CRYPTO akışı yeniden birleştirme."
status: partial
status_detail: "QUIC kripto etiketleri, Initial anahtar türetme, başlık koruması, Retry bütünlük etiketi, anahtar güncelleme ve CRYPTO akışı yeniden birleştirme core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}} içinde kısmi yorumlayıcı uyumluluk kapsamına sahiptir; core-tests/net/quic/connection_sm/aead doğrulanmamış durumdadır."
locale: "tr"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/tr/docs/stdlib/net/quic/crypto"
---

# QUIC kriptografisi — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` ve `core.net.quic.connection_sm.keys`, her şifreleme düzeyi ve trafik yönü için opak `QuicSpaceKeys` tutamacı aracılığıyla sunulan ayrı paket koruma ve başlık koruma anahtarları türetir.

## Hızlı başlangıç {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. RFC 9001 §A.1 DCID değerinden QUIC v1 Initial istemci ve sunucu anahtarlarını türet.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Bir Retry bütünlük etiketi hesaplayıp doğrula, ardından 1 bitlik tahrifatı reddet.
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

## Initial sırrı türetme (§5.2) {#initial-secret-derivation-5-2}

İstemcinin özgün hedef bağlantı kimliği (DCID), QUIC v1 Initial anahtar çizelgesini tohumlar:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

İstemci DCID `0x8394c8f03e515708` için RFC 9001 §A.1 test vektörü:

| Çıktı | Beklenen onaltılık |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` özgün DCID değerini kabul eder ve `Result<InitialSecrets, HkdfError>` döndürür; yönlü `Result<QuicSpaceKeys, QuicKeyError>` elde etmek için sarmalı açılmış `InitialSecrets` üzerinde `client_packet_keys()` veya `server_packet_keys()` çağırın.

## Paket başına AEAD (§5.3) {#per-packet-aead-5-3}

Initial paketleri her zaman `AES-128-GCM` kullanır. Handshake ve 1-RTT trafiği için `derive_space_keys(&secret, &suite)`, `Aes128Gcm`, `Aes256Gcm` ve `ChaCha20Poly1305` algoritmalarını destekleyen bir TLS 1.3 `&TrafficSecret` ile üzerinde anlaşılan `&AeadKind` değerini ödünç alır (diğer algoritmalar `QuicKeyError.UnsupportedAlgorithm` döndürür).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = düz metin başlık baytları (paket numarası alanına kadar)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = şifreli metnin sondaki 16 baytı
```

Her gelen paketin ardından bağlantı pompası, aynı datagramdaki sonraki birleştirilmiş paketleri işlemeden önce yeni kullanılabilir olan Handshake anahtarlarını yükler. Paket numarası uzayları (`Initial`, `Handshake`, `Application`) kesin olarak bağımsız, monoton artan sıra numaraları tutar.

## Başlık koruması (§5.4) {#header-protection-5-4}

AEAD mühürlemesinin ardından QUIC, 16 baytlık şifreli metin örneğinden türetilen 5 baytlık bir maske kullanarak ilk başlık baytını ve paket numarası baytlarını maskeler:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 bayt
mask   = aşağıdakinin ilk 5 baytı:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // AES paketleri
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // ChaCha20 paketi
```

- **İlk bayt**: düşük 4 bit (`0x0F`, uzun başlık) veya düşük 5 bit (`0x1F`, kısa başlık) XOR `mask[0]`.
- **Paket numarası baytları**: `pn_offset + i` konumundaki her bayt XOR `mask[1 + i]`.

`HpKey`, `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])` veya `ChaCha20Block([Byte; 32])` taşır:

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

## Retry bütünlük etiketi (§5.8) {#retry-integrity-tag-5-8}

Bir Retry paketinin sondaki 16 baytı, sabit RFC 9001 §5.8 AES-128-GCM sabitlerini kullanarak özgün DCID'yi ve Retry başlığını doğrular:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` `[Byte; 16]` ve `verify_retry_integrity_tag(pseudo, &wire_tag)` `Bool` döndürür. Bağlantı katmanında `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)` hedef CID'yi ve etiketi doğrulayarak `Result<RetryAcceptOutcome, RetryError>` döndürür; bunun `into_parts()` yöntemi `(server_scid, retry_token, client_keys, server_keys)` verir.

## Anahtar güncellemesi (§6) {#key-update-6}

1-RTT trafik anahtarları TLS 1.3 uygulama gizli anahtar zinciri üzerinden döndürülür:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)` işlevi `&TrafficSecret` ve `&QuicSpaceKeys` değerlerini ödünç alarak başlık koruma anahtarını korurken `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` döndürür. `core.net.quic.key_update.KeyUpdateSm`, RFC 9001 §6.6 uyarınca `KeyPhaseUsage`, gizlilik sınırlarını ve bütünlük sınırlarını izler.

## `CRYPTO` akışı yeniden birleştirme {#crypto-stream-reassembly}

Her şifreleme düzeyi `core.net.quic.connection_sm.handshake_driver` içinde bağımsız bir `CryptoStream` tutar. `insert(offset, bytes)` sırasız aralıkları arabelleğe alır, bitişik kesimleri birleştirir, özdeş yeniden iletimleri kabul eder ve çakışan arabelleğe alınmış baytları veya 62 bitlik sınırı aşan ofsetleri `TlsError.IllegalParameter` ile reddeder. `drain_readable()` TLS el sıkışma ayrıştırması için bitişik baytları üretir ve `reserve_outbound(n)` denetimli giden ofsetleri ayırır.

## Ayrıca bkz. {#see-also}

- [`core.net.quic` genel bakış](/tr/docs/stdlib/net/quic/) — modül haritası ve durum.
- [TLS 1.3 anahtar çizelgesi](/tr/docs/stdlib/net/tls/keyschedule) — QUIC anahtar türetmesine `TrafficSecret` girdileri.
- [QUIC paketleri](/tr/docs/stdlib/net/quic/packets) — AEAD ve başlık korumasının uzun ve kısa başlıkları nasıl sarmaladığı.
