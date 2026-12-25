---
title: "core.protobuf — Kodek format kabel Protocol Buffers"
description: "Enkoder / dekoder tingkat rendah untuk format kabel Protocol Buffers kanonis (google.protobuf dari Google). Pengodean tag / varint / tetap / berbatas panjang dengan pembaca streaming Cursor dan pembantu tampilan zero-copy."
status: regression-only
locale: "id"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c78847b78dd5578a"
slug: "/id/docs/stdlib/protobuf"
---

# `core.protobuf` — Kodek format kabel Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

Enkoder / dekoder tingkat rendah untuk format kabel Protocol Buffers
kanonis. Memadai untuk membangun tata letak pesan secara manual bagi
klien dan server gRPC atau Connect, berintegrasi dengan layanan eksternal
yang berbicara protobuf, atau mengimplementasikan protokol biner ad-hoc
yang menggunakan kembali kosakata pembingkaian varint / berbatas panjang.

Pembuatan kode berbasis skema dari berkas `.proto` tidak disediakan oleh
modul ini; `core.protobuf` sengaja tetap berada di lapisan kabel (wire
layer) sehingga pemanggil dapat mengomposisikannya dengan ADT apa pun
yang mereka pilih.

## Keselarasan spesifikasi {#spec-alignment}

| Pokok | Otoritas |
|---------|-----------|
| Format kabel | [Spesifikasi Format Kabel Protocol Buffers Google](https://protobuf.dev/programming-guides/encoding/) |
| Pengodean Varint | Little-endian basis-128; MSB = bit kelanjutan |
| Pengodean bilangan bulat bertanda ZigZag | `(n << 1) ^ (n >> 31)` (32-bit), `(n << 1) ^ (n >> 63)` (64-bit) |
| Fixed32 / Fixed64 | `bitcast` IEEE 754 untuk `float` / `double`; little-endian |
| Berbatas panjang | Awalan panjang varint, lalu `len` byte mentah |
| Tipe kabel grup (3, 4) | Ditolak — khusus proto2, dihentikan oleh spesifikasi |

## Tata letak modul {#module-layout}

| Submodul | Tujuan |
|-----------|---------|
| `core.protobuf.wire` | `WireType`, kodek varint / ZigZag / tetap / berbatas panjang, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Tipe kabel {#wire-types}

| Nilai kabel | Varian | Digunakan untuk |
|------------|---------|----------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, pesan tertanam, pengulangan terkemas (packed repeat) |
| 3 | *(tidak ada varian — ditolak)* | awal grup proto2; `WireType` tidak memodelkannya, dan `WireType.from_u8` menjawab `ProtobufError.UnsupportedGroup` |
| 4 | *(tidak ada varian — ditolak)* | akhir grup proto2; seperti di atas |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Pengodean tag {#tag-encoding}

Sebuah tag adalah varint yang sama dengan `(field_number << 3) | wire_type`:

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

Nomor bidang `0` dicadangkan (pendekodean menolaknya dengan
`ProtobufError.InvalidFieldNumber(0)`).

## API Enkoder {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

Aturan:

- `write_string` / `write_bytes` menambahkan varint panjang di awal, lalu
  menambahkan byte mentah (tanpa validasi ulang UTF-8 saat menulis —
  permukaan `Text` menjamin UTF-8 berdasarkan konstruksinya).
- `write_float32` / `write_float64` memancarkan pola bit IEEE 754 melalui
  `to_bits` + `write_fixed32 / _64` — nol-aliasing, tanpa bolak-balik
  melalui `Text`.
- Mengomposisikan pesan lengkap secara ketat berupa tag-lalu-muatan:

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## Pengodean varint-bertanda ZigZag {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Diimplementasikan oleh empat pembantu murni:

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` mengomposisikan `encode_zigzag_*` dengan
`write_varint`; `read_sint32` / `read_sint64` mengomposisikan kebalikannya.

## API Dekoder (tingkat rendah) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Masing-masing mengembalikan `(decoded_value, new_pos)` sehingga pemanggil
dapat merantai pembacaan dari buffer yang sama tanpa mengelola variabel
posisi secara eksplisit. `new_pos - pos` adalah jumlah byte yang dikonsumsi.

## Pembaca streaming — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // teruskan bidang tak dikenal
    }
}
```

Referensi metode Cursor:

| Metode | Mengembalikan |
|--------|---------------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | bilangan bulat yang didekodekan |
| `read_fixed32` / `read_fixed64` | didekodekan dalam little-endian |
| `read_bool()` | `Bool` dari varint (`0` ↔ `false`, bukan nol ↔ `true`) |
| `read_string()` | `Text` tervalidasi UTF-8 (menghasilkan `InvalidUtf8` pada masukan buruk) |
| `read_bytes()` | `List<Byte>` yang dimiliki |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — tampilan zero-copy ke dalam `buf` |
| `skip(wire_type)` | melangkah melewati bidang dengan bentuk yang tidak diketahui |
| `at_end()` | `Bool` — benar ketika `pos == buf.len()` |

Bentuk `read_length_delim_view` merupakan jalur yang kritis terhadap
kinerja untuk dekoder gRPC / Connect zero-copy — pemanggil mengiris langsung
ke buffer sumber alih-alih mengalokasikan `List<Byte>` baru.

## Model galat {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| Varian | Kapan |
|---------|-------|
| `UnexpectedEof` | Pembaca mencapai akhir buffer di tengah bidang |
| `VarintOverflow` | Rantai kelanjutan varint melebihi 10 byte (batas spesifikasi) |
| `InvalidWireType { bits }` | 3 bit terbawah bukan `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | Awalan berbatas panjang > sisa buffer |
| `InvalidUtf8` | `read_string` gagal dalam validasi nilai skalar Unicode |
| `InvalidFieldNumber(0)` | Nomor bidang 0 (dicadangkan oleh spesifikasi) |
| `UnsupportedGroup` | Tipe kabel 3 atau 4 (grup proto2 yang dihentikan) |

## Catatan kinerja {#performance-notes}

- Pembacaan / penulisan varint adalah perulangan ketat yang dibatasi oleh
  10 byte (batas spesifikasi yang mencegah luapan `UInt64`).
  `VarintOverflow` terpicu jika masukan berbahaya mempertahankan bit
  kelanjutan melewati 10 byte.
- Pembacaan / penulisan lebar tetap adalah pemuatan / penyimpanan
  little-endian tunggal; pada x86-64 ini dikompilasi menjadi `MOV`
  (jalur AOT) atau memcpy 4/8-byte (interpreter).
- `read_length_delim_view` mengembalikan pasangan `(offset, len)` sehingga
  pemanggil dapat mengiris ke dalam buffer masukan tanpa penyalinan — jalur
  panas untuk gRPC zero-copy.
- Validasi UTF-8 dalam `read_string` menggunakan DFA yang sama dengan
  `core.text.text.from_utf8`; jalur cepat untuk ASCII yang valid.

## Penerusan bidang tak dikenal {#unknown-field-forwarding}

Server gRPC yang mengimplementasikan skema versi N harus meneruskan bidang
tak dikenal dari permintaan masuk tanpa perubahan ke layanan upstream.
Pemanggilan `Cursor.skip(wire_type)` melangkah melewati bidang sembarang
tanpa memeriksa muatannya — dipasangkan dengan penangkapan rentang-buffer
berjalan, ini memungkinkan pemanggil memancarkan ulang byte mentah tak
dikenal tersebut dalam respons.

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## Lihat juga {#see-also}

- [`stdlib/encoding`](/id/docs/stdlib/encoding) — kodek JSON / CBOR /
  MessagePack / Base64 / varint ketika format kabelnya bukan protobuf.
- [`stdlib/http2`](/id/docs/stdlib/http2) — transport yang ditumpangi oleh
  gRPC / Connect.
- [Panduan bahasa protobuf](https://protobuf.dev/programming-guides/proto3/)
  dari Google untuk konvensi skema `.proto`.
