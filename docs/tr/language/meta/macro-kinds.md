---
sidebar_position: 3
title: Dört Makro Türü
description: "Verum'da türetme, öznitelik, fonksiyon benzeri ve bildirimsel makrolar — sözdizimi, girdiler, dilbilgisi parçaları ve derleyici desteği."
locale: "tr"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/tr/docs/language/meta/macro-kinds"
---

# Dört makro türü {#the-four-macro-kinds}

Verum, dört derleme zamanı makro biçiminde birleşik bir `@`-ön eki yüzeyi
kullanır. Dilin hiçbir yerinde `!` makro soneki yoktur; her derleme zamanı
işleyicisi `meta` kullanılarak bildirilir.

| Tür | Sözdizimi | Kayıt / bildirim | Tipik çıktı |
|-----|-----------|------------------|-------------|
| **Türetme** | Bir tür üzerinde `@derive(Protocol)` | Yerleşik veya `meta fn` üzerinde `@derive_macro("Name")` | Bir veya daha fazla `implement` bloğu |
| **Öznitelik** | Bir öğe üzerinde `@name(args)` | Bildirim özniteliği veya `meta fn` işleyicisi | Açıklamalı / dönüştürülmüş öğe(ler) |
| **Fonksiyon benzeri** | `@name(...)`, `@name[...]`, `@name{...}` | Derleyici meta-fonksiyonu veya `meta fn` | Bir ifade, deyim veya öğe |
| **Bildirimsel** | `@name(...)` | `meta name(params) { pattern => expr }` | Örüntüyle yeniden yazılmış ifade |

## Hızlı Başlangıç {#quick-start}

Bildirimsel bir `@derive(...)` öznitelik makrosunu yerleşik bir ifade
meta-fonksiyonuyla (`@file()`) çalıştırılabilir bir modülde birleştirin:

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## Uçtan uca desteklenenler ve bugün tanılama verilenler {#macro-support-matrix}

