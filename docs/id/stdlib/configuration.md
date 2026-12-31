---
sidebar_position: 11
title: konfigurasi
description: "Subsistem konfigurasi agnostik-format — pusat ConfigValue, FormatRegistry, adaptor TOML 1.0 dan JSON, konversi lintas format dengan pemeriksaan kapabilitas, serta taksonomi ConfigError."
status: partial
status_detail: "Uji kesesuaian interpreter lulus di seluruh core-tests/configuration/{error,format,value,merge,convert,toml,json}, mencakup ID format, perutean ConfigError, ConfigValue Clone/Debug/Eq, penggabungan lapisan, konversi dengan pemeriksaan kapabilitas, serta round-trip TOML 1.0 / JSON. Pembersihan shared-dyn FormatRegistry di bawah interpreter dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/id/docs/stdlib/configuration"
---

# `core.configuration` — Subsistem konfigurasi universal {#core-configuration-universal-configuration-subsystem}

`core.configuration` menyediakan permukaan terpadu pada **Ring 2 (data)** untuk mengurai, menserialisasi, dan mengonversi dokumen konfigurasi lintas format melalui representasi `ConfigValue` bersama. Adaptor bawaan mencakup **TOML 1.0** (`core.configuration.toml`) dan **JSON** (`core.configuration.json`), sedangkan format kustom terhubung ke `FormatRegistry` yang sama melalui protokol `ConfigFormat`.

**Kapan memilih `core.configuration` vs `core.encoding`:**

- Gunakan `core.configuration` untuk berkas konfigurasi yang ditulis manusia (manifes, setelan layanan, dokumen TOML), deteksi otomatis format menurut jalur/ekstensi/MIME, dan konversi lintas format dengan pemeriksaan kapabilitas beserta kebijakan kehilangan (*loss policy*) eksplisit.
- Gunakan [`core.encoding`](/id/docs/stdlib/encoding) secara langsung untuk pertukaran mesin format-wire (JSON, Base64, hex, varint, JSON Pointer) tanpa abstraksi pusat konfigurasi.

## Mulai cepat {#quick-start}

### Pembantu penguraian TOML murni dan pengenal format (dapat dijalankan tanpa I/O disk) {#pure-toml-helpers}

```verum
mount core.configuration.toml.{parse, stringify_pretty};
mount core.configuration.{format_id_json, format_id_toml};
mount core.configuration.error.{ConfigErrorKind, config_error_kind_name};

fn main() {
    let src = "name = \"orders-api\"\nport = 8080\n";
    let doc = parse(&src).unwrap();
    let rendered = stringify_pretty(&doc);
    assert(rendered.contains("orders-api"));
    assert(rendered.contains("8080"));
    assert(format_id_toml() != format_id_json());
    let name = config_error_kind_name(&ConfigErrorKind.UnexpectedEof);
    assert_eq(name, "UnexpectedEof");
    print(f"configuration ok: toml={format_id_toml()}, kind={name}\n");
}
```

