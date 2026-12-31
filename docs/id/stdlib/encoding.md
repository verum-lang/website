---
sidebar_position: 34
title: encoding
description: Pengodean dan serialisasi data (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)
status: partial
status_detail: "Varint berstatus stable di bawah interpreter; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack, dan der memiliki cakupan interpreter parsial; pem masih berstatus unverified dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/id/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Cincin 2 (`data`) — Pengodean dan serialisasi data dalam Verum murni**

`core.encoding` menyediakan pengenkode, pendekode, dan utilitas kanonikalisasi
dalam Verum murni untuk format kawat tekstual, biner, dan kriptografis tanpa
ketergantungan C FFI. Semua pendekode memberlakukan batas kedalaman, panjang,
atau ukuran secara eksplisit untuk melindungi dari masukan bermusuhan.

## Memilih format {#choosing-a-format}

| Kebutuhan | Submodul | Catatan |
|------|-----------|-------|
| Konfigurasi ramah-manusia, REST API, log | `core.encoding.json` | Pengurai RFC 8259 ketat dengan `parse_strict` dan `decode_bytes_strict` yang terbatas |
| Pertukaran agnostik-format antar kodek | `core.encoding.value` | ADT `Value` universal dengan konversi lossy/lossless eksplisit |
| JSON deterministik untuk tanda tangan atau hash | `core.encoding.jcs` | Pengurutan kunci UTF-16 RFC 8785 dan emisi ringkas |
| Mengalamati atau menambal sub-pohon JSON | `core.encoding.json_pointer`, `core.encoding.json_patch` | Pointer RFC 6901 dan penerapan patch RFC 6902 secara atomik |
| Muatan wire JSONB biner PostgreSQL | `core.encoding.jsonb` | Amplop JSON UTF-8 berawalan versi (`0x01`); berbeda dari JSONB SQLite |
| Penyimpanan dokumen, ObjectId, dokumen biner bertipe | `core.encoding.bson` | BSON v1.1 dengan pengenkode urutan penyisipan dan kanonik |
| Biner deskripsi-diri ringkas, COSE, WebAuthn | `core.encoding.cbor` | Dekode panjang tentu/tak-tentu RFC 8949 dan enkode deterministik §4.2 |
| Alternatif JSON biner ringkas (RPC, cache) | `core.encoding.msgpack` | Tipe wire MessagePack lengkap termasuk `Ext` |
| Transpor bita-ke-teks standar atau ramah-URL | `core.encoding.base64`, `core.encoding.hex` | Menerima dan mengembalikan `Text` / `&Text` |
| Rahasia TOTP, DNSSEC NSEC3, ID Bitcoin/IPFS | `core.encoding.base32`, `core.encoding.base58` | Menerima dan mengembalikan `&[Byte]` / `List<Byte>` |
| Sertifikat X.509, kunci, struktur PKIX | `core.encoding.pem`, `core.encoding.der` | Pembingkaian PEM RFC 7468 dan kursor/pengenkode DER X.690 ketat |
| Pembingkaian wire bilangan bulat ringkas | `core.encoding.varint` | Varint SQLite 1–9 bita dan varint QUIC 1/2/4/8-bita |

**LEB128** (varint little-endian Protocol Buffers) berada bersama format
kawatnya di `core.protobuf.wire` alih-alih diduplikasi di sini.

## Mulai cepat {#quick-start}

```verum
mount core.encoding.json.{parse_strict, stringify, JsonError};
mount core.encoding.jcs.{canonicalize_value, JcsError};
mount core.encoding.base64.{encode_url};
mount core.hash.crypto.sha256.{Sha256};

fn canonical_digest_token(raw: &Text) -> Result<Text, JcsError> {
    let parsed = match parse_strict(raw, 65_536) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(JcsError.JsonParseFailed(e)),
    };
    let canonical = canonicalize_value(&parsed)?;
    let digest = Sha256.digest(canonical.as_bytes());
    Result.Ok(encode_url(&digest))
}

fn main() {
    let a = canonical_digest_token(&"{\"b\":1,\"a\":2}").unwrap();
    let b = canonical_digest_token(&"{ \"a\": 2, \"b\": 1 }").unwrap();
    assert_eq(a, b);
}
```

## Submodul {#submodules}

