---
title: Mengurai dan memvalidasi JSON
description: Mengurai teks runtime menjadi JsonValue, memvalidasi bidang aplikasi, dan membangun keluaran JSON.
locale: "id"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/id/docs/cookbook/json"
---

# Mengurai dan memvalidasi JSON {#parse-and-validate-json}

`core.encoding.json` mengurai teks runtime menjadi `JsonValue`, sebuah pohon
eksplisit berisi null, boolean, angka, string, larik, dan objek. Dekode pohon
tersebut menjadi tipe rekaman aplikasi Anda dengan memeriksa bidang-bidang yang
Anda butuhkan.

`parse` dan `parse_strict` bukanlah pendeserialisasi generik. Keduanya tidak
menerima parameter tipe ataupun mengembalikan rekaman Anda berdasarkan anotasi
tipe. Protokol `Serialize` dan `Deserialize` mendeskripsikan antarmuka
serialisasi yang terpisah; menurunkan (derive) keduanya tidak mengubah
`json.parse(&text)` menjadi konversi rekaman.

## Mulai cepat {#quick-start}

Urai JSON secara ketat dengan batas ukuran byte, pastikan serialisasi
pulang-pergi dengan `stringify`, dan verifikasi bahwa kunci objek duplikat
ditolak:

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Duplicate keys are rejected by parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## Mengurai dokumen {#parse-a-document}

Gunakan `parse_strict` ketika kontrak masukan mensyaratkan batas ukuran
dokumen dan penolakan kunci objek yang berulang:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

Batas tersebut menghitung keseluruhan sumber UTF-8 dalam byte, termasuk spasi
putih dan urutan escape. Pengurai menolak dokumen yang terlalu besar sebelum
membangun string dan wadah JSON. Ini tidak membatasi alokasi yang dibuat oleh
lapisan masukan sebelum memasok `Text`.

Deteksi duplikat membandingkan kunci yang sudah didekode di dalam setiap objek.
Sebagai contoh, `{"name": 1, "\u006eame": 2}` ditolak; kunci yang sama pada
dua objek bersaudara diperbolehkan. Objek bersarang juga diperiksa. Kedua
titik masuk dokumen penuh menolak konten ekor, komentar, dan koma ekor.

Titik masuk kompatibilitas `parse(source: &Text)` tidak memiliki batas byte
dokumen yang ditentukan pemanggil dan menyimpan nilai terakhir untuk kunci yang
berulang. `decode` menggunakan perilaku yang sama. Semua titik masuk ini tetap
memberlakukan batas penumpukan bersarang, string, dan koleksi milik
implementasinya.

Untuk masukan wire terbatas yang datang sebagai `&[Byte]`, gunakan
`decode_bytes_strict(bytes, max_bytes)` — fungsi ini menolak UTF-8 yang tidak
valid pada posisi byte aslinya, memberlakukan `max_bytes`, dan menolak kunci
objek terdekode yang duplikat. Anda juga dapat memvalidasi UTF-8 di awal dengan
`Text.from_utf8(bytes)` sebelum memanggil `parse_strict`. Sebaliknya,
`decode_bytes` menggunakan konversi UTF-8 lossy dan pengurai kompatibilitas.

## Mendekode rekaman bertipe secara eksplisit {#decode-a-typed-record-explicitly}

Pendekode berikut mensyaratkan `host` berupa string dan `port` berupa bilangan
bulat dari 1 hingga 65535. Pendekode ini memisahkan kesalahan sintaks dari
kesalahan skema. Bidang objek tambahan diabaikan oleh contoh ini; tambahkan
pemeriksaan kunci yang diizinkan jika kontrak masukan Anda melarangnya.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

Sebagai contoh, `{"host":"localhost","port":8080}` memiliki bentuk yang
diharapkan. `{"host":"localhost","port":"8080"}` gagal pada pemeriksaan bilangan
bulat, dan `port` yang hilang menghasilkan kesalahan skema yang berbeda.
Pemeriksaan rentang adalah milik `parse_config`; pengurai JSON tidak mengetahui
aturan port milik aplikasi.

Tentukan nilai bawaan, kunci yang diganti namanya, rekaman bersarang, dan
perilaku bidang tak dikenal di dalam pendekode Anda. Penguraian JSON yang
berhasil saja tidak menetapkan kebijakan mana pun dari hal-hal tersebut.

## Membaca nilai dinamis {#read-dynamic-values}

Pertahankan nilai sebagai `JsonValue` ketika bentuknya ditentukan pada saat
runtime. Pengakses (accessor) mengembalikan `Maybe` (dan `is_null()`
mengembalikan `Bool`), sehingga nilai yang hilang atau berjenis salah dapat
ditangani secara eksplisit:

| Pengakses | Hasil |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; hanya varian bilangan bulat |
| `as_float()` | `Maybe<Float>`; juga mengonversi varian bilangan bulat |
| `as_string()` | `Maybe<Text>`; mengklon muatan string |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

Pengakses mutabel `as_array_mut()` dan `as_object_mut()`, bersama alias
`JsonMap` untuk `Map<Text, JsonValue>`, juga diekspor.

