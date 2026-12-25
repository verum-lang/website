---
title: "core.net.http2 — HTTP/2 RFC 7540 + HPACK RFC 7541"
description: Protokol kabel HTTP/2 murni-Verum (lapisan frame, SETTINGS, FSM stream) dan kompresi header HPACK (tabel statis/dinamis, Huffman, bentuk literal). Substrat untuk klien, server, atau proksi HTTP/2 apa pun.
status: partial
locale: "id"
canonicalId: "stdlib/http2"
canonicalSha256: "b6fd890d41203a47"
slug: "/id/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementasi murni-Verum dari HTTP/2 (RFC 7540) dan format kompresi
header pasangannya, HPACK (RFC 7541). `core.net.http2` menyediakan
primitif tingkat-kabel — pengkodean / pendekodean frame, encoder /
decoder HPACK, mesin keadaan stream — yang menjadi dasar penyusunan
klien, server, atau proksi transparan.

## Kesesuaian spesifikasi {#spec-alignment}

| Spesifikasi | Judul | Cakupan |
|-------------|-------|---------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Lapisan frame, SETTINGS, FSM stream, GOAWAY, kode galat |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Tabel statis (§A), tabel dinamis, Huffman (§B), kodek bilangan bulat (§5.1), bentuk literal (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (menggantikan 7540) | Seluruh klarifikasi diteruskan; pohon prioritas stream sudah usang dan tidak diimplementasikan |

## Tata letak modul {#module-layout}

| Submodul | Tujuan |
|----------|--------|
| `core.net.http2` (mod) | `PREFACE` (magic 24-byte), ekspor ulang datar dari antarmuka publik di bawah ini |
| `core.net.http2.error` | Varian bertag-cakupan `Http2Error`, `ErrorCode` dengan seluruh 14 konstanta RFC §7 |
| `core.net.http2.frame` | `FrameHeader`, ADT bertipe `Frame`, `FrameType`, `FrameFlags`, pengkodean / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, nilai bawaan RFC §6.5.2, pemeriksaan batas `apply` |
| `core.net.http2.huffman` | Pengkodean Huffman Lampiran B RFC 7541 dan pendekodean terbatas dengan tabel yang dibagikan oleh HPACK dan QPACK |
| `core.net.http2.static_table` | Tabel statis HPACK 61-entri (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Pembuka koneksi {#connection-preface}

Setiap koneksi HTTP/2 dibuka dengan klien mengirimkan tepat
24 byte berikut (RFC 7540 §3.5) segera setelah TLS yang dinegosiasikan
ALPN selesai:

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

Setelah pembuka tersebut, masing-masing peer mengirim frame `SETTINGS`;
SETTINGS tidak bersifat opsional dan muncul sebelum tipe frame lainnya.

## Alur pemrosesan frame {#frame-pipeline}

```mermaid
flowchart LR
    R[Baca header 9-byte] --> D[FrameHeader.decode]
    D --> B{length ≤ MAX_FRAME_SIZE?}
    B -->|tidak| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|ya| P[Baca payload]
    P --> F[Frame.decode_payload]
    F --> M[dispatch berdasarkan varian]
```

Loop minimal:

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Dekode HPACK + langkah FSM stream + dispatch aplikasi.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Penghitungan kendali aliran + perakitan isi.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM ditangani oleh driver koneksi */ }
        }
    }
}
```

## Tipe frame (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Tipe | Heks | Tujuan | ID stream valid |
|------|------|--------|-----------------|
| `DataFrame` | 0x0 | Data aplikasi; dikendalikan alirannya | stream ≠ 0 |
| `HeadersFrame` | 0x1 | Blok header permintaan / respons | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Prioritas advisori (usang di 9113) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Menghentikan satu stream | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Parameter koneksi / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Reservasi server-push | stream ≠ 0 |
| `PingFrame` | 0x6 | Keepalive / kuar RTT | stream = 0 |
| `GoAwayFrame` | 0x7 | Penutupan koneksi secara tertib | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Kredit kendali aliran | 0 atau id stream |
| `ContinuationFrame` | 0x9 | Ekor HEADERS / PUSH_PROMISE | stream ≠ 0 |

Frame pada id stream yang salah muncul sebagai `Http2Error.ConnectionError`
dengan `ErrorCode.PROTOCOL_ERROR` — .1, `stream 0` dicadangkan
untuk frame lingkup-koneksi dan tidak dapat membawa data permintaan/respons.

## `SettingId` dan `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Nilai bawaan dan batasan {#default-values-and-bounds}

| Parameter | Nilai bawaan RFC | Batasan |
|-----------|------------------|---------|
| HEADER_TABLE_SIZE | 4096 | 32-bit tak bertanda, tanpa batas atas keras |
| ENABLE_PUSH | 1 (true) | 0 atau 1 — nilai lain apa pun adalah `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | tak terbatas | 0 menonaktifkan stream baru (sah) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; luapan adalah `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; di luar rentang adalah `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | tak terbatas | advisori — peer tetap dapat melampaui |

`Settings.apply(id, value)` melakukan pemeriksaan batasan ini dan mengembalikan
`Http2Error.ConnectionError` jika terjadi pelanggaran, sehingga peer yang berperilaku
menyimpang tidak dapat meracuni keadaan koneksi secara diam-diam. `SettingId`
yang tidak dikenal diabaikan (§6.5.2, MUST).

## HPACK {#hpack}

HPACK mengkodekan urutan medan header sebagai *representasi*:

| Bentuk | Awalan | § | Penggunaan |
|--------|--------|---|------------|
| Medan header terindeks | `0b1xxxxxxx` | 6.1 | Merujuk entri tabel statis/dinamis |
| Literal dengan pengindeksan inkremental | `0b01xxxxxx` | 6.2.1 | Keluarkan + masukkan ke tabel dinamis |
| Literal tanpa pengindeksan | `0b0000xxxx` | 6.2.2 | Keluarkan tanpa memasukkan |
| Literal tidak pernah diindeks | `0b0001xxxx` | 6.2.3 | Keluarkan; proksi harus meneruskan sebagai tidak pernah diindeks |
| Pembaruan ukuran tabel dinamis | `0b001xxxxx` | 6.3 | Perkecil / perbesar tabel dinamis decoder |

### Pasangan encoder / decoder {#encoder-decoder-pair}

Pertahankan satu encoder dan satu decoder untuk setiap arah koneksi. Di sini literal pertama masuk ke tabel dinamis. Yang kedua menggunakan representasi tidak pernah diindeks.

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);
    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

Decoder mengembalikan medan sesuai urutan kabel. Metode `name()` dan `value()` pada setiap medan meminjam teksnya. Indeks yang tidak valid menghasilkan `HpackError.InvalidIndex`.

### Penentuan ukuran tabel dinamis {#dynamic-table-sizing}

Tabel dinamis dimulai pada `DEFAULT_HEADER_TABLE_SIZE = 4096` byte.
Ketika SETTINGS peer mengiklankan `HEADER_TABLE_SIZE` yang berbeda,
decoder segera mengubah ukuran (§6.3). Encoder dapat menjadwalkan perubahan
ukuran melalui `schedule_resize(new_max)` — pemanggilan `encode` berikutnya
mengeluarkan representasi pembaruan §6.3 di depan blok header.

Setiap entri memakan biaya sebesar panjang byte nama dan nilainya ditambah 32 byte.
Penyisipan yang lebih besar dari maksimum akan mengosongkan tabel dinamis. Medan
yang berukuran berlebih tersebut tetap muncul dalam daftar header hasil dekode.

## Tabel statis (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` mengembalikan `Maybe<HpackStaticEntry>`.
Indeks 1 hingga 61 memilih entri dari `:authority` hingga
`www-authenticate`. Indeks lain apa pun menghasilkan `Maybe.None`. Baik `name()` maupun
`value()` meminjam teks statis. Dalam pencarian gabungan dengan `Http2DynamicTable.lookup`,
indeks 62 memilih entri dinamis terbaru.

## Mesin keadaan stream (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: kirim PUSH_PROMISE
    Idle --> ReservedRemote: terima PUSH_PROMISE
    Idle --> Open: kirim/terima HEADERS (tanpa END_STREAM)
    Idle --> HalfClosedLocal: kirim HEADERS + END_STREAM
    Idle --> HalfClosedRemote: terima HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: kirim HEADERS
    ReservedRemote --> HalfClosedLocal: terima HEADERS
    Open --> HalfClosedLocal: kirim END_STREAM
    Open --> HalfClosedRemote: terima END_STREAM
    HalfClosedLocal --> Closed: terima END_STREAM atau RST_STREAM
    HalfClosedRemote --> Closed: kirim END_STREAM atau RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // stream klien bernomor ganjil
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Transisi yang tidak valid muncul sebagai `StreamTransitionError.InvalidTransition
{ state, event }`; driver koneksi menerjemahkannya menjadi `RST_STREAM`
tingkat-stream dengan `PROTOCOL_ERROR` atau `GOAWAY` tingkat-koneksi
tergantung tingkat keparahannya (§5.4.1 vs §5.4.2).

### Alokasi ID stream {#stream-id-allocation}

| Peran | Paritas | Pembantu |
|-------|---------|----------|
| Diprakarsai klien | Ganjil | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Push server | Genap | `next_server_stream_id(current) -> Maybe<UInt32>` |

Keduanya mengembalikan `None` setelah ruang id 31-bit (`0x7FFFFFFF`)
habis — driver HARUS kemudian mengirim `GOAWAY` dan menutup
koneksi (RFC 7540 §5.1.1).

## Model galat {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### Konstanta `ErrorCode` (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Heks | Nama | Arti |
|------|------|------|
| 0x00 | `NO_ERROR` | Penutupan bersih |
| 0x01 | `PROTOCOL_ERROR` | Pelanggaran spesifikasi umum |
| 0x02 | `INTERNAL_ERROR` | Galat internal peer |
| 0x03 | `FLOW_CONTROL_ERROR` | Penghitungan jendela tidak konsisten |
| 0x04 | `SETTINGS_TIMEOUT` | SETTINGS ACK terlalu lama |
| 0x05 | `STREAM_CLOSED` | Menerima frame pada stream yang sudah ditutup |
| 0x06 | `FRAME_SIZE_ERROR` | Frame melebihi MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | Server menolak memproses stream — aman untuk dicoba ulang |
| 0x08 | `CANCEL` | Permintaan tidak lagi diperlukan |
| 0x09 | `COMPRESSION_ERROR` | Keadaan HPACK rusak — fatal bagi koneksi |
| 0x0A | `CONNECT_ERROR` | Terowongan metode-CONNECT gagal |
| 0x0B | `ENHANCE_YOUR_CALM` | Kendali penerimaan — kurangi laju |
| 0x0C | `INADEQUATE_SECURITY` | Parameter TLS terlalu lemah |
| 0x0D | `HTTP_1_1_REQUIRED` | Peer tidak dapat menggunakan HTTP/2 pada permintaan ini |

`connection_error(code, reason)` dan `stream_error(stream_id, code, reason)`
adalah konstruktor kanonik; keduanya membungkus kode u32 mentah ke dalam
`ErrorCode.new` dan mengkloning teks alasannya.

## Kendali aliran {#flow-control}

`INITIAL_WINDOW_SIZE` (bawaan 65535) membatasi seberapa banyak DATA yang
dapat dikirimkan setiap peer sebelum menerima `WINDOW_UPDATE`. Setiap frame DATA
mengurangi baik jendela tingkat-stream maupun jendela tingkat-koneksi; jendela
yang menjadi negatif adalah `FLOW_CONTROL_ERROR`. Lapisan frame melacak
bilangan bulat kredit mentah; orkestrasi tingkat yang lebih tinggi
(penyetelan otomatis berbasis BDP, pemrioritasan per-stream) berada di atas modul
ini dan biasanya diimplementasikan pada lapisan middleware weft.

## Ditunda {#deferred}

- Pohon prioritas RFC 7540 §5.3 penuh (dinyatakan usang pada RFC 9113 demi
  skema prioritas yang dapat diperluas yang digunakan oleh HTTP/3).
- Penyetelan otomatis jendela berbasis BDP secara otomatis (berada di driver
  koneksi, bukan lapisan kabel).
- Perekat negosiasi ALPN — `core.net.tls` menampilkan ALPN yang dipilih.

## Lihat juga {#see-also}

- [`stdlib/net/http3`](/id/docs/stdlib/net/http3/) — HTTP/3 + QPACK; berbagi
  filosofi tata letak tabel statis yang sama.
- [`stdlib/net/tls`](/id/docs/stdlib/net/tls/) — jabat tangan TLS 1.3 yang
  membawa pengidentifikasi ALPN `h2`.
- [`stdlib/compress`](/id/docs/stdlib/compress) — bodi bergaya `permessage-deflate`
  opsional berada di atas HPACK, bukan di dalamnya.
