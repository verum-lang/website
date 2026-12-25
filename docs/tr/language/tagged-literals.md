---
sidebar_position: 25
title: Etiketli Değişmezler
description: "Derleme zamanında doğrulanan değişmezler — sql#, json#, rx#, url#, d# ve daha fazlası."
locale: "tr"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/tr/docs/language/tagged-literals"
---

# Etiketli Değişmezler {#tagged-literals}

Verum'un etiketli değişmezleri, bir bayt dizgesi ile güçlü tipli, derleme
zamanında doğrulanan bir değer arasındaki köprüdür. Dilbilgisi herhangi bir
tanımlayıcıya etiket olarak izin verir; yaklaşık kırk etiket derleyici
tarafından hazır olarak tanınır ve `Text` yerine gerçek türler (`SqlQuery`,
`Regex`, `Uri`, …) üretir.

Yazım her zaman aynıdır:

```verum
tag#"content"          // tek satırlı — kaçışlar işlenir
tag#"""content"""      // ham, çok satırlı — kaçış yok
```

Derleyici ayrıştırma zamanında her etiketli değişmeze kendi **türünü** verir —
bu yarısı çalışır ve `Int` beklenen bir yerde kullanılan `Uri`'yi yakalamak
için önemli olan yarıdır.

:::warning{title="İçerik doğrulanmaz"}
Açıkça geçersiz olan içerikler **her** etiket tarafından kabul edilir.
İncelemenin tamamı üç dosyadan oluşur ve iddiayı kendiniz yeniden
çalıştırabilmeniz için burada yer alır:

```verum
// bad.vr — aşağıdaki her değişmez kendi etiketi için anlamsızdır
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr` komutu hiçbir tanılama vermeden **0** çıkış koduyla
sonlanır. Her değişmezi iyi biçimlendirilmiş biriyle değiştirmek de 0 ile
sonlanır; bu tek başına hiçbir şey kanıtlamaz — dosyayı yok sayan bir
denetleyici de iki kez 0 verirdi. Bu nedenle inceleme, MUTLAKA başarısız olması
gereken üçüncü bir dosya içerir:

```verum
// mustfail.vr — kontrol dosyası
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

Bu kontrol iki iş görür. Denetleyicinin gerçekten bu dosyayı okuduğunu ve
etiketin değişmeze `Text` değil `Uri` türü verdiğini gösterir. Tür atanır;
yalnızca içerik incelenmeden geçer. Dolayısıyla hatalı biçimlendirilmiş bir
değişmez bugün derleme hatası değildir; değeri tükettiğiniz yerde oluşacak
hataya karşı önlem alın.
:::

## Neden etiketli değişmezler? {#why-tagged-literals}

Düz bir `Text`, derleyiciye taşıdığı baytların şekli hakkında hiçbir şey
söylemez. Etiketli değişmezler bir **dilbilgisi** ve bir **sonuç türü**
ilişkilendirir:

| Yazdığınız                             | Aldığınız          | Doğrulayan                     |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | JSON5 esnek ayrıştırıcısı      |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | SQL dilbilgisi                 |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | regex derleyicisi              |
| `url#"https://example.com/path"`       | `Uri`              | URL ayrıştırıcısı (RFC 3986)   |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | ISO-8601 ayrıştırıcısı         |
| `ip#"2001:db8::1"`                     | `IpAddr`           | IPv4/IPv6 ayrıştırıcısı        |
| `ver#"1.2.3-rc.4"`                     | `Version`          | anlamsal sürümleme ayrıştırıcısı |

Önemli özellik: hatalı biçimlendirilmiş bir değer bir Verum programında **var
olamaz**. Doğrulayıcılar herhangi bir kod üretilmeden önce çalışır.

## Tam etiket kayıt defteri {#the-full-tag-registry}

Dilbilgisi etiketleri kategoriye göre gruplar. Aşağıda listelenen her kategori
derleyici tarafından kabul edilir; özel etiketler kullanıcı tanımlı makrolara
geri döner.

### Veri değişimi {#data-interchange}

Her değişmezi `Int` gereken yere geçirip derleyicinin adlandırdığı türü
okuyarak kontrol edilen sonuç türleri:

```verum
json#"..."     → Json
json5#"..."    → Text            // Ayırt edici bir tür DEĞİLDİR — aşağıya bakın
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` tuhaf olanıdır: düz `Text` üretir, yani yalnızca yazım olarak bir
takma addır ve diğerlerinin sahip olduğu tür disiplininden hiçbirini taşımaz.
Denetleyicinin yardımını istiyorsanız `json#` yazın.

