---
sidebar_position: 2
title: "Bingkai HTTP/3 (RFC 9114 §7)"
description: "Tata letak wire setiap tipe bingkai HTTP/3, aturan legalitas aliran, pengenal SETTINGS, awalan aliran searah, dan semantik GOAWAY."
status: partial
status_detail: "Kodek bingkai HTTP/3 dan pembantu tipe-aliran diimplementasikan di core.net.h3.{frame, settings} serta memiliki cakupan kesesuaian interpreter parsial di core-tests/net/h3/frame, core-tests/net/h3/settings, dan core-tests/net/h3; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/id/docs/stdlib/net/http3/frames"
---

# Bingkai HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Setiap bingkai HTTP/3 berbagi format wire RFC 9114 §7.1:

```text
HTTP/3 Frame Format {
    Type (i),              // Bilangan bulat panjang-variabel QUIC
    Length (i),            // Bilangan bulat panjang-variabel QUIC: panjang byte payload
    Frame Payload (..),
}
```

Bingkai berjalan pada tiga kategori aliran QUIC:

- **Aliran kontrol** — aliran searah berawalan tipe aliran `0x00`, dibuka sekali per peer; membawa `SETTINGS`, `CANCEL_PUSH`, `GOAWAY`, dan `MAX_PUSH_ID`.
- **Aliran permintaan / respons** — aliran dua arah yang diinisiasi klien (ID `4 * N`); membawa `DATA`, `HEADERS`, dan (server ke klien) `PUSH_PROMISE`.
- **Aliran push** — aliran searah yang diinisiasi server berawalan tipe aliran `0x01` diikuti oleh `push_id`; membawa `HEADERS` dan `DATA`.

Tipe bingkai tidak dikenal pada aliran permintaan atau kontrol dipertahankan sebagai `H3Frame.ReservedFrame` dan diabaikan sesuai RFC 9114 §7.2.8 (termasuk tipe GREASE `0x1F * N + 0x21`).

## Mulai cepat {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Awali aliran kontrol dengan 0x00 diikuti oleh bingkai SETTINGS.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Dekode awalan aliran searah lalu bingkai SETTINGS.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Katalog bingkai {#frame-catalogue}

| Tipe | Nama | Kontrol | Permintaan | Semantik |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Ya | Aliran byte badan |
| `0x01` | `HEADERS` | — | Ya | Bagian bidang berkode QPACK |
| `0x03` | `CANCEL_PUSH` | Ya | — | Menolak push server (varint `push_id`) |
| `0x04` | `SETTINGS` | Ya | — | Daftar parameter pasangan varint `(id, value)` |
| `0x05` | `PUSH_PROMISE` | — | Ya | Pengumuman push server (`push_id` + header) |
| `0x07` | `GOAWAY` | Ya | — | Penghentian anggun (`stream_id` atau `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Ya | — | Menaikkan batas atas ID push server |
| lainnya | `ReservedFrame` | Ya | Ya | Bingkai ekstensi atau GREASE yang diabaikan (RFC 9114 §7.2.8) |

`core.net.h3.frame` menyediakan `encode_frame(&H3Frame, &mut List<Byte>)` dan `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` atas `H3Frame` (`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`). Galat dekode melaporkan `H3FrameError` (`Truncated`, `VarintFailure`, atau `InvalidValue(Text)`).

## Bingkai `SETTINGS` (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Pengenal terdaftar di `core.net.h3.frame` (tiga yang pertama diekspor ulang dari `core.net.h3`):

| ID | Konstanta | Bawaan | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Tidak ditentukan | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (nonaktif) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (nonaktif) | RFC 9297 |

`H3Settings.defaults()` menghilangkan `0x06`. Panggil `with_field_section_limit(n)` untuk mengumumkan batas ukuran header tak terkompresi yang terbatas (termasuk `0`); nilai di atas `2⁶² − 1` mengembalikan `H3Error.SettingOutOfRange`. `field_section_limit()` mengembalikan `Maybe.None` bila dihilangkan dan `Maybe.Some(n)` bila dipasok. Pengenal tidak dikenal dipertahankan di dalam `H3Settings` (field `extras`-nya bersifat privat) dan dapat diperiksa melalui `H3Settings.to_entries(&self)`.

Contoh bingkai `SETTINGS` dengan `qpack_max_table_capacity = 4` dan `max_field_section_size = 8`:

```text
[0x04]        // tipe SETTINGS
[0x04]        // panjang = 4 byte
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Legalitas aliran (§7.2) {#stream-legality-7-2}

| Bingkai | Aliran kontrol | Aliran permintaan | Aliran push |
| --- | :---: | :---: | :---: |
| `DATA` | Tidak | Ya | Ya |
| `HEADERS` | Tidak | Ya | Ya |
| `CANCEL_PUSH` | Ya | Tidak | Tidak |
| `SETTINGS` | Bingkai pertama saja | Tidak | Tidak |
| `PUSH_PROMISE` | Tidak | Ya (server ke klien) | Tidak |
| `GOAWAY` | Ya | Tidak | Tidak |
| `MAX_PUSH_ID` | Ya | Tidak | Tidak |
| `ReservedFrame` | Ya | Ya | Ya |

`H3Frame` memaparkan `is_control_stream_legal(&self) -> Bool` dan `is_request_stream_legal(&self) -> Bool`. Bingkai yang salah tempat menghasilkan `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, dan bingkai `SETTINGS` duplikat menghasilkan `H3Error.SettingsRepeat`; keduanya dipetakan ke kode wire `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Awalan aliran searah (§6.2) {#unidirectional-stream-prefixes-6-2}

Setiap peer membuka aliran kontrolnya dengan awalan varint `0x00` diikuti langsung oleh `SETTINGS`:

```text
[0x00]                                // ControlStream
[0x04] [len] [entri settings...]      // bingkai SETTINGS
[bingkai kontrol berikutnya...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` di `core.net.h3.frame`) mencakup:

- `0x00` — Aliran kontrol (`STREAM_TYPE_CONTROL`)
- `0x01` — Aliran push (`STREAM_TYPE_PUSH`, diikuti oleh varint `push_id`)
- `0x02` — Aliran encoder QPACK
- `0x03` — Aliran decoder QPACK

## `GOAWAY` (`0x07`) {#goaway-0x07}

Sinyal penghentian anggun pada aliran kontrol yang membawa satu varint:

- **Server ke klien**: `stream_id` permintaan yang diinisiasi klien terakhir yang akan diproses server.
- **Klien ke server**: `push_id` terakhir yang akan diterima klien.

Aliran di luar ambang batas tersebut ditolak dengan `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Lihat juga {#see-also}

- [Ikhtisar `core.net.h3`](/id/docs/stdlib/net/http3/) — peta modul dan status kesesuaian.
- [QPACK](/id/docs/stdlib/net/http3/qpack) — pengodean bagian bidang di dalam `HEADERS` dan `PUSH_PROMISE`.
- [Push server](/id/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID`, dan `CANCEL_PUSH`.
