---
sidebar_position: 11
title: konfigurasi
description: "Subsistem konfigurasi agnostik-format — model ConfigValue, FormatRegistry, adaptor TOML dan JSON, konversi lintas format dengan pemeriksaan kapabilitas, dan taksonomi ConfigError."
status: regression-only
locale: "id"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/id/docs/stdlib/configuration"
---

# `core.configuration` — Subsistem konfigurasi universal {#core-configuration-universal-configuration-subsystem}

Antarmuka terpadu untuk mengurai, menserialisasi, dan mengonversi dokumen konfigurasi lintas format yang terdaftar melalui representasi `ConfigValue` bersama.

## Ringkasan arsitektur {#architecture-summary}

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Lapisan 3 — titik masuk: load_text, dump_text, convert, registry     │
├──────────────────────────────────────────────────────────────────────┤
│ Lapisan 2 — protokol format + registri, konversi, taksonomi galat    │
├──────────────────────────────────────────────────────────────────────┤
│ Lapisan 1 — adaptor format bawaan (TOML dan JSON)                    │
├──────────────────────────────────────────────────────────────────────┤
│ Lapisan 0 — nilai (ADT ConfigValue — pusat universal)                │
└──────────────────────────────────────────────────────────────────────┘
```

Setiap format konfigurasi mengimplementasikan `ConfigFormat`, mengurai teks menjadi `ConfigValue` dan menserialisasi `ConfigValue` kembali menjadi teks. Konversi antara dua format mana pun disusun melalui `ConfigValue` dan divalidasi terhadap `FormatCapabilities` yang dideklarasikan oleh format tujuan.

## Tata letak {#layout}

| Berkas | Isi di dalamnya |
|---|---|
| `mod.vr` | Ekspor ulang, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | ADT `ConfigValue`, predikat (`is_*`), pengakses (`as_*`), `type_name`, pembantu konstruktor |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | Pengurai TOML 1.0 (`parse`, `parse_table`), penulis (`stringify`, `stringify_pretty`), dan adaptor `TomlFormat` |
| `json.vr` | Adaptor JSON (`JsonFormat`) yang dibangun di atas `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## ConfigValue — pusat kategoris {#configvalue-the-categorical-hub}

```verum
public type ConfigValue is
      ConfigNull
    | ConfigBool(Bool)
    | ConfigInt(Int)
    | ConfigFloat(Float)
    | ConfigString(Text)
    | ConfigBytes(List<Byte>)
    | ConfigOffsetDateTime(Rfc3339Time)
    | ConfigLocalDateTime(Rfc3339Time)
    | ConfigLocalDate(Rfc3339Time)
    | ConfigLocalTime(Rfc3339Time)
    | ConfigDuration(Duration)
    | ConfigArray(List<ConfigValue>)
    | ConfigTable(Map<Text, ConfigValue>)
    | ConfigTagged(Text, Heap<ConfigValue>);
```

