---
sidebar_position: 5
title: "Lapisan rekaman TLS 1.3 (RFC 8446 §5)"
description: "Pembingkaian plaintext luar, padding plaintext dalam, penyegelan/pembukaan AEAD, dan monotonisitas penghitung urutan."
locale: "id"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/id/docs/stdlib/net/tls/record-layer"
---

# Lapisan rekaman TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` mengimplementasikan pembungkusan rekaman yang berada
di antara emisi pesan handshake dan jaringan. Lapisan ini memiliki dua
pembawa:

- **TLSPlaintext** — rekaman pra-enkripsi (handshake awal,
  ChangeCipherSpec tiruan untuk kompatibilitas middlebox).
- **TLSCiphertext** — rekaman tersegel AEAD setelah pemasangan kunci.

## Rekaman luar (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, salah satu dari {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Titik kode `ContentType` (`core.net.tls13.record.content_type`):

| Kode | Nama | Penggunaan |
|:---:|------|-----|
| 0 | `Invalid` | Tidak pernah ditulis; ditolak saat penerimaan |
| 20 | `ChangeCipherSpec` | Tiruan warisan, kompatibilitas middlebox §D.4 |
| 21 | `Alert` | Peringatan/galat fatal (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Tipe luar seluruh rekaman terenkripsi |
| lainnya | `Unknown(UInt8)` | Titik kode kawat yang tidak dikenali |

Konstanta: `legacy_record_version` selalu `0x0303` pada kawat
(sentinel TLS 1.2 — versi sebenarnya dinegosiasikan melalui
`supported_versions`).

Batas panjang fragmen di `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) dan `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` menolak fragmen yang lebih besar dari
`MAX_PLAINTEXT_SIZE` dengan `RecordEncodeError.FragmentTooLarge(Int)`.
Bidang-bidang `TlsPlaintext` bersifat `public(in core.net)`, sehingga rekaman plaintext
dibangun oleh lapisan handshake dan sesi di dalam `core.net`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Tata letak persis-byte untuk rekaman Handshake kosong:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  tipe ver. waris. panjang = 0
```

Lihat [`tls_plaintext_encode_kat`](#references).

## Plaintext dalam (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Setelah pemasangan kunci, kawat membawa ciphertext; blob dalam yang telah
didekripsi memiliki bentuk berikut:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← tipe sebenarnya
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

ContentType *luar* selalu `ApplicationData` (23) terlepas dari tipe
dalamnya. Pasca-dekripsi, `parse_inner_plaintext` memindai byte nol di bagian
belakang secara mundur untuk menemukan byte `ContentType` yang sebenarnya:

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

Kondisi penolakan (`RecordDecodeError` di `core.net.tls13.record.plaintext`):

- **`RecordDecodeError.NoContentType`** — blob kosong atau berisi nol semua (hanya
  padding; tidak ada byte tipe konten non-nol).
- **`RecordDecodeError.InvalidInnerType`** — varian galat tercadang ketika
  tipe konten dalam yang didekode adalah `ContentType.Invalid` (`0`).

Lihat [`inner_plaintext_roundtrip`](#references).

## Penyegelan / pembukaan AEAD (§5.2) {#aead-seal-open-5-2}

`AeadState` per arah menyimpan kunci lalu lintas, IV statis, dan penghitung
urutan yang meningkat secara monoton (bidang-bidangnya privat; bangun dengan
`AeadState.new(kind, key, iv)` dan periksa penghitung dengan `seq(&self)`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce per rekaman (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` di-XOR dalam urutan byte big-endian ke *8 byte terakhir* dari `iv`;
4 byte pertama `iv` diteruskan tanpa perubahan.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Kembalikan `Tls13RecordError.SequenceOverflow` jika `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Bangun plaintext dalam (`content || content_type || zeros[padding_len]`).
   Tolak dengan `Tls13RecordError.PlaintextTooLarge(inner.len())` jika
   `inner.len() > MAX_PLAINTEXT_SIZE` (oleh karena itu, rekaman tanpa padding membawa paling
   banyak `MAX_PLAINTEXT_SIZE - 1` byte konten).
3. Hitung AAD = tajuk luar 5-byte `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`
   dengan `ct_len = inner.len() + tag_len`.
4. Hitung nonce sesuai di atas dan segel `inner` dengan `(key, nonce, aad)`.
5. Naikkan `seq += 1` dan pancarkan tajuk luar + ciphertext.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Tolak dengan `SequenceOverflow` jika `seq >= 0xFFFFFFFFFFFFFFFF_u64`, dan
   `CiphertextTooShort` jika `record.len() < 5 + tag_len`.
2. Wajibkan tipe luar `ApplicationData` (jika tidak, `BadContentType`). Periksa bahwa
   panjang tajuk 16-bit `ct_len <= MAX_CIPHERTEXT_SIZE` dan
   `record.len() == 5 + ct_len` (jika tidak, `CiphertextTooShort`).
3. Turunkan nonce dari IV statis dan nomor urutan saat ini, lalu
   autentikasi ciphertext dengan tajuk luar 5-byte sebagai AAD. Tag yang tidak
   valid atau kunci yang salah mengembalikan `Tls13RecordError.AeadFailure` dan membiarkan `seq`
   tidak berubah.
4. Setelah autentikasi berhasil, naikkan `seq += 1` dan urai tipe konten
   dalam serta muatannya. Plaintext dalam yang cacat mengembalikan
   `Tls13RecordError.InnerPlaintextMalformed` setelah kenaikan.

Kontrak monotonisitas penghitung urutan diperiksa di
[`v8_aead_seq_theorem`](#references).

## Katalog galat {#error-catalogue}

Pasang `Tls13RecordError` dari `core.net.tls13` (atau `core.net.tls13.record`) untuk
mencocokkan kegagalan lapisan rekaman:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — penghitung urutan mencapai maksimum `UInt64` (`2⁶⁴ − 1`);
  pemanggil harus melakukan rekey atau menutup koneksi.
- `AeadFailure` — verifikasi tag gagal, panjang kunci tidak cocok dengan `AeadKind`,
  atau keluarga sandi tidak didukung untuk penyegelan/pembukaan. Baik kasus perusakan
  maupun kunci salah dicakup dalam [`aead_state_roundtrip`](#references).
- `PlaintextTooLarge(Int)` — panjang plaintext dalam melampaui
  `MAX_PLAINTEXT_SIZE`.
- `CiphertextTooShort` — rekaman lebih pendek dari `5 + tag_len`, bidang panjang di atas
  `MAX_CIPHERTEXT_SIZE`, atau panjang luar tidak cocok dengan panjang buffer.
- `BadContentType` — tipe rekaman luar yang diterima ≠ `ApplicationData`
  setelah pemasangan kunci.
- `InnerPlaintextMalformed` — muatan terautentikasi tidak mengandung `ContentType`
  dalam yang valid.

## Keluarga sandi AEAD {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // kunci 16, tag 16 — wajib §9.1
    | Aes256Gcm                  // kunci 32, tag 16 — disarankan §9.1
    | ChaCha20Poly1305           // kunci 32, tag 16 — wajib §9.1
    | Aes128Ccm                  // kunci 16, tag 16 — diurai, tidak dinegosiasikan
    | Aes128Ccm8                 // kunci 16, tag 8  — diurai, tidak dinegosiasikan
    | Unknown;
```

`AeadKind` mengekspos `key_len()`, `iv_len()` (selalu `12`), dan `tag_len()`
(`8` untuk `Aes128Ccm8`, `16` untuk lainnya); lihat [`aead_kind_sizes`](#references).
`AeadState.seal` dan `AeadState.open` mengimplementasikan `Aes128Gcm`, `Aes256Gcm`, dan
`ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8`, dan `Unknown` diurai untuk
diagnostik cipher-suite dan mengembalikan `Tls13RecordError.AeadFailure` jika diteruskan ke
`seal` atau `open`.

## Fragmentasi (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` menyediakan dua pembantu:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  memecah `data` menjadi potongan hingga `MAX_PLAINTEXT_SIZE` byte dan menyegel masing-masing
  dengan padding nol (irisan kosong memancarkan nol byte dan tidak memajukan
  `seq`). Perhatikan bahwa `AeadState.seal` memeriksa `inner.len() <= MAX_PLAINTEXT_SIZE`
  setelah menambahkan `ContentType` dalam 1-byte, sehingga satu rekaman tanpa padding
  menampung hingga `MAX_PLAINTEXT_SIZE - 1` byte konten; potongan penuh
  `MAX_PLAINTEXT_SIZE` byte memicu `PlaintextTooLarge`.
- `HandshakeReassembler` — menyangga muatan rekaman `Handshake` yang dibuka melalui
  `push(&mut self, bytes: &[Byte])`, melaporkan panjang tersangga dengan
  `buffered(&self) -> Int`, dan menguras pesan handshake lengkap berbingkai 4-byte
  (1-byte tipe + 24-bit panjang big-endian + isi) dengan
  `take_next(&mut self) -> Maybe<List<Byte>>`.

Lihat [`fragment_reassembler`](#references) dan
[`seal_all_fragmenting`](#references).

## Referensi {#references}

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
