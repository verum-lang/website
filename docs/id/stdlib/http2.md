---
sidebar_position: 37
title: "core.net.http2 — HTTP/2 RFC 7540 + HPACK RFC 7541"
description: "Protokol kawat HTTP/2 murni-Verum (lapisan frame, SETTINGS, FSM stream) dan kompresi header HPACK (tabel statis/dinamis, Huffman, bentuk literal). Substrat untuk klien, server, atau proksi HTTP/2 apa pun."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus di seluruh 8 submodul dalam core-tests/net/http2: error, hpack, static_table, dan stream berstatus stable, sementara rangkaian payung, frame, settings, dan huffman memiliki cakupan partial; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/id/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementasi murni-Verum atas HTTP/2 (RFC 7540 / RFC 9113) dan format
kompresi header pasangannya HPACK (RFC 7541), ditempatkan di **Ring 5 — domain**
dalam `core/rings.toml`. `core.net.http2` menyediakan primitif tingkat kawat —
enkode/dekode frame, enkoder/dekoder HPACK, validasi SETTINGS, dan mesin
keadaan berhingga per-stream — yang menjadi dasar penyusunan klien, server, atau
proksi transparan HTTP/2.

## Memilih komponen HTTP/2 {#choosing-an-http2-component}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Mengurai atau menserialisasi header 9-byte dan frame bertipe (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Menegosiasikan batas koneksi dan memvalidasi batas RFC §6.5.2 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Mengompresi dan mendekompresi blok header dengan tabel statis/dinamis | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Melacak transisi siklus hidup stream RFC §5.1 dan mengalokasikan ID stream | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Kodek Huffman bersama atau tabel header statis 61-entri (juga dipakai ulang oleh QPACK) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Jaringan tingkat lebih tinggi, transport QUIC/HTTP/3, atau bidang kendali service-mesh | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3), atau [`core.mesh`](./mesh) | Modul jaringan / service-mesh saudara |

## Keselarasan spesifikasi {#spec-alignment}

