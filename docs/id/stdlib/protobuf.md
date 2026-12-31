---
sidebar_position: 36
title: "core.protobuf — kodek format kawat Protocol Buffers"
description: "Enkoder format kawat Protocol Buffers tingkat rendah dan dekoder ProtobufCursor streaming dengan primitif varint, ZigZag, lebar tetap, dan berbatas panjang."
status: partial
status_detail: "core-tests/protobuf/wire berstatus stable dan core-tests/protobuf/error memiliki cakupan partial di bawah interpreter; paritas AOT natif penuh tetap dilacak."
locale: "id"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/id/docs/stdlib/protobuf"
---

# `core.protobuf` — kodek format kawat Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` menyediakan enkoder tingkat rendah dan dekoder streaming untuk
[format kawat Protocol Buffers](https://protobuf.dev/programming-guides/encoding/)
pada **Ring 5 (domain)**. Modul ini memberi Anda primitif kawat yang diperlukan
untuk membangun amplop gRPC/Connect, berinteroperasi dengan layanan protobuf
eksternal, atau membingkai protokol biner kustom tanpa menarik pembuatan kode.

Pembuatan kode dari `.proto` berbasis skema sengaja berada di luar modul ini
— komposisikan `core.protobuf` secara langsung dengan tipe Verum biasa.

## Mulai cepat: mengodekan dan mendekodekan pesan {#quick-start}

Contoh ini mengodekan pesan dengan bidang varint, bilangan bulat bertanda
ZigZag, string, dan fixed64, lalu mendekodekannya dengan `Cursor` (alias
yang diekspor ulang untuk `ProtobufCursor`) sambil melewati bidang yang tidak
dikenal:

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## Memilih primitif kawat protobuf {#choosing-a-protobuf-primitive}

| Kebutuhan | Primitif kawat | Catatan |
| --- | --- | --- |
| Bilangan bulat non-negatif, boolean, dan enum (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Varint basis-128 ringkas (1–10 byte); hindari untuk bilangan bulat negatif yang sering muncul |
| Bilangan bulat bertanda saat nilai negatif sering muncul (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Menerapkan pengodean ZigZag sehingga `-1`, `-2`, ... terkodekan dalam 1 byte alih-alih 10 byte |
| Hash 32/64-bit berlebar tetap, bitset, atau bilangan titik-ambang IEEE | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Tata letak little-endian 4 atau 8 byte konstan (`WireType.Fixed32` / `WireType.Fixed64`) |
| String UTF-8, blob byte, pesan tertanam, atau bidang berulang terkemas | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Muatan berawalan panjang yang dibatasi saat pendekodean oleh `MAX_LENGTH_DELIM` |
| Pendekodean kompatibel maju dengan bidang yang tidak dikenal | `cursor.skip(wire_type)` | Melewati nomor bidang yang tidak dikenali; menolak grup proto2 yang telah diusangkan dengan `UnsupportedGroup` |
| Berkas konfigurasi yang dapat dibaca manusia atau muatan JSON/Base64/hex | [`core.configuration`](/id/docs/stdlib/configuration) / [`core.encoding`](/id/docs/stdlib/encoding) | Pilih kodek teks/konfigurasi ketika keterbacaan tanpa skema lebih penting daripada keringkasan kawat biner |

## Tata letak modul {#module-layout}

| Modul | Ekspor |
| --- | --- |
| `core.protobuf` | Ekspor ulang akar: `WireType`, `Cursor` (alias dari `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Modul pendefinisi untuk `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`**, dan semua fungsi enkoder/dekoder. |
| `core.protobuf.error` | `ProtobufError` dan `DecodeResult<T> is Result<T, ProtobufError>`. |

## Tipe kawat dan tag {#wire-types-and-tags}

`WireType` memodelkan empat tipe kawat protobuf aktif dan menolak tag grup
proto2 yang telah diusangkan (`3` dan `4`) secara eksplisit:

| Nilai kawat | Varian `WireType` | Tipe bidang protobuf |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, pesan tertanam, bidang berulang terkemas |
| `3`, `4` | *(ditolak)* | Awal/akhir grup proto2 yang diusangkan — `WireType.from_u8` mengembalikan `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(ditolak)* | `WireType.from_u8` mengembalikan `ProtobufError.InvalidWireType(b)` |

Metode dan pembantu tag:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — menghitung `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — memancarkan `tag_value` sebagai varint

Nomor bidang `0` dicadangkan oleh spesifikasi protobuf; `read_tag` menolaknya
dengan `ProtobufError.InvalidFieldNumber(0)`.

## API enkoder {#encoder-api}

Semua enkoder menambahkan byte little-endian ke `out: &mut List<Byte>`:

| Fungsi | Tanda tangan | Pengodean kawat |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Varint tak bertanda basis-128 (1–10 byte). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | ZigZag 32-bit + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | ZigZag 64-bit + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | Bilangan bulat little-endian 4-byte. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | Bilangan bulat little-endian 8-byte. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | Pola bit `f32` IEEE 754 melalui `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | Pola bit `f64` IEEE 754 melalui `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` atau `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Panjang byte varint + byte UTF-8 mentah. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Panjang byte varint + byte mentah. |

Pembantu konversi ZigZag murni juga diekspor:

- `encode_zigzag_32(n: Int32) -> UInt32` dan `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` dan `decode_zigzag_64(n: UInt64) -> Int64`

## Fungsi dekoder tanpa status {#stateless-decoder-functions}

Setiap dekoder tingkat rendah menerima `buf: &[Byte]` dan offset byte
`pos: Int`, mengembalikan `Result<(T, Int), ProtobufError>` berisi nilai yang
didekodekan dan posisi kursor yang diperbarui:

| Fungsi | Tanda tangan | Validasi |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Dibatasi hingga 10 byte; menolak bit luapan byte ke-10 (`(b & 0x7F) > 1`) dengan `ProtobufError.VarintOverflow` sehingga pengodean non-kanonik tidak dapat mengalias nilai `UInt64`. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + dekode ZigZag 32-bit. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + dekode ZigZag 64-bit. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | Pembacaan little-endian 4-byte; `UnexpectedEof` jika kurang dari 4 byte tersisa. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Pembacaan little-endian 8-byte; `UnexpectedEof` jika kurang dari 8 byte tersisa. |

:::note{title="Belum ada pembantu read_float32 / read_float64"}
`core.protobuf.wire` menyediakan `write_float32` dan `write_float64`, tetapi
pembaca `read_float32` dan `read_float64` yang sepadan saat ini belum
disediakan. Dekodekan bidang float/double IEEE 754 dengan membaca pola bit
mentah menggunakan `read_fixed32` atau `read_fixed64` (atau
`Cursor.read_fixed32` / `Cursor.read_fixed64`) dan mengonversi bit tersebut
dalam kode pemanggil.
:::

## Pembaca streaming — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (diekspor ulang di `core.protobuf` sebagai `Cursor`) memiliki
salinan `buf: List<Byte>` dan melacak `pos: Int`. **Baik `buf` maupun `pos`
bersifat privat** — periksa kemajuan kursor melalui `position()` dan `at_end()`,
serta baca irisan tertanam melalui `read_length_delim_view()`.

```verum
// Didefinisikan di core.protobuf.wire (bidang bersifat privat):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Metode | Tanda tangan | Perilaku |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Menyalin `buf` ke dalam `List<Byte>` internal (`List.from_slice(buf)`) mulai dari `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true` bila `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Offset byte saat ini dari awal buffer. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Mendekode varint tag, memvalidasi tipe kawat, menolak nomor bidang `0`. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Membaca varint 64-bit tak bertanda. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Membaca varint bertanda ZigZag. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Membaca bilangan bulat little-endian 4-byte atau 8-byte. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Membaca varint (`0` adalah `false`, bukan nol adalah `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Memvalidasi panjang terhadap `MAX_LENGTH_DELIM` dan batas buffer, memajukan `pos`, dan mengembalikan offset `(start, len)` tanpa mengalokasikan salinan. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Membaca irisan berbatas panjang dan memvalidasi UTF-8 (`InvalidUtf8` pada byte tidak valid). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Membaca irisan berbatas panjang ke dalam `List<Byte>` milik sendiri. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Maju melewati satu bidang dari tipe kawat yang diberikan. |

### Batas keamanan masukan bermusuhan (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` bernilai **`32 * 1024 * 1024`** (32 MiB)
dan harus di-mount dari `core.protobuf.wire` (tidak diekspor ulang di root
`core.protobuf`). `read_length_delim_view` melindungi dari serangan OOM dan
luapan bilangan bulat dalam tiga lapisan:

1. Menolak panjang kawat yang melampaui `Int.MAX` (mengembalikan `LengthTooLarge` dengan `declared: -1` dan `limit: MAX_LENGTH_DELIM`).
2. Menolak panjang kawat yang melampaui `MAX_LENGTH_DELIM` sebelum alokasi apa pun (mengembalikan `LengthTooLarge`).
3. Memeriksa `pos + len` terhadap wraparound dan batas buffer (mengembalikan `InvalidLength`).

## Pesan tertanam dan penerusan bidang tak dikenal {#embedded-messages-and-unknown-field-forwarding}

Karena bidang buffer dan offset `ProtobufCursor` bersifat privat, simpan irisan
asli `wire: &[Byte]` bersama `cursor` saat mendekodekan pesan bersarang atau
mempertahankan bidang tak dikenal byte demi byte:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Dekodekan pesan berbatas panjang bersarang tanpa menyalin irisannya terlebih dahulu.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Teruskan bidang tak dikenal secara verbatim ke buffer protobuf keluar.
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## Model galat {#error-model}

`ProtobufError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`,
dan `DecodeResult<T>` adalah `Result<T, ProtobufError>`:

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| Varian | Payload | Kapan dikembalikan |
| --- | --- | --- |
| `UnexpectedEof` | *(tidak ada)* | Masukan berakhir di tengah tag, varint, atau bidang lebar tetap. |
| `VarintOverflow` | *(tidak ada)* | Varint melampaui 10 byte atau membawa bit tinggi tidak valid pada byte ke-10. |
| `InvalidWireType` | `(UInt8)` | 3 bit rendah tag berada di luar `{0, 1, 2, 3, 4, 5}` (khususnya `6` atau `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | Payload berbatas panjang melampaui byte buffer yang tersisa. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | Panjang yang dideklarasikan melampaui `MAX_LENGTH_DELIM` (32 MiB) atau `Int.MAX`. |
| `InvalidUtf8` | *(tidak ada)* | `read_string` menemui byte UTF-8 tidak valid. |
| `InvalidFieldNumber` | `(UInt64)` | Tag terdekode ke nomor bidang tercadang `0`. |
| `UnsupportedGroup` | *(tidak ada)* | Tipe kawat grup proto2 yang diusangkan `3` atau `4`. |

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Ekspor ulang root saja. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — varian `ProtobufError`, matriks kesetaraan, `Display`, dan `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, varint 10-byte kanonik, ZigZag, lebar tetap, `ProtobufCursor`, `MAX_LENGTH_DELIM`, dan `skip` di bawah interpreter. |

## Lihat juga {#see-also}

- [`core.encoding`](/id/docs/stdlib/encoding) — JSON, Base64, hex, dan kodek varint mandiri.
- [`core.net` / HTTP/2](/id/docs/stdlib/http2) — pembingkaian HTTP/2 yang digunakan di bawah gRPC dan Connect.
- [`core.compress`](/id/docs/stdlib/compress) — kompresi pesan gzip dan Zstd.