| Biçim | Geçerli derleyici durumu | Notlar |
|---|---|---|
| Yerleşik `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` | Sıradan kaynak ve proje derlemelerinde uçtan uca | `Ord` ve `Default` ek olarak proje derlemelerinde genişletilir |
| `@derive(...)` aracılığıyla çağrılan özel `@derive_macro("Name")` | `MetaRegistryPhase` içinde kaydedilir; sıradan kaynak yolu `W0507` uyarısı verir | Taşınabilir kaynak derlemesi gerektiğinde açık `implement` blokları kullanın |
| Yerleşik bildirim öznitelikleri (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | Ayrıştırıcı, doğrulama, tür denetimi ve kod üretiminde uçtan uca | Derleyicinin öznitelik kayıt defterine karşı denetlenir |
| Yerleşik ifade meta-fonksiyonları (`@cfg(...)`, `@file()`, `@line()`, …) | Uygulanan liste girdileri için uçtan uca | Meta-fonksiyon kayıt defterindeki uygulanmamış girdiler çağrı noktasında temiz biçimde reddedilir |
| Özel öznitelik / fonksiyon benzeri / bildirimsel `meta` makroları | Meta değerlendiricide ayrıştırılır ve aşamalandırılır | Geçerli derleme zamanı bağlam matrisi için [Metaprogramlamaya genel bakış](./overview) sayfasına bakın |

## Türetme makroları {#derive-macros}

Yerleşik türetmeler bir tür bildirimini inceler ve sıradan, tür denetimli
`implement` blokları yayar:

- **Sıradan kaynak yolu:** `Clone` (`Copy` alanlarında `@clone(copy)` dahil),
  `PartialEq`, `Eq`, `Hash`, `TypedRow` ve `MysqlTypedRow`.
- **Proje derlemeleri:** boş olmayan kayıtlar için ek olarak `Ord` (standart
  kitaplık genel uygulaması tarafından sağlanan `PartialOrd` ile) ve `Default`.

Tam kurallar için [Türetilmiş protokol uygulamaları](./derives) sayfasına bakın.

1. Geçişte (`MetaRegistryPhase`), özel türetme işleyicileri bir `meta fn`
üzerinde `@derive_macro("Name")` ile kaydedilir:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

Sıradan kaynak derleme yolunda, `@derive(...)` içinde desteklenmeyen veya
kullanıcı tanımlı bir türetme istemek `W0507` uyarısı yayar.

## Öznitelik makroları {#attribute-macros}

Öznitelikler bildirimlere (`type`, `fn`, `implement`, `module`, `field`,
`variant`) eklenir ve yukarıdan aşağıya yığılır. Yerleşik öznitelikler (`@verify`,
`@repr`, `@cfg`, `@inline`, `@extern`, `@extract` vb.) `attr_validation.rs`
tarafından doğrulanır ve derleyici geçişleri tarafından dağıtılır.

Bir öğenin belirteç akışı üzerinde çalışan bir `meta fn`, belirteçleri
`AstAccess` aracılığıyla alır ve dönüştürülmüş sözdizimini `quote { ... }`
üzerinden yayar:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### Yığma ve birleştirme {#stacking-and-composition}

Birden çok bildirim özniteliği bildirilen sırada yığılır:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

Hedef uyumluluğu (`W0401` ve fonksiyonlar üzerinde `@repr` için kesin hata),
çakışan çiftler (`W0402`) ve yinelenemeyen tekrarlar (`W0403`) tüm öznitelik
yığını boyunca denetlenir.

## Fonksiyon benzeri makrolar {#function-like-macros}

Fonksiyon benzeri çağrılar parantez, köşeli parantez veya küme paranteziyle `@`
ön ekini kullanır (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

İfade konumunda derleyici her `@name(...)` çağrısını
`verum_ast::meta_fn::REGISTRY` otoritesine karşı doğrular:

- Yerleşik ifade konumu meta-fonksiyonları (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc` vb.)
  [Başvuru → Meta Fonksiyonlar](/tr/docs/reference/meta-functions) sayfasında
  listelenmiştir.
- Bilinmeyen bir `@name(...)` derlemeyi **`E0410`** ile başarısız kılar (kesin
  hata, asla sessizce `Unit` olarak türlendirilmez).
- İfade konumunda kullanıcı tarafından bildirilen bir `meta` makrosunu çağırmak
  **`E0441`** ile başarısız olur (makroyu adlandırarak); ifade düzeyinde makro
  genişletmesi henüz uygulanmamıştır.

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// Çağırma sözdizimi (her zaman @ ön eki, asla ! değil):
let rows = @sql_query("SELECT id, name FROM users");
```

Sınırlayıcılar hakkında not: ayrıştırıcıda ifade konumundaki küme parantezli
`@name{ ... }`, içini keyfi yabancı sözdizimi yerine Verum ifadeleri olarak
ayrıştırır (dengeli belirteç ağaçlarını kabul eden `quote { ... }` yapısının
aksine). SQL, JSON veya kabuk komutları gibi gömülü alan dilleri için
[etiketli değişmezleri](./literal-handlers) (`sql#"..."`, `json#"..."`,
`sh#"..."`) tercih edin.

## Bildirimsel makrolar (`meta` kuralları) {#declarative-macros-meta-rules}

Verum'un bildirimsel makro biçimi `meta` anahtar sözcüğünü kullanır (ayrı bir
`macro` anahtar sözcüğü yoktur). Yetkili dilbilgisi (`grammar/verum.ebnf`
`meta_def`, `crates/verum_fast_parser/src/decl.rs::parse_meta` içinde
uygulanmıştır) şöyledir:

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### Biçim ve kullanım {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// @ ön ekiyle çağrılır:
let origin = @vec3(0.0, 0.0, 0.0);
```

Ve Verum'un yerleşik `print(...)` işlevini kullanan bir günlükleme kuralı:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Şu şekilde çağrılır:
@log_value("count", count);
```

:::note{title="meta kuralları için genişletme durumu"}

Ayrıştırıcı, `meta name(params) { pattern => expr }` bildirimlerini kabul eder
ve aynı modüldeki bir `meta` bildirimiyle eşleşen çağrılar için bilinmeyen ad
uyarılarını (`E0410`) bastırır. Tür denetimi zamanında, kullanıcı tarafından
bildirilen bir `meta` makrosunu çağırmak **`E0441`** bildirir (ifade düzeyinde
makro genişletmesi uygulanmamıştır); değerlendirme gereken yerlerde sıradan
bir `fn` kullanın.

:::

### Desteklenen `meta_fragment` belirleyicileri {#supported-metafragment-specifiers}

`grammar/verum.ebnf`, `meta` parametreleri üzerinde dokuz parça belirleyicisi
tanımlar (not: `parse_meta_fragment` şu anda yalnızca `TokenKind::Ident` ile
eşleşir; bu nedenle sözcük çözümleyicinin anahtar sözcük belirteci olarak ürettiği
`type` ve `pattern` bugün ayrıştırıcı tarafından reddedilirken diğer yedisi
sorunsuz ayrıştırılır):

| Belirleyici | Eşleştiği öğe | Ayrıştırıcı durumu |
|-------------|---------------|--------------------|
| `expr` | Bir ifade | Kabul edilir |
| `stmt` | Bir deyim | Kabul edilir |
| `type` | Bir tür ifadesi | Yalnızca dilbilgisinde (anahtar sözcük olarak çözümlenir) |
| `pattern` | Bir eşleme veya bağlama örüntüsü | Yalnızca dilbilgisinde (anahtar sözcük olarak çözümlenir) |
| `ident` | Bir tanıtıcı | Kabul edilir |
| `path` | Noktalı bir modül veya tür yolu (ör. `core.io.print`) | Kabul edilir |
| `tt` | Herhangi bir dengeli belirteç ağacı | Kabul edilir |
| `item` | Üst düzey bir öğe bildirimi | Kabul edilir |
| `block` | Bir `{ ... }` bloğu | Kabul edilir |

Rust parça adları (`ty`, `pat`, `literal`, `meta`) geçerli Verum parça
belirleyicileri **değildir**.

## Doğru biçimi seçme {#choosing-the-right-form}

Gereksinime uyan en dar mekanizmayı seçin:

1. **Sıradan `fn` veya genel fonksiyon** — çalışma zamanı soyutlaması veya
   satır içi açma (inlining) yeterli olduğunda (sıfır derleme zamanı
   karmaşıklığı).
2. **`@derive(...)`** — bir protokol uygulaması mekanik olarak bir türün
   alanlarından izlendiğinde (`Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`,
   `Default`).
3. **Etiketli değişmez (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** —
   gömülü alan sözdiziminin derleme zamanı doğrulamasına gereksinim
   duyduğunuzda.
4. **Bildirimsel `meta` kuralı** — dokuz `meta_fragment` kategorisi üzerinde
   saf sözdizimsel yeniden yazım.
5. **`quote { ... }` ile `meta fn`** — yansıma (`TypeInfo`), tanılamalar
   (`CompileDiag`) ve proje varlıklarını (`BuildAssets`) birleştiren genel
   derleme zamanı kod üretimi.

## Meta fonksiyonlar içinde hata işleme {#error-handling-inside-meta-functions}

`MetaSpan` aralıklarını (`Hygiene.call_site()`, `Hygiene.def_site()` veya
`MetaSpan.call_site()` kaynaklı) kullanarak tanılamaları `CompileDiag`
üzerinden yayın:

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` içinde `abort` yoktur: derleyicinin tek bir derlemede birden
çok tanılamayı bildirebilmesi için hatayı yayın ve `TokenStream.empty()`
döndürün.

## Meta bağlam sistemiyle tümleştirme {#integration-with-the-meta-context-system}

Her `meta fn`, gerekli derleme zamanı yeteneklerini `core.meta.contexts`
içindeki on dört bağlamdan `using [...]` ile bildirir:

| Görev | Önerilen bağlamlar |
|-------|--------------------|
| Basit türetme | `[TypeInfo, AstAccess]` veya `MetaCore` |
| Tanılamalar ve taze adlarla türetme | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Proje farkındalıklı üretim | `[AstAccess, ProjectInfo, CompileDiag]` |
| Değişmez işleyicisi | `[AstAccess, CompileDiag]` |
| Şema güdümlü kod üretimi | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Çok aşamalı üreteç | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Gerekli bağlamını bildirmeden bir meta yerleşik işlevi kullanmak **`M201`**
(`MissingContext`) yükseltir. Tam bağlam API'leri için
**[stdlib → meta](/tr/docs/stdlib/meta)** sayfasına bakın.

## Ayrıca bkz. {#see-also}

- **[Derleme modeli](./compilation-model)** — çok geçişli kayıt ve korumalı alan
  kuralları.
- **[Alıntılama ve hijyen](./quote-and-hygiene)** — `quote { ... }`,
  `QuoteBuilder` ve hijyen.
- **[Belirteç akışı API'si](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  ve `core.meta.reflection`.
- **[Türetmeler](./derives)** — kullanıma hazır türetme kataloğu.
- **[Tanılamalar](./error-codes)** — `M0xx`–`M6xx` ve `E0410`/`E0441`–`E0446`.