### Deteksi otomatis format dari jalur berkas {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Auto-detect format from filename extension via builtin_registry().
    let filename = "Verum.toml";
    let doc = load_text_for_path(toml_source, &filename)?;
    let root = as_table(&doc).unwrap();
    let k_name = "name".to_text();
    let k_port = "port".to_text();
    let name_val = root.get_key_value(&k_name).unwrap().1;
    let port_val = root.get_key_value(&k_port).unwrap().1;
    let name = as_string(name_val).unwrap();
    let port = as_int(port_val).unwrap();
    assert(!name.is_empty());
    assert(port > 0);

    // Serialisasikan ConfigValue hasil urai sebagai JSON melalui builtin_registry().
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Memilih API konfigurasi {#choosing-a-configuration-api}

| Kebutuhan | API | Catatan |
| --- | --- | --- |
| Mengurai atau memformat TOML 1.0 secara langsung | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Permukaan `TomlValue` / `TomlError` langsung dengan nol overhead pencarian registri |
| Mendeteksi otomatis format konfigurasi dari nama berkas | `load_text_for_path(text, &filename)` | Merutekan `.toml` dan `.json` melalui `builtin_registry()` ke dalam `ConfigValue` |
| Mengurai atau mengeluarkan dengan pengenal format eksplisit | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Pemilihan format deterministik tanpa bergantung pada ekstensi berkas |
| Mengonversi dokumen antar format dengan pemeriksaan kesetiaan | `convert(text, &src_id, &dst_id, policy)` | Menegakkan `LossPolicy` dan melaporkan `ConversionWarning` saat format tujuan tidak memiliki tipe sumber |
| Melapisi nilai bawaan dasar dengan timpaan lingkungan | `merge_values` / `merge_tables` (`core.configuration.value`) | Penggabungan lapisan mendalam rekursif di atas tabel `ConfigValue` |
| Pertukaran mesin format-wire (JSON, Base64, hex, varint) | [`core.encoding`](/id/docs/stdlib/encoding) | Kodek tingkat lebih rendah tanpa abstraksi pusat konfigurasi atau pelapisan |

## Tata letak modul {#module-layout}

| Berkas | Isi |
| --- | --- |
| `mod.vr` | Ekspor ulang akar, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | ADT 14-varian `ConfigValue`, predikat (`is_*`), pengakses (`as_*`), `type_name`, konstruktor, dan penggabungan lapisan rekursif (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, pembantu pencarian & deteksi. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name`, dan pembantu `format_id_*` kanonis. |
| `toml.vr` | Parser TOML 1.0 (`parse`, `parse_table`), penyerialisasi (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | Adaptor JSON (`JsonFormat`, `json_format`) di atas `core.encoding.json` dengan `json_to_config_value`, `json_from_config_value`, `from_json_error`, dan `register_json_format`. |

## Titik masuk tingkat atas (`core.configuration`) {#top-level-entry-points-core-configuration}

Akar modul memelihara registri singleton yang diinisialisasi secara malas (`builtin_registry()`) yang memublikasikan adaptor TOML dan JSON pada akses pertama.

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Mengembalikan registri bersama yang telah diisi terlebih dahulu dengan TOML dan JSON. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Mengurai `text` menggunakan adaptor terdaftar untuk `format_id`. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Mendeteksi otomatis format dari ekstensi `filename` dan mengurai `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Menserialisasi `value` menggunakan adaptor terdaftar untuk `format_id`. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Mengurai dengan `src_id`, menerapkan pemeriksaan kapabilitas di bawah `policy`, dan menserialisasi dengan `dst_id`. |

## `ConfigValue` — Pusat nilai universal {#configvalue-universal-value-hub}

`ConfigValue` mengimplementasikan `Clone` (salinan mendalam rekursif), `Debug`, `PartialEq` struktural, dan `Eq`. Setiap adaptor format mengurai ke dalam `ConfigValue` dan menserialisasi varian yang didukung kembali menjadi teks.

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

### Predikat, pengakses, dan konstruktor {#predicates-accessors-and-constructors}

Seluruh fungsi di bawah didefinisikan di `core.configuration.value` dan diekspor ulang pada `core.configuration`:

| Kelompok | Fungsi | Catatan |
| --- | --- | --- |
| Predikat (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` cocok dengan `ConfigInt` atau `ConfigFloat`; `is_datetime` cocok dengan keempat varian temporal. |
| Pengakses nilai | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` juga memperlebar `ConfigInt` menjadi `Float`. |
| Pengakses pinjaman | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Meminjam muatan tanpa mengklona. |
| Diagnostik | `type_name(&ConfigValue) -> Text` | Mengembalikan `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"`, atau `"tagged:<tag>"`. |
| Konstruktor | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Pembangun nilai ringkas untuk konstruksi terprogram. |
| Penggabungan lapisan | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Penggabungan rekursif tak-berubah (*immutable*): entri `ConfigTable` bersarang digabung kunci demi kunci sementara skalar dan larik dari `overlay` menggantikan `base`. |

## `ConfigFormat`, `FormatCapabilities`, dan `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### Protokol `ConfigFormat` dan `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` memperluas `Send + Sync` sehingga adaptor dapat dibagikan secara aman lintas thread di dalam `FormatRegistry`:

```verum
public type ConfigFormat is protocol extends Send + Sync {
    fn format_id(&self) -> FormatId;
    fn display_name(&self) -> Text;
    fn extensions(&self) -> List<Text>;
    fn mime_types(&self) -> List<Text>;
    fn capabilities(&self) -> FormatCapabilities;
    fn parse(&self, source: &Text) -> Result<ConfigValue, ConfigError>;
    fn parse_with_options(&self, source: &Text, options: &ConfigFormatOptions) -> Result<ConfigValue, ConfigError>;
    fn stringify(&self, value: &ConfigValue) -> Result<Text, ConfigError>;
    fn stringify_with_options(&self, value: &ConfigValue, options: &ConfigFormatOptions) -> Result<Text, ConfigError>;
};
```

`ConfigFormatOptions` membawa `payload: ConfigValue` publik. `empty_options()` membangun tabel kosong; adaptor tanpa opsi yang dapat dikonfigurasi memanggil `options.require_empty(format_id)`, yang mengembalikan `ConfigErrorKind.UnsupportedFeature` pada payload yang tidak kosong.

### `FormatCapabilities` {#formatcapabilities}

Setiap bidang `FormatCapabilities` adalah `Bool` publik. `default_capabilities()` mengaktifkan `has_null`, `has_heterogeneous_arrays`, dan `single_root` serta menyetel semua bidang lain ke `false`:

| Bidang | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
| --- | --- | --- |
| `preserves_comments` | `false` | `false` |
| `has_null` | `true` | `false` |
| `has_bytes` | `false` | `false` |
| `has_offset_datetime` | `false` | `true` |
| `has_local_datetime` | `false` | `true` |
| `has_duration` | `false` | `false` |
| `has_references` | `false` | `false` |
| `has_heterogeneous_arrays` | `true` | `true` |
| `preserves_key_order` | `false` | `false` |
| `single_root` | `true` | `true` |

### `FormatRegistry` {#formatregistry}

`FormatRegistry` menyimpan entri `Shared<dyn ConfigFormat>` di bawah `RwLock`. Pencarian mengklona handle `Shared` dan melepaskan kunci baca sebelum menjalankan kode adaptor. Pencarian ekstensi, jalur, dan MIME bersifat tidak peka huruf besar/kecil ASCII (*case-insensitive*).

| Fungsi | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Membuat registri privat kosong. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Mendaftarkan adaptor; menolak `format_id` ganda. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Mencari berdasarkan `FormatId` persis. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Mencocokkan ekstensi (tanpa titik awal), tidak peka huruf besar/kecil. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Mengekstrak ekstensi segmen jalur akhir lalu mencocokkannya. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Mencocokkan tipe MIME terdaftar, tidak peka huruf besar/kecil. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Mengambil snapshot seluruh nilai `FormatId` yang terdaftar. |

:::note{title="Catatan destruktor interpreter"}
Di bawah interpreter, menghancurkan pemilik `Shared<dyn ConfigFormat>` terakhir setelah pencarian registri dan pemanggilan adaptor yang berhasil saat ini melaporkan galat pembersihan.
:::

## Konversi lintas format dan `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` menggabungkan penguraian, pemeriksaan kapabilitas, koersi, dan serialisasi:

| Item | Tanda tangan / Bidang | Deskripsi |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Memilih apakah fitur tujuan yang tidak didukung akan gagal (`ConfigErrorKind.LossyConversion`), dikoersi secara diam-diam, atau dikoersi dengan peringatan terstruktur. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Menjelaskan satu nilai yang dikoersi dan jalur titik/indeksnya (`""` pada akar). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Teks tujuan ditambah peringatan yang dikumpulkan (kosong di bawah `Reject` dan `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Penelusuran uji-coba yang mengembalikan entri `"<path>: <feature>"` (`"<root>: <feature>"` pada akar; `"local-date-or-time"` untuk `ConfigLocalDate`/`ConfigLocalTime`; tidak melakukan rekursi ke dalam muatan `ConfigTagged`) untuk setiap nilai yang akan hilang; daftar kosong berarti nirkehilangan (*lossless*). |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Mengkoersi `value` ke `dst.capabilities()` di bawah `policy` lalu mengubahnya menjadi string. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Mengurai `source` dengan `src`, lalu menjalankan `convert_value_to_text` ke dalam `dst`. |

Ketika `policy` bernilai `Accept` atau `AcceptWithWarnings`, fitur yang tidak ada pada `FormatCapabilities` tujuan dikoersi sebagai berikut:

| Varian sumber | Kapabilitas tujuan yang diperiksa | Representasi hasil koersi |
| --- | --- | --- |
| `ConfigNull` | `has_null` | String kosong `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | String Base64 ber-padding standar (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | String RFC 3339 (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | String RFC 3339 (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Teks durasi ringkas (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, dengan awalan `"-"` untuk durasi negatif; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(selalu lossy)* | Melepas tag dan secara rekursif mengkoersi `payload` (`coerced_to: "untagged-payload"`). |
| `ConfigArray` heterogen | `has_heterogeneous_arrays` | Larik nilai elemen yang dijadikan string (`""` untuk null, `"true"`/`"false"` untuk boolean, teks desimal untuk int/float, teks mentah untuk string, Base64 untuk bita, RFC 3339 untuk temporal, teks ringkas untuk durasi, muatan tak bertag untuk nilai bertag, `[a, b]` untuk larik bersarang, dan `{k=v}` untuk tabel bersarang; `coerced_to: "string-array"`). |

## Adaptor format bawaan {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` mengimplementasikan parser dan penyerialisasi [TOML 1.0.0](https://toml.io/en/v1.0.0) yang ketat dengan batas sumber daya bawaan (kedalaman 128, string 32 MiB, larik 1.000.000 elemen, tabel 1.000.000 kunci).

- **`TomlValue` (10 varian):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` & `TomlErrorKind`:** `TomlError` memaparkan `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (baris berindeks-1 dan kolom bita UTF-8), dan `message(&self) -> &Text`, serta mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`. `TomlErrorKind` memiliki 16 varian (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Fungsi | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Mengurai dokumen TOML sebagai `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Mengurai langsung ke dalam peta tabel akar. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Representasi sebaris yang ringkas. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Tata letak tabel multi-baris dengan kunci/subtabel terurut sambil mempertahankan urutan elemen array-of-tables. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Penyematan nirkehilangan ke dalam `ConfigValue`. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Inversi parsial; menolak `ConfigNull`, `ConfigBytes`, `ConfigDuration`, dan `ConfigTagged` dengan `UnsupportedFeature`. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | Adaptor `ConfigFormat` (`format_id = "toml"`, ekstensi `"toml"`, MIME `"application/toml"` dan `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Mendaftarkan `TomlFormat` ke dalam `reg`. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` membungkus `core.encoding.json` sebagai adaptor `ConfigFormat` (`format_id = "json"`, ekstensi `"json"`, MIME `"application/json"`). Berbeda dengan `core.configuration.toml`, pembantu konversinya membawa awalan `json_`:

| Fungsi | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Mengonstruksi adaptor `ConfigFormat` JSON. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Penyematan nirkehilangan yang mempertahankan `JsonInt`, `JsonFloat`, `JsonNull`, larik, dan objek. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Menolak float tak-berhingga (`InvalidNumber`) dan varian non-JSON seperti bita, datetime, durasi, serta nilai bertag (`UnsupportedFeature`). |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Menerjemahkan `JsonError` sambil mempertahankan baris, kolom, offset bita, dan pesan. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Mendaftarkan `JsonFormat` ke dalam `registry`. |

## Taksonomi galat {#error-taxonomy}

Sebuah `ConfigError` membawa `format_id` asal, `kind` terstruktur, koordinat sumber (`line` dan `column` berindeks-1 dengan kolom bita UTF-8; `byte_offset` berindeks-0), `message` yang dapat dibaca manusia, dan `path` dokumen opsional:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` menyetel `path` ke `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` melampirkan `Maybe.Some(path)` sambil mempertahankan seluruh bidang lainnya.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` memetakan setiap jenis ke `ConfigErrorCategory` lima tingkat (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`). `ConfigError`, `ConfigErrorKind`, dan `ConfigErrorCategory` seluruhnya mengimplementasikan `Display`, `Debug`, `PartialEq`, `Eq`, dan `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` mengembalikan nama varian kanonis. Perhatikan bahwa `config_error_kind_name` berada di **`core.configuration.error`** dan **tidak** diekspor ulang pada akar `core.configuration`.

### `FormatId` dan pembantu kanonis {#formatid-and-canonical-helpers}

`FormatId` adalah `Text` terperhalus yang menerima 1–32 bita ASCII: bita pertama harus huruf kecil `a`–`z`, dan bita sisanya boleh `a`–`z`, `0`–`9`, `_`, atau `-`. Tipe ini mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Hash`, dan `Debug` langsung di atas pembawa `Text` dasarnya.

`core.configuration.error` (diekspor ulang pada akar) mendefinisikan 13 pabrik `FormatId` kanonis: `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, dan `format_id_dhall`. Hanya TOML dan JSON yang menyertakan adaptor bawaan; pengidentifikasi sisanya dicadangkan untuk adaptor kustom yang didaftarkan dengan `FormatRegistry`.

### Varian `ConfigErrorKind` {#configerrorkind-variants}

| Kelompok | `ConfigErrorCategory` | Varian |
| --- | --- | --- |
| Sintaktis | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Struktural | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Semantik / skema | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Batas sumber daya | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Konversi | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| I/O | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Contoh terapan TOML ↔ JSON {#worked-toml-json-examples}

### Komposisi adaptor langsung (himpunan bagian nirkehilangan) {#direct-adapter-composition-lossless-subset}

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

### Konversi dengan pemeriksaan kapabilitas beserta peringatan {#capability-checked-conversion-with-warnings}

Ketika dokumen TOML berisi datetime natif (yang tidak dimiliki JSON), `LossPolicy.AcceptWithWarnings` mengkoersinya menjadi string RFC 3339 dan melaporkan jalur dokumen yang tepat:

```verum
mount core.configuration.{
    ConfigError, ConvertedDocument, LossPolicy, convert_text,
};
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn export_manifest_json(toml_doc: &Text) -> Result<ConvertedDocument, ConfigError> {
    let src = toml_format();
    let dst = json_format();
    let converted = convert_text(toml_doc, &src, &dst, LossPolicy.AcceptWithWarnings)?;
    for w in converted.warnings.iter() {
        print(f"coerced {w.path}: {w.feature} -> {w.coerced_to}");
    }
    Result.Ok(converted)
}
```

### Melapiskan konfigurasi dan variabel lingkungan {#layering-configuration-and-environment-variables}

Gunakan `merge_values` / `merge_tables` untuk melapiskan nilai bawaan, setelan berkas, dan penimpaan lingkungan tanpa memutasi masukan (`core.configuration` tidak menyertakan pengikat skema bertipe bawaan atau interpolator templat):

```verum
mount core.base.env.vars;
mount core.configuration.{ConfigValue, merge_tables, string_v};

fn overlay_env_prefix(base: &Map<Text, ConfigValue>, prefix: &Text) -> Map<Text, ConfigValue> {
    let mut env_layer: Map<Text, ConfigValue> = Map.new();
    for (key, value) in vars() {
        if key.starts_with(prefix) {
            let trimmed = key.substring(prefix.len(), key.len()).to_lowercase();
            env_layer.insert(trimmed, string_v(value));
        }
    }
    merge_tables(base, &env_layer)
}
```

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err`, dan `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) dan [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — predikat, pengakses `ConfigValue`, `Clone`/`Debug`/`Eq` rekursif, serta `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) dan [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — opsi protokol dan kapabilitas tercakup di bawah interpreter; pembersihan `Shared<dyn ConfigFormat>` dilacak secara terpisah. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — validasi, koersi `LossPolicy`, dan diagnostik jalur bersarang. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — parser, penulis cetak-rapi, jalur tabel, dan fiksatur manifes TOML 1.0. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — round-trip adaptor JSON dan penerjemahan galat. |

## Lihat juga {#see-also}

- [`core.encoding`](/id/docs/stdlib/encoding) — kodek JSON dan Base64 yang mendasarinya.
- [`core.time`](/id/docs/stdlib/time) — pembawa `Rfc3339Time` dan `Duration` yang disematkan di dalam `ConfigValue`.
- [`core.cog`](/id/docs/stdlib/cog) — manifes paket yang diurai dengan `core.configuration.toml`.
- [`core.base`](/id/docs/stdlib/base) — `core.base.env.vars()` untuk lapisan lingkungan proses.