`core.base.data.parse_json(input: Text)` adalah pengurai terpisah yang
mengembalikan `Result<Data, DataError>`. `Data` dan `JsonValue` memiliki
varian dan pengakses yang berbeda. Pengurai JSON tidak menyediakan konversi
rekaman `Data.try_into<User>()`; gunakan pendekatan pendekodean eksplisit di
atas atau pendeserialisasi yang diimplementasikan secara terpisah.

## Membangun keluaran JSON {#build-json-output}

Susun sebuah `JsonValue` dan teruskan ke `stringify`, `encode` (alias untuk
`stringify`), atau `stringify_pretty`. Melanjutkan dengan `ServerConfig` di
atas:

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

Pembangun `json_null`, `json_bool`, `json_int`, `json_float`, `json_string`,
`json_array`, dan `json_object` membungkus varian nilai yang bersesuaian.
`json_number` adalah nama lain untuk pembangun titik-ambang (floating-point).

Kedua penserialisasi mengembalikan `Text` yang utuh. Pencetakan rapi (pretty
printing) menggunakan indentasi dua spasi tetap; tidak ada parameter
writer-sink maupun opsi pemformatan. Tulis teks yang dikembalikan melalui API
I/O pilihan Anda.

## Menangani kesalahan pengurai {#handle-parser-errors}

`JsonError` adalah sebuah rekaman. Baca bidang `line`, `column`, `byte_offset`,
dan `message` untuk diagnostik, atau cocokkan `kind` untuk kebijakan tertentu.
Posisi baris dan kolom berbasis satu (dengan kolom menghitung byte sumber), dan
`byte_offset` berbasis nol dari awal masukan.

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

Pengurai ketat menambahkan jenis kesalahan berikut ke kesalahan sintaks dan
batas bersama:

| Jenis (`Kind`) | Arti |
|---|---|
| `DuplicateKey` | Kunci objek yang sudah didekode berulang dalam objek yang sama |
| `DocumentTooLarge` | Panjang byte sumber melebihi `max_bytes` |
| `InvalidLimit` | `max_bytes` bernilai negatif |

Dokumen kosong tetap gagal diurai. Batas nol byte tidak mengizinkan dokumen
JSON tak kosong mana pun. Kesalahan skema seperti bidang aplikasi yang hilang
ditangani oleh pendekode, sebagaimana `ConfigError.Schema` di atas; kesalahan
tersebut bukan varian `JsonErrorKind`.

## Memproses JSON Lines {#process-json-lines}

Penguraian membangun seluruh pohon nilai. Tidak ada pengurai kejadian (event
parser) JSON maupun penserialisasi streaming di modul ini. Untuk JSON Lines,
bingkai dan batasi setiap baris lengkap di lapisan masukan Anda, lalu urai satu
baris pada satu waktu:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Tangani baris kosong sesuai format berkas Anda. Setiap baris yang diterima
menghasilkan `JsonValue`; terapkan pendekode rekaman Anda setelahnya. Mengurai
satu baris pada satu waktu membatasi dokumen yang diteruskan ke pengurai, tetapi
pembaca masukan juga memerlukan batas panjang barisnya sendiri.

`parse_value` menerima nilai awal yang diikuti oleh masukan lanjutan. Hasilnya
tidak memiliki hitungan byte yang dikonsumsi maupun kursor, sehingga tidak
menyediakan pembingkaian aliran inkremental.

## Detail representasi {#representation-details}

- **Memori:** string yang diurai memiliki penyimpanan `Text`; larik dan objek
  memiliki penyimpanan `List` dan `Map`. Jangan berasumsi penguraian tanpa
  alokasi.
- **Angka:** `JsonInt` menyimpan `Int`; bentuk desimal/eksponen menggunakan
  `JsonFloat`. Token bilangan bulat di luar rentang `Int` jatuh kembali ke
  titik-ambang, yang dapat kehilangan presisi. Validasi persyaratan numerik
  eksak secara eksplisit.
- **Keluaran titik-ambang:** JSON tidak memiliki nilai `NaN` atau tak hingga.
  Validasi keterhinggaan sebelum serialisasi; `stringify` mengembalikan `Text`
  tanpa hasil kesalahan untuk nilai semacam itu.
- **Urutan objek:** serialisasi mengikuti urutan iterasi peta dan tidak
  mengurutkan kunci. Jangan gunakan keluaran `stringify` biasa sebagai JSON
  kanonis untuk tanda tangan.

API runtime ini didefinisikan di
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).
[Literal bertag](/id/docs/language/tagged-literals) menggunakan jalur kompilator
yang terpisah; validasinya tidak berjalan ketika `Text` runtime diurai.

## Lihat juga {#see-also}

- [Referensi pengodean](/id/docs/stdlib/encoding) — nilai JSON, titik masuk,
  dan format data lainnya.
- [Pustaka dasar](/id/docs/stdlib/base) — antarmuka `Data`, `Serialize`, dan
  `Deserialize` yang terpisah.
- [Pembantu teks](/id/docs/stdlib/text) — konversi teks dan UTF-8.
