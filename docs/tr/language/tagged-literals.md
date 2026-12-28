---
sidebar_position: 25
title: Etiketli Değişmezler
description: "Alan tipli değişmezler — sql#, json#, rx#, url#, d#, sh# ve daha fazlası."
locale: "tr"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/tr/docs/language/tagged-literals"
---

# Etiketli Değişmezler {#tagged-literals}

Verum'un etiketli değişmezleri, derleyicinin düz `Text` yerine bir alan türü
(`SqlQuery`, `Regex`, `Uri`, `Json`, `ShellCommand`, …) atayabilmesi için
dizge içeriğine bir alan etiketi ekler. Dilbilgisi herhangi bir tanımlayıcıya
etiket olarak izin verir ve yaklaşık kırk yerleşik etiket derleyici tarafından
doğrudan tanınır.

Yazım her zaman aynıdır:

```verum
tag#"content"          // tek satırlı — kaçışlar işlenir
tag#"""content"""      // ham, çok satırlı — kaçış yok
```

:::warning{title="Ardışık düzenler arasında güncel doğrulama ve alçaltma kapsamı"}
Etiketli değişmezlerin işlenmesi, varsayılan CLI ardışık düzeni ile tek
başına makro genişletme ardışık düzeni arasında farklılık gösterir:

