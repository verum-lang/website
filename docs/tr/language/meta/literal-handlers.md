---
sidebar_position: 8
title: Değişmez İşleyicileri
description: "Derleme zamanı etiketli değişmezler (`sql#\"...\"`, `rx#\"...\"`, `json#\"...\"`, `sh#\"...\"`), etiketli ara yerleştirme (`${expr}`), `@tagged_literal` ve `@interpolation_handler`."
locale: "tr"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/tr/docs/language/meta/literal-handlers"
---

# Değişmez işleyicileri {#literal-handlers}

Verum; SQL sorgularını, düzenli ifadeleri, tarihleri, URI'ları, JSON
belgelerini veya kabuk komutlarını denetlenmemiş `Text` dizeleri olarak bırakmak
yerine alana özgü değişmezleri derleme zamanında doğrular.

Dilbilgisi (`grammar/verum.ebnf`) şunları destekler:

- **Etiketli değişmezler** — `tag#"content"` (kaçış karakterli düz dize) ve
  `tag#"""content"""` (ham çok satırlı dize).
- **Etiketli ara yerleştirmeli değişmezler** — `tag#"prefix ${expr} suffix"` ve
  `tag#"""... ${expr} ..."""`; derleme zamanı alan ayrıştırmasını güvenli
  `${expr}` ara yerleştirmesiyle birleştirir.
- **Biçim dizeleri ve güvenli ara yerleştirme işleyicileri** — yerleşik
  `f"..."` / `fmt"..."` ve `@interpolation_handler("name")` ile bildirilen özel
  işleyiciler.

## Neden değişmez işleyicileri {#why-literal-handlers}

