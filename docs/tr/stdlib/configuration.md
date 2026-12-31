---
sidebar_position: 11
title: configuration
description: "Biçimden bağımsız yapılandırma alt sistemi — ConfigValue merkezi, FormatRegistry, TOML 1.0 ve JSON bağdaştırıcıları, yetenek denetimli biçimler arası dönüştürme ve ConfigError taksonomisi."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/configuration/{error,format,value,merge,convert,toml,json} genelinde geçmektedir; biçim kimlikleri, ConfigError yönlendirmesi, ConfigValue Clone/Debug/Eq, katman birleştirme, yetenek denetimli dönüştürme ve TOML 1.0 / JSON gidiş-dönüşleri kapsanmaktadır. Yorumlayıcı altında FormatRegistry shared-dyn temizliği ve yerel AOT eşdeğerliği ayrıca izlenmektedir."
locale: "tr"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/tr/docs/stdlib/configuration"
---

# `core.configuration` — Evrensel yapılandırma alt sistemi {#core-configuration-universal-configuration-subsystem}

`core.configuration`, paylaşılan bir `ConfigValue` gösterimi aracılığıyla biçimler arasında yapılandırma belgelerini ayrıştırmak, serileştirmek ve dönüştürmek için **Katman 2 (data)** düzeyinde birleşik bir yüzey sağlar. Yerleşik bağdaştırıcılar **TOML 1.0** (`core.configuration.toml`) ve **JSON** (`core.configuration.json`) biçimlerini kapsar; özel biçimler ise `ConfigFormat` protokolü aracılığıyla aynı `FormatRegistry` kayıt defterine takılır.

**`core.configuration` ve `core.encoding` seçimi:**

- İnsan tarafından yazılan yapılandırma dosyaları (bildirimler, servis ayarları, TOML belgeleri), yol/uzantı/MIME üzerinden otomatik biçim algılama ve açık kayıp politikalarıyla yetenek denetimli biçimler arası dönüştürme için `core.configuration` kullanın.
- Yapılandırma merkezi soyutlamaları olmadan iletim biçimli makine alışverişi (JSON, Base64, onaltılık, varint, JSON Pointer) için doğrudan [`core.encoding`](/tr/docs/stdlib/encoding) kullanın.

## Hızlı başlangıç {#quick-start}

### Saf TOML ayrıştırma ve biçim-tanımlayıcı yardımcıları (disk G/Ç olmadan çalıştırılabilir) {#pure-toml-helpers}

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

### Dosya yolundan biçimi otomatik algılama {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // builtin_registry() üzerinden dosya adı uzantısından biçimi otomatik algıla.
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

    // Ayrıştırılan ConfigValue değerini builtin_registry() üzerinden JSON olarak serileştir.
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Yapılandırma API'si seçimi {#choosing-a-configuration-api}

| Gereksinim | API | Notlar |
| --- | --- | --- |
| TOML 1.0'ı doğrudan ayrıştırma veya biçimlendirme | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Sıfır kayıt defteri arama ek yüküyle doğrudan `TomlValue` / `TomlError` yüzeyi |
| Dosya adından yapılandırma biçimini otomatik algılama | `load_text_for_path(text, &filename)` | `.toml` ve `.json` dosyalarını `builtin_registry()` üzerinden `ConfigValue` içine yönlendirir |
| Açık bir biçim tanımlayıcısıyla ayrıştırma veya döküm alma | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Dosya uzantılarına dayanmadan belirlenimci biçim seçimi |
| Aslına uygunluk denetimleriyle belgeleri biçimler arasında dönüştürme | `convert(text, &src_id, &dst_id, policy)` | `LossPolicy` uygular ve hedef biçim kaynak türlerinden yoksunsa `ConversionWarning` bildirir |
| Temel varsayılanları ortam geçersiz kılmalarıyla katmanlama | `merge_values` / `merge_tables` (`core.configuration.value`) | `ConfigValue` tabloları üzerinde özyinelemeli derin katman birleştirme |
| İletim biçimli makine alışverişi (JSON, Base64, onaltılık, varint) | [`core.encoding`](/tr/docs/stdlib/encoding) | Yapılandırma merkezi veya katman soyutlamaları olmadan daha düşük düzeyli kodekler |

## Modül düzeni {#module-layout}

