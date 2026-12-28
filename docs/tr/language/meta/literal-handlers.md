---
sidebar_position: 8
title: Değişmez İşleyicileri
description: "Etiketli değişmezler (sql#\"...\", rx#\"...\", json#\"...\", sh#\"...\"), LiteralRegistry ayrıştırıcıları, etiketli ara yerleştirme (${expr}), @tagged_literal ve @interpolation_handler."
locale: "tr"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/tr/docs/language/meta/literal-handlers"
---

# Değişmez işleyicileri {#literal-handlers}

Verum'un değişmez işleyici mimarisi; SQL sorguları, düzenli ifadeler,
tarihler, URI'lar, JSON belgeleri ve kabuk komutları gibi alana özgü
değişmezleri nominal alan türleri ve `LiteralRegistry` içindeki derleme
zamanı ayrıştırıcıları aracılığıyla türsüz `Text` dizelerinden ayırır.

Dilbilgisi (`grammar/verum.ebnf`) şunları destekler:

- **Etiketli değişmezler** — `tag#"content"` (kaçış karakterli düz dize) ve
  `tag#"""content"""` (ham çok satırlı dize).
- **Etiketli ara yerleştirmeli değişmezler** — `tag#"prefix ${expr} suffix"` ve
  `tag#"""... ${expr} ..."""`; alan etiketlerini `${expr}` ara yerleştirmesiyle
  birleştirir.
- **Biçim dizeleri ve güvenli ara yerleştirme işleyicileri** — yerleşik
  `f"..."` / `fmt"..."` ve `@interpolation_handler("name")` ile bildirilen özel
  işleyiciler.

:::warning{title="Ardışık düzen kapsamı: MacroExpansionPhase ve varsayılan CLI"}

`LiteralRegistry::parse_literal` üzerinden tam derleme zamanı ayrıştırması,
`LiteralKind::Tagged` düğümleri işlenirken `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`) içinde çalışır.

Varsayılan CLI `CompilationPipeline` (`verum check`, `verum run`,
`verum build`) şu anda `LiteralRegistry::parse_literal` işlevini
**çağırmaz**: `json#` ve `sh#` üzerinde temel ayrıştırma zamanı yapısal
denetimleri çalıştırır (`verum_fast_parser`), `verum_types` içinde nominal
etiket türleri atar ve diğer etiketlerdeki içeriği doğrulamadan `sh#`
ifadesini POSIX kaçışıyla (`Escaper.posix`) doğrudan
`core.shell.command.ShellCommand.new(...)` çağrısına indirger. Eksiksiz
varsayılan CLI tür tablosu ve indirgeme davranışı için
**[Etiketli değişmezler](/tr/docs/language/tagged-literals)** sayfasına
bakın.

:::

## Hızlı Başlangıç {#quick-start}

Doğrudan derleyici tarafından denetlenen yerleşik biçim değişmezlerini (`f"..."`)
ve türlendirilmiş tamsayı değişmezlerini (`0xFF_u8`) kullanın:

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## Neden değişmez işleyicileri {#why-literal-handlers}

```verum
// Düz Text — alan türü yok:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Etiketli değişmezler — LiteralRegistry ayrıştırıcılarıyla nominal alan türleri:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

`MacroExpansionPhase` `LiteralRegistry::parse_literal` işlevini
çağırdığında, desteklenen bir etiketli değişmez içindeki sözdizimi
hataları derleme zamanında değişmezin kaynak aralığıyla (source span)
birlikte bildirilir.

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
işlemesi yapılmaz; gömülü `"` ve `""` değişmez olarak alınır ve ardışık
`N >= 3` tırnak dizisi, sonda `N - 3` adet değişmez tırnak bırakarak
değişmezi kapatır) ve etiketli ara yerleştirmeli değişmezlerde `${expr}`
ara yerleştirmesine yine de izin verir:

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

