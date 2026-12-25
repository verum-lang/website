---
sidebar_position: 11
title: configuration
description: "Biçimden bağımsız yapılandırma alt sistemi — ConfigValue modeli, FormatRegistry, TOML ve JSON bağdaştırıcıları, yetki denetimli biçimler arası dönüştürme ve ConfigError taksonomisi."
status: regression-only
locale: "tr"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/tr/docs/stdlib/configuration"
---

# `core.configuration` — Evrensel yapılandırma alt sistemi {#core-configuration-universal-configuration-subsystem}

Paylaşılan bir `ConfigValue` gösterimi aracılığıyla kayıtlı biçimler arasında
yapılandırma belgelerini ayrıştırmak, serileştirmek ve dönüştürmek için
birleştirilmiş bir yüzey.

## Mimari özeti {#architecture-summary}

```text
┌────────────────────────────────────────────────────────────────────────┐
│ Katman 3 — giriş noktaları: load_text, dump_text, convert, registry    │
├────────────────────────────────────────────────────────────────────────┤
│ Katman 2 — biçim protokolü + kayıt defteri, dönüştürme, hata sınıfları │
├────────────────────────────────────────────────────────────────────────┤
│ Katman 1 — yerleşik biçim bağdaştırıcıları (TOML ve JSON)              │
├────────────────────────────────────────────────────────────────────────┤
│ Katman 0 — değer (ConfigValue ADT — evrensel merkez)                   │
└────────────────────────────────────────────────────────────────────────┘
```

Her yapılandırma biçimi `ConfigFormat` protokolünü gerçekler; metni
`ConfigValue` değerine ayrıştırır ve `ConfigValue` değerini tekrar metne
serileştirir. Herhangi iki biçim arasındaki dönüştürmeler `ConfigValue`
üzerinden birleştirilir ve hedef biçimin bildirdiği `FormatCapabilities`
değerlerine göre doğrulanır.

## Düzen {#layout}

| Dosya | İçeriği |
|---|---|
| `mod.vr` | Yeniden dışa aktarımlar, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | `ConfigValue` ADT, yüklemler (`is_*`), erişimciler (`as_*`), `type_name`, yapıcı yardımcıları |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | TOML 1.0 ayrıştırıcısı (`parse`, `parse_table`), yazıcısı (`stringify`, `stringify_pretty`) ve `TomlFormat` bağdaştırıcısı |
| `json.vr` | `core.encoding.json` üzerine kurulu JSON bağdaştırıcısı (`JsonFormat`) (`to_config_value`, `from_config_value`, `from_json_error`) |

## ConfigValue — kategorik merkez {#configvalue-the-categorical-hub}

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