- **Varsayılan CLI `CompilationPipeline` (`verum check`, `verum run`, `verum build`)**:
  - **Ayrıştırma zamanı yapısal denetimleri (`verum_fast_parser`)** yalnızca
    `json#` (geçerli başlangıç JSON belirteci ve dengeli `{}` / `[]` / tırnaklar)
    ve `sh#` (dengeli tırnaklar ve `${...}` dışında sonda ters eğik çizgi
    olmaması) için çalışır. Diğer tüm etiketler (`url#`, `ip#`, `d#`, `ver#`,
    `rx#`, `sql#`, …) içerik doğrulaması olmadan kabul edilir.
  - **Tür denetimi (`verum_types`)**, tanınan her etikete kendi nominal türünü
    (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`, `SqlQuery`,
    `ShellCommand`, …) atar; bu nedenle tür uyuşmazlıkları reddedilir:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    `json#` ve `sh#` dışındaki etiketlerdeki hatalı biçimlendirilmiş gövdeler
    `verum check` tarafından reddedilmez:

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **Kod üretimi (`verum_vbc`)**: **`sh#"..."`** doğrudan
    `core.shell.command.ShellCommand.new(...)` içine alçaltılır; Katman 0 ve
    Katman 1 AOT genelinde `core.shell.escape.Escaper.posix` aracılığıyla
    `${expr}` üzerinde otomatik POSIX kaçışı ve açık `$unsafe{expr}`
    eklemeleri sunar. Diğer etiketli değişmezler şu anda çalışma zamanında
    düz dizge sabitlerine alçaltılır.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  Yerleşik etiketler (`d#`, `dur#`, `rx#`, `interval#`, `mat#`, `url#`/`uri#`,
  `email#`, `uuid#`/`guid#`, `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + lehçe
  etiketleri ve `sh#`) için tam derleme zamanı içerik ayrıştırıcıları
  `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`)
  içinde yer alır ve `MacroExpansionPhase`, `LiteralKind::Tagged` düğümlerini
  işlediğinde çalışır. `LiteralRegistry` API'si ve geçiş mimarisi için
  **[Değişmez işleyicileri](/tr/docs/language/meta/literal-handlers)**
  sayfasına bakın.

`sh#"..."` dışında, çalışma zamanında doğrulama ve alan yöntemleri
gerektiğinde çalışma zamanı alan nesnelerini her standart kütüphane türünün
kendi kurucusu üzerinden oluşturun (örneğin `Regex.new`, `Url.parse` veya
`Uuid.parse`).
:::

## Neden etiketli değişmezler? {#why-tagged-literals}

Düz bir `Text`, derleyiciye taşıdığı baytların alanı hakkında hiçbir şey
söylemez. Etiketli değişmezler bir **alan etiketi**, bir **nominal sonuç
türü** ve (`LiteralRegistry` aracılığıyla) bir **derleme zamanı
ayrıştırıcısı** ilişkilendirir:

| Yazdığınız                             | Nominal tür (`verum_types`) | `LiteralRegistry` ayrıştırıcısı |
|----------------------------------------|-----------------------------|---------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                      | JSON ayrıştırıcısı (+ ayrıştırma zamanı yapısal denetimi) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                  | SQL lehçe ayrıştırıcısı         |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                     | düzenli ifade doğrulayıcısı     |
| `url#"https://example.com/path"`       | `Uri`                       | URI ayrıştırıcısı (RFC 3986)    |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                  | ISO-8601 ayrıştırıcısı          |
| `ip#"2001:db8::1"`                     | `IpAddr`                    | *(yalnızca tür; yerleşik ayrıştırıcı yok)* |
| `ver#"1.2.3-rc.4"`                     | `Version`                   | *(yalnızca tür; yerleşik ayrıştırıcı yok)* |

Ayrı nominal türler atamak, tür denetimi sırasında alan değişmezlerini türsüz
`Text`'ten ayırırken; `LiteralRegistry`, `MacroExpansionPhase` içinde
kullanılan derleme zamanı ayrıştırıcılarını sağlar.

## Tam etiket kayıt defteri {#the-full-tag-registry}

Ayrıştırıcı (`LiteralKind::Contract` kullanan `contract#` dışında) her
`tag#"..."` / `tag#"""..."""` kaynak değişmezini `LiteralKind::Composite`
olarak alçaltır ve `verum_types` aşağıda gösterilen nominal türleri atar
(`crates/verum_types/src/infer/env.rs`). Tanınmayan etiketler, özel bir
`@tagged_literal` bildirimi tarafından işlenmedikçe `Text` türüne geri döner.

### Veri değişimi {#data-interchange}

```verum
json#"..."     → Json            // ayrıştırma zamanında temel yapısal denetim
json5#"..."    → Text            // Composite tiplemesinde eşleşmez; Text'e geri döner
yaml#"..."     → Yaml            // takma ad: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#`, ayrıştırma zamanında temel JSON yapısını denetler (geçerli başlangıç
JSON belirteci ve dengeli küme parantezleri, köşeli parantezler ve tırnaklar)
ve `LiteralRegistry` içinde tam JSON ayrıştırması yapar:

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#` sözlükçünün etiket dilbilgisi tarafından tanınır, ancak ayrıştırıcının
`Composite` tipleme tablosu ona ayrı bir nominal tür atamaz; bu nedenle `Text`
türüne geri döner. Nominal tipleme ve ayrıştırma zamanı yapısal denetimleri
istediğinizde `json#` kullanmayı tercih edin.

### Sorgu dilleri {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // takma ad: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` şu anda `sql#` değişmezlerine parametresiz nominal `SqlQuery`
türünü atar. `LiteralRegistry` içinde SQL ayrıştırıcısı (`sql#`,
`sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`,
`mysql#`) lehçe sözdizimini doğrular, `${expr}` parametre yuvalarını sayar ve
64 bitlik bir deyim parmak izi hesaplar.

### Örüntü eşleştirme {#pattern-matching}

```verum
rx#"..."       → Regex           // takma adlar: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // takma ad: jsonpath#
```

`LiteralRegistry`, `rx#` ve `regex#` için (`MacroExpansionPhase` içinde
çalıştırılan) bir derleme zamanı düzenli ifade doğrulayıcısı içerir. Varsayılan
CLI ardışık düzeninde `rx#"..."`, örüntüyü doğrulamadan veya çalışma zamanı
`Regex` değerine derlemeden `Regex` türünü atar — `Regex.new(...)` ile
yürütülebilir örüntüler oluşturmak için
[Yemek Kitabı → Regex](/tr/docs/cookbook/regex) ve
[`text/regex`](/tr/docs/stdlib/text) sayfalarına bakın.

:::danger{title="core/ içindeki somut bildirimlere karşılık nominal etiket türleri"}

`verum_types` tarafından atanan birkaç etiket türü, `core/` içinde eşleşen
somut bir `type` bildirimi bulunmayan sembolik nominal adlardır:

- **`core/` içinde bildirilenler**: `Regex`, `GlobPattern`, `JsonPath`,
  `JsonValue`, `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`,
  `Duration`, `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer` ve
  `ShellCommand` (`core.net.http.Version` türünün anlamsal bir sürüm türü
  değil, HTTP protokol sürümü enumu olduğuna dikkat edin).
- **Yalnızca nominal (somut `core/` tür bildirimi yok)**: `CsvData`,
  `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`,
  `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`,
  `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`, `Base64`,
  `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`, `GeoCoord`,
  `ChemicalFormula` ve `MusicNotation`.

Ek olarak tür denetleyicisi iki ayrı etiket tablosu taşır:
`LiteralKind::Composite` olarak ayrıştırılan kaynak değişmezleri
(`crates/verum_types/src/infer/env.rs`) `Uri`, `Json`, `Yaml`, `Xml`,
`HtmlTemplate`, `CssStyles`, `Hostname`, `ChemicalFormula`, `MusicNotation` ve
`GeoCoord` türlerini kullanırken; `LiteralKind::Tagged` için
`infer_tagged_literal_type` (`crates/verum_types/src/infer/modules.rs`) bu
etiketleri `Url`, `JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`,
`CssStylesheet`, `Host`, `Chemical`, `Musical` ve `GeoPoint` türlerine eşler
(ayrıca `json5#` etiketini `JsonValue` ve `ratio#` etiketini `Ratio` türüne
eşler). Kaynak `url#"..."` `Composite` yolunu izlediği için `core.net.url.Url`
yerine `Uri` olarak tiplenir.

Şu anda çalışma zamanında düz dizge sabitlerine alçaltılan diğer etiketlerin
aksine — **`sh#"..."` doğrudan `core.shell.command.ShellCommand`'a alçaltılır**
(`ShellCommand.new(...)`); hem Katman 0 hem de Katman 1 AOT genelinde
`Escaper.posix` aracılığıyla `${expr}` üzerinde otomatik POSIX kaçışı ve açık
`$unsafe{expr}` kaçışsız eklemeleri sunar (bkz.
[Betik modu → `sh#` değişmezleri](/tr/docs/getting-started/script-mode#top-level-statements)).
Yürütülebilir kodda diğer alanlar için değerleri her standart kütüphane
türünün kendi kurucusu aracılığıyla oluşturun (`Regex.new`, `Url.parse`,
`Uuid.parse`, vb.).
:::

### Tanımlayıcılar {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (infer_tagged_literal_type içinde `Url`)
uri#"..."      → Uri             // genel URI (infer_tagged_literal_type içinde `Url`)
email#"..."    → Email           // takma ad: mail#
path#"..."     → PathBuf         // dosya sistemi yolu
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // takma ad: guid#
urn#"..."      → Urn
```

### Zamansal {#temporal}

```verum
d#"2026-04-17"                → DateTime   // takma adlar: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // takma ad: duration#
tz#"Europe/Warsaw"            → Timezone   // takma ad: timezone#
```

Tüm `d#`, `date#`, `datetime#` ve `dt#` değişmezleri nominal `DateTime` türünü
atar; `Time` için `time#`, `Duration` için `dur#`/`duration#` ve `Timezone`
için `tz#`/`timezone#` kullanın.

### Ağ iletişimi {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 veya v6
ip#"2001:db8::1"             → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // infer_tagged_literal_type içinde `Host`
```

### Sürümleme, kodlama {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // takma adlar: semver#, version#
b64#"SGVsbG8="                → Base64     // takma ad: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // takma ad: percent#
```

### Yapılandırılmış {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // takma ad: matrix#
vec#"1, 2, 3"                 → Vector     // takma ad: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // infer_tagged_literal_type içinde `Ratio`
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Kod / betik {#code-script}

```verum
sh#"..."                      → ShellCommand  // takma adlar: shell#, bash#; POSIX-kaçışlı `${expr}` + `$unsafe{expr}`
css#"..."                     → CssStyles     // takma ad: style# (infer_tagged_literal_type içinde `CssStylesheet`)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // biçimsel belirtim değişmezi (`LiteralKind::Contract`)
```

### Bilimsel {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // takma adlar: chemical#, formula#
music#"C major"               → MusicNotation    // takma adlar: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // infer_tagged_literal_type içinde `GeoPoint`
```

## Aradeğerleme: etiketli değişmezler içinde `${expr}` {#interpolation-expr-inside-tagged-literals}

Etiketli değişmezler `${expr}` ile ifade aradeğerlemesini destekler — tek bir
`$` düz karakterdir.

`sh#"..."` içinde VBC kod üreteci, `${expr}` eklemelerini hem Katman 0 hem de
Katman 1 AOT genelinde doğrudan alçaltır ve her aradeğerlenmiş değeri
`core.shell.escape.Escaper.posix` üzerinden kaçışlar (`$unsafe{expr}` ise
kaçışlanmamış metni açıkça ekler):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

`sql#` ve `json#` içinde `${expr}`, alan ayrıştırıcısı için parametre veya
değer ekleme konumlarını işaretler:

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

`sql#` parametre yuvası çıkarımının `LiteralRegistry` (`MacroExpansionPhase`)
içinde çalıştığını, varsayılan CLI ardışık düzeninde ise şu anda yalnızca
`sh#` etiketinin tam `${expr}` çalışma zamanı alçaltması gerçekleştirdiğini
unutmayın.

## Tekli ve üçlü tırnaklar {#single-vs-triple-quotes}

| Biçim                | Kaçışlar? | Çok satırlı? | Kapanış tırnağı kuralı |
|----------------------|-----------|--------------|------------------------|
| `tag#"..."`          | evet      | hayır        | `"` değişmezi kapatır; iç tırnakları `\"` ile kaçışlayın |
| `tag#"""..."""`      | hayır     | evet         | gömülü `"` ve `""` düz karakterdir; ardışık `N >= 3` adet `"` değişmezi sonda `N - 3` düz tırnakla kapatır |

Üçlü tırnak içindeki içerik **hamdır** — `\n` yok, `\t` yok. Gövde içindeki
tek `"` ve çift `""` için kaçış gerekmez; üç veya daha fazla ardışık `"`
dizisi değişmezi kapatır ve içeriğin sonunda `N - 3` adet tırnağı korur:

```verum
let quoted = rx#""""bar"""";    // örüntü "bar" olur (4 kapanış tırnağı -> 1 düz " + """)
```

Aradeğerleme (`${expr}`) hem tekli hem de üçlü biçimlerde çalışır.

## Özel etiketler {#custom-tags}

Kullanıcı tanımlı etiketli değişmez işleyicileri, açık bir dönüş türüne sahip
tek parametreli bir `meta fn` üzerine `@tagged_literal("tag")` eklenerek
bildirilir:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // KDL'yi derleme zamanında ayrıştır ve bir KdlDoc oluşturan belirteçler yay
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

1. Geçiş (`MetaRegistryPhase`) sırasında zorunlu kılınan kurallar:

1. İşleyici bir `meta fn` üzerinde `@tagged_literal("tag")` taşımalıdır.
2. Tam olarak bir parametre (değişmezin içeriği) almalı ve açık bir dönüş türü
   bildirmelidir.
3. Doğrulama hataları `CompileDiag.emit_error(...)` (veya ifade konumunda
   `@error(...)`) aracılığıyla bildirilir.

Tam kayıt ve dağıtım durumu (`ParsedLiteral::Custom` ile yerleşik
`LiteralRegistry` ayrıştırıcıları karşılaştırması) için
**[Değişmez işleyicileri](/tr/docs/language/meta/literal-handlers)** sayfasına
bakın.

## Tür sisteminde etiketli değişmezler {#tagged-literals-in-the-type-system}

Bir etiketli değişmezin nominal türü iyileştirmeler ve `const` bildirimleriyle
bileşir:

```verum
// İyileştirilmiş değer:
let even: Int { self % 2 == 0 } = 42;

// Nominal türüyle etiketli değişmez:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## `@verify` ile etkileşim {#interaction-with-verify}

Düzenli ifadelere karşı eşleştirme yapan kodu doğrularken, `Regex.new(...)`
ile derlenmiş bir `Regex` oluşturun ve `.is_match(text)` çağırın
(`Text.matches` bir düzenli ifade yüklemi değil, bir alt dize yineleyicisidir):

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

## Dilbilgisi {#grammar}

[Dilbilgisi referansından](/tr/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Ayrıca bkz. {#see-also}

- **[Sözdizimi](/tr/docs/language/syntax#tagged-literals)** — sözlüksel yüzey.
- **[Değişmez işleyicileri](/tr/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal` ve `@interpolation_handler`.
- **[Metaprogramlama](/tr/docs/language/meta/overview)** — derleme zamanı programlama ve çok geçişli kayıt.
- **[`text/regex`](/tr/docs/stdlib/text)** — `Regex` API'si.
- **[Güvenlik](/tr/docs/guides/security)** — güvenli aradeğerleme ve enjeksiyona karşı savunma.