`json#` JSON5'e yakın **esnek** bir dilbilgisi uygular:

```verum
let cfg = json#"""
    {
        name: "verum",       // tırnaksız anahtarlar
        features: [
            "refinement",
            "dependent",     // sondaki virgüle izin verilir
        ],
        /* blok yorumlarına izin verilir */
        quoted_ok: 'single quotes too',
    }
""";
```

Yukarıdaki esnek dilbilgisi örneği etiketin *ne için* olduğudur; ancak bu
sayfanın başındaki uyarıda belirtildiği gibi içeriğin bugün o dilbilgisine
karşı gerçekten denetlenmediğini, dolayısıyla hiç JSON olmayan bir gövdenin
de derlendiğini unutmayın.

### Sorgu dilleri {#query-languages}

```verum
sql#"..."      → SqlQuery        // yaygın uzantılarla SQL-92
gql#"..."      → GraphQLDoc      // takma ad: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

SQL değişmezleri *yapılandırılmış sorgu tiplemesine* katılır: derleyici
sorgunun bağlama değişkenlerinden parametre türlerini ve sonuç satırı şeklini
çıkarır.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### Örüntü eşleştirme {#pattern-matching}

```verum
rx#"..."       → Regex           // takma ad: re#, regex#
glob#"..."     → GlobPattern     // kabuk tarzı globbing
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

Düzenli ifade değişmezleri derleme zamanında doğrulanır. Bir düzenli ifadeye
**derlenmezler** — `rx#"..."` ifadesinin bugün gerçekte ne yaptığını ölçen
[cookbook/regex](/tr/docs/cookbook/regex) sayfasındaki tehlike kutusuna bakın.
Genel API'leri [`text/regex`](/tr/docs/stdlib/text) sayfasındadır.

:::danger{title="Bu sayfadaki on sekiz biçimden onu var olmayan bir türü adlandırıyor"}