`core.configuration.value` ayrıca tür yüklemleri (`is_null`, `is_bool`,
`is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`,
`is_duration`, `is_array`, `is_table`, `is_tagged`), `Maybe` döndüren
erişimciler (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`,
`as_array`, `as_table`), `type_name` ve yapıcı kısayolları (`null`, `bool_v`,
`int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`,
`empty_array`) sağlar.

Bir `FormatRegistry`, kayıtlı her bağdaştırıcıyı `Shared<dyn ConfigFormat>`
arkasında tutar. `get_format`, kayıtlı tanımlayıcısını arar ve aynı
bağdaştırıcıya bir tutamaç döndürür. Yol, uzantı ve MIME algılaması
(`detect_by_path`, `detect_by_extension`, `detect_by_mime`) büyük/küçük harfe
duyarsız olarak karşılaştırır ve kayıt defteri okuma kilidini serbest
bıraktıktan sonra bağdaştırıcıları çağırır. Eksik bir tanımlayıcı, uzantı veya
MIME türü `Maybe.None` üretir. Aynı tanımlayıcıyı iki kez kaydetmek `Result.Err`
döndürür.

Yorumlayıcı, başarılı bir arama ve bağdaştırıcı çağrısının ardından kayıtlı
bir `dyn ConfigFormat` değerinin son paylaşılan sahibi yok edildiğinde şu anda
bir hata bildirmektedir.

Bağdaştırıcılar kaynak metni `ConfigValue` içine ayrıştırır ve desteklenen
değerleri tekrar metne serileştirir. Bir çağırıcı, bir bağdaştırıcının ürettiği
değeri başka bir bağdaştırıcıya geçirebilir.

## Biçim protokolü ve seçenekler {#format-protocol-and-options}

`ConfigFormat`, `Send + Sync` protokolünü genişletir ve bir bağdaştırıcıyı
`format_id()`, `display_name()`, `extensions()` ve `mime_types()` aracılığıyla
tanımlar. `parse` ve `stringify` yöntemleri metin ile `ConfigValue` arasında
dönüştürme yapar. Karşılık gelen `parse_with_options` ve
`stringify_with_options` yöntemleri bir `&ConfigFormatOptions` argümanı alır.

`ConfigFormatOptions.payload`, genel (public) bir `ConfigValue` alanıdır.
`empty_options()` boş bir tablo oluşturur. Yalnızca bu varsayılanı kabul eden
bağdaştırıcılar `options.require_empty(format_id)` çağrısı yapar. Boş olmayan
bir tablo veya başka herhangi bir değer; o biçim tanımlayıcısı, sıfır kaynak
koordinatları ve yol olarak `Maybe.None` ile `ConfigErrorKind.UnsupportedFeature`
döndürür.

`capabilities()`, çağırıcıların dönüştürme öncesinde inceleyebileceği genel
alanlara sahip `FormatCapabilities` döndürür. `default_capabilities()`,
`has_null`, `has_heterogeneous_arrays` ve `single_root` alanlarını `true`
olarak ayarlar. Yorum koruma, baytlar, göreli ve yerel tarih-saatler, süreler,
başvurular ve anahtar sırası koruma varsayılan olarak `false` değerindedir.
Her bağdaştırıcı, kodeğinin desteklediği yetenekleri sağlar.

TOML bağdaştırıcısı (`toml_format()`), `has_heterogeneous_arrays` alanını `true`
olarak bildirir. Örneğin, `parse_table` işlevi `items = [1, true, "two"]`
ifadesini sırasıyla bir tam sayı, bir mantıksal değer ve bir metin olarak okur.
TOML tabloları `Map` kullandığından `preserves_key_order` değeri `false` olur.
TOML yazıcısı tablo adlarını ve anahtarlarını sıralı düzende yazar ve tablo
dizileri dahil dizi girdilerinin sırasını korur.

JSON bağdaştırıcısı (`json_format()`) tam sayıları, kayan noktalı sayıları,
metinleri, mantıksal değerleri, null değerini, dizileri ve nesneleri korur.
Yazıcısı, sonlu olmayan kayan noktalı sayılar için
`ConfigErrorKind.InvalidNumber`; baytlar, tarihler ve süreler gibi değerler için
`ConfigErrorKind.UnsupportedFeature` döndürür. Hatalı biçimlendirilmiş bir
belge, JSON ayrıştırıcısının satır, sütun ve bayt konumunu taşır.

Biçimler arası dönüştürme için `convert_value_to_text` ve `convert_text`
hedefin bildirdiği yetenekleri uygular (ve `validate_conversion(value, dst_caps)`
çıktı yazmadan kaybolacak özellikleri bildirir). `LossPolicy.AcceptWithWarnings`
ile JSON'a giden bir bayt değeri, standart dolgulu Base64 alfabesinde bir metne
dönüşür. Döndürülen `ConvertedDocument`, `text` ve `warnings` alanlarını sunar.
Her `ConversionWarning` özgün `feature` özelliğini, onun `coerced_to`
dönüştürülmüş gösterimini ve kaynak belgedeki `path` yolunu tanımlar. Hedef
değeri doğrudan temsil edemediğinde `ConfigErrorKind.LossyConversion` hatası
döndürmek için `LossPolicy.Reject` veya sessizce zorlamak (coerce) için
`LossPolicy.Accept` kullanın.

## Üst düzey giriş noktaları {#top-level-entry-points}

`core.configuration`, TOML ve JSON bağdaştırıcılarıyla önceden doldurulmuş,
tembel başlatılan bir yerleşik kayıt defteri (`builtin_registry()`) ile dört
kolaylık işlevi dışa aktarır:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

`ConfigFormat` gerçekleyen özel bağdaştırıcılar, `registry_new()` ile
oluşturulan özel bir kayıt defterine veya `register_format` aracılığıyla
`builtin_registry()` içine eklenebilir.

## Hata taksonomisi {#error-taxonomy}

Bir `ConfigError`; hatayı bildiren biçimi, yapılandırılmış bir türü ve bir
iletiyi taşır. Çağırıcılar her alanı doğrudan okuyabilir. Kaynak içinde
konumlandırılmış bir hata için `line` ve `column` birden başlar. Sütun,
satırın başından itibaren UTF-8 baytlarını sayar. `byte_offset`, sıfırdan
başlayarak belgenin başından itibaren baytları sayar.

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

`config_err`, `path` alanı `Maybe.None` olarak ayarlanmış bir hata oluşturur.
`with_path(error, path)` bu belge yoluna sahip bir hata döndürür ve biçim,
tür, kaynak konumu ve iletiyi korur. `config_error_kind_name(&kind)` kurallı
varyant adını döndürür ve `category(&kind)` her `ConfigErrorKind` değerini beş
düzeyli `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`,
`EcConversion`, `EcInternal`) içine eşler.

`core.configuration.error` kurallı `FormatId` yardımcılarını
(`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`,
`format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`,
`format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`,
`format_id_dhall`) sağlar. Yalnızca TOML ve JSON yerleşik bağdaştırıcılarla
sunulur; kalan tanımlayıcılar özel veya harici bağdaştırıcılar için mevcuttur.
`core.configuration.json.from_json_error`, bir `JsonError` hatasını bildirilen
koordinatlarını ve iletisini koruyarak `ConfigError` hatasına çevirir.

`FormatId` 1–32 ASCII baytı kabul eder: ilki küçük harf `a`–`z` olmalıdır ve
geri kalanı küçük harfler, rakamlar, `_` veya `-` olabilir. Açık `PartialEq`,
`Eq`, `Clone`, `Hash` ve `Debug` gerçeklenimlerine sahip iyileştirilmiş
(refined) bir `Text` türüdür. Karşılaştırma ve karma (hash) hesaplama,
alttaki metni salt okunur ödünç almalar üzerinden gözlemler; eşit
tanımlayıcılar metin taşıyıcılarıyla aynı karma değerine sahiptir. İzin
verilen ASCII alfabesi kaçış gerektiren karakter içermediğinden, hata ayıklama
biçimlendirmesi doğrulanmış tanımlayıcıyı doğrudan çift tırnak içine alır.

`kind`, belirli başarısızlığı tanımlar:

| Grup | Türler |
|---|---|
| Sözdizimsel | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Yapısal | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Kaynak sınırları | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Anlamsal / şema | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Dönüştürme | `LossyConversion` `UnsupportedFeature` |
| G/Ç | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Birleştirme örneği {#composition-example}

Bu işlev, JSON uyumlu değerler içeren bir TOML belgesini dönüştürür. Örneğin,
`answer = 42` girdisi `{"answer":42}` üretir. İşlemlerden herhangi biri
başarısız olursa çağırıcı ayrıştırma veya serileştirme hatasını alır.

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

Süreç ortamının bir anlık görüntüsünü okumak için `core.base.env.vars()`
kullanın. Her yineleme, bir ad ve değerini içeren bir `(Text, Text)` çifti
üretir.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // birleştirme stratejinize göre kendi katmanınıza (overlay) katlayın
}
```

`core.configuration` içinde yerleşik bir türlenmiş şema yükleyici, özyinelemeli
katman birleştirici veya ortam değişkeni ara değerleyici (interpolator)
yoktur. Uygulama kodu varsayılanları, ayrıştırılmış belgeleri ve ortam
katmanlarını doğrudan `ConfigValue`, `ConfigFormat` ve `core.base.env.vars()`
kullanarak bir araya getirir.