### `LiteralRegistry` içindeki yerleşik etiketli değişmezler {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`), bu
yerleşik etiketli değişmez ayrıştırıcılarını `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`) için önceden kaydeder:

| Etiket(ler) | `ParsedLiteral` varyantı | Açıklama |
|-------------|--------------------------|----------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix zaman damgası) | ISO 8601 tarih / tarih-saat (ör. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanosaniye) | Süre değişmezi (ör. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Düzenli ifade doğrulayıcısı |
| `interval#` | `Interval` | Kapsayıcı/dışlayıcı sınırlara sahip sayısal aralık (ör. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Satır öncelikli (row-major) sırada kayan noktalı matris (ör. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | RFC 3986 URI / URL ayrıştırıcısı |
| `email#` | `Email` | E-posta adresi ayrıştırıcısı |
| `uuid#`, `guid#` | `Uuid` | Normalleştirilmiş UUID ayrıştırıcısı |
| `json#` | `Json` | JSON ayrıştırıcısı (varsayılan CLI'da ayrıştırma zamanında da yapısal olarak denetlenir) |
| `xml#` | `Xml` | XML belgesi ayrıştırıcısı |
| `yaml#`, `yml#` | `Yaml` | YAML belgesi ayrıştırıcısı |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Lehçe etiketi, `${expr}` parametre yuvaları ve 64 bit deyim parmak izi ile SQL ayrıştırıcısı |

`LiteralRegistry::register_builtin_handlers()` dışında iki ek etiket ele alınır:

- **`sh#`**: `LiteralRegistry` işleyici tablosunda önceden kayıtlı değildir (bir `ParsedLiteral::ShellCmd` kolu bulunmasına rağmen); VBC kod üretiminde (`verum_vbc`) doğrudan `core.shell.command.ShellCommand.new(...)` çağrısına indirgenir ve `${expr}` ifadeleri `core.shell.escape.Escaper.posix` üzerinden otomatik kaçışlanır (`$unsafe{...}` kaçışı atlar).
- **`contract#"..."`**: biçimsel doğrulama sözleşme açıklamaları için dilbilgisinde tanınır.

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

:::note{title="Yerleşik ve özel @tagged_literal işleyicileri için geçerli dağıtım"}

`MacroExpansionPhase` (`verum_compiler::api::compile_with_config`)
içinde, yukarıda listelenen yerleşik etiketler `LiteralKind::Tagged`
düğümleri için `LiteralRegistry` içindeki derleme zamanı ayrıştırıcılarını
çalıştırırken, kullanıcı tanımlı `@tagged_literal("tag")` işleyicileri 1.
Geçiş sırasında doğrulanır ve kaydedilir; ancak kullanıcı Verum gövdesini
satır içi yürütmek yerine şu anda `ParsedLiteral::Custom` üretir.

Varsayılan CLI `CompilationPipeline` (`verum check`, `verum run`,
`verum build`) içinde `LiteralRegistry::parse_literal` çağrılmaz: etiketli
değişmezler `verum_types` içinde nominal türler alır, `json#` ve `sh#`
için temel ayrıştırma zamanı yapısal denetimleri çalışır ve `sh#` doğrudan
`ShellCommand.new(...)` çağrısına indirgenir. Bkz.
**[Etiketli değişmezler](/tr/docs/language/tagged-literals)**.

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

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

Varsayılan CLI ardışık düzenindeki çalıştırılabilir kodda `sh#"ls -la ${dir}"`
ifadesi hem Katman 0 hem de Katman 1 AOT genelinde `${expr}` üzerinde otomatik
POSIX kaçışıyla doğrudan `ShellCommand.new(...)` çağrısına indirgenir;
`sql#"SELECT * FROM users WHERE id = ${id}"` parametre yuvası ayrıştırması
`MacroExpansionPhase` altında `LiteralRegistry` içinde çalışır
(`MacroExpansionPhase` dışında, çalışma zamanında sorguları çalıştırırken
`core.database` içindeki parametreli sorgu API'lerini kullanın).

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
