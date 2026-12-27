---
title: "JSON ayrıştırma ve doğrulama"
description: "Çalışma zamanı metnini JsonValue olarak ayrıştırın, uygulama alanlarını doğrulayın ve JSON çıktısı oluşturun."
locale: "tr"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/tr/docs/cookbook/json"
---

# JSON ayrıştırma ve doğrulama {#parse-and-validate-json}

`core.encoding.json`, çalışma zamanı metnini null, boole, sayı, dize, dizi ve
nesnelerden oluşan açık bir ağaç olan `JsonValue` yapısına ayrıştırır. Bu ağacı
ihtiyaç duyduğunuz alanları denetleyerek uygulama kayıtlarınıza çözümleyin.

`parse` ve `parse_strict` genel amaçlı seri çözücüler (deserializer) değildir.
İkisi de tür parametresi almaz ve bir tür ek açıklaması nedeniyle kaydınızı
döndürmez. `Serialize` ve `Deserialize` protokolleri ayrı bir serileştirme
arayüzünü tanımlar; bunları türetmek `json.parse(&text)` çağrısını bir kayıt
dönüşümüne dönüştürmez.

## Hızlı Başlangıç {#quick-start}

Bir bayt boyutu sınırı ile JSON'ı sıkı biçimde ayrıştırın, `stringify` ile
gidiş-dönüş serileştirmeyi doğrulayın ve yinelenen nesne anahtarlarının
reddedildiğini onaylayın:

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

## Belge ayrıştırma {#parse-a-document}

Girdi sözleşmesi bir belge boyutu sınırı ve tekrarlanan nesne anahtarlarının
reddedilmesini gerektirdiğinde `parse_strict` kullanın:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

Sınır, boşluk karakterleri ve kaçış dizileri dahil olmak üzere tüm UTF-8
kaynağını bayt cinsinden sayar. Ayrıştırıcı, JSON dizelerini ve kapsayıcılarını
oluşturmadan önce aşırı büyük bir belgeyi reddeder. Bu işlem, girdi katmanının
`Text` sağlamadan önce yaptığı bellek ayırmalarını sınırlamaz.

Yinelenen anahtar algılama, her nesne içindeki çözülmüş anahtarları karşılaştırır.
Örneğin `{"name": 1, "\u006eame": 2}` reddedilir; iki kardeş nesnede aynı
anahtarın bulunmasına izin verilir. İç içe nesneler de denetlenir. Her iki tam
belge giriş noktası da sondaki fazla içeriği, yorumları ve sondaki virgülleri
reddeder.

Uyumluluk giriş noktası olan `parse(source: &Text)` çağrısı, çağıran tarafından
sağlanan bir belge bayt sınırına sahip değildir ve tekrarlanan bir anahtar için
son değeri saklar. `decode` da aynı davranışı kullanır. Tüm bu giriş noktaları
uygulamanın iç içe geçme, dize ve koleksiyon sınırlarını korur.

`&[Byte]` olarak gelen sınırlı tel (wire) girdisi için
`decode_bytes_strict(bytes, max_bytes)` kullanın — geçersiz UTF-8'i özgün bayt
konumunda reddeder, `max_bytes` sınırını uygular ve çözülmüş yinelenen nesne
anahtarlarını reddeder. Ayrıca `parse_strict` çağırmadan önce UTF-8'i
`Text.from_utf8(bytes)` ile önceden doğrulayabilirsiniz. Buna karşılık,
`decode_bytes` kayıplı bir UTF-8 dönüşümü ve uyumluluk ayrıştırıcısını kullanır.

## Türlü bir kaydı açıkça çözme {#decode-a-typed-record-explicitly}

Aşağıdaki çözücü `host` alanının bir dize ve `port` alanının 1 ile 65535
arasında bir tam sayı olmasını gerektirir. Sözdizimi hatalarını şema
hatalarından ayrı tutar. Ek nesne alanları bu örnek tarafından yok sayılır;
girdi sözleşmeniz bunları yasaklıyorsa izin verilen anahtarlar denetimi ekleyin.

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

Örneğin `{"host":"localhost","port":8080}` beklenen biçime sahiptir.
`{"host":"localhost","port":"8080"}` tam sayı denetiminden geçemez ve eksik
bir `port` farklı bir şema hatası üretir. Aralık denetimi `parse_config`
işlevine aittir; JSON ayrıştırıcı uygulamanın port kurallarını bilmez.

Varsayılanları, yeniden adlandırılmış anahtarları, iç içe kayıtları ve bilinmeyen
alan davranışını çözücünüzde seçin. Tek başına başarılı bir JSON ayrıştırması bu
politikalardan hiçbirini belirlemez.

## Dinamik değerleri okuma {#read-dynamic-values}

Biçimi çalışma zamanında belirlendiğinde değeri `JsonValue` olarak tutun.
Erişimciler `Maybe` döndürür (ve `is_null()` bir `Bool` döndürür), böylece eksik
veya yanlış türdeki değerlerin açıkça ele alınmasına olanak tanır:

| Erişimci | Sonuç |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; yalnızca tam sayı varyantı |
| `as_float()` | `Maybe<Float>`; tam sayı varyantını da dönüştürür |
| `as_string()` | `Maybe<Text>`; dize yükünü klonlar |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

Değişebilir erişimciler `as_array_mut()` ve `as_object_mut()`, ayrıca
`Map<Text, JsonValue>` için `JsonMap` takma adı da dışa aktarılır.