```verum
// Etiketli değişmezler olmadan — düz Text, hatalar çalışma zamanını bekler:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Etiketli değişmezlerle — derleme zamanında ayrıştırılır ve doğrulanır:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Etiketli bir değişmez içindeki sözdizimi hataları, derleme zamanında
değişmezin kaynak aralığıyla (source span) birlikte bildirilir.

## Etiketli değişmezler {#tagged-literals}

Sözdizimi (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Çok satırlı biçim {#multi-line-form}

Üçlü tırnaklar `"""..."""` ham çok satırlı dizelerdir (ters eğik çizgi kaçış
işlemesi yapılmaz; değişmez üçlü tırnak için `""""` yazın) ve etiketli ara
yerleştirmeli değişmezlerde `${expr}` ara yerleştirmesine yine de izin verir:

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### Derleyiciyle birlikte gelen yerleşik etiketli değişmezler {#built-in-tagged-literals-shipped-with-the-compiler}

Derleyici bu yerleşik etiketli değişmez ayrıştırıcılarını `LiteralRegistry`
(`crates/verum_compiler/src/literal_registry.rs`) içine önceden kaydeder:

| Etiket(ler) | Ayrıştırılan gösterim | Açıklama |
|-------------|-----------------------|----------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix zaman damgası) | ISO 8601 tarih / tarih-saat (ör. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanosaniye) | Süre değişmezi (ör. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Derleme zamanında doğrulanan düzenli ifade |
| `interval#` | `Interval` | Kapsayıcı/dışlayıcı sınırlara sahip sayısal aralık (ör. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Satır öncelikli (row-major) sırada kayan noktalı matris (ör. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | RFC 3986 doğrulamalı URI / URL |
| `email#` | `Email` | Doğrulanmış e-posta adresi |
| `uuid#`, `guid#` | `Uuid` | Doğrulanmış, normalleştirilmiş UUID |
| `json#` | `Json` | Derleme zamanında doğrulanan JSON değeri |
| `xml#` | `Xml` | Derleme zamanında doğrulanan XML belgesi |
| `yaml#`, `yml#` | `Yaml` | Derleme zamanında doğrulanan YAML belgesi |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Lehçe etiketi, `${expr}` parametre yuvaları ve 64 bit deyim parmak izi ile derleme zamanında doğrulanan SQL |
| `sh#` | `ShellCmd` | `core.shell.escape.Escaper.posix` ile `${expr}` otomatik kaçışlı olarak `core.shell.exec.sh()` işlevine indirilen kabuk komutu şablonu (`$unsafe{...}`, `unsafe` içinde kaçışı atlar) |

Ayrıca `contract#"..."`, biçimsel doğrulama sözleşme açıklamaları için
dilbilgisinde tanınır.

### Özel bir `@tagged_literal` işleyicisi kaydetme {#registering-a-custom-taggedliteral-handler}

Özel etiketli değişmez işleyicileri, bir `meta fn` üzerine `@tagged_literal("tag")`
eklenerek 1. Geçişte (`MetaRegistryPhase`) kaydedilir. Kayıt aşaması
işleyicinin şunları sağladığını doğrular:

1. Bir `meta fn` olarak bildirilmiştir.
2. **Tam olarak bir parametre** (değişmez metni) kabul eder.
3. Açık bir dönüş türü bildirir.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="Özel `@tagged_literal` işleyicileri için geçerli dağıtım"}

Yukarıda listelenen yerleşik etiketler, `LiteralRegistry` içinde tam derleme
zamanı ayrıştırıcıları çalıştırır. Kullanıcı tanımlı `@tagged_literal("tag")`
işleyicileri 1. Geçiş sırasında `LiteralRegistry` içinde doğrulanır ve
kaydedilir; ancak keyfi kullanıcı Verum işleyici fonksiyonlarının derleme
zamanı çağrısı şu anda kullanıcı gövdesini satır içi yürütmek yerine
`ParsedLiteral::Custom` üretir.

:::

## Ara yerleştirme işleyicileri {#interpolation-handlers}

Yerleşik dize ara yerleştirmesi `f"Hello {name}"` (veya `fmt"..."`) kullanır
ve her `{expr}` ifadesini isteğe bağlı biçim belirleyicileriyle (`{val:.2}`)
`Display` üzerinden biçimlendirir.

Alana özgü güvenli ara yerleştirme için (parametreli sorgular veya otomatik
kaçışlı biçimlendirme gibi), 1. Geçiş (`MetaRegistryPhase`) iki parametreli
bir `meta fn` üzerinde `@interpolation_handler("name")` destekler:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

Bugün sıradan koddaki SQL ve kabuk şablonları için, derleme zamanı ayrıştırma,
parametrelendirme ve POSIX kaçışını doğrudan derleyicide gerçekleştiren
yerleşik etiketli ara yerleştirmeli `sql#"SELECT * FROM users WHERE id = ${id}"`
ve `sh#"ls -la ${dir}"` biçimlerini tercih edin.

## Denetçi güvenlik açıklamaları (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

Meta denetçisi (`crates/verum_compiler/src/meta/linter/`), ara yerleştirme
işleyicileri de dahil olmak üzere `meta fn` işleyicilerini enjeksiyon ve emniyet
tehlikelerine (SQL enjeksiyonu, komut enjeksiyonu, yol geçişi, dış girdilerin
kaçışsız dize birleştirilmesi veya biçimlendirilmesi) karşı analiz eder:

- `@safe`, işleyicinin tüm meta-denetçi emniyet denetimlerinden geçtiğini iddia
  eder; güvensiz bir örüntü bulunursa denetçi kesin bir hata yayar.
- `@unsafe`, kasıtlı olarak kaçışsız girdi yayan bir işleyiciyi işaretler; çağrı
  yerleri uyarı yayar.
- Güvensiz örüntüler saptanan işaretlenmemiş bir işleyici uyarılır ve otomatik
  olarak `@unsafe` işaretlenir.

## Bileşik ve bağlama uyarlanan değişmezler {#composite-and-context-adaptive-literals}

Dilbilgisi (`grammar/verum.ebnf` §1.5.4) ayrıca bileşik değişmezler
(`ident#"..."`, `ident#(...)`, `ident#[...]`, `ident#{...}`) ve çıplak bağlama
uyarlanan değişmezler (`#RRGGBB` / `#RRGGBBAA` onaltılık renk değişmezleri,
`@ident`, `$ident`) için sözdizimsel kurallar tanımlar.
`@suffixed_literal` veya `@context_adaptive_literal` gibi özel kayıt
öznitelikleri derleyicinin öznitelik kayıt defterinin bir parçası değildir;
alan birimleri için yukarıdaki yerleşik etiketli değişmezleri veya sıradan
türlendirilmiş kurucuları (`Duration.from_millis(500)`, `Money.from_cents(...)`)
kullanın.

## Ayrıca bkz. {#see-also}

- **[Etiketli değişmezler (dil sayfası)](/tr/docs/language/tagged-literals)** —
  Verum'un değişmez sözdizimine kullanıcıya dönük kılavuz.
- **[Makro türleri](./macro-kinds)** — değişmez işleyicilerinin dört makro
  biçimi arasındaki yeri.
- **[Belirteç akışı API'si](./token-api)** — `TokenStream`, `Literal`,
  `MetaSpan` ve `CompileDiag`.
- **[Derleme modeli](./compilation-model)** — 1. Geçiş kaydı ve korumalı alan
  kuralları.
- **[Tanılamalar](./error-codes)** — meta hata kodları ve denetçi önerileri.
