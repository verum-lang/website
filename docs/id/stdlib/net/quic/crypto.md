---
sidebar_position: 4
title: "Kriptografi QUIC (RFC 9001)"
description: "Derivasi rahasia awal, penyegelan dan pembukaan AEAD per paket, perlindungan header, tag integritas Retry, pembaruan kunci, dan perakitan ulang CRYPTO."
status: partial
status_detail: "Label kripto QUIC, derivasi kunci Initial, perlindungan header, tag integritas Retry, pembaruan kunci, dan perakitan ulang aliran CRYPTO memiliki cakupan kesesuaian interpreter parsial di core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}; core-tests/net/quic/connection_sm/aead tetap berstatus unverified."
locale: "id"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/id/docs/stdlib/net/quic/crypto"
---

# Kriptografi QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` dan `core.net.quic.connection_sm.keys` menurunkan
kunci perlindungan-paket dan perlindungan-header terpisah untuk setiap
tingkat enkripsi dan arah lalu lintas, diekspos melalui pegangan opak
`QuicSpaceKeys`.

## Mulai cepat {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. Turunkan kunci Initial klien dan server QUIC v1 dari DCID RFC 9001 §A.1.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Hitung dan verifikasi tag integritas Retry, lalu tolak perusakan 1-bit.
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

## Derivasi rahasia awal (§5.2) {#initial-secret-derivation-5-2}

ID koneksi tujuan asli milik klien menyemai jadwal kunci Initial QUIC v1:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Vektor uji RFC 9001 §A.1 untuk DCID klien `0x8394c8f03e515708`:

| Keluaran | Heksadesimal diharapkan |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` menerima DCID asli dan mengembalikan
`Result<InitialSecrets, HkdfError>`; panggil `client_packet_keys()` atau
`server_packet_keys()` pada `InitialSecrets` yang telah di-unwrap untuk
memperoleh `Result<QuicSpaceKeys, QuicKeyError>` searah.

## AEAD per paket (§5.3) {#per-packet-aead-5-3}

Paket Initial selalu menggunakan `AES-128-GCM`. Untuk lalu lintas Handshake
dan 1-RTT, `derive_space_keys(&secret, &suite)` meminjam `&TrafficSecret`
TLS 1.3 dan `&AeadKind` yang dinegosiasikan, mendukung `Aes128Gcm`,
`Aes256Gcm`, dan `ChaCha20Poly1305` (algoritma lain mengembalikan
`QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 byte)
aad        = byte header teks biasa (hingga bidang nomor paket)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = 16 byte terakhir dari ciphertext
```

Setelah setiap paket masuk, pompa koneksi memasang kunci Handshake yang baru
tersedia sebelum memproses paket gabungan (*coalesced*) berikutnya dalam
datagram yang sama. Ruang nomor-paket (`Initial`, `Handshake`, `Application`)
menjaga nomor urut yang saling independen dan meningkat secara monotonik.

## Perlindungan header (§5.4) {#header-protection-5-4}

Setelah penyegelan AEAD, QUIC memaskerkan byte header pertama dan byte nomor
paket menggunakan masker 5-byte yang diturunkan dari sampel ciphertext 16-byte:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 byte
mask   = 5 byte pertama dari:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // suite AES
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], nol)        // suite ChaCha20
```

- **Byte pertama**: 4 bit rendah (`0x0F`, header panjang) atau 5 bit rendah (`0x1F`, header pendek) di-XOR dengan `mask[0]`.
- **Byte nomor paket**: setiap byte pada `pn_offset + i` di-XOR dengan `mask[1 + i]`.

`HpKey` membawa `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])`, atau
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

## Tag integritas Retry (§5.8) {#retry-integrity-tag-5-8}

16 byte terakhir dari paket Retry mengautentikasi DCID asli dan header Retry
menggunakan konstanta AES-128-GCM tetap RFC 9001 §5.8:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` mengembalikan `[Byte; 16]`, dan
`verify_retry_integrity_tag(pseudo, &wire_tag)` mengembalikan `Bool`. Pada
lapisan koneksi, `core.net.quic.connection_sm.retry.accept_retry(wire,
original_dcid, client_scid)` memvalidasi CID tujuan serta tag dan
mengembalikan `Result<RetryAcceptOutcome, RetryError>`, yang `into_parts()`-nya
menghasilkan `(server_scid, retry_token, client_keys, server_keys)`.

## Pembaruan kunci (§6) {#key-update-6}

Kunci lalu lintas 1-RTT berotasi melalui rantai rahasia aplikasi TLS 1.3:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)`
meminjam `&TrafficSecret` dan `&QuicSpaceKeys`, serta mengembalikan
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` sambil
mempertahankan kunci perlindungan-header. `core.net.quic.key_update.KeyUpdateSm`
melacak `KeyPhaseUsage`, batas kerahasiaan, dan batas integritas sesuai
RFC 9001 §6.6.

## Perakitan ulang aliran `CRYPTO` {#crypto-stream-reassembly}

Setiap tingkat enkripsi memelihara `CryptoStream` independen di
`core.net.quic.connection_sm.handshake_driver`. `insert(offset, bytes)`
membuffer rentang tak berurutan, menggabungkan segmen yang berdampingan,
menoleransi transmisi ulang yang identik, dan menolak byte terbuffer yang
berkonflik atau offset melampaui batas 62-bit dengan
`TlsError.IllegalParameter`. `drain_readable()` menghasilkan byte berdampingan
untuk penguraian jabat tangan TLS, dan `reserve_outbound(n)` mengalokasikan
offset keluar terperiksa.

## Lihat juga {#see-also}

- [Ikhtisar `core.net.quic`](/id/docs/stdlib/net/quic/) — peta modul dan status.
- [Jadwal kunci TLS 1.3](/id/docs/stdlib/net/tls/keyschedule) — masukan `TrafficSecret` untuk derivasi kunci QUIC.
- [Paket QUIC](/id/docs/stdlib/net/quic/packets) — bagaimana AEAD dan perlindungan header membungkus header panjang dan pendek.