`core/` içinde bildirilen her tür arasında yorumlar soyulmuş olarak yapılan
sayım (böylece yorum içindeki bir ad bildirim sanılmaz):

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nothing
```

Eksik olanlar: `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` →
`DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` →
`MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` →
`Urn`, `xpath` → `XPathExpr`.

Mevcut ve tür olarak kullanılabilir olanlar: `Regex`, `GlobPattern`,
`JsonPath`, `JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration` ve
`ShellCommand`. Şu anda çalışma zamanında düz bir dizge sakladıkları için
yöntem çağrılarının `Text`'e yönlendirildiği diğer etiketlerin aksine —
**`sh#"..."` doğrudan `core.shell.command.ShellCommand`'a indirgenir**
(`ShellCommand.new(...)`); hem Katman 0 hem de Katman 1 AOT genelinde
`Escaper.posix` aracılığıyla `${expr}` üzerinde otomatik POSIX kaçışı ve açık
`$unsafe{expr}` kaçışsız yerleştirmeleri sunar (bkz.
[Betik modu → `sh#` değişmezleri](/tr/docs/getting-started/script-mode#top-level-statements)).
Diğer etiketler için regex sayfası mevcut düz-dizge davranışını belgelemektedir.

Derleyicinin iki yarısı `url#` konusunda da anlaşamaz: bir tablo `Url` der,
diğeri `Uri` der ve `Uri` hiçbir yerde bildirilmemiştir — denetleyici var
olmayan bir tür için "`Uri` türünde eksik yöntem" bildirir.

`sh#"..."` dışında, aşağıdaki etiket kayıt defterini hedeflenen yüzey olarak
ele alın ve kod çalıştırırken tiplenmiş değerleri her türün kendi kurucusu
aracılığıyla oluşturun.
:::

### Tanımlayıcılar {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // genel URI (URL'nin üst kümesi)
email#"..."    → EmailAddress    // RFC 5321 yerel+alan adı
path#"..."     → Path            // dosya sistemi yolu, platforma duyarlı
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### Zamansal {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

Takma adlar: `date#`, `time#`, `datetime#`. Derleyici içeriği inceleyerek
`d#"..."` biçimini ayırt eder — açık bir tür belirtimi gerekmez.

### Ağ iletişimi {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 veya v6
ip#"2001:db8::1"             → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### Sürümleme, kodlama {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // takma ad: semver#
b64#"SGVsbG8="                → Bytes         // base64-doğrulanmış
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // yüzde-kodlanmış → Text
```

### Yapılandırılmış {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // satır-öncelikli matris
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### Kod / betik {#code-script}

```verum
sh#"..."                      → ShellCommand  // POSIX-kaçışlı `${expr}` + `$unsafe{expr}` yerleştirme
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // biçimsel belirtim
```

### Bilimsel {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## Aradeğerleme: etiketli değişmezler içinde `${expr}` {#interpolation-expr-inside-tagged-literals}

Etiketli değişmezler, **yakalama-güvenli** (capture-safe) yerine koyma ile
ifade aradeğerlemesini destekler. Kaçış her zaman `${expr}` biçimindedir —
tek bir `$` düz karakterdir.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

Üretilen SQL **parametrelidir** — dizge birleştirme gerçekleşmez. `${table}`,
SQL doğrulayıcısı tarafından bir tanımlayıcı konumu olarak yorumlanır; `${id}`
ise bir parametre olarak çıkarılır. Etiketli değişmezler enjeksiyonu bu şekilde
etkisiz hale getirir: yerleştirmelerin nerede güvenli olduğuna programcı değil,
doğrulayıcı karar verir.

JSON için:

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

JSON doğrulayıcısı `${...}` yerleştirmelerinin bir JSON değerinin beklendiği
konumlarda olmasını gerektirir; bir anahtar konumuna ham bayt yerleştirmek
hatadır:

```verum
// Hata: JSON anahtar konumunda ${user.field_name}
let bad = json#"{\"${user.field_name}\": 1}";
```

## Tekli ve üçlü tırnaklar {#single-vs-triple-quotes}

| Biçim                | Kaçışlar? | Çok satırlı? | `"""` için ikiye katlama kuralı |
|----------------------|-----------|--------------|---------------------------------|
| `tag#"..."`          | evet      | hayır        | geçerli değil                   |
| `tag#"""..."""`      | hayır     | evet         | `""""...""""`                   |

Üçlü tırnak içindeki içerik **hamdır** — `\n` yok, `\t` yok. Tek kaçış
dörtlü-tırnak kuralıdır: içerik içindeki `"""` ifadesi `""""` olarak yazılır.

```verum
let literal = rx#""""bar"""";   // bar""" dizgesini eşleştiren regex
```

Aradeğerleme (`${expr}`) hem tekli hem de üçlü biçimlerde çalışır.

## Özel etiketler {#custom-tags}

Etiket kayıt defteri derleyicinin doğrulayıcıları için kapalıdır, ancak
kullanıcı kodu için açıktır. Adı bilinmeyen bir etiketle eşleşen kullanıcı
tanımlı bir makro (`meta fn foo`), ayrıştırma zamanında değişmezi yakalar:

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // KDL'yi derleme zamanında ayrıştır, bir KdlDoc üret
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Özel etiketler için kurallar:

1. Makro `meta fn` olarak bildirilmeli ve bir `TokenStream` **döndürmelidir**.
2. Makro adı etiketin kendisidir.
3. Gövde, değişmezin içeriğini bir `tt` (belirteç ağacı — sarılmış ham
   UTF-8 baytları) olarak alır.
4. Doğrulama hataları `@error(...)` aracılığıyla bildirilir; derleme makronun
   tanılamasıyla sonlandırılır.

## Tür sisteminde etiketli değişmezler {#tagged-literals-in-the-type-system}

Bir etiketli değişmezin sonuç türü tüm tür sistemiyle etkileşime girer:

```verum
// İyileştirilmiş etiketli değişmez:
let even: Int { self % 2 == 0 } = 42;

// İyileştirilmiş uzunluğa sahip bir regex (derleme zamanı):
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Sabit (const) bağlamda etiketli değişmezler:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

Sonuç üzerindeki iyileştirmeler doğrulamadan sonra denetlenir.

## `@verify` ile etkileşim {#interaction-with-verify}

Etiketli değişmezler özellikle SMT-doğrulanmış kodlar için değerlidir:

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

Düzenli ifade doğrulama zamanında bir kez derlenir. SMT motoru keyfi
dizgeler yerine örüntü kümesi üzerinde akıl yürütür.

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

- **[Sözdizimi](/tr/docs/language/syntax#tagged-literals)** — sözcüksel kayıt defteri.
- **[Meta Programlama](/tr/docs/language/meta/overview)** — özel etiketler tanımlama.
- **[`text/regex`](/tr/docs/stdlib/text)** — `Regex` API'si.
- **[Güvenlik](/tr/docs/guides/security)** — enjeksiyona karşı bir savunma olarak
  etiketli değişmezler.