`core.configuration.value` juga menyediakan predikat tipe (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), pengakses yang mengembalikan `Maybe` (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name`, serta pintasan konstruktor (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

`FormatRegistry` menyimpan setiap adaptor terdaftar di balik `Shared<dyn ConfigFormat>`. `get_format` mencari pengidentifikasi terdaftarnya dan mengembalikan pegangan ke adaptor yang sama. Deteksi jalur, ekstensi, dan MIME (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) membandingkan secara tidak peka huruf besar/kecil dan memanggil adaptor setelah melepaskan kunci baca registri. Pengidentifikasi, ekstensi, atau tipe MIME yang tidak ada menghasilkan `Maybe.None`. Mendaftarkan pengidentifikasi yang sama dua kali mengembalikan `Result.Err`.

Interpreter saat ini melaporkan galat ketika pemilik bersama terakhir dari `dyn ConfigFormat` terdaftar dihancurkan, setelah pencarian dan pemanggilan adaptor yang berhasil.

Adaptor mengurai teks sumber menjadi `ConfigValue` dan menserialisasi nilai yang didukung kembali menjadi teks. Pemanggil dapat meneruskan nilai yang dihasilkan oleh satu adaptor ke adaptor lainnya.

## Protokol format dan opsi {#format-protocol-and-options}

`ConfigFormat` memperluas `Send + Sync` dan mengidentifikasi adaptor melalui `format_id()`, `display_name()`, `extensions()`, dan `mime_types()`. Metode `parse` dan `stringify` miliknya mengonversi antara teks dan `ConfigValue`. Metode padanannya `parse_with_options` dan `stringify_with_options` menerima argumen `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` adalah `ConfigValue` publik. `empty_options()` membangun tabel kosong. Adaptor yang hanya menerima nilai bawaan ini memanggil `options.require_empty(format_id)`. Tabel tidak kosong atau nilai lainnya mengembalikan `ConfigErrorKind.UnsupportedFeature` dengan pengidentifikasi format tersebut, koordinat sumber bernilai nol, dan `Maybe.None` sebagai jalurnya.

`capabilities()` mengembalikan `FormatCapabilities` dengan bidang publik yang dapat diperiksa pemanggil sebelum konversi. `default_capabilities()` menyetel `has_null`, `has_heterogeneous_arrays`, dan `single_root` ke `true`. Pelestarian komentar, bita, tanggal-waktu dengan offset dan lokal, durasi, referensi, serta pelestarian urutan kunci bernilai bawaan `false`. Setiap adaptor menyediakan kapabilitas yang didukung oleh kodeknya.

Adaptor TOML (`toml_format()`) melaporkan `has_heterogeneous_arrays` sebagai `true`. Sebagai contoh, `parse_table` membaca `items = [1, true, "two"]` sebagai bilangan bulat, boolean, dan string secara berurutan. Tabel TOML menggunakan `Map`, sehingga `preserves_key_order` bernilai `false`. Penulis TOML mengeluarkan nama tabel dan kunci dalam urutan terurut serta mempertahankan urutan entri larik, termasuk larik tabel.

Adaptor JSON (`json_format()`) mempertahankan bilangan bulat, nilai titik-ambang, string, boolean, null, larik, dan objek. Penulisnya mengembalikan `ConfigErrorKind.InvalidNumber` untuk bilangan titik-ambang tidak hingga dan `ConfigErrorKind.UnsupportedFeature` untuk nilai seperti bita, tanggal, dan durasi. Dokumen yang rusak membawa nomor baris, kolom, dan offset bita dari pengurai JSON.

Untuk konversi lintas format, `convert_value_to_text` dan `convert_text` menerapkan kapabilitas yang dideklarasikan oleh tujuan (dan `validate_conversion(value, dst_caps)` melaporkan fitur yang akan hilang tanpa menulis keluaran). Dengan `LossPolicy.AcceptWithWarnings`, nilai bita yang ditujukan untuk JSON menjadi string dalam alfabet Base64 standar dengan pengisian (*padded*). `ConvertedDocument` yang dikembalikan memaparkan `text` dan `warnings`. Setiap `ConversionWarning` mengidentifikasi `feature` asli, representasi `coerced_to`-nya, dan `path` pada dokumen sumber. Gunakan `LossPolicy.Reject` untuk mengembalikan galat `ConfigErrorKind.LossyConversion` ketika tujuan tidak dapat merepresentasikan nilai secara langsung, atau `LossPolicy.Accept` untuk memaksa konversi secara diam-diam.

## Titik masuk tingkat atas {#top-level-entry-points}

`core.configuration` mengekspor registri bawaan yang diinisialisasi secara malas (`builtin_registry()`) yang sudah diisi dengan adaptor TOML dan JSON, bersama empat fungsi bantu:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Adaptor kustom yang mengimplementasikan `ConfigFormat` dapat ditambahkan ke registri privat yang dibuat dengan `registry_new()` atau ke `builtin_registry()` melalui `register_format`.

## Taksonomi galat {#error-taxonomy}

`ConfigError` membawa format yang melaporkannya, jenis terstruktur, dan pesan. Pemanggil dapat membaca setiap bidang secara langsung. Untuk galat yang berlokasi di sumber, `line` dan `column` dimulai dari satu. Kolom menghitung bita UTF-8 dari awal baris. `byte_offset` menghitung bita dari awal dokumen, dimulai dari nol.

```verum
public type ConfigError is {
    public format_id: FormatId,
    public kind: ConfigErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
    public path: Maybe<Text>,
};
```

`config_err` membangun galat dengan `path` disetel ke `Maybe.None`. `with_path(error, path)` mengembalikan galat dengan jalur dokumen tersebut dan mempertahankan format, jenis, posisi sumber, serta pesannya. `config_error_kind_name(&kind)` mengembalikan nama varian kanonis, dan `category(&kind)` memetakan setiap `ConfigErrorKind` ke dalam lima tingkat `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` menyediakan pembantu `FormatId` kanonis (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Hanya TOML dan JSON yang menyertakan adaptor bawaan; pengidentifikasi lainnya tersedia untuk adaptor kustom atau eksternal. `core.configuration.json.from_json_error` menerjemahkan `JsonError` menjadi `ConfigError` sambil mempertahankan koordinat dan pesan yang dilaporkannya.

`FormatId` menerima 1–32 bita ASCII: bita pertama harus berupa huruf kecil `a`–`z`, dan sisanya dapat berupa huruf kecil, angka, `_`, atau `-`. Tipe ini adalah `Text` yang disempurnakan dengan implementasi eksplisit `PartialEq`, `Eq`, `Clone`, `Hash`, dan `Debug`. Perbandingan dan hashing mengamati teks di balik layar melalui pinjaman baca-saja; pengidentifikasi yang sama memiliki hash yang sama dengan pembawa teksnya. Pemformatan debug membungkus pengidentifikasi yang tervalidasi langsung dalam tanda kutip ganda karena alfabet ASCII yang diizinkan tidak mengandung karakter yang memerlukan pelolosan (*escaping*).

`kind` mengidentifikasi kegagalan tertentu:

| Kelompok | Jenis |
|---|---|
| Sintaktis | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Struktural | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Batas sumber daya | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Semantik / skema | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Konversi | `LossyConversion` `UnsupportedFeature` |
| I/O | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Contoh komposisi {#composition-example}

Fungsi ini mengonversi dokumen TOML yang berisi nilai-nilai kompatibel JSON. Misalnya, `answer = 42` menghasilkan `{"answer":42}`. Pemanggil menerima galat penguraian atau serialisasi jika salah satu operasi gagal.

```verum
mount core.configuration.error.ConfigError;
mount core.configuration.format.ConfigFormat;
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn toml_to_json(source: &Text) -> Result<Text, ConfigError> {
    let value = toml_format().parse(source)?;
    json_format().stringify(&value)
}
```

Gunakan `core.base.env.vars()` untuk membaca cuplikan (*snapshot*) lingkungan proses. Setiap iterasi menghasilkan pasangan `(Text, Text)` yang berisi nama dan nilainya.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // lipat ke dalam hamparan Anda sendiri sesuai strategi penggabungan yang diinginkan
}
```

Tidak ada pemuat skema bertipe bawaan, penggabung hamparan rekursif, atau interpolator lingkungan di dalam `core.configuration`. Kode aplikasi merakit nilai bawaan, dokumen terurai, dan hamparan lingkungan secara langsung dari `ConfigValue`, `ConfigFormat`, dan `core.base.env.vars()`.
