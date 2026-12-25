---
sidebar_position: 4
title: "QUIC kriptografisi (RFC 9001)"
description: "Initial sırrı türetme, paket başına AEAD mühürleme/açma, başlık koruması, Retry bütünlük etiketi ve anahtar güncellemesi."
locale: "tr"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/tr/docs/stdlib/net/quic/crypto"
---

# QUIC kriptografisi — RFC 9001 {#quic-cryptography-rfc-9001}

QUIC v1 anahtar çizelgesi, her trafik yönü için ayrı anahtarlar türetir. Paket
işlemleri opak bir `QuicSpaceKeys` değeri kabul eder.

## Initial sırrı türetme (§5.2) {#initial-secret-derivation-5-2}

İstemcinin hedef bağlantı kimliği (DCID), Initial anahtar çizelgesini
tohumlar:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

İstemci DCID `0x8394c8f03e515708` için RFC 9001 §A.1 bilinen yanıt değerleri:

| Çıktı | Beklenen |
|--------|----------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` istemcinin Initial paketindeki özgün hedef
bağlantı kimliğini kabul eder. İstemci tarafından gönderilen paketler için
sonucu üzerinde `client_packet_keys()`, sunucu tarafından gönderilen paketler
için ise `server_packet_keys()` yöntemini çağırın. Her iki yöntem de
`Result<QuicSpaceKeys, QuicKeyError>` döndürür.

Bkz. [`rfc9001_initial_secret_kat`](#references) ve
[`initial_salt_label_kat`](#references).

## Paket başına AEAD (§5.3) {#per-packet-aead-5-3}

Bağlantı, Initial paketleri için AES-128-GCM kullanır. El sıkışma (handshake)
ve uygulama trafiği için `derive_space_keys(secret, suite)` bir TLS
`TrafficSecret` ve üzerinde anlaşılan `AeadKind` değerini alır. AES-128-GCM,
AES-256-GCM ve ChaCha20-Poly1305 desteklenir. Diğer algoritmalar
`QuicKeyError.UnsupportedAlgorithm` döndürür.

Alınan her paketin ardından bağlantı pompası, aynı datagramdaki bir sonraki
paketi açmadan önce TLS tarafından kullanıma sunulan tüm Handshake
anahtarlarını yükler. İstemci, istemci el sıkışma trafik sırrıyla gönderir;
sunucu ise sunucu el sıkışma trafik sırrıyla gönderir.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = düz metin başlık baytları (PN alanına kadar ve PN alanı dahil)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = şifreli metnin son 16 baytı
```

Sıra sayacı kesin olarak monoton artandır — her başarılı `seal` / `open`
işlemi, alanın bir sonraki PN sayacını tam olarak bir artırır (V8 teoremi,
[`v8_aead_seq_theorem`](#references)). PN alanları arasında PN sınırlarını
aşmak bunları birbirine bağlamaz: Initial, Handshake ve Application birbirinden
bağımsızdır (V4 teoremi, [`v4_pn_monotonic_theorem`](#references)).

## Başlık koruması (§5.4) {#header-protection-5-4}

Yükü mühürledikten sonra QUIC, ilk baytı ve paket numarası baytlarını şifreli
metin örneğinden türetilen bir maske ile korur:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 bayt)
mask   = aşağıdakinin ilk 5 baytı:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — AES-128 / AES-256 paketi
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — ChaCha20 paketi
```

Uygulanan bitler:

- **İlk bayt:** düşük 4 bit (uzun başlık) veya düşük 5 bit (kısa başlık) XOR
  `mask[0]`.
- **Paket numarası baytları:** PN alanındaki her bayt `mask[1 + i]` ile
  XOR'lanır.

HP anahtar çeşidi `HpKey.AesEcb128([Byte;16])`, `HpKey.AesEcb256([Byte;32])`
veya `HpKey.ChaCha20Block([Byte;32])` olarak kodlanır ve anahtar türetme
sırasında AEAD ailesine göre oluşturulur.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KAT'lar:

- [`hp_mask_aes_roundtrip`](#references) — AES-128 / AES-256 maskeleri
  deterministik + uygulama XOR tersidir + ilk bayt kırpması (0x0F uzun,
  0x1F kısa).
- [`rfc9001_chacha20_hp_kat`](#references) — ChaCha20 HP türetimi.

## Retry bütünlük etiketi (§5.8) {#retry-integrity-tag-5-8}

Retry paketi şifreli yük taşımaz; sondaki 16 bayt, tüm Retry başlığını ve
özgün DCID'yi doğrular:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Sabit değerler:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Uzunluk ön ekli özgün hedef kimliği ve alınan Retry baytlarının etiketten
önceki kısmını tek bir dilim olarak `compute_retry_integrity_tag(pseudo)`
işlevine iletin; bu işlev doğrudan `[Byte; 16]` etiketini döndürür.
`verify_retry_integrity_tag(pseudo, &wire_tag)` 16 baytlık etiketi denetledikten
sonra `Bool` döndürür.

Bağlantı katmanında (`core.net.quic.connection_sm.retry`), alınan paketin
tamamı ile `accept_retry(wire, original_dcid, client_scid)` çağrısı yapın.
Bu işlev, hedef kimliği denetleyerek ve ilk baytın düşük dört biti dahil
özgün başlık baytlarını doğrulayarak `Result<RetryAcceptOutcome, RetryError>`
döndürür. Başarı durumunda `into_parts()`,
`(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` döndürür — sunucunun
kaynak kimliği, retry belirteci (token), istemci yazma anahtarları ve sunucu
yazma anahtarları. Sonraki Initial için hedef olarak bu kimliği kullanın. Opak
anahtar tutamaçları kendi yönlerinde QUIC paket korumasını destekler.
[RFC 9001 Ek A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Anahtar güncellemesi (§6) {#key-update-6}

RFC 9001 §6, 1-RTT trafik anahtarlarını TLS 1.3 uygulama-trafik sırrı
zinciri üzerinden döndürür:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`),
bir sonraki yönlü trafik sırrını, paket anahtarını ve IV'yi içeren
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` döndürür. Döndürülen
paket anahtarları başlık koruma anahtarını korur. Kısa bir başlıktaki Key
Phase biti, ardışık nesilleri ayırt eder. Gönderici, bir ACK geçerli nesilden
bir paketi onayladıktan sonra yeni bir güncelleme başlatabilir.
[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## CRYPTO akışı yeniden birleştirme {#crypto-stream-reassembly}

`core.net.quic.connection_sm.handshake_driver` içinde her şifreleme düzeyi
ayrı bir `CryptoStream`'e sahiptir. `insert(offset, bytes)` yöntemi bir sonuç
döndürür. Sırasız aralıkları arabelleğe alır, bitişik aralıkları birleştirir
ve eşleşen yeniden iletimleri kabul eder. Çakışan arabellek örtüşmeleri ve
62 bitlik akış sınırının ötesindeki konumlar `TlsError.IllegalParameter`
döndürür. Okuma imlecinin altındaki baytlar zaten teslim edilmiştir.
`drain_readable()` bitişik ön eki döndürür ve `reserve_outbound(n)` giden
baytlar için denetlenmiş bir aralık ayırır.

El sıkışma sürücüsü, TLS durumunu ilerletmeden önce eksiksiz TLS el sıkışma
başlığını ve gövdesini bekler. `completion()`, tamamlanmış istemci veya sunucu
el sıkışma sonucunu ödünç alır. Pompa, uç nokta rolüne göre uygulama
gönderme ve alma anahtarlarını türetir.

## Kaynaklar {#references}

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
