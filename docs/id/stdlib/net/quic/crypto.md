---
sidebar_position: 4
title: Kriptografi QUIC (RFC 9001)
description: Derivasi rahasia awal, penyegelan/pembukaan AEAD per-paket, perlindungan header, tag integritas Retry, dan pembaruan kunci.
locale: "id"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/id/docs/stdlib/net/quic/crypto"
---

# Kriptografi QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

Jadwal kunci QUIC v1 menurunkan kunci berbeda untuk setiap arah lalu lintas.
Operasi paket menerima nilai `QuicSpaceKeys` yang buram (opaque).

## Derivasi rahasia awal (§5.2) {#initial-secret-derivation-5-2}

CID tujuan klien menyemai jadwal kunci Initial:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Known-answer RFC 9001 §A.1 untuk DCID klien `0x8394c8f03e515708`:

| Keluaran | Nilai yang diharapkan |
|----------|-----------------------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` menerima ID koneksi tujuan asli dari paket
Initial klien. Panggil `client_packet_keys()` pada hasilnya untuk paket yang
dikirim oleh klien, atau `server_packet_keys()` untuk paket yang dikirim oleh
server. Kedua metode mengembalikan `Result<QuicSpaceKeys, QuicKeyError>`.

Lihat [`rfc9001_initial_secret_kat`](#references) dan
[`initial_salt_label_kat`](#references).

## AEAD per-paket (§5.3) {#per-packet-aead-5-3}

Koneksi menggunakan AES-128-GCM untuk paket Initial. Untuk lalu lintas
handshake dan aplikasi, `derive_space_keys(secret, suite)` mengambil
`TrafficSecret` TLS dan `AeadKind` yang dinegosiasikan. Fungsi ini mendukung
AES-128-GCM, AES-256-GCM, dan ChaCha20-Poly1305. Suite lainnya mengembalikan
`QuicKeyError.UnsupportedAlgorithm`.

Setelah setiap paket diterima, pompa koneksi memasang kunci Handshake apa pun
yang disediakan oleh TLS sebelum membuka paket berikutnya di dalam datagram
yang sama. Klien mengirim dengan rahasia lalu lintas handshake klien dan
server mengirim dengan rahasia lalu lintas handshake server.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = plaintext header bytes (up through PN field)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = last 16 bytes of ciphertext
```

Penghitung urutan meningkat secara monoton ketat — setiap `seal` / `open` yang
berhasil menaikkan penghitung PN berikutnya pada ruang tersebut tepat satu
(teorema V8, [`v8_aead_seq_theorem`](#references)). Melintasi batas PN di
berbagai ruang PN tidak saling mengikat: Initial, Handshake, dan Application
bersifat independen (teorema V4, [`v4_pn_monotonic_theorem`](#references)).

## Perlindungan header (§5.4) {#header-protection-5-4}

Setelah menyegel muatan, QUIC melindungi byte pertama dan byte nomor paket
dengan masker yang diturunkan dari sampel ciphertext:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 byte)
mask   = 5 byte pertama dari:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — suite AES-128 / AES-256
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — suite ChaCha20
```

Bit yang diterapkan:

- **Byte pertama:** 4 bit rendah (header panjang) atau 5 bit rendah (header
  pendek) di-XOR dengan `mask[0]`.
- **Byte nomor paket:** setiap byte di bidang PN di-XOR dengan `mask[1 + i]`.

Jenis kunci HP dikodekan sebagai `HpKey.AesEcb128([Byte;16])`,
`HpKey.AesEcb256([Byte;32])`, atau `HpKey.ChaCha20Block([Byte;32])` —
dikonstruksi pada saat derivasi kunci berdasarkan keluarga AEAD.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KAT:

- [`hp_mask_aes_roundtrip`](#references) — masker AES-128 / AES-256
  deterministik + apply adalah invers XOR + penjepitan (clamp) byte pertama
  (0x0F panjang, 0x1F pendek).
- [`rfc9001_chacha20_hp_kat`](#references) — derivasi HP ChaCha20.

## Tag integritas Retry (§5.8) {#retry-integrity-tag-5-8}

Paket Retry tidak membawa muatan terenkripsi; 16 byte terakhirnya
mengautentikasi seluruh header Retry ditambah DCID asli:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Konstanta tetap:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Teruskan ID tujuan asli berawalan panjang dan byte Retry yang diterima sebelum
tag sebagai satu irisan (slice) ke `compute_retry_integrity_tag(pseudo)`, yang
langsung mengembalikan tag `[Byte; 16]`.
`verify_retry_integrity_tag(pseudo, &wire_tag)` mengembalikan `Bool` setelah
memeriksa tag 16-byte.

Pada lapisan koneksi (`core.net.quic.connection_sm.retry`), panggil
`accept_retry(wire, original_dcid, client_scid)` dengan seluruh paket yang
diterima. Fungsi ini mengembalikan `Result<RetryAcceptOutcome, RetryError>`,
memeriksa ID tujuan dan mengautentikasi byte header asli, termasuk empat bit
rendah dari byte pertama. Jika berhasil, `into_parts()` mengembalikan
`(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` — ID sumber server,
token retry, kunci tulis klien, dan kunci tulis server. Gunakan ID tersebut
sebagai tujuan untuk paket Initial berikutnya. Handle kunci buram tersebut
mendukung perlindungan paket QUIC pada arahnya masing-masing.
[RFC 9001 Lampiran A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Pembaruan kunci (§6) {#key-update-6}

RFC 9001 §6 merotasi kunci lalu lintas 1-RTT melalui rantai rahasia lalu lintas
aplikasi TLS 1.3:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`)
mengembalikan `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` yang
berisi rahasia lalu lintas berarah berikutnya, kunci paket, dan IV. Kunci
paket yang dikembalikan mempertahankan kunci perlindungan header. Bit Key Phase
pada header pendek membedakan generasi yang berurutan. Pengirim dapat memulai
pembaruan lain setelah ACK mengonfirmasi suatu paket dari generasi saat ini.
[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## Perakitan ulang aliran CRYPTO {#crypto-stream-reassembly}

Setiap tingkat enkripsi memiliki `CryptoStream` terpisah di
`core.net.quic.connection_sm.handshake_driver`. Metode `insert(offset, bytes)`
miliknya mengembalikan sebuah hasil (`Result`). Metode ini menyangga rentang
di luar urutan, menggabungkan rentang yang berdekatan, dan menerima
transmisi ulang yang cocok. Tumpang tindih penyangga yang saling bertentangan
dan offset di luar batas aliran 62-bit mengembalikan
`TlsError.IllegalParameter`. Byte di bawah kursor baca sudah dikirimkan.
`drain_readable()` mengembalikan awalan yang berdampingan, dan
`reserve_outbound(n)` mereservasi rentang terperiksa untuk byte keluar.

Driver handshake menunggu header dan badan handshake TLS yang lengkap
sebelum memajukan status TLS. `completion()` meminjam hasil handshake klien
atau server yang telah selesai. Pompa menurunkan kunci pengiriman dan
penerimaan aplikasi sesuai peran titik akhir (endpoint).

## Referensi {#references}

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
