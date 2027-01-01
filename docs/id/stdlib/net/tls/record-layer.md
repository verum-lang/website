---
sidebar_position: 5
title: "Lapisan rekaman TLS 1.3 (RFC 8446 §5)"
description: "Pembingkaian plaintext luar, padding plaintext dalam, segel/buka AEAD, monotonisitas penghitung urutan, dan perakitan ulang fragmen jabat tangan."
status: partial
status_detail: "Semua rangkaian core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} dan rangkaian payung core-tests/net/tls13 lulus di bawah interpreter, mencakup pembingkaian TlsPlaintext/TLSInnerPlaintext, segel/buka dan penolakan perusakan AeadState AES-128-GCM serta ChaCha20-Poly1305, seal_all, dan HandshakeReassembler; kesetaraan AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/id/docs/stdlib/net/tls/record-layer"
---

# Lapisan rekaman TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` mengimplementasikan pembingkaian rekaman yang berada di antara muatan jabat tangan/aplikasi TLS 1.3 dan aliran transpor. Modul ini memodelkan dua pembawa RFC 8446:

- **`TlsPlaintext`** — rekaman pra-enkripsi (penerbangan jabat tangan awal dan rekaman kompatibilitas `ChangeCipherSpec` lawas).
- **`TLSCiphertext`** — rekaman bersegel AEAD yang disegel dan dibuka oleh `AeadState` setelah kunci lalu lintas dipasang.

## Mulai cepat {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{AeadKind};
mount core.net.tls13.keyschedule.schedule.{SecretBytes};
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.aead.{AeadState, Tls13RecordError};

