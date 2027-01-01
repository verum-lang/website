---
sidebar_position: 3
title: "Kompresi header QPACK (RFC 9204)"
description: "Tabel statis dan dinamis, penyandian bilangan bulat berawalan, kodek Huffman, instruksi aliran enkoder dan dekoder, serta API bagian bidang."
status: partial
status_detail: "Adaptor sesi core.net.http3.qpack berstatus stable di core-tests/net/http3/qpack, dan rangkaian terperinci core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} memiliki cakupan interpreter parsial; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/id/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK mengadaptasi HPACK untuk aliran QUIC yang tiba di luar urutan pada HTTP/3. Alih-alih mengubah tabel dinamis secara sebaris di dalam blok header permintaan, QPACK mengisolasi pembaruan tabel ke aliran searah *enkoder* dan *dekoder* khusus untuk menghindari pemblokiran *head-of-line* lintas permintaan independen.

## Mulai cepat {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Cari entri statis kanonis RFC 9204 Lampiran A (:method: GET = indeks 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Sandikan dan dekode bagian bidang QPACK tanpa status (RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## Tata letak submodul (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Modul | Peran |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 Lampiran A — 99 entri statis (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Tabel dinamis berbatas-bita dengan penggusuran tertua-terlebih-dahulu yang terlacak referensinya |
| `core.net.h3.qpack.integer` | Kodek bilangan bulat berawalan (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Enkoder dan dekoder Huffman kanonis RFC 7541 Lampiran B |
| `core.net.h3.qpack.encoder` | Enkoder bagian bidang tanpa status (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Dekoder bagian bidang dan `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Kodek instruksi aliran-enkoder dan aliran-dekoder |
| `core.net.h3.qpack.session` | `QpackSession` berstatus yang mengoordinasikan penyandian dinamis (`encode_stream`) dan kedua aliran kendali |

## Bilangan bulat berawalan (§4.1.1) {#prefixed-integers-4-1-1}

Bilangan bulat dikemas ke dalam `N` bit rendah dari bita opcode, meluap ke bita kelanjutan 7-bit (bit tinggi disetel) ketika `value >= 2^N - 1`:

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

Contoh dengan awalan 5-bit:

| Nilai | Bita wire |
| ---: | --- |
| `10` | `0x0A` (opcode `0x00`) |
| `31` | `0x1F 0x00` (maks sebaris + kelanjutan nol) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (opcode `0xC0`) |

## Tabel statis dan dinamis (§3.2) {#static-and-dynamic-tables-3-2}

### Tabel statis (`static_table`) {#static-table-statictable}

99 entri tak dapat diubah (`0..=98`), termasuk `:authority` (`0`), `:path: /` (`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`), `:status: 200` (`25`), `:status: 500` (`71`), dan `user-agent` (`95`).

Gunakan `core.net.h3.qpack.static_table.get(index)` untuk membaca suatu entri. Bidang terindeks statis dengan indeks `>= 99` mengembalikan `QpackDecodeError.InvalidIndex(index)`. Meneruskan bidang terindeks dinamis ke `decode_field_section` tanpa status mengembalikan `DynamicTableNotSupported`; gunakan `QpackSession` atau `core.net.http3.qpack.QpackDecoder` untuk referensi dinamis.

### Tabel dinamis (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` menetapkan batas atas dalam bita dan dimulai pada kapasitas aktif `0`. `set_capacity` menolak nilai di atas `max_capacity` dengan `DynamicTableError.CapacityExceedsSettings`. Setiap entri memakan biaya `name.len() + value.len() + 32` bita. Penggusuran menghapus entri tak bereferensi tertua terlebih dahulu dan menolak menggusur entri yang masih memiliki referensi aliran aktif. `insert` dan `duplicate` mengembalikan `Result<UInt64, DynamicTableError>` yang membawa indeks absolut yang ditetapkan, yang dicari melalui `get_by_absolute`.

## Instruksi aliran enkoder dan dekoder (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Aliran enkoder (§4.3.1) {#encoder-stream-4-3-1}

| Bit tinggi | Instruksi | Lebar awalan |
| :---: | --- | :---: |
| `001` | Set Dynamic Table Capacity | 5 bit |
| `1T` | Insert with Name Reference (`T=1` statis, `T=0` dinamis) | 6 bit |
| `01H` | Insert with Literal Name (`H=1` Huffman) | 5 bit |
| `000` | Duplicate entri dinamis yang ada | 5 bit |

### Aliran dekoder (§4.3.2) {#decoder-stream-4-3-2}

| Bit tinggi | Instruksi | Lebar awalan |
| :---: | --- | :---: |
| `1` | Section Acknowledgement (`stream_id`) | 7 bit |
| `01` | Stream Cancellation (`stream_id`) | 6 bit |
| `00` | Insert Count Increment (`delta`) | 6 bit |

## Bagian bidang (§4.5) {#field-sections-4-5}

Setiap payload `HEADERS` atau `PUSH_PROMISE` dimulai dengan awalan 2-bidang:

```text
[Encoded Required Insert Count (8-bit prefix)]
[Sign-bit + Delta Base (7-bit prefix)]
[field lines...]
```

Blok khusus-statis dimulai dengan `0x00 0x00`. Opcode baris-bidang (`T` = statis, `N` = tak-pernah-diindeks, `H` = Huffman):

| Bit tinggi | Representasi baris bidang | Awalan |
| :---: | --- | :---: |
| `1T` | Baris bidang terindeks | 6 bit |
| `01NT` | Baris bidang literal dengan referensi nama | 4 bit |
| `001NH` | Baris bidang literal dengan nama literal | 3 bit |
| `0001` | Baris bidang terindeks, pasca-basis | 4 bit |
| `0000N` | Baris bidang literal dengan referensi nama pasca-basis | 3 bit |

Sebagai contoh, pseudo-header statis `GET https://example.com/` disandikan sebagai `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Kodek Huffman (RFC 7541 Lampiran B) {#huffman-codec-rfc-7541-appendix-b}

Nilai literal string membawa flag `H` awal dan panjang bita berawalan 7-bit (nama literal menggunakan awalan panjang 3-bit dalam baris bidang `001NHxxx` dan awalan 5-bit dalam instruksi enkoder `InsertWithLiteralName` `01Hxxxxx`). Enkoder memilih penyandian Huffman hanya bila hasilnya lebih pendek secara ketat daripada bita mentahnya. Dekoder menerima 0–7 bit `1` susulan dari padding EOS dan menolak kode EOS lengkap, padding lebih panjang dari 7 bit, atau kata kode terpotong.

:::note{title="Catatan kompilasi natif macOS"}
Interpreter melakukan round-trip penuh alfabet Huffman 256-bita. Kompilasi AOT natif macOS saat ini berhenti saat menurunkan larik kerja berukuran tetap milik dekoder.
:::

## API sesi berstatus (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

Gunakan `core.net.h3.qpack.{encode_field_section, decode_field_section}` untuk bagian tanpa status di atas `QpackHeaderField`. Untuk kompresi dinamis berstatus di atas nilai `HeaderField` HTTP/2, konstruksi `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` dengan kapasitas tabel yang dinegosiasikan dan batas aliran terblokir:

1. Panggil `encode` pada `QpackEncoder` mutable, menambahkan bagian bidang dan instruksi aliran-enkoder apa pun ke dalam penyangga keluaran terpisah.
2. Masukkan bita aliran-enkoder terurut ke `QpackDecoder.feed_encoder_stream` (instruksi parsial disangga di seluruh pemanggilan), lalu panggil `decode` dengan `stream_id` dan bagian bidang lengkap.
3. Pada `DecodeOutput.Blocked`, pertahankan bagian tersandi dan coba lagi setelah pembaruan enkoder tambahan tiba, atau panggil `cancel_stream` saat meninggalkan aliran. Melampaui batas aliran terblokir yang dinegosiasikan mengembalikan `BlockedStreamLimitExceeded`.
4. Kuras umpan balik dekoder dengan `take_decoder_stream` dan masukkan ke `feed_decoder_stream` milik peer agar referensi tabel dinamis yang masih aktif dapat dilepaskan.

## Lihat juga {#see-also}

- [Ringkasan `core.net.h3`](/id/docs/stdlib/net/http3/) — peta modul dan tabel kesesuaian.
- [Bingkai HTTP/3](/id/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE`, dan awalan aliran QPACK.
- [`core.net.http2`](/id/docs/stdlib/http2) — HPACK yang berbagi tabel Huffman RFC 7541.