| Submodul | Tujuan | Spesifikasi |
|-----------|---------|---------------|
| `encoding.json` | Penguraian JSON ke `JsonValue` dan serialisasi | RFC 8259 |
| `encoding.value` | ADT `Value` nirkema universal dan konversi JSON | `core.encoding.value` |
| `encoding.jsonb` | Amplop JSONB biner berawalan versi PostgreSQL | PostgreSQL wire v1 |
| `encoding.jcs` | Skema Kanonikalisasi JSON (deterministik penandatanganan) | RFC 8785 |
| `encoding.json_pointer` | Sintaksis jalur untuk pencarian sub-nilai JSON | RFC 6901 |
| `encoding.json_patch` | Transformasi dokumen JSON Patch atomik | RFC 6902 |
| `encoding.bson` | Kodek dokumen JSON biner dengan pengodean kanonik | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Pengenkode dan pendekode biner MessagePack | Spesifikasi MessagePack |
| `encoding.base64` | Kodek Base64 standar dan ramah-URL (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Kodek Base32 Standard dan ExtendedHex (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Base58 gaya Bitcoin dan Base58Check (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Pengenkode dan pendekode hex huruf kecil/besar (`Text`) | RFC 4648 §8 |
| `encoding.pem` | Amplop tekstual PEM untuk blob DER | RFC 7468 |
| `encoding.varint` | Varint SQLite 1–9 bita dan varint QUIC 1/2/4/8-bita | SQLite / RFC 9000 §16 |
| `encoding.der` | Pembaca dan pengenkode ASN.1 Distinguished Encoding Rules | X.690 |

Payung `core.encoding` mengekspor ulang tipe inti dan definisi galat di seluruh
submodul, termasuk `JsonValue`, `JsonError`, `JsonErrorKind`, `parse`,
`parse_value`, `stringify`, `stringify_pretty`, `Value`, `ConvertError`,
`JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`, `BsonDocument`,
`BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`, `BsonRegex`,
`BsonTimestamp`, `BsonError`, `CborValue`, `CborError`, `MAX_CBOR_NESTING`,
`Base64Error`, `Base64ErrorKind`, `Base32Error`, `Base58Error`, `HexError`,
`HexErrorKind`, `VarintError`, `VarintErrorKind`, `QUIC_VARINT_MAX`,
`DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`, `BitString`, dan
`Time` (ekspor ulang dari `DerTime`).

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

public type JsonError is {
    public kind: JsonErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
};

public type JsonErrorKind is
      UnexpectedEof
    | UnexpectedChar
    | InvalidEscape
    | InvalidNumber
    | InvalidUnicode
    | DepthLimit
    | StringTooLong
    | ArrayTooLarge
    | ObjectTooLarge
    | TrailingGarbage
    | DuplicateKey
    | DocumentTooLarge
    | InvalidLimit;
```

### Fungsi, pengakses, dan pembangun {#functions-accessors-and-builders}

| Item | Tanda tangan | Catatan |
|------|-----------|-------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Dokumen penuh; menolak token sisa; kunci duplikat terakhir menang |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Memberlakukan batas bita sebelum alokasi dan menolak kunci terdekode yang duplikat (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Konversi UTF-8 lossy melalui `Text.from_utf8_lossy`, lalu `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Menolak UTF-8 tidak valid (`InvalidUnicode` pada posisi bita tepat), memberlakukan `max_bytes`, dan menolak kunci duplikat |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Mengurai satu nilai JSON terdepan dan mengabaikan masukan sisa |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Serialisasi ringkas dalam urutan iterasi peta |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Serialisasi berindentasi dua spasi |
| Pengakses `JsonValue` | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Mengembalikan `Bool` atau `Maybe<...>` untuk ekstraksi bertipe |
| Pembangun | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Konstruktor fungsi bebas untuk `JsonValue` |

### Semantik dan batas bawaan {#semantics-and-built-in-limits}

`JsonValue` mengimplementasikan `PartialEq` dan menurunkan `Clone` (`CborValue`,
`Base32Alphabet`, dan `DerTime` juga menurunkan `Clone`, dan setiap tipe galat
`core.encoding` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`). Array membandingkan elemen per elemen
secara berurutan; objek membandingkan kunci dan nilai yang bersesuaian tanpa
memperhatikan urutan penyisipan; string membandingkan berdasarkan isi Unicode.
`JsonInt` dan `JsonFloat` dibandingkan sama ketika keduanya merepresentasikan
bilangan matematis yang persis sama (`9007199254740993` berbeda dari
`9007199254740992.0`). `JsonFloat(Float.nan())` yang dikonstruksi langsung
dibandingkan tidak sama dengan dirinya sendiri, termasuk di dalam array atau objek.

Semua titik masuk pengurai memberlakukan batas pengaman internal: kedalaman
sarang 256 (`DepthLimit`), panjang string tunggal 32 MiB (`StringTooLong`),
panjang array 1.000.000 item (`ArrayTooLarge`), dan ukuran objek 1.000.000 kunci
(`ObjectTooLarge`). `parse_strict` dan `decode_bytes_strict` juga menolak batas
negatif (`InvalidLimit`), masukan yang melampaui `max_bytes`
(`DocumentTooLarge`), dan kunci berulang meskipun dieja berbeda melalui pelolosan
Unicode (seperti `"name"` dan `"\u006eame"`).

`JsonError` mencatat `line` berindeks-1, `column` bita UTF-8 berindeks-1, dan
`byte_offset` berindeks-0. Penguraian membangun pohon nilai dimiliki (`Text`,
`List`, `Map`) dan selalu menghasilkan `JsonValue`; lihat
[buku resep JSON](/id/docs/cookbook/json) untuk validasi field eksplisit.
Validasi float terhadap kehinggaan (finiteness) sebelum memanggil `stringify`
atau `stringify_pretty`.

## `value` {#value}

`core.encoding.value` mendefinisikan ADT `Value` nirkema universal yang dibagi
antar pengenkode sehingga jalur pipa transformasi dan validasi tidak terikat
pada satu representasi kawat tunggal.

```verum
mount core.encoding.value.*;

public type Value is
      VNull
    | VBool(Bool)
    | VInt(Int)
    | VFloat(Float)
    | VText(Text)
    | VBytes(List<Byte>)
    | VArray(List<Value>)
    | VMap(List<(Text, Value)>)
    | VTimestamp(Int)
    | VUuid(List<Byte>)
    | VDecimal(List<Byte>)
    | VExtension { tag: Int, payload: List<Byte> };

public type ConvertError is
      CeUnsupportedVariant(Text)
    | CeIntegerOutOfRange { value: Int, target: Text }
    | CeBytesNotUuid(Int)
    | CeBytesNotDecimal(Int)
    | CeDuplicateMapKey(Text)
    | CeMapKeyNotText
    | CeExtensionUnsupported(Int);
```

| Item | Tanda tangan | Perilaku |
|------|-----------|----------|
| Konstruktor | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Mengonstruksi varian `Value` secara langsung |
| Konstruktor tervalidasi | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Mensyaratkan tepat 16 bita; mengembalikan `Maybe.None` jika tidak |
| Inspeksi | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | Pemeriksaan skalar bernilai false untuk `VArray` dan `VMap` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Kesetaraan struktural; float membandingkan berdasarkan pola bit IEEE-754 (`to_bits()`) dan `VMap` membandingkan dalam urutan entri |
| `from_json` | `fn(&JsonValue) -> Value` | Konversi nirkehilangan; entri `JsonObject` mempertahankan urutan iterasi peta sumber |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Menolak kunci `VMap` berulang (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`), dan `VExtension` (`CeExtensionUnsupported`) |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Mempertahankan kunci peta berulang terakhir; memetakan `VTimestamp` ke milidetik `JsonInt` dan merender varian biner sebagai string hex huruf kecil berawalan `bytes:`, `uuid:`, `decimal:`, atau `ext(tag):` |

Sebagai contoh, `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` menjadi
`JsonString("bytes:000fa0ff")` di bawah `to_json_lossy`.

## `jsonb` {#jsonb}

`core.encoding.jsonb` mengimplementasikan amplop kawat JSONB biner **PostgreSQL**:
awalan versi 1-bita (`0x01`) diikuti teks JSON UTF-8. Modul ini dikonsumsi
langsung oleh `core.database.postgres.wire.codec`.

:::note{title="JSONB PostgreSQL vs JSONB SQLite"}
JSONB PostgreSQL dan JSONB SQLite berbagi nama, bukan format kawat. JSONB biner
SQLite menggunakan header nibble bertag tanpa awalan versi dan berada di
`core.database.sqlite.native.jsonb_binary_format`. Gunakan `core.encoding.jsonb`
hanya untuk tata letak kawat berawalan versi milik PostgreSQL.
:::

```verum
mount core.encoding.jsonb.*;

public const JSONB_VERSION_1: Int = 1;

public type JsonbValue is {
    public version: Int,
    public json_text: Text,
};

public type JsonbError is
      JbeEmpty
    | JbeUnsupportedVersion(Int)
    | JbeBadUtf8
    | JbeBadJson(JsonError)
    | JbeBadValue(ConvertError);
```

| Item | Tanda tangan | Perilaku |
|------|-----------|----------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Membungkus teks dengan `JSONB_VERSION_1` |
| Metode `JsonbValue` | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Mengakses field amplop atau mengurai muatan |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Menambahkan `0x01` di awal tanpa mengurai ulang atau memformat ulang teks JSON |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Memvalidasi bita versi (`1`) dan UTF-8; menunda penguraian JSON |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Round-trip langsung dengan `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Round-trip melalui `core.encoding.value.Value`; memunculkan `ConvertError` di dalam `JbeBadValue` |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — Skema Kanonikalisasi JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` menghasilkan JSON deterministik untuk penandatanganan
kriptografis (JWS-on-JSON, Kredensial Terverifikasi W3C, DID, kejadian Matrix,
dan manifes build bertanda tangan). `canonicalize` memancarkan urutan bita UTF-8
kanonik secara langsung; `canonicalize_value` membungkus bita sebagai `Text`;
`canonicalize_str` menjalankan `parse_strict` (menolak kunci duplikat bahkan di
seluruh ejaan pelolosan Unicode) sebelum melakukan kanonikalisasi.

| Aturan | RFC 8785 | Efek |
|------|----------|--------|
| Kunci objek diurutkan berdasarkan unit kode UTF-16 | §3.2.3 | `{"b":1,"a":2}` menjadi `{"a":2,"b":1}` (merge sort `O(n log n)`) |
| Tanpa spasi putih antartoken | §3.2.4 | Keluaran ringkas |
| Float bernilai bilangan bulat dalam rentang aman menyusut | §3.2.2.1 | `1.0` menjadi `1` |
| Pelolosan string minimal | §3.2.1 | Hanya meloloskan `"`, `\`, dan karakter kontrol U+0000..U+001F |

Titik kode bidang astral (U+10000+) diperluas ke pasangan pengganti UTF-16
sebelum perbandingan kunci agar pengurutan cocok dengan pengurutan UTF-16
ECMAScript standar. Float tak hingga (`NaN`, ±Inf) mengembalikan
`JcsError.UnsupportedValue`.

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, JsonPointerError, MAX_JSON_POINTER_BYTES,
    parse, format_json_pointer, resolve,
};

public const MAX_JSON_POINTER_BYTES: Int = 64 * 1024;

public type JsonPointer is {
    tokens: List<Text>,
};

public type JsonPointerError is
      Malformed(Text)
    | InvalidEscape(Text)
    | PointerTooLong { public limit_bytes: Int };

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

| Sintaksis token | Arti |
|--------------|---------|
| `""` | Akar dokumen |
| `"/foo"` | Properti `"foo"` |
| `"/foo/0"` | Indeks `0` dari array `"foo"` |
| `"/a~1b"` | Properti `"a/b"` (`~1` didekode menjadi `/`) |
| `"/m~0n"` | Properti `"m~n"` (`~0` didekode menjadi `~`) |

`JsonPointer` menyediakan metode konstruksi dan inspeksi tak-berubah: `root()`,
`from_tokens(&[Text])`, `is_root(&self) -> Bool`, `depth(&self) -> Int`,
`push(&self, token: Text) -> JsonPointer`, dan `parent(&self) -> JsonPointer`.

Sesuai RFC 6901 §4, token indeks array melarang nol di depan (kecuali `"0"` itu
sendiri), menolak `"-"` saat pembacaan (`resolve` mengembalikan `Maybe.None`),
dan menjaga dari luapan bilangan bulat 64-bit. Pointer yang lebih besar dari
`MAX_JSON_POINTER_BYTES` (64 KiB) mengembalikan
`JsonPointerError.PointerTooLong`.

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON Patch (RFC 6902) {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch` mengurai dan menerapkan array patch RFC 6902 secara
atomik menggunakan JSON Pointer RFC 6901.

```verum
mount core.encoding.json_patch.{
    JsonPatch, JsonPatchOp, JsonPatchError, parse, apply,
};

public type JsonPatchOp is
      Add     { path: JsonPointer, value: JsonValue }
    | Remove  { path: JsonPointer }
    | Replace { path: JsonPointer, value: JsonValue }
    | Move    { from: JsonPointer, path: JsonPointer }
    | Copy    { from: JsonPointer, path: JsonPointer }
    | Test    { path: JsonPointer, value: JsonValue };

public type JsonPatch is {
    ops: List<JsonPatchOp>,
};

public type JsonPatchError is
      Malformed(Text)
    | BadPointer(Text)
    | MissingField(Text)
    | TargetNotFound(Text)
    | TestFailed(Text)
    | InvalidOp(Text);

public fn parse(patch_text: &Text) -> Result<JsonPatch, JsonPatchError>;
public fn apply(doc: &mut JsonValue, patch: &JsonPatch) -> Result<(), JsonPatchError>;
```

| Operasi | Field wajib | Perilaku |
|-----------|-----------------|----------|
| `add` | `path`, `value` | Menyetel anggota objek, mengganti akar `""`, atau menulis/menambahkan (`"-"`) elemen array |
| `remove` | `path` | Menghapus kunci objek atau elemen array yang ada; gagal dengan `TargetNotFound` jika tidak ada |
| `replace` | `path`, `value` | Mengganti target yang ada; gagal dengan `TargetNotFound` jika tidak ada |
| `move` | `from`, `path` | Membaca dan menghapus `from`, lalu menulis ke `path` |
| `copy` | `from`, `path` | Membaca `from` dan menulis salinannya ke `path` |
| `test` | `path`, `value` | Memeriksa kesetaraan menggunakan `PartialEq` `JsonValue`; gagal dengan `TestFailed` saat tidak cocok |

**Atomisitas (RFC 6902 §5):** `apply` menyalin-dalam (deep-clone) `doc` sebelum
mengeksekusi urutan operasi. Jika ada operasi yang mengembalikan galat, `*doc`
dipulihkan ke cuplikan pra-patch sehingga pemanggil hanya mengamati mutasi
ketika seluruh patch berhasil.

```verum
mount core.encoding.json.{parse as parse_json, stringify};
mount core.encoding.json_patch.{parse as parse_patch, apply, JsonPatchError};

fn patch_config(doc_text: &Text, patch_text: &Text) -> Result<Text, JsonPatchError> {
    let mut doc = match parse_json(doc_text) {
        Result.Ok(v) => v,
        Result.Err(_) => return Result.Err(JsonPatchError.Malformed("invalid target document")),
    };
    let patch = parse_patch(patch_text)?;
    apply(&mut doc, &patch)?;
    Result.Ok(stringify(&doc))
}
```

## `bson` — Binary JSON (BSON v1.1) {#bson-binary-json-bson-v1-1}

`core.encoding.bson` mengimplementasikan kodek dokumen biner BSON v1.1 dalam
Verum murni, mendukung semua tipe elemen kanonik, pembingkaian little-endian,
konstruksi dokumen fluent, dan pengodean terurut-kunci deterministik untuk
hashing konten.

```verum
mount core.encoding.bson.*;

public const MAX_BSON_DOCUMENT_BYTES: Int = 16_777_216;
public const MAX_BSON_NESTING: Int = 100;
public const MAX_BSON_FIELDS: Int = 1_000_000;

public type BsonObjectId is { public bytes: List<Byte> };
public type BsonBinary is { subtype: Byte, data: List<Byte> };
public type BsonRegex is { pattern: Text, options: Text };
public type BsonTimestamp is { increment: UInt32, seconds: UInt32 };
public type BsonDocument is { public fields: List<(Text, BsonValue)> };
public type BsonDocumentBuilder is { fields: List<(Text, BsonValue)> };

public type BsonValue is
      BsonV_Double(Float)
    | BsonV_String(Text)
    | BsonV_Document(Heap<BsonDocument>)
    | BsonV_Array(List<BsonValue>)
    | BsonV_Binary(BsonBinary)
    | BsonV_ObjectId(BsonObjectId)
    | BsonV_Bool(Bool)
    | BsonV_Datetime(Int)
    | BsonV_Null
    | BsonV_Regex(BsonRegex)
    | BsonV_Code(Text)
    | BsonV_Int32(Int)
    | BsonV_Timestamp(BsonTimestamp)
    | BsonV_Int64(Int)
    | BsonV_Decimal128(List<Byte>)
    | BsonV_MinKey
    | BsonV_MaxKey;

public type BsonError is
      BsonE_Truncated(Int)
    | BsonE_BadType(Byte)
    | BsonE_BadLength(Int)
    | BsonE_BadUtf8
    | BsonE_NestingTooDeep
    | BsonE_TooManyFields(Int)
    | BsonE_DocumentTooLarge(Int)
    | BsonE_BadDecimal128
    | BsonE_TrailingBytes(Int)
    | BsonE_MissingDocumentTerminator;
```

### Fungsi dan tipe {#functions-and-types}

| Item | Tanda tangan / Metode | Catatan |
|------|---------------------|-------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Mempertahankan urutan penyisipan field |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Mengurutkan kunci dokumen secara leksikografis berdasarkan bita UTF-8 mentah untuk hashing deterministik konten |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Mengembalikan `BsonV_Document(Heap<BsonDocument>)`; menolak bita sisa (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Kesetaraan struktural; float membandingkan berdasarkan `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | ObjectId 12-bita; 4 bita pertama adalah detik epoch big-endian |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Daftar field peka-urutan |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, pembantu bertipe `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key`, dan `build(self) -> BsonDocument` | Perakitan dokumen fluent |
| Konstanta kawat | Tag tipe `BSON_DOUBLE` (`0x01`) hingga `BSON_MAX_KEY` (`0x7F`) dan `BSON_MIN_KEY` (`0xFF`); subtipe biner `BSON_BIN_GENERIC` (`0x00`) hingga `BSON_BIN_SENSITIVE` (`0x08`) | Sesuai dengan spesifikasi kawat BSON v1.1 |

Tag kawat yang sudah usang (`0x06` Undefined, `0x0C` DBPointer, `0x0E` Symbol,
`0x0F` Code-with-scope) diterima saat `decode` dan dipetakan ke pengganti modern
(`BsonV_Null`, `BsonV_String`, atau `BsonV_Code` dengan cakupan dibuang);
pengenkodean ulang selalu memancarkan tag pengganti kanonik. `BsonDocument.equals`
peka terhadap urutan; untuk kesetaraan tak-bergantung-urutan-kunci, bandingkan
bita yang dihasilkan oleh `encode_canonical`.

```verum
mount core.encoding.bson.{
    BsonDocumentBuilder, BsonValue, BsonError,
    encode_canonical, decode,
};

fn round_trip_bson() -> Result<Bool, BsonError> {
    let doc = BsonDocumentBuilder.with_capacity(3)
        .add_string("user", "alice")
        .add_int64("seq", 42)
        .add_bool("active", true)
        .build();
    let wire = encode_canonical(&doc);
    let decoded = decode(wire.as_slice())?;
    Result.Ok(decoded is BsonValue.BsonV_Document(_))
}
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

```verum
mount core.encoding.cbor.*;

public const MAX_CBOR_NESTING: Int = 128;
public const MAX_CBOR_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_CBOR_MAP_ENTRIES: Int = 1_000_000;

public type CborValue is
      CborUint(UInt64)
    | CborNint(UInt64)
    | CborBytes(List<Byte>)
    | CborText(Text)
    | CborArray(List<CborValue>)
    | CborMap(List<(CborValue, CborValue)>)
    | CborTag { tag: UInt64, value: Heap<CborValue> }
    | CborBool(Bool)
    | CborNull
    | CborUndefined
    | CborF64(Float);

public type CborError is
      Truncated(Int)
    | InvalidHeader(Byte)
    | InvalidUtf8
    | InvalidIndefinite
    | NestingTooDeep
    | ArrayTooLarge
    | MapTooLarge
    | TrailingBytes(Int);

public fn from_signed(v: Int) -> CborValue;
public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;
```

Format biner deskripsi-diri ringkas yang digunakan oleh COSE (RFC 9052), CWT
(RFC 8392), atestasi WebAuthn, dan muatan CoAP. `from_signed(v)` mengodekan
nilai tak-negatif sebagai `CborUint` (mayor 0) dan nilai negatif sebagai
`CborNint((-1 - v) as UInt64)` (mayor 1), di mana muatan `0` merepresentasikan `-1`.

`CborValue` mengekspos pengakses baca pengembali-`Maybe`:

| Metode | Tipe kembalian | Catatan |
|--------|-------------|-------|
| `as_int(&self)` | `Maybe<Int>` | Menangani `CborUint` dan `CborNint` ketika nilainya muat dalam `Int` bertanda |
| `as_text(&self)` | `Maybe<Text>` | Mengkloning `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Mengekstrak entri `CborMap` |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Mengekstrak item `CborArray` |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Mengkloning `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Mengekstrak `CborBool` |

Pendekode menerima bentuk panjang tentu dan tak-tentu; pengenkode selalu
memancarkan pengodean panjang tentu sesuai RFC 8949 §4.1. Muatan setengah-presisi
(`f16`) dan presisi-tunggal (`f32`) diperlebar menjadi `CborF64` melalui konversi
persis-bit. String teks UTF-8 yang rusak — termasuk potongan panjang tak-tentu
yang membelah skalar Unicode multi-bita melintasi batas potongan — mengembalikan
`CborError.InvalidUtf8`. `encode_canonical` mengurutkan kunci peta berdasarkan
urutan bita terkode sesuai RFC 8949 §4.2 untuk penandatanganan deterministik.

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.*;

public const MAX_MSGPACK_NESTING: Int = 128;
public const MAX_MSGPACK_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_MSGPACK_MAP_ENTRIES: Int = 1_000_000;
public const MAX_MSGPACK_STRING_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_BIN_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_EXT_BYTES: Int = 32 * 1024 * 1024;

public type MsgPackValue is
      Nil
    | Bool(Bool)
    | PositiveInt(UInt64)
    | NegativeInt(Int)
    | Float32(Float)
    | Float64(Float)
    | Str(Text)
    | Bin(List<Byte>)
    | Array(List<MsgPackValue>)
    | Map(List<(MsgPackValue, MsgPackValue)>)
    | Ext { type_id: Int, data: List<Byte> };

public type MsgPackError is
      Truncated(Int)
    | InvalidPrefix(Byte)
    | InvalidUtf8
    | NestingTooDeep
    | ArrayTooLarge { declared: Int, limit: Int }
    | MapTooLarge { declared: Int, limit: Int }
    | StringTooLong { declared: Int, limit: Int }
    | BinTooLong { declared: Int, limit: Int }
    | ExtTooLong { declared: Int, limit: Int }
    | TrailingBytes(Int);

public fn encode(v: &MsgPackValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<MsgPackValue, MsgPackError>;
```

Pengenkode secara otomatis memilih representasi kawat terkecil untuk setiap
bilangan bulat dan kontainer. Pendekode menangani setiap varian panjang tetap,
8-bit, 16-bit, dan 32-bit, memvalidasi UTF-8 secara ketat pada `Str`
(`InvalidUtf8`) sambil mempertahankan urutan bita arbitrer di `Bin` dan `Ext`,
serta menolak bita sisa setelah nilai akar (`TrailingBytes`). Keenam batas
`MAX_MSGPACK_*` membatasi alokasi memori dan kedalaman rekursi pada masukan
tak tepercaya.

## `base64` — RFC 4648 §4 / §5 {#base64-rfc-4648-4-5}

```verum
mount core.encoding.base64.*;

public type Base64Error is {
    public kind: Base64ErrorKind,
    public position: Int,
    public message: Text,
};

public type Base64ErrorKind is
      InvalidChar
    | InvalidLength
    | InvalidPadding;

public fn encode(input: &[Byte]) -> Text;
public fn encode_url(input: &[Byte]) -> Text;
public fn encode_url_no_pad(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url_no_pad(input: &Text) -> Result<List<Byte>, Base64Error>;
```

`encode` menggunakan alfabet `+`/`/` standar dengan padding `=`. `encode_url`
(dan alias eksplisitnya `encode_url_no_pad`) menggunakan alfabet `-`/`_`
ramah-URL tanpa padding, sesuai konvensi JOSE/JWT. `decode_url_no_pad` adalah
alias untuk `decode_url`.

### Kanonisitas {#canonicality}

Kedua pendekode menegakkan RFC 4648 §3.5: bit ekor tak signifikan pada karakter
terakhir harus nol (jika tidak `Base64ErrorKind.InvalidPadding`). Keduanya juga
menolak bentuk padding tak kanonik agar string terkode yang berbeda tidak dapat
beralias ke muatan bita yang sama dalam pemeriksaan token atau sidik jari:

| `n % 4` | `decode` standar | `decode_url` ramah-URL |
|---------|-------------------|-----------------------|
| 0 | Diterima (memvalidasi jumlah pad 0, 1, atau 2 dan kecocokan grup ekor) | Diterima (aturan sama jika `=` ada) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (karakter menggantung) |
| 2 | Mensyaratkan `==` (`AABB==`); menolak `AA` (`InvalidLength`) | Menerima `AA` (tanpa pad) atau `AA==`; menolak `AA=` (`InvalidLength`) |
| 3 | Mensyaratkan `=` (`AAA=`); menolak `AAA` (`InvalidLength`) | Menerima `AAA` (tanpa pad) atau `AAA=`; menolak `AAA==` (`InvalidLength`) |

Padding cacat di dalam string kelipatan-4 (seperti lebih dari dua karakter `=`,
`A===`, atau bit ekor bukan nol) melaporkan
`Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="API irisan bita (&[Byte] / List<Byte>)"}
Berbeda dari `core.encoding.base64` dan `core.encoding.hex` — yang mengodekan ke
`Text` dan mendekode dari `&Text` — **`core.encoding.base32` dan
`core.encoding.base58` beroperasi pada `&[Byte]` dan mengembalikan `List<Byte>`**.
Konversikan dengan `.as_bytes()` atau `Text.from_utf8(...)` saat berinteroperasi
dengan `Text`.
:::

```verum
mount core.encoding.base32.{
    Base32Alphabet, Base32Error,
    encode, decode, decode_no_pad,
    encode_hex, decode_hex, decode_hex_no_pad,
};

public type Base32Alphabet is
      Standard
    | ExtendedHex;

public type Base32Error is
      InvalidCharacter(Byte)
    | InvalidLength(Int)
    | TrailingBits;

public fn encode(src: &[Byte]) -> List<Byte>;
public fn decode(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn encode_hex(src: &[Byte]) -> List<Byte>;
public fn decode_hex(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_hex_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
```

Alfabet `Standard` (`A-Z`, `2-7`) digunakan oleh rahasia TOTP/HOTP dan alamat
onion v3. Alfabet `ExtendedHex` (`0-9`, `A-V`) mempertahankan urutan sortir
per-bita dan digunakan oleh nama pemilik ter-hash DNSSEC NSEC3. Pengenkode
memancarkan huruf besar dengan padding `=` hingga kelipatan 8 bita; pendekode
tidak peka huruf besar/kecil.

### Kanonisitas {#canonicality-1}

Bit rendah yang tidak terpakai pada kuintet terakhir harus nol
(`Base32Error.TrailingBits`). Hanya hitungan pad kanonik RFC 4648 `{0, 1, 3, 4, 6}`
yang diterima; hitungan tak kanonik gagal dengan `Base32Error.InvalidLength(pad)`:

| `pad` | Valid | Bita terkode |
|-------|-------|---------------|
| 0 | Ya | 5 (blok penuh) |
| 1 | Ya | 4 |
| 2 | Tidak | Tak kanonik |
| 3 | Ya | 3 |
| 4 | Ya | 2 |
| 5 | Tidak | Tak kanonik |
| 6 | Ya | 1 |
| 7, 8 | Tidak | Tak kanonik |

`decode_no_pad` dan `decode_hex_no_pad` mengabaikan spasi putih ASCII serta
menerima masukan tanpa padding (seperti rahasia QR autentikator) sebelum
menerapkan pemeriksaan kanonisitas dan bit ekor yang sama.

## `base58` — Base58 gaya Bitcoin dan Base58Check {#base58-bitcoin-style-base58-and-base58check}

Seperti `base32`, `core.encoding.base58` beroperasi pada masukan `&[Byte]` dan
mengembalikan keluaran `List<Byte>` alih-alih `Text`.

```verum
mount core.encoding.base58.{
    BASE58_ALPHABET, MAX_BASE58_INPUT_BYTES, Base58Error,
    encode, decode, encode_check, decode_check,
};

public const BASE58_ALPHABET: [Byte; 58] = ...;
public const MAX_BASE58_INPUT_BYTES: Int = 64 * 1024;

public type Base58Error is
      InvalidCharacter(Byte)
    | ChecksumMismatch
    | TruncatedChecksum
    | InputTooLong { public len: Int, public limit: Int };

public fn encode(input: &[Byte]) -> List<Byte>;
public fn decode(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
public fn encode_check(payload: &[Byte]) -> List<Byte>;
public fn decode_check(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
```

Alfabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` menghilangkan
`0`, `O`, `I`, dan `l` untuk menghindari kesalahan transkripsi visual. Bita
`0x00` di depan dipetakan satu-ke-satu ke bita `'1'` di depan. `encode_check` /
`decode_check` menambahkan dan memverifikasi checksum ekor SHA-256 ganda 4-bita.

Karena konversi radiks-58 menggunakan aritmetika bilangan bulat besar dengan
kompleksitas dekode `O(N^2)`, `decode` memberlakukan `MAX_BASE58_INPUT_BYTES`
(64 KiB) dan menolak masukan yang lebih besar dengan
`Base58Error.InputTooLong`. Gunakan `base64` untuk muatan biner massal.

## `hex` — RFC 4648 §8 {#hex-rfc-4648-8}

```verum
mount core.encoding.hex.*;

public type HexError is {
    public kind: HexErrorKind,
    public position: Int,
    public message: Text,
};

public type HexErrorKind is
      InvalidChar
    | InvalidLength;

public fn encode(input: &[Byte]) -> Text;
public fn encode_upper(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

`encode` memancarkan digit huruf kecil (`0-9`, `a-f`); `encode_upper` memancarkan
huruf besar (`0-9`, `A-F`). `decode` menerima kedua huruf besar/kecil serta
menolak masukan berpanjang ganjil dengan
`HexError { kind: HexErrorKind.InvalidLength, position, message }` dan karakter
tidak valid dengan `HexErrorKind.InvalidChar`.

## `pem` — RFC 7468 {#pem-rfc-7468}

```verum
mount core.encoding.pem.*;

public const PEM_MAX_BODY_BYTES: Int = 16 * 1024 * 1024;
public const PEM_MAX_INPUT_BYTES: Int = 64 * 1024 * 1024;
public const PEM_MAX_LABEL_BYTES: Int = 256;

public type PemBlock is {
    public label: Text,
    public contents: List<Byte>,
};

public type PemError is
      NoBlockFound
    | MismatchedLabels(Text)
    | Base64Failed
    | Malformed(Text)
    | TooLarge(Int);

public type PemReader is { ... };

public fn encode_block(label: &Text, contents: &[Byte]) -> Text;
public fn encode_bundle(blocks: &List<PemBlock>) -> Text;
public fn decode_one(input: &Text) -> Result<PemBlock, PemError>;
public fn decode_all(input: &Text) -> Result<List<PemBlock>, PemError>;
```

`encode_block` dan `encode_bundle` memancarkan amplop kanonik
`-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` dengan Base64 dibungkus pada
64 karakter. `decode_all` memvalidasi setiap blok secara berurutan dan melewati
teks pembukaan antarblok sesuai RFC 7468 §2 (mengembalikan `List` kosong bila
tidak ada blok). `decode_one` memvalidasi seluruh bundel dan mengembalikan blok
pertamanya (atau `PemError.NoBlockFound`). Untuk streaming inkremental tanpa
memindai sisa bundel, buat `PemReader` dengan `PemReader.new(&text)?` dan
panggil `reader.next_block()` hingga `Maybe.None`.

## `varint` — Varint SQLite dan QUIC {#varint-sqlite-and-quic-varints}

```verum
mount core.encoding.varint.*;

public const QUIC_VARINT_MAX: UInt64 = 0x3FFFFFFFFFFFFFFF_u64;

public type VarintError is {
    kind: VarintErrorKind,
    position: Int,
    message: Text,
};

public type VarintErrorKind is
      Truncated
    | Overflow;
```

### Varint SQLite 1–9 bita {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Pengodean big-endian 1–9 bita yang digunakan oleh format berkas SQLite: bita 1–8
membawa 7 bit data ditambah bit lanjutan MSB, dan bita 9 (bila tercapai)
membawa 8 bit data tanpa bit lanjutan. Seluruh rentang `Int64` bertanda
tercakup; nilai negatif selalu memakai bentuk 9-bita karena bit 63 disetel.

### Varint QUIC 1/2/4/8-bita (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Dua bit teratas dari bita pertama memilih lebar kawat: `00` = 1 bita (6-bit,
`< 64`), `01` = 2 bita (14-bit, `< 16.384`), `10` = 4 bita (30-bit,
`< 1.073.741.824`), dan `11` = 8 bita (62-bit, hingga `QUIC_VARINT_MAX = 2^62 - 1`).
Pengenkode memancarkan bentuk terpendek; pendekode menerima lebar RFC 9000 §16
yang valid.

:::warning{title="Konvensi kembalian tuple dan perilaku luapan"}
- `sqlite_decode(buf, start)` mengembalikan `(value, bytes_consumed)` (1..9),
  sedangkan `quic_decode(buf, start)` mengembalikan `(value, next_pos)`
  (`start + len`). Baik `sqlite_skip` maupun `quic_skip` mengembalikan posisi
  kursor berikutnya `start + len`.
- `quic_encode_into` dan `quic_encode` **panik** jika `value > QUIC_VARINT_MAX`.
  Pada batas protokol yang tidak tepercaya, gunakan `quic_try_encode_into`, yang
  mengembalikan `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`.
:::

## `der` — ASN.1 Distinguished Encoding Rules (X.690) {#der-asn-1-distinguished-encoding-rules-x-690}

```verum
mount core.encoding.der.*;

public type TagClass is Universal | Application | ContextSpecific | Private;

public type Tag is {
    public class_: TagClass,
    public constructed: Bool,
    public number: UInt32,
};

public type DerErrorKind is
      UnexpectedEndOfInput
    | MalformedDer
    | UnexpectedTag
    | LengthOverflow
    | TrailingBytes
    | InvalidOid
    | InvalidBoolean
    | InvalidInteger
    | InvalidBitString
    | InvalidTime;

public type DerError is {
    public kind: DerErrorKind,
    public position: Int,
    public message: Text,
};
```

Konstanta tag universal mencakup himpunan X.509/PKIX: `TAG_BOOLEAN` (`0x01`),
`TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`), `TAG_OCTET_STRING` (`0x04`),
`TAG_NULL` (`0x05`), `TAG_OID` (`0x06`), `TAG_UTF8_STRING` (`0x0C`),
`TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`), `TAG_PRINTABLE_STRING` (`0x13`),
`TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING` (`0x16`), `TAG_UTC_TIME` (`0x17`),
`TAG_GENERALIZED_TIME` (`0x18`), `TAG_VISIBLE_STRING` (`0x1A`),
`TAG_UNIVERSAL_STRING` (`0x1C`), dan `TAG_BMP_STRING` (`0x1E`).

### `DerReader` dan pengenkode {#derreader-and-encoders}

| Kategori | API | Catatan |
|----------|-----|-------|
| Konstruksi & kursor | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` menyalin masukan ke `List<Byte>` yang dimiliki |
| Intip & rentang | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Memeriksa elemen berikutnya atau mengekstrak bita TBS mentah tanpa memajukan kursor |
| Pembingkaian | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` mengembalikan sub-pembaca terbatas |
| Primitif | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Pemeriksaan DER ketat (boolean kanonik `0x00`/`0xFF`, bilangan bulat minimal, bit tak terpakai valid `0..=7`) |
| String & waktu | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` mengembalikan detik epoch UTC `Int64` bertanda (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Pengenkode | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Memancarkan elemen TLV DER kanonik |

`BitString.into_parts(self)` mengonsumsi bit string dan mengembalikan
`(List<Byte>, UInt8)` yang berisi oktet muatan dan jumlah bit ekor tak terpakai.
Pemanggil X.509 dapat memeriksa jendela validitas melalui
`CertValidity.unix_bounds()` di `core.security.x509`.

## Lihat juga {#see-also}

- [`core.hash`](/id/docs/stdlib/hash) — intisari kriptografis dan non-kriptografis yang dipasangkan dengan kanonikalisasi JCS, Base58Check, dan BSON
- [`core.security.auth-primitives`](/id/docs/stdlib/security/auth-primitives) — JWT (Base64 ramah-URL + JSON) dan COSE (pengodean kanonik CBOR)
- [`core.database.postgres`](/id/docs/stdlib/database-postgres) — driver PostgreSQL yang menggunakan `core.encoding.jsonb`
- [Buku resep JSON](/id/docs/cookbook/json) — pola validasi skema dan ekstraksi bertipe di atas `JsonValue`