| Spesifikasi | Judul | Cakupan |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Lapisan frame, SETTINGS, FSM stream, GOAWAY, kode galat |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Tabel statis (§A), tabel dinamis, Huffman (§B), kodek bilangan bulat (§5.1), bentuk literal (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (menggantikan 7540) | Klarifikasi diteruskan; pohon prioritas stream yang diusangkan tidak diimplementasikan |

## Tata letak modul {#module-layout}

| Submodul | Tujuan |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (magic 24-byte) dan ekspor ulang untuk tipe pembingkaian inti, SETTINGS, enkoder/dekoder HPACK, FSM stream, dan tipe galat (mount submodul secara langsung untuk `StreamEvent`, `PriorityData`, konstanta settings, `Http2DynamicTable`, `huffman`, dan `static_table`) |
| `core.net.http2.error` | Varian bertag-cakupan `Http2Error`, `ErrorCode` dengan seluruh 14 konstanta RFC §7, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, ADT bertipe `Http2Frame`, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, nilai bawaan RFC §6.5.2, pemeriksaan batas `apply` |
| `core.net.http2.huffman` | Pengkodean Huffman Lampiran B RFC 7541 dan pendekodean terbatas yang dibagikan oleh HPACK dan QPACK |
| `core.net.http2.static_table` | Tabel statis HPACK 61-entri (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, pengalokasi ID stream |

## Mulai cepat {#quick-start}

Enkode dan dekode blok header HPACK HTTP/2 serta majukan mesin keadaan stream klien dari `Idle` ke `Closed`:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## Pembuka koneksi {#connection-preface}

Setiap koneksi HTTP/2 dibuka dengan klien mengirimkan tepat 24 byte ini
(RFC 9113 §3.4) segera setelah TLS hasil negosiasi ALPN (`h2`) selesai:

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// Pada TcpStream gunakan write_all_bytes(&PREFACE).await (TlsStream mengekspos async write_all).
// Pembantu read_exact_24 membaca 24 byte dari transpor dan memetakan galat I/O ke Http2Error.IoFailure.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

Setelah pembuka, setiap peer mengirim frame `SETTINGS`; frame `SETTINGS`
bersifat wajib dan muncul sebelum jenis frame lainnya.

## Alur frame {#frame-pipeline}

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

Perulangan frame minimal (di mana `read_exact_9`, `read_exact_owned`, dan `send_settings_ack` adalah pembantu transpor yang memetakan galat I/O ke `Http2Error.IoFailure`):

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Dekode HPACK + langkah StreamFsm + dispatch aplikasi.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Akuntansi kontrol aliran + perakitan badan.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## Jenis frame (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| Varian `Http2Frame` | Byte kawat `FrameType` | Tujuan | ID stream valid |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Payload aplikasi; dikontrol alirannya | stream ≠ 0 |
| `HeadersFrame` | `0x1` | Fragmen blok header permintaan / respons | stream ≠ 0 |
| `PriorityFrame` | `0x2` | Prioritas anjuran (diusangkan di RFC 9113) | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | Mengakhiri satu stream | stream ≠ 0 |
| `SettingsFrame` | `0x4` | Parameter koneksi atau ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | Reservasi server-push | stream ≠ 0 |
| `PingFrame` | `0x6` | Keepalive / probe RTT (8 byte opak) | stream = 0 |
| `GoAwayFrame` | `0x7` | Pemadaman koneksi secara halus | stream = 0 |
| `WindowUpdateFrame` | `0x8` | Penambahan kredit kontrol aliran | 0 atau ID stream |
| `ContinuationFrame` | `0x9` | Fragmen lanjutan `HEADERS` / `PUSH_PROMISE` | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | Frame ekstensi tak dikenal yang dipertahankan mentah | ID 31-bit valid mana pun |

Frame yang tiba pada ID stream yang salah muncul sebagai
`Http2Error.ConnectionError` dengan `ErrorCode.PROTOCOL_ERROR` — menurut
RFC 9113 §5.1, `stream 0` dicadangkan untuk frame bercakupan-koneksi dan tidak
dapat membawa data permintaan atau respons.
`Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` memvalidasi ID stream, batas
payload, dan dependensi prioritas sebelum menambahkan byte ke `out`.

## `SettingId` dan `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Nilai bawaan dan batas {#default-values-and-bounds}

| Parameter | Bawaan RFC | Batas yang ditegakkan oleh `Settings.apply` |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | 32-bit tak bertanda, tanpa batas atas keras |
| `ENABLE_PUSH` | `1` (`true`) | `0` atau `1` — nilai lain mengembalikan `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (tak terbatas) | `0` menonaktifkan stream baru (sah) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); luapan mengembalikan `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) hingga `16777215` (`2²⁴ − 1`); di luar rentang mengembalikan `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (tak terbatas) | Bersifat anjuran — peer tetap boleh mengirim daftar lebih besar |

`Settings.apply(id, value)` melakukan pemeriksaan batas ini dan mengembalikan
`Http2Error.ConnectionError` pada pelanggaran sehingga peer yang berperilaku
buruk tidak dapat meracuni status koneksi secara diam-diam. Nilai `SettingId`
tak dikenal diabaikan sesuai RFC 9113 §6.5.2.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK mengodekan barisan bidang header sebagai representasi kawat:

| Bentuk | Prefiks | Bagian RFC 7541 | Penggunaan |
| --- | --- | --- | --- |
| Bidang header terindeks | `0b1xxxxxxx` | §6.1 | Merujuk entri tabel statis atau dinamis |
| Literal dengan pengindeksan inkremental | `0b01xxxxxx` | §6.2.1 | Memancarkan dan menyisipkan ke tabel dinamis |
| Literal tanpa pengindeksan | `0b0000xxxx` | §6.2.2 | Memancarkan tanpa menyisipkan |
| Literal tidak pernah diindeks | `0b0001xxxx` | §6.2.3 | Memancarkan; proksi harus mempertahankan pengodean tidak-pernah-diindeks (untuk rahasia) |
| Pembaruan ukuran tabel dinamis | `0b001xxxxx` | §6.3 | Menyusutkan atau menumbuhkan tabel dinamis dekoder |

### Pasangan enkoder / dekoder {#encoder-decoder-pair}

Pertahankan satu `HpackEncoder` dan satu `HpackDecoder` per arah koneksi.
Dalam contoh di bawah, header pertama masuk ke tabel dinamis sedangkan yang
kedua menggunakan representasi tidak pernah diindeks:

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

Dekoder mengembalikan bidang sesuai urutan kawat. `name()` dan `value()`
masing-masing bidang meminjam teksnya. Indeks tidak valid menghasilkan
`HpackError.InvalidIndex`.

### Pengukuran tabel dinamis {#dynamic-table-sizing}

Tabel dinamis dimulai pada `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` byte. Memanggil `decoder.set_max_table_size(size)` memperbarui batas atas yang diizinkan dan langsung menyusutkan tabel ketika `size` lebih kecil dari batas tabel saat ini; pertumbuhan ukuran tabel aktif terjadi ketika peer memancarkan instruksi pembaruan ukuran tabel dinamis §6.3 dalam blok header. Enkoder menjadwalkan pengubahan ukuran melalui `schedule_resize(new_max)`, memancarkan pembaruan ukuran §6.3 sebelum blok header terkode berikutnya.

Setiap entri memerlukan `name.len() + value.len() + 32` byte. Menyisipkan entri
yang lebih besar dari ukuran maksimum saat ini membersihkan tabel dinamis
sambil tetap memancarkan bidang header yang didekodekan.

### Kodek Huffman (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` mengekspos pengkodean string Huffman RFC 7541 §5.2 / Lampiran B dan pendekodean terbatas (dibagikan bersama `core.net.h3` QPACK):

| Fungsi / Tipe | Tanda tangan / Varian | Semantik |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Menambahkan satu string terkode Huffman dengan padding EOS ke `out` |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Panjang byte terkode yang tepat termasuk padding awalan EOS di akhir |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Menambahkan hingga `max_output` oktet terdekode dan mengembalikan jumlah byte yang ditambahkan; membiarkan `out` tidak berubah saat galat |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Menolak padding non-EOS atau `> 7`-bit, simbol EOS eksplisit, dan keluaran yang melebihi `max_output` (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Tabel statis (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` mengembalikan
`Maybe<HpackStaticEntry>`. Indeks `1` hingga `61` memilih entri Lampiran A
RFC 7541 dari `:authority` hingga `www-authenticate`; indeks lain menghasilkan
`Maybe.None`. Baik `name()` maupun `value()` meminjam teks statis. Dalam
pencarian gabungan dengan `Http2DynamicTable.lookup`, indeks `62` memilih
entri dinamis terbaru.

## Mesin keadaan stream (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // stream klien bernomor ganjil
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

Transisi tidak valid muncul sebagai
`StreamTransitionError.InvalidTransition { state, event }`; driver koneksi
menerjemahkannya menjadi `RST_STREAM` tingkat stream dengan `PROTOCOL_ERROR`
atau `GOAWAY` tingkat koneksi bergantung pada keparahannya (RFC 9113 §5.4).

### Alokasi ID stream {#stream-id-allocation}

| Peran | Paritas | Pembantu |
| --- | --- | --- |
| Diprakarsai klien | Ganjil | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Server push | Genap | `next_server_stream_id(current) -> Maybe<UInt32>` |

Keduanya mengembalikan `Maybe.None` setelah ruang ID 31-bit (`0x7FFFFFFF`)
habis — driver HARUS kemudian mengirim `GOAWAY` dan menutup koneksi
(RFC 9113 §5.1.1).

## Model galat (`core.net.http2.error`) {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### Konstanta `ErrorCode` (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Hex | Konstanta | Arti |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Pemadaman bersih |
| `0x01` | `PROTOCOL_ERROR` | Pelanggaran protokol umum |
| `0x02` | `INTERNAL_ERROR` | Galat internal peer |
| `0x03` | `FLOW_CONTROL_ERROR` | Akuntansi jendela tidak konsisten |
| `0x04` | `SETTINGS_TIMEOUT` | ACK `SETTINGS` memakan waktu terlalu lama |
| `0x05` | `STREAM_CLOSED` | Frame diterima pada stream yang sudah tertutup |
| `0x06` | `FRAME_SIZE_ERROR` | Frame melampaui `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | Server menolak memproses stream — aman untuk dicoba ulang |
| `0x08` | `CANCEL` | Permintaan tidak lagi diperlukan |
| `0x09` | `COMPRESSION_ERROR` | Status HPACK rusak — fatal bagi koneksi |
| `0x0A` | `CONNECT_ERROR` | Terowongan `CONNECT` gagal |
| `0x0B` | `ENHANCE_YOUR_CALM` | Kontrol admisi — perlambat (juga dipasangkan dengan `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | Parameter TLS terlalu lemah |
| `0x0D` | `HTTP_1_1_REQUIRED` | Peer tidak dapat berbicara HTTP/2 pada permintaan ini |

`connection_error(code, reason)` dan `stream_error(stream_id, code, reason)`
membangun nilai `ConnectionError` dan `StreamError` dengan membungkus kode
`UInt32` mentah dalam `ErrorCode.new` dan mengkloning `reason`.

## Kontrol aliran {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) membatasi seberapa banyak `DATA` yang
boleh dikirim setiap peer sebelum menerima `WINDOW_UPDATE`. Setiap frame
`DATA` mengurangi jendela tingkat stream maupun tingkat koneksi; jendela negatif
adalah `FLOW_CONTROL_ERROR`. Lapisan kawat melacak dan memvalidasi primitif
frame; penyesuaian otomatis jendela berbasis BDP dan penjadwalan per-stream
berada di lapisan driver koneksi (seperti `core.net.weft.http2`).

## Keterbatasan yang diketahui {#known-limitations}

- Pohon dependensi prioritas RFC 7540 §5.3 tidak diimplementasikan (diusangkan di RFC 9113 demi extensible priorities).
- Penyesuaian otomatis jendela BDP dan multipleksing koneksi penuh berada di atas modul lapisan kawat ini.
- Negosiasi ALPN (`h2`) ditangani oleh `core.net.tls` dan diteruskan ke driver HTTP/2.

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `core.net.http2` (payung) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## Lihat juga {#see-also}

- [`core.net.http3` / `core.net.h3`](/id/docs/stdlib/net/http3/) — HTTP/3 + QPACK yang berbagi tabel Huffman dan model tabel statis.
- [`core.net.tls13`](/id/docs/stdlib/net/tls/) — jabat tangan TLS 1.3 yang menegosiasikan pengenal ALPN `h2`.
- [`core.net.weft`](/id/docs/stdlib/net/weft/overview) — kerangka kerja server HTTP yang mengintegrasikan koneksi HTTP/2.
- [`core.compress`](/id/docs/stdlib/compress) — kompresi payload berada di atas pembingkaian HTTP/2, bukan di dalam HPACK.