fn main() {
    let key: List<Byte> = [
        0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8, 0x05_u8, 0x06_u8, 0x07_u8, 0x08_u8,
        0x09_u8, 0x0A_u8, 0x0B_u8, 0x0C_u8, 0x0D_u8, 0x0E_u8, 0x0F_u8, 0x10_u8,
    ];
    let iv: [Byte; 12] = [0xAA_u8; 12];

    let mut tx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key.clone()), iv);
    let mut rx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key), iv);

    // Segel dengan 3 bita padding dalam; tipe konten luar selalu 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Tag yang dirusak gagal dengan AeadFailure dan tidak memajukan rx.seq().
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Memulihkan tag mengautentikasi plaintext dalam dan memajukan rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Rekaman luar (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 dalam {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // selalu 0x0303 pada kawat
    uint16          length;
    opaque          fragment[length];
}
```

Titik kode `ContentType` (`core.net.tls13.record.content_type`):

| Kode | Varian | Kegunaan |
| :---: | --- | --- |
| `0` | `Invalid` | Tidak pernah ditulis; ditolak saat penerimaan |
| `20` | `ChangeCipherSpec` | Kompatibilitas middlebox lawas (§D.4) |
| `21` | `Alert` | Peringatan dan alert fatal (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello`, dan pesan jabat tangan lainnya |
| `23` | `ApplicationData` | Tipe rekaman luar untuk semua rekaman TLS 1.3 terenkripsi |
| lainnya | `Unknown(UInt8)` | Titik kode kawat yang tidak dikenal |

Batas panjang di `core.net.tls13.record.plaintext`: `MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) dan `MAX_CIPHERTEXT_SIZE = 16640` (2¹⁴ + 256). `TlsPlaintext.encode` menolak fragmen yang melampaui `MAX_PLAINTEXT_SIZE` dengan `RecordEncodeError.FragmentTooLarge(Int)`. Field pada `TlsPlaintext` membawa visibilitas `public(in core.net)`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Sebuah rekaman `Handshake` kosong dikodekan sebagai header 5-bita `[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Plaintext dalam (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Rekaman terenkripsi selalu membawa tipe konten luar `ApplicationData` (`23`). Di dalam ciphertext AEAD, muatan dalam yang telah didekripsi memiliki tata letak:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // ContentType dalam yang sebenarnya
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` memindai mundur melewati bita padding nol di akhir untuk menemukan `ContentType` yang sebenarnya:

```verum
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext, RecordDecodeError,
};

fn roundtrip_inner() -> Result<Int, RecordDecodeError> {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice())?;
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
    Result.Ok(payload.len())
}

fn main() {
    let n = roundtrip_inner().unwrap();
    print(f"tls13 record inner ok: {n}B\n");
}
```

Varian galat di `RecordDecodeError`:

- `RecordDecodeError.NoContentType` — penyangga terdekripsi kosong atau nol semua tanpa bita tipe konten bukan nol.
- `RecordDecodeError.InvalidInnerType` — tipe konten dalam yang didekode adalah `ContentType.Invalid` (`0`).

## Segel dan buka AEAD (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Setiap arah lalu lintas memiliki satu `AeadState` yang diinisialisasi melalui `AeadState.new(kind, key, iv)` (periksa penghitung urutan melalui `seq(&self) -> UInt64`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce 12-bita per rekaman (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bita)
```

`seq` di-XOR dalam urutan bita big-endian ke 8 bita terakhir dari `iv`; 4 bita terdepan dari `iv` diteruskan tanpa perubahan.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Kembalikan `Tls13RecordError.SequenceOverflow` jika `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Bangun plaintext dalam (`content || content_type || zeros[padding_len]`). Kembalikan `Tls13RecordError.PlaintextTooLarge(inner.len())` jika `inner.len() > MAX_PLAINTEXT_SIZE` (rekaman tanpa padding menampung paling banyak `MAX_PLAINTEXT_SIZE - 1` bita konten).
3. Bentuk header luar 5-bita `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) sebagai AAD.
4. Segel `inner` di bawah `(key, nonce, aad)`, naikkan `seq += 1`, dan kembalikan `header || ciphertext`.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Tolak dengan `SequenceOverflow` pada nilai maks `UInt64`, atau `CiphertextTooShort` jika `record.len() < 5 + tag_len`.
2. Syaratkan tipe luar `ApplicationData` (selainnya `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE`, dan `record.len() == 5 + ct_len` (selainnya `CiphertextTooShort`).
3. Verifikasi tag AEAD menggunakan header luar 5-bita sebagai AAD; kegagalan tag mengembalikan `Tls13RecordError.AeadFailure` tanpa memajukan `seq`.
4. Majukan `seq += 1` dan kupas padding/tipe dalam; plaintext dalam yang cacat mengembalikan `Tls13RecordError.InnerPlaintextMalformed`.

## Katalog galat (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Varian | Penyebab |
| --- | --- |
| `SequenceOverflow` | Penghitung urutan mencapai `2⁶⁴ − 1`; pemanggil harus mengganti kunci (`KeyUpdate`) atau menutup |
| `AeadFailure` | Verifikasi tag AEAD gagal, panjang kunci tidak cocok dengan `AeadKind`, atau keluarga sandi tidak didukung |
| `PlaintextTooLarge(Int)` | Plaintext dalam melampaui `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Rekaman lebih pendek dari `5 + tag_len`, panjang di atas `MAX_CIPHERTEXT_SIZE`, atau ketidakcocokan panjang luar |
| `BadContentType` | Tipe rekaman luar bukan `ApplicationData` (`23`) setelah enkripsi diaktifkan |
| `InnerPlaintextMalformed` | Plaintext terautentikasi tidak memiliki `ContentType` dalam yang valid |

## Keluarga sandi AEAD (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // kunci 16, tag 16 — wajib §9.1
    | Aes256Gcm                  // kunci 32, tag 16 — direkomendasikan §9.1
    | ChaCha20Poly1305           // kunci 32, tag 16 — wajib §9.1
    | Aes128Ccm                  // kunci 16, tag 16 — diurai, tidak dinegosiasikan
    | Aes128Ccm8                 // kunci 16, tag 8  — diurai, tidak dinegosiasikan
    | Unknown;
```

`AeadKind` mengekspos `key_len()`, `iv_len()` (`12`), dan `tag_len()` (`8` untuk `Aes128Ccm8`, `16` selainnya). `AeadState.seal` dan `AeadState.open` mengeksekusi `Aes128Gcm`, `Aes256Gcm`, dan `ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8`, dan `Unknown` mengembalikan `Tls13RecordError.AeadFailure`.

## Fragmentasi dan perakitan ulang jabat tangan (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — memotong `data` dan menyegel setiap potongan dengan padding nol (irisan kosong memancarkan nol bita dan membiarkan `seq` tidak berubah). Karena `AeadState.seal` menegakkan `inner.len() <= MAX_PLAINTEXT_SIZE` setelah menambahkan `ContentType` dalam 1-bita, potongan sebesar penuh `MAX_PLAINTEXT_SIZE` bita memicu `PlaintextTooLarge`.
- `HandshakeReassembler` — menampung fragmen rekaman `Handshake` terdekripsi melalui `push(&mut self, bytes: &[Byte])`, melaporkan panjang tertampung melalui `buffered(&self) -> Int`, dan mengekstrak pesan jabat tangan berbingkai 4-bita lengkap melalui `take_next(&mut self) -> Maybe<List<Byte>>`.

## Lihat juga {#see-also}

- [Ikhtisar `core.net.tls13`](/id/docs/stdlib/net/tls/) — peta modul dan status kesesuaian.
- [Jadwal kunci](/id/docs/stdlib/net/tls/keyschedule) — menurunkan kunci dan IV untuk `AeadState`.
- [`core.net.tls`](/id/docs/stdlib/net#tls-transport) — `TlsStream` dan offload kTLS Linux (`enable_ktls`).
