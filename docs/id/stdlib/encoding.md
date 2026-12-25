---
title: encoding
description: Pengodean dan serialisasi data (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)
status: regression-only
locale: "id"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/id/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Lapisan 4.7 — Pengodean dan serialisasi data**

Pengode dan pendekode dalam Verum murni untuk setiap format kawat yang umumnya dibutuhkan kode produksi. Modul ini mencakup pengodean tekstual (JSON, Base64/32/58, hex, PEM), format kawat biner (CBOR, MessagePack, DER, varint), dan sub-format "kanonik" / "pointer" yang krusial bagi interoperabilitas di atasnya.

## Submodul {#submodules}

| Submodul | Tujuan | Referensi |
|-----------|---------|-----------|
| `encoding.json` | Penguraian JSON ke `JsonValue` dan serialisasi | RFC 8259 |
| `encoding.jsonb` | Amplop JSON biner berawalan versi | `core.encoding.jsonb` |
| `encoding.value` | Konversi antara JSON dan tipe `Value` bersama | `core.encoding.value` |
| `encoding.jcs` | Skema Kanonikalisasi JSON (deterministik untuk penandatanganan) | RFC 8785 |
| `encoding.json_pointer` | Sintaksis jalur untuk pencarian sub-nilai JSON | RFC 6901 |
| `encoding.json_patch` | Transformasi dokumen JSON Patch | RFC 6902 |
| `encoding.bson` | Kodek dokumen JSON biner | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Pengode/pendekode biner MessagePack | spec.md |
| `encoding.base64` | Base64 (+ varian ramah-URL) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (peka-huruf-besar-kecil tidak berlaku, validasi bit sisa) | RFC 4648 §6 |
| `encoding.base58` | Base58 bergaya Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Pengode + pendekode hex huruf kecil | RFC 4648 §8 |
| `encoding.pem` | Amplop tekstual PEM untuk blob DER | RFC 7468 |
| `encoding.varint` | Varint 1–9 byte SQLite dan varint 1/2/4/8-byte QUIC | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules | X.690 |

**LEB128** (bergaya Protocol Buffers, little-endian) berada bersama format kawatnya di `core.protobuf.wire` alih-alih diduplikasi di sini.

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` mengimplementasikan `PartialEq`. Array membandingkan elemen demi elemen secara berurutan. Objek membandingkan kunci dan nilai yang sesuai, terlepas dari urutan penyisipan. String membandingkan berdasarkan konten Unicode-nya. Operasi `test` pada JSON Patch menggunakan perbandingan yang sama. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` dan `JsonFloat` bernilai sama ketika keduanya merepresentasikan angka yang sama. Misalnya, bilangan bulat `9007199254740993` berbeda dengan nilai binary64 `9007199254740992.0`. `JsonFloat(Float.nan())` yang dibangun secara langsung tidak bernilai sama dengan dirinya sendiri, termasuk di dalam array atau objek. Kode generik yang membandingkan nilai JSON dapat mensyaratkan `PartialEq`.

`parse` membaca dokumen lengkap dan menolak konten di belakang, komentar, koma di akhir, serta string bertanda kutip tunggal. Kunci objek yang berulang mempertahankan nilai terakhir. `decode` adalah alias untuk `parse`; `encode` adalah alias untuk `stringify`.

`parse_strict` menambahkan batas byte yang diberikan pemanggil dan menolak kunci terdekode yang berulang dengan `DuplicateKey`, termasuk ejaan seperti `"name"` dan `"\u006eame"` dalam objek yang sama. Aturan tersebut berlaku untuk objek bersarang; kunci yang sama dalam objek terpisah diperbolehkan. Batas tersebut menghitung seluruh sumber UTF-8, termasuk spasi putih dan karakter escape, sebelum membangun string atau wadah JSON. Dokumen yang terlalu besar mengembalikan `DocumentTooLarge`; batas negatif mengembalikan `InvalidLimit`. Batas nol tidak menerima dokumen yang tidak kosong.

