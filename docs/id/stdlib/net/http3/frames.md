---
sidebar_position: 2
title: "Bingkai HTTP/3 (RFC 9114 §7)"
description: "Tata letak wire tepat-byte untuk setiap tipe bingkai HTTP/3 pada aliran permintaan, respons, dan kontrol."
locale: "id"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/id/docs/stdlib/net/http3/frames"
---

# Bingkai HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Setiap bingkai HTTP/3 memiliki bentuk umum:

```
HTTP/3 Frame Format {
    Type (i),              ← varint QUIC
    Length (i),            ← varint QUIC: jumlah byte payload
    Frame Payload (..),
}
```

Bingkai dibawa pada:

- **Aliran kontrol** — aliran searah dengan awalan tipe-aliran `0x00` yang
  dibuka sekali oleh setiap peer; membawa `SETTINGS`, `CANCEL_PUSH`, `GOAWAY`,
  dan `MAX_PUSH_ID`.
- **Aliran permintaan / respons** — aliran QUIC dua arah yang diinisiasi
  klien (ID aliran `4 × N`, hingga `2⁶² − 4`); membawa `DATA`, `HEADERS`, dan
  (server → klien) `PUSH_PROMISE`.
- **Aliran push** — aliran searah yang diinisiasi server dengan awalan
  tipe-aliran `0x01` diikuti oleh varint `push_id`; membawa `HEADERS` dan
  `DATA`.

Baik Type maupun Length adalah bilangan bulat panjang-variabel QUIC (RFC 9000
§16). Tipe bingkai yang tidak dikenal pada aliran permintaan atau kontrol
HARUS diabaikan (RFC 9114 §7.2.8). Tipe bingkai GREASE `0x1F × N + 0x21` dari
RFC 8701 melatih disiplin tersebut.

## Katalog bingkai {#frame-catalogue}

| Tipe | Nama | Kontrol | Permintaan | Semantik |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | Aliran byte badan |
| 0x01 | `HEADERS` | — | ✓ | Bagian bidang bersandi QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Menolak push server (varint `push_id`) |
| 0x04 | `SETTINGS` | ✓ | — | Daftar parameter pasangan varint `(id, value)` |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Pengumuman push server (`push_id` + header) |
| 0x07 | `GOAWAY` | ✓ | — | Penutupan anggun (`stream_id` atau `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Menaikkan anggaran push (`max_push_id`) |
| sembarang | `ReservedFrame` | keduanya | keduanya | Lewat-terus; diabaikan sesuai RFC 9114 §7.2.8 |

Di `core.net.h3.frame`, `encode_frame(&H3Frame, &mut List<Byte>)` dan
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>`
menserialisasi dan mengurai tipe jumlah `H3Frame` (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`). Galat penguraian muncul sebagai
`H3FrameError` (`Truncated`, `VarintFailure`, atau `InvalidValue(Text)`).

## Badan bingkai SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Pengenal terdaftar (`core.net.h3.frame` dan `core.net.h3.settings`):

| ID | Nama | Bawaan | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Tidak ditentukan | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (mati) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (mati) | RFC 9297 |

`H3Settings.defaults()` menghilangkan pengenal `0x06`. Untuk mengiklankan batas
maksimum ukuran bagian-bidang tak terkompresi yang berhingga, panggil
`with_field_section_limit(n)`. Nol disandikan secara eksplisit. Nilai di atas
`2⁶² − 1` (`QUIC_VARINT_MAX`) mengembalikan `H3Error.SettingOutOfRange` karena
tidak dapat muat dalam bilangan bulat panjang-variabel QUIC.
`field_section_limit()` mengembalikan `Maybe.None` ketika peer menghilangkan
pengaturan tersebut dan `Maybe.Some(n)` ketika peer memberikannya. Pengenal
yang tidak dikenal dipertahankan dalam `H3Settings.extras`.
Lihat [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

`SETTINGS` tepat-byte dengan `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← tipe SETTINGS
[0x04]        ← panjang = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Lihat [`frame_encode_kat`](#references) dan
[`settings_codepoints`](#references).

## Legalitas bingkai (§7.2) {#frame-legality-7-2}

| Bingkai | Pada kontrol | Pada permintaan | Pada push |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | pertama saja | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (server → klien) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

Tipe `H3Frame` mengekspos dua metode predikat:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Bingkai ilegal pada aliran yang salah menghasilkan
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (dan bingkai
`SETTINGS` duplikat menghasilkan `H3Error.SettingsRepeat`); keduanya dipetakan
ke kode aplikasi wire `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Pembentukan koneksi {#connection-establishment}

Setiap peer membuka aliran kontrolnya dengan menulis awalan tipe-aliran
(varint `0x00` untuk kontrol), segera diikuti oleh bingkai `SETTINGS`:

```
[0x00]                                ← tipe aliran kontrol (varint)
[0x04] [len] [settings entries...]    ← bingkai SETTINGS
[bingkai kontrol selanjutnya...]
```

Tipe aliran searah lainnya (`UniStreamType`, disandikan/diuraikan oleh
`encode_stream_type` dan `decode_stream_type`):

- **Aliran push** — tipe `0x01` (diikuti varint `push_id`, diinisiasi server)
- **Aliran penyandi QPACK** — tipe `0x02`
- **Aliran pengurai QPACK** — tipe `0x03`

Setiap titik akhir memancarkan aliran searah kontrol, penyandi, dan pengurainya
sendiri. Lihat [QPACK](./qpack).

## Alur push server {#server-push-flow}

Klien mengizinkan push dengan mengiklankan `MAX_PUSH_ID`; server mengirim
`PUSH_PROMISE` pada aliran permintaan yang merujuk `push_id` sumber daya yang
di-push, lalu membuka aliran searah push yang membawa header dan badan respons.

Tata letak wire `PUSH_PROMISE`:

```
[0x05]                          ← tipe
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← bagian bidang QPACK
```

Kontrol aliran:

- `CANCEL_PUSH(push_id)` — salah satu pihak menolak push yang tertunda.
- `MAX_PUSH_ID(id)` — klien menaikkan jatah push server.

Lihat [server push](./server-push).

## GOAWAY {#goaway}

Sinyal penutupan anggun pada aliran kontrol. Payload berupa satu varint:

- **Dari server:** `stream_id` permintaan yang diinisiasi klien terakhir yang
  akan diproses server.
- **Dari klien:** `push_id` terakhir yang akan diterima klien.

Aliran berikutnya di atas pengenal tersebut ditolak dengan
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Referensi {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