`core.base.data.parse_json(input: Text)` ise `Result<Data, DataError>` döndüren
ayrı bir ayrıştırıcıdır. `Data` ve `JsonValue` farklı varyantlara ve erişimcilere
sahiptir. JSON ayrıştırıcı bir `Data.try_into<User>()` kayıt dönüşümü sağlamaz;
yukarıdaki açık çözümleme yaklaşımını veya ayrı olarak uygulanmış bir seri
çözücüyü kullanın.

## JSON çıktısı oluşturma {#build-json-output}

Bir `JsonValue` oluşturun ve `stringify`, `encode` (`stringify` takma adı) veya
`stringify_pretty` işlevine geçirin. Yukarıdaki `ServerConfig` ile devam edersek:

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

`json_null`, `json_bool`, `json_int`, `json_float`, `json_string`, `json_array`
ve `json_object` oluşturucuları karşılık gelen değer varyantlarını sarar.
`json_number`, kayan noktalı oluşturucunun bir başka adıdır.

Her iki serileştirici de eksiksiz bir `Text` döndürür. Güzel yazdırma (pretty
printing) sabit iki boşluklu girintileme kullanır; bir yazıcı havuzu
(writer-sink) veya biçimlendirme seçenekleri parametresi yoktur. Döndürülen
metni seçtiğiniz G/Ç API'si üzerinden yazın.

## Ayrıştırıcı hatalarını işleme {#handle-parser-errors}

`JsonError` bir kayıt türüdür. Bir tanılama için `line`, `column`, `byte_offset`
ve `message` alanlarını okuyun ya da belirli bir politika için `kind` üzerinde
eşleştirme yapın. Satır ve sütun konumları bir tabanlıdır (sütunlar kaynak
baytlarını sayar) ve `byte_offset` girdinin başından itibaren sıfır tabanlıdır.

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

Katı ayrıştırıcı, paylaşılan sözdizimi ve sınır hatalarına şu hata türlerini ekler:

| Tür | Anlam |
|---|---|
| `DuplicateKey` | Çözülmüş bir nesne anahtarı aynı nesne içinde tekrarlanıyor |
| `DocumentTooLarge` | Kaynak bayt uzunluğu `max_bytes` değerini aşıyor |
| `InvalidLimit` | `max_bytes` negatif |

Boş bir belge ayrıştırmada yine başarısız olur. Sıfır bayt sınırı boş olmayan
hiçbir JSON belgesine izin vermez. Eksik bir uygulama alanı gibi şema hataları,
yukarıda `ConfigError.Schema` örneğinde olduğu gibi çözücü tarafından işlenir;
bunlar `JsonErrorKind` varyantları değildir.

## JSON Lines işleme {#process-json-lines}

Ayrıştırma, bütün bir değer ağacı oluşturur. Bu modülde bir JSON olay
ayrıştırıcısı veya akışlı serileştirici yoktur. JSON Lines için girdi
katmanınızda her tam satırı çerçeveleyin ve sınırlayın, ardından her seferinde
bir satır ayrıştırın:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Boş satırları dosya biçiminize göre ele alın. Kabul edilen her satır bir
`JsonValue` verir; ardından kayıt çözücünüzü uygulayın. Her seferinde bir satır
ayrıştırmak ayrıştırıcıya geçirilen belgeyi sınırlar, ancak bir girdi okuyucunun
da kendi satır uzunluğu sınırına ihtiyacı vardır.

`parse_value`, ardından daha fazla girdi gelen baştaki bir değeri kabul eder.
Sonucunda tüketilen bayt sayısı veya imleç yoktur, bu nedenle artımlı akış
çerçevelemesi sağlamaz.

## Temsil ayrıntıları {#representation-details}

- **Bellek:** ayrıştırılmış dizeler `Text` depolamasına; diziler ve nesneler
  `List` ve `Map` depolamasına sahiptir. Sıfır bellek ayırmalı ayrıştırma
  varsaymayın.
- **Sayılar:** `JsonInt`, `Int` saklar; ondalık/üstel biçimler `JsonFloat`
  kullanır. `Int` aralığı dışındaki bir tam sayı belirteci kayan noktaya düşer,
  bu da duyarlılık kaybına yol açabilir. Kesin sayısal gereksinimleri açıkça
  doğrulayın.
- **Kayan nokta çıktısı:** JSON'da `NaN` veya sonsuzluk değerleri yoktur.
  Serileştirmeden önce sonluluğu doğrulayın; `stringify` bu tür değerler için
  hata sonucu olmadan `Text` döndürür.
- **Nesne sırası:** serileştirme, eşlem (map) yineleme sırasını izler ve
  anahtarları sıralamaz. İmzalar için kanonik JSON olarak sıradan `stringify`
  çıktısını kullanmayın.

Bu çalışma zamanı API'leri
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)
dosyasında tanımlıdır. [Etiketli hazır değerler (Tagged literals)](/tr/docs/language/tagged-literals)
ayrı bir derleyici yolu kullanır; bunların doğrulaması bir çalışma zamanı `Text`
değeri ayrıştırıldığında çalışmaz.

## Ayrıca bakınız {#see-also}

- [Kodlama başvurusu](/tr/docs/stdlib/encoding) — JSON değerleri, giriş
  noktaları ve diğer veri biçimleri.
- [Temel kütüphane](/tr/docs/stdlib/base) — ayrı `Data`, `Serialize` ve
  `Deserialize` arayüzleri.
- [Metin yardımcıları](/tr/docs/stdlib/text) — metin ve UTF-8 dönüşümü.