Kedua pengurai dokumen lengkap tetap mempertahankan batas penumpukan bersarang, string, dan koleksi milik pengurai. `parse_value` membaca satu nilai dan mengizinkan konten di belakang, tetapi tidak mengembalikan sisa input maupun offset. Ia bukan pengurai peristiwa inkremental.

Penguraian membangun pohon nilai yang dimiliki. String menggunakan penyimpanan `Text`; array dan objek menggunakan penyimpanan `List` dan `Map`. Pengurai tidak memiliki jaminan bebas-alokasi. Hasilnya selalu berupa `JsonValue`: anotasi rekaman atau `@derive(Deserialize)` tidak mengubah tipe kembalian pengurai. Lihat [buku resep JSON](/id/docs/cookbook/json) untuk validasi bidang secara eksplisit.

`decode_bytes` membangun teks dengan `Text.from_utf8_lossy` sebelum memanggil `parse`. Ketika UTF-8 yang tidak valid harus ditolak, validasi byte dengan `Text.from_utf8` dan tangani kesalahan tersebut sebelum memanggil `parse_strict`.

`stringify` membangun keluaran ringkas dalam sebuah `Text`; `stringify_pretty` menggunakan indentasi tetap dua spasi. Keduanya tidak menerima sink penulis maupun opsi pemformatan. Anggota objek mengikuti urutan iterasi peta, tanpa pengurutan kunci kanonik. Periksa keterhinggaan nilai floating-point sebelum serialisasi; penserialisasi mengembalikan `Text`, tanpa hasil kesalahan validasi.

`JsonError` mengekspos `kind`, `message`, `line`, `column`, dan `byte_offset`. Baris dan kolom pengurai dimulai dari satu. Kolom menghitung byte UTF-8 sejak awal barisnya. Offset byte dimulai dari nol dan dihitung dari awal seluruh input. Diagnostik kunci duplikat menunjuk ke tanda kutip pembuka dari kunci yang berulang. Kesalahan pada akhir input dapat memiliki offset yang sama dengan panjang input.