| Dosya | İçerik |
| --- | --- |
| `mod.vr` | Kök yeniden dışa aktarmalar, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | 14 varyantlı `ConfigValue` ADT, yüklemler (`is_*`), erişiciler (`as_*`), `type_name`, yapıcılar ve özyinelemeli katman birleştirme (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, arama ve algılama yardımcıları. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` ve kurallı `format_id_*` yardımcıları. |
| `toml.vr` | TOML 1.0 ayrıştırıcısı (`parse`, `parse_table`), serileştirici (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | `core.encoding.json` üzerinde `json_to_config_value`, `json_from_config_value`, `from_json_error` ve `register_json_format` ile JSON bağdaştırıcısı (`JsonFormat`, `json_format`). |

## Üst düzey giriş noktaları (`core.configuration`) {#top-level-entry-points-core-configuration}

Modül kökü, ilk erişimde TOML ve JSON bağdaştırıcılarını yayımlayan tembel ilklendirilmiş bir tekil kayıt defterini (`builtin_registry()`) sürdürür.

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | TOML ve JSON ile önceden doldurulmuş paylaşılan kayıt defterini döndürür. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | `format_id` için kayıtlı bağdaştırıcıyı kullanarak `text` girdisini ayrıştırır. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | `filename` uzantısından biçimi otomatik algılar ve `text` girdisini ayrıştırır. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | `format_id` için kayıtlı bağdaştırıcıyı kullanarak `value` değerini serileştirir. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | `src_id` ile ayrıştırır, `policy` altında yetenek denetimlerini uygular ve `dst_id` ile serileştirir. |

## `ConfigValue` — Evrensel değer merkezi {#configvalue-universal-value-hub}

`ConfigValue`, `Clone` (özyinelemeli derin kopya), `Debug`, yapısal `PartialEq` ve `Eq` uygular. Her biçim bağdaştırıcısı `ConfigValue` içine ayrıştırır ve desteklenen varyantları yeniden metne serileştirir.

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

### Yüklemler, erişiciler ve yapıcılar {#predicates-accessors-and-constructors}

Aşağıdaki tüm işlevler `core.configuration.value` içinde tanımlanır ve `core.configuration` düzeyinde yeniden dışa aktarılır:

| Grup | İşlevler | Notlar |
| --- | --- | --- |
| Yüklemler (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` `ConfigInt` veya `ConfigFloat` ile eşleşir; `is_datetime` dört zamansal varyantın tamamıyla eşleşir. |
| Değer erişicileri | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` ayrıca `ConfigInt` değerini `Float` türüne genişletir. |
| Ödünç alınan erişiciler | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Yükü klonlamadan ödünç alır. |
| Tanılama | `type_name(&ConfigValue) -> Text` | `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` veya `"tagged:<tag>"` döndürür. |
| Yapıcılar | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Programatik oluşturma için özlü değer yapıcıları. |
| Katman birleştirme | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Değişmez (immutable) özyinelemeli birleştirme: iç içe `ConfigTable` girdileri anahtar-anahtar birleşirken, `overlay` içindeki skalerler ve diziler `base` değerlerinin yerini alır. |

## `ConfigFormat`, `FormatCapabilities` ve `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### `ConfigFormat` protokolü ve `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

Bağdaştırıcıların `FormatRegistry` içinde iş parçacıkları arasında güvenle paylaşılabilmesi için `ConfigFormat`, `Send + Sync` protokolünü genişletir:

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

`ConfigFormatOptions` herkese açık bir `payload: ConfigValue` taşır. `empty_options()` boş bir tablo oluşturur; yapılandırılabilir seçenekleri olmayan bağdaştırıcılar `options.require_empty(format_id)` çağırır ve bu da boş olmayan herhangi bir yükte `ConfigErrorKind.UnsupportedFeature` döndürür.

### `FormatCapabilities` {#formatcapabilities}

`FormatCapabilities` türünün her alanı herkese açık bir `Bool` değeridir. `default_capabilities()`, `has_null`, `has_heterogeneous_arrays` ve `single_root` alanlarını etkinleştirir ve diğer tüm alanları `false` yapar:

| Alan | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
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

`FormatRegistry`, bir `RwLock` altında `Shared<dyn ConfigFormat>` girdilerini saklar. Aramalar bağdaştırıcı kodunu çalıştırmadan önce `Shared` tutamacını klonlar ve okuma kilidini serbest bırakır. Uzantı, yol ve MIME aramaları ASCII büyük/küçük harf duyarsızdır.

| İşlev | İmza | Açıklama |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Boş bir özel kayıt defteri oluşturur. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Bir bağdaştırıcıyı kaydeder; yinelenen `format_id` değerlerini reddeder. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Tam `FormatId` ile arama. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Uzantıyı (başta nokta olmadan) büyük/küçük harf duyarsız eşleştirir. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Son yol bölümünün uzantısını çıkarır ve eşleştirir. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Kayıtlı MIME türünü büyük/küçük harf duyarsız eşleştirir. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Tüm kayıtlı `FormatId` değerlerinin anlık görüntüsünü alır. |

:::note{title="Yorumlayıcı yıkıcı uyarısı"}
Yorumlayıcı altında, başarılı bir kayıt defteri araması ve bağdaştırıcı çağrısının ardından son `Shared<dyn ConfigFormat>` sahibinin yok edilmesi şu anda bir temizleme hatası bildirmektedir.
:::

## Biçimler arası dönüştürme ve `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` ayrıştırmayı, yetenek denetimini, zorlamayı (coercion) ve serileştirmeyi birleştirir:

| Öğe | İmza / Alanlar | Açıklama |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Desteklenmeyen hedef özelliklerin başarısız olmasını (`ConfigErrorKind.LossyConversion`), sessizce zorlanmasını veya yapılandırılmış uyarılarla zorlanmasını seçer. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Zorlanan tek bir değeri ve nokta/dizin yolunu (kökte `""`) açıklar. |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Hedef metin artı toplanan uyarılar (`Reject` ve `Accept` altında boştur). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Kaybolacak her değer için `"<path>: <feature>"` girdileri (kökte `"<root>: <feature>"`; `ConfigLocalDate`/`ConfigLocalTime` için `"local-date-or-time"`; `ConfigTagged` yüklerinin içine özyineleme yapmaz) döndüren deneme (dry-run) dolaşımı; boş liste kayıpsız demektir. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | `value` değerini `policy` altında `dst.capabilities()` özelliklerine zorlar ve dizgeye çevirir. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | `source` girdisini `src` ile ayrıştırır, ardından `dst` içine `convert_value_to_text` çalıştırır. |

`policy` değeri `Accept` veya `AcceptWithWarnings` olduğunda, hedefin `FormatCapabilities` yapısında bulunmayan özellikler şu şekilde zorlanır:

| Kaynak varyant | Denetlenen hedef yeteneği | Zorlanan gösterim |
| --- | --- | --- |
| `ConfigNull` | `has_null` | Boş dizge `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | Standart dolgulu Base64 dizgesi (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | RFC 3339 dizgesi (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | RFC 3339 dizgesi (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Sıkışık süre metni (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, negatif süreler için başta `"-"` ile; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(her zaman kayıplı)* | Etiketi soyar ve `payload` yükünü özyinelemeli olarak zorlar (`coerced_to: "untagged-payload"`). |
| Heterojen `ConfigArray` | `has_heterogeneous_arrays` | Dizgeleştirilmiş öğe değerlerinden oluşan dizi (null için `""`, mantıksallar için `"true"`/`"false"`, tamsayılar/kayan noktalılar için ondalık metin, dizgeler için ham metin, baytlar için Base64, zamansallar için RFC 3339, süreler için sıkışık metin, etiketli değerler için etiketsiz yükler, iç içe diziler için `[a, b]` ve iç içe tablolar için `{k=v}`; `coerced_to: "string-array"`). |

## Yerleşik biçim bağdaştırıcıları {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml`, yerleşik kaynak sınırlarıyla (derinlik 128, dizge 32 MiB, dizi 1.000.000 öğe, tablo 1.000.000 anahtar) katı bir [TOML 1.0.0](https://toml.io/en/v1.0.0) ayrıştırıcısı ve serileştiricisi uygular.

- **`TomlValue` (10 varyant):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` ve `TomlErrorKind`:** `TomlError`; `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (1 tabanlı satır ve UTF-8 bayt sütunu) ve `message(&self) -> &Text` sunar ve `Display`, `Debug`, `PartialEq` ile `Eq` uygular. `TomlErrorKind` 16 varyanta sahiptir (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| İşlev | İmza | Açıklama |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Bir TOML belgesini `TomlValue.TomlTable` olarak ayrıştırır. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Doğrudan kök tablo eşlemesine ayrıştırır. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Sıkışık satır içi gösterim. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Tablo dizilerinin öğe sırasını korurken anahtarları/alt tabloları sıralayan çok satırlı tablo düzeni. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | `ConfigValue` içine kayıpsız gömme. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Kısmi ters işlem; `ConfigNull`, `ConfigBytes`, `ConfigDuration` ve `ConfigTagged` türlerini `UnsupportedFeature` ile reddeder. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | `ConfigFormat` bağdaştırıcısı (`format_id = "toml"`, uzantı `"toml"`, MIME `"application/toml"` ve `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | `TomlFormat` bağdaştırıcısını `reg` içine kaydeder. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json`, `core.encoding.json` modülünü bir `ConfigFormat` bağdaştırıcısı (`format_id = "json"`, uzantı `"json"`, MIME `"application/json"`) olarak sarar. `core.configuration.toml` modülünden farklı olarak dönüştürme yardımcıları `json_` ön ekini taşır:

| İşlev | İmza | Açıklama |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | JSON `ConfigFormat` bağdaştırıcısını oluşturur. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | `JsonInt`, `JsonFloat`, `JsonNull`, dizileri ve nesneleri koruyan kayıpsız gömme. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Sonlu olmayan kayan noktalıları (`InvalidNumber`) ve baytlar, tarih-saatler, süreler ile etiketli değerler gibi JSON dışı varyantları (`UnsupportedFeature`) reddeder. |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Satır, sütun, bayt konumu ve iletiyi koruyarak `JsonError` hatasını çevirir. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | `JsonFormat` bağdaştırıcısını `registry` içine kaydeder. |

## Hata taksonomisi {#error-taxonomy}

Bir `ConfigError`; kaynak `format_id`, yapılandırılmış `kind`, kaynak koordinatları (`line` ve `column` UTF-8 bayt sütunlarıyla 1 tabanlıdır; `byte_offset` 0 tabanlıdır), okunabilir `message` ve isteğe bağlı belge `path` bilgisini taşır:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError`, `path` alanını `Maybe.None` olarak ayarlar.
- `with_path(err: ConfigError, path: Text) -> ConfigError`, diğer tüm alanları korurken `Maybe.Some(path)` ekler.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory`, her türü beş düzeyli `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`) içine eşler. `ConfigError`, `ConfigErrorKind` ve `ConfigErrorCategory` türlerinin tümü `Display`, `Debug`, `PartialEq`, `Eq` ve `Clone` uygular.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text`, kurallı varyant adını döndürür. `config_error_kind_name` işlevinin **`core.configuration.error`** içinde yer aldığına ve `core.configuration` kökünde yeniden dışa **aktarılmadığına** dikkat edin.

### `FormatId` ve kurallı yardımcılar {#formatid-and-canonical-helpers}

`FormatId`, 1–32 ASCII baytı kabul eden iyileştirilmiş bir `Text` türüdür: ilk bayt küçük `a`–`z` olmalı, kalan baytlar ise `a`–`z`, `0`–`9`, `_` veya `-` olmalıdır. Doğrudan alttaki `Text` taşıyıcısı üzerinde `PartialEq`, `Eq`, `Clone`, `Hash` ve `Debug` uygular.

`core.configuration.error` (kökte yeniden dışa aktarılır) 13 kurallı `FormatId` üreticisi tanımlar: `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue` ve `format_id_dhall`. Yalnızca TOML ve JSON yerleşik bağdaştırıcılarla gelir; kalan tanımlayıcılar `FormatRegistry` ile kaydedilen özel bağdaştırıcılar için ayrılmıştır.

### `ConfigErrorKind` varyantları {#configerrorkind-variants}

| Grup | `ConfigErrorCategory` | Varyantlar |
| --- | --- | --- |
| Sözdizimsel | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Yapısal | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Anlamsal / şema | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Kaynak sınırları | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Dönüştürme | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| G/Ç | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## İşlenmiş TOML ↔ JSON örnekleri {#worked-toml-json-examples}

### Doğrudan bağdaştırıcı bileşimi (kayıpsız alt küme) {#direct-adapter-composition-lossless-subset}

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

### Uyarılarla yetenek denetimli dönüştürme {#capability-checked-conversion-with-warnings}

Bir TOML belgesi (JSON'da bulunmayan) yerel bir tarih-saat içerdiğinde `LossPolicy.AcceptWithWarnings` bunu bir RFC 3339 dizgesine zorlar ve tam belge yolunu bildirir:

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

### Yapılandırma ve ortam değişkenlerini katmanlama {#layering-configuration-and-environment-variables}

Girdileri değiştirmeden varsayılanları, dosya ayarlarını ve ortam geçersiz kılmalarını katmanlamak için `merge_values` / `merge_tables` kullanın (`core.configuration` yerleşik bir türlenmiş şema bağlayıcısı veya şablon ara değerleyicisi içermez):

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

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` ve `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) ve [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — `ConfigValue` yüklemleri, erişicileri, özyinelemeli `Clone`/`Debug`/`Eq` ve `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) ve [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — yorumlayıcı altında kapsanan protokol seçenekleri ve yetenekler; `Shared<dyn ConfigFormat>` temizliği ayrıca izlenmektedir. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — `LossPolicy` doğrulaması, zorlaması ve iç içe yol tanılamaları. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — TOML 1.0 ayrıştırıcısı, okunaklı yazıcısı, tablo yolları ve bildirim fikstürleri. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — JSON bağdaştırıcısı gidiş-dönüşü ve hata çevirisi. |

## Ayrıca bakınız {#see-also}

- [`core.encoding`](/tr/docs/stdlib/encoding) — alttaki JSON ve Base64 kodekleri.
- [`core.time`](/tr/docs/stdlib/time) — `ConfigValue` içine gömülen `Rfc3339Time` ve `Duration` taşıyıcıları.
- [`core.cog`](/tr/docs/stdlib/cog) — `core.configuration.toml` ile ayrıştırılan paket bildirimleri.
- [`core.base`](/tr/docs/stdlib/base) — süreç ortamı katmanları için `core.base.env.vars()`.