Pemanggil dapat membangun dan memperbarui rekaman diagnostik ini. Validasi bidang aplikasi dapat menggunakan diagnostik terpisah untuk aturannya sendiri. Tanda tangan publik dan perilaku pengurai didefinisikan dalam [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` mengonversi objek JSON menjadi entri `VMap` sesuai urutan iterasi peta sumber. Objek dan array bersarang mempertahankan isinya. `to_json(&value)` mengembalikan `Result` dan melaporkan kesalahan konversi untuk byte, UUID, nilai decimal128, stempel waktu, dan nilai ekstensi.

Jika sebuah `VMap` mengulang nama objek, `to_json` mengembalikan `CeDuplicateMapKey(name)`. Fungsi `encode_value` pada JSONB membawa kesalahan ini di dalam `JbeBadValue`. `to_json_lossy` mempertahankan nilai terakhir untuk setiap nama yang berulang. `to_json_lossy(&value)` merepresentasikan stempel waktu sebagai milidetik bilangan bulat. Ia menulis data biner sebagai heksadesimal huruf kecil dengan awalan `bytes:`, `uuid:`, `decimal:`, atau `ext(tag):`. Misalnya, byte `[0_u8, 15_u8, 160_u8, 255_u8]` menghasilkan string JSON `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // alfabet ramah-URL §5
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

Pengode bawaan memancarkan pengisi `=`. Varian ramah-URL menggunakan `-_` alih-alih `+/` dan menghilangkan pengisi (ramah web).

### Kanonisitas {#canonicality}

Kedua pendekode menegakkan aturan bit-sisa RFC 4648 §3.5: bit rendah yang tidak terpakai pada karakter terakhir harus bernilai nol. Keduanya juga menolak bentuk pengisi non-kanonik — beberapa input berbeda yang terdekode menjadi byte yang sama merupakan permukaan malleability bagi pemeriksaan kesetaraan JWT / token kapabilitas, sehingga pendekode memperlakukan pengisi non-kanonik sebagai `Base64Error.InvalidPadding`:

| `n % 4` | `decode` standar | `decode_url` ramah-URL |
|---------|-------------------|------------------------|
| 0 | diterima (blok penuh) | diterima |
| 1 | `InvalidLength` | `InvalidLength` (ekor menggantung) |
| 2 | memerlukan `==` (`AABB==`); menolak `AA` | menerima `AA` (tanpa pengisi) **atau** `AA==`; menolak `AA=` (bentuk tengah) |
| 3 | memerlukan `=` (`AAA=`); menolak `AAA` | menerima `AAA` (tanpa pengisi) **atau** `AAA=`; menolak `AAA==` |

Input ramah-URL dengan bentuk pengisi yang salah (seperti `AA=` atau `AAA==`) ditolak dengan `InvalidPadding`.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // huruf kecil
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Pendekode tidak peka huruf besar-kecil, pengode huruf kecil (sesuai RFC 4648 §8).

## `varint` — bergaya SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Bentuk big-endian 1–9 byte yang digunakan di seluruh format berkas SQLite (lihat [sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html) di bawah "Varint"). Byte 1–8 membawa 7 bit data + bit kelanjutan pada MSB; byte 9 (jika ada) menampung 8 bit sisanya tanpa kelanjutan. Seluruh rentang i64 bertanda tercakup — nilai negatif menggunakan bentuk 9-byte karena bit teratasnya selalu disetel, tidak seperti LEB128 yang melakukan zig-zag terlebih dahulu.

Kesalahan (`VarintErrorKind`):

| Jenis | Kapan |
|------|------|
| `Truncated` | Buffer input berakhir di tengah varint atau sebelum byte 9 |
| `Overflow` | Dicadangkan untuk ekstensi di masa mendatang; tidak ada input i64 yang memicunya |

## `jcs` — Skema Kanonikalisasi JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` mensyaratkan nama anggota JSON yang unik. Kunci yang berulang ditolak bahkan ketika salah satu ejaan menggunakan escape Unicode. Objek kanonik mengurutkan nama anggotanya berdasarkan unit kode UTF-16, termasuk objek bersarang.

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

Serialisasi JSON deterministik yang dibutuhkan oleh alur kerja penandatanganan — keluaran yang identik per byte terlepas dari urutan penyisipan kunci peta sehingga penanda tangan dan pemverifikasi menghasilkan input yang sama.

| Aturan | §   | Efek |
| ---- | --- | ------ |
| Kunci diurutkan berdasarkan unit kode UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Tanpa spasi putih | 3.2.4 | bentuk ringkas |
| Float bernilai bilangan bulat diciutkan | 3.2.2.1 | `1.0` → `1` |
| Escape string minimal | 3.2.1 | hanya `"`, `\`, U+0000..U+001F |

Digunakan oleh JWS-on-JSON, W3C Verifiable Credentials, DID, peristiwa ruang Matrix, dan manifes build yang ditandatangani.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Karakter bidang astral (U+10000+) didekodekan ke dalam pasangan pengganti UTF-16 sebelum perbandingan sehingga urutan pengurutan sesuai dengan bentuk `JSON.stringify(sorted)` yang digunakan oleh implementasi JCS lainnya. Nilai `NaN` / ±Inf mengembalikan `UnsupportedValue` — JSON tidak dapat merepresentasikannya.


## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Sintaksis jalur untuk merujuk sub-nilai tertentu di dalam dokumen JSON. Blok penyusun di balik JSON Patch (RFC 6902), OpenAPI `$ref`, penelusuran JSON Schema, dan transformasi operasional CRDT.

| Token | Contoh | Arti |
| ----- | ------- | ------- |
| `""` | akar | seluruh dokumen |
| `"/foo"` | `document["foo"]` | properti berdasarkan nama |
| `"/foo/0"` | `document["foo"][0]` | indeks array |
| `"/a~1b"` | `document["a/b"]` | `/` di-escape |
| `"/m~0n"` | `document["m~n"]` | `~` di-escape |

API pembangun untuk konstruksi terprogram:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` mengembalikan `Maybe.Some(Int)` untuk kedua tipe utama bilangan bulat CBOR ketika nilai terdekode muat dalam `Int`. Tipe nilai lain dan bilangan bulat di luar rentang mengembalikan `Maybe.None`. Payload bilangan bulat negatif bernilai nol merepresentasikan −1.

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Format biner ringkas yang mendeskripsikan dirinya sendiri, digunakan oleh COSE (RFC 9052), CWT (RFC 8392), atestasi WebAuthn, payload IoT / CoAP, serta header cache-disk stdlib Verum sendiri.

Cakupan tipe: bilangan bulat tak bertanda/bertanda, string byte, string teks, array, peta, nilai bertag, bool/null/undefined, float presisi setengah/tunggal/ganda. Pendekode menerima bentuk panjang tetap maupun panjang tak tentu; pengode hanya memancarkan panjang tetap (sesuai rekomendasi §4.1). Payload f16/f32 diperlebar menjadi f64 melalui konversi manual tepat-bit — tanpa dependensi intrinsik float-cast.

String teks yang salah bentuk mengembalikan `CborError.InvalidUtf8`. Setiap potongan dari string teks berpanjang tak tentu harus berisi skalar Unicode yang lengkap. Memecah byte dari satu skalar di antara dua potongan juga mengembalikan kesalahan ini.

`encode_canonical` mengurutkan kunci peta berdasarkan urutan leksikografis byte terkode untuk penandatanganan deterministik (bentuk yang disyaratkan oleh COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Alternatif biner untuk JSON yang digunakan oleh Redis RESP3, adaptor MySQL Pinterest, PyPy, serta pustaka msgpack Erlang / Ruby / Python. Cakupan tipe penuh: nil / bool / int (rentang u64 / i64 dengan pengodean wadah terkecil) / float32 / float64 / str / bin / array / map / ext. Pengode otomatis memilih bentuk kawat yang paling ringkas untuk setiap nilai; pendekode menangani setiap varian panjang tetap + 8/16/32.

Penumpukan bersarang dibatasi pada `MAX_MSGPACK_NESTING = 128`; input patologis mengembalikan `NestingTooDeep` alih-alih meluapkan tumpukan. Byte sisa di belakang setelah nilai lengkap mengembalikan `TrailingBytes` — tidak ada penguraian parsial diam-diam.

Pendekodean payload string yang salah bentuk mengembalikan `MsgPackError.InvalidUtf8`. Payload biner mempertahankan byte sembarang, termasuk 0xFF.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 alfabet standar
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 alfabet ExtendedHex
};
```

Alfabet standar `A-Z` + `2-7`, tidak peka huruf besar-kecil saat pendekodean, diberi pengisi `=` hingga kelipatan 8 karakter. Alfabet ExtendedHex `0-9` + `A-V` (digunakan oleh nama pemilik ter-hash NSEC3 — mempertahankan urutan pengurutan terhadap byte dasarnya).

### Kanonisitas {#canonicality-1}

Validasi bit sisa: bit rendah yang tidak terpakai pada kuintet terakhir HARUS nol (non-nol → `TrailingBits`). Di atas itu, pendekode menolak jumlah pengisi non-kanonik. RFC 4648 §6 menetapkan `pad ∈ {0, 1, 3, 4, 6}` (mengodekan 5 / 4 / 3 / 2 / 1 byte); jumlah lainnya akan memungkinkan penyerang memalsukan beberapa pengodean berbeda dari rahasia TOTP / alamat onion yang sama dengan mengubah karakter nyata yang tidak terpakai. Pendekode memunculkan hal tersebut sebagai `Base32Error.InvalidLength(pad)`:

| pad | Valid | Byte yang dikodekan |
|-----|-------|---------------|
| 0 | ya | 5 (blok penuh) |
| 1 | ya | 4 |
| 2 | **tidak** | non-kanonik |
| 3 | ya | 3 |
| 4 | ya | 2 |
| 5 | **tidak** | non-kanonik |
| 6 | ya | 1 |
| 7, 8 | **tidak** | non-kanonik |

`decode_no_pad` / `decode_hex_no_pad` menerima input bergaya kode QR yang menghilangkan pengisi — digunakan untuk berbagi rahasia TOTP (Google Authenticator). Pengisi yang disintesis selalu jatuh ke himpunan kanonik, sehingga gerbang yang sama berlaku.

## `base58` — bergaya Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Alfabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` (menghilangkan `0`, `O`, `I`, `l` untuk menghindari kebingungan manusia saat salin-tempel). Byte awalan nol dipetakan ke `1` di depan (aturan klasik Bitcoin). `encode_check` / `decode_check` menambahkan akhiran SHA-256 ganda 4-byte — pembalikan satu karakter memiliki probabilitas 2^-32 untuk lolos.

Digunakan oleh alamat warisan Bitcoin (P2PKH / P2SH), kunci publik Solana, Stellar StrKey, CID IPFS v0, dan subalamat Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` mengodekan dan mendekodekan blok berlabel. Setiap `PemBlock` mengekspos labelnya dan byte yang didekodekan. `encode_block` dan `encode_bundle` membungkus Base64 pada 64 karakter.

`decode_all` memvalidasi bundel dan mengembalikan setiap blok sesuai urutan input. `decode_one` juga memvalidasi bundel dan mengembalikan blok pertamanya. Untuk pembacaan inkremental, buat `PemReader` dengan `PemReader.new(&text)`. Setiap panggilan ke `next_block()` mengembalikan sebuah blok, akhir input, atau `PemError`. Pembaca melewati teks pembuka dan memeriksa pencocokan label, data Base64, serta batas ukuran saat membaca setiap blok.

## `der` {#der}

`DerReader.peek_tag()` mengembalikan tag ASN.1 berikutnya dan mempertahankan kursor. `read_tag_length()` mengembalikan tag serta panjang payload dan memajukan ke byte payload pertama. Literal `Tag` memiliki tiga bidang publik. `class_` menampung `TagClass`, `constructed` adalah bit terkonstruksi, dan `number` adalah nomor tag `UInt32` yang didekodekan.

`DerReader.new(input)` menyalin irisan input ke dalam daftar byte yang dimiliki. Gunakan `position()` untuk mengamati offset byte pembaca saat ini. Pengurai di modul lain dapat membangun rekaman `DerError` dengan `kind`, `position`, dan `message`, lalu membaca bidang-bidang ini ketika pendekode mengembalikan kesalahan.

`read_utc_time()` dan `read_generalized_time()` memeriksa tanggal Gregorian, waktu dalam sehari, dan penanda UTC akhir. `DerTime` yang terurai mengekspos `unix_seconds()`. Tahun UTCTime 50 hingga 99 merujuk pada 1950–1999, dan tahun 00 hingga 49 merujuk pada 2000–2049. Tanggal sebelum 1970 menghasilkan stempel waktu Unix negatif. Pemanggil X.509 dapat menggunakan `CertValidity.unix_bounds()` untuk membaca kedua titik akhir inklusif.

`DerReader.skip_element()` mengonsumsi satu tag, panjang, dan payload lengkap. Elemen yang terpotong mengembalikan `DerError`. `BitString` yang didekodekan memiliki metode `into_parts()` yang mengembalikan byte-nya dan jumlah bit tidak terpakai pada byte terakhir.

## Contoh — bolak-balik JSON {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Contoh — pengodean token pembawa {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
