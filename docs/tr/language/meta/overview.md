---
sidebar_position: 1
title: "Metaprogramlama"
description: "Verum metaprogramlama sistemi — öznitelikleri, türetmeleri, makroları, alıntıları, sabit işleyicilerini ve derleme zamanı yansımasını birleştiren, derleme zamanında ve çalışma zamanında kullanılan tek bir dil."
locale: "tr"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/tr/docs/language/meta/overview"
---

# Metaprogramlama {#metaprogramming}

Verum'da metaprogramlama ayrı bir lehçe değildir. **Derleme zamanında kullandığınız
dil, çalışma zamanında kullandığınız dilin ta kendisidir** — aynı tür sistemi,
modül çözümleme, bağlamlar ve araçlarla birlikte daha erken bir aşamada
çalıştırılır. `macro_rules!` ile prosedürel makro ayrımı yoktur ve sözdiziminin
hiçbir yerinde `!` son eki bulunmaz.

Bu sayfa alt sistemin haritasıdır. Verum'daki her derleme zamanı yüzey biçimi
— `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`, `sql#"..."`, `f"..."`,
`meta fn` ve `quote { ... }` — burada açıklanan mekanizma üzerinden çözümlenir.

Derleme zamanı değerlendirmesi ifade biçimlerinin bir alt kümesini destekler;
sözdiziminin kabul edilmesi değerlendirici desteğini garanti etmez. Parantezler
hesaplamayı korur. Desteklenmeyen değerlendirmeler örtük bir alıntılama yerine
tanılama üretir: sonucun değerlendirilmiş bir değer değil de sözdizimi olması
gerektiğinde `quote { ... }` kullanın. Örneklenmemiş (uninstantiated) genel
parametrelere sahip meta bildirimler, yalnızca değer parametreleri olmadığı için
çalıştırılmaz.

## Hızlı Başlangıç {#quick-start}

Bir `const` öğesini doldurmak için derleme zamanında bir `@const` işlevini
değerlendirin ve `@file()` ile derleme zamanı kaynak meta verilerini inceleyin:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## Derleme zamanı Verum size neler sunar {#what-compile-time-verum-gives-you}

Artan ifade gücü sırasıyla dört yetenek:

1. **Derleme zamanı değerlendirmesi** — `@const`, sabit katlama (constant folding)
   ve saf derleme zamanı hesaplamaları. Değerler derleme sırasında hesaplanır ve
   çıktıya doğrudan işlenir.
2. **Kod üretimi** — türetmeler (`@derive`), özel türetme makroları
   (`@derive_macro`), öznitelik dönüşümleri, işlev benzeri `meta fn` işlevleri
   ve bildirimsel `meta` kuralları.
3. **Derleme zamanı yansıması (reflection)** — türleri, alanları, varyantları,
   protokolleri, öznitelikleri, proje meta verilerini ve modül bağımlılıklarını
   türlendirilmiş meta bağlamlar aracılığıyla inceleme.
4. **Sabit değer (literal) genişletme** — etiketli sabitler (`sql#"..."`,
   `rx#"..."`, `json#"..."`, `sh#"..."`) ve güvenli enterpolasyon işleyicileri
   (`@interpolation_handler`).

Dördü de çalışma zamanı bağlamları için kullanılan aynı `using [...]` yan
tümcesiyle bildirilen açık yetenek gereksinimlerine sahip belirlenimci (deterministik),
yalıtılmış bir derleme zamanı sanal alanında çalışır.

## Tek bir görselde zihinsel model {#mental-model-in-one-picture}

```text
kaynak (.vr)
    │
    │  geçiş 1: her dosyayı ayrıştır, öğeleri ve meta işleyicileri kaydet
    ▼
meta kayıt defteri  ───┐
    │                  │
    │  geçiş 2:        │  işleyiciler şunlarla çalışır:
    │  makroları       │  • tam tür meta verisi
    │  genişlet        │  • token akışı / AST girdisi
    │  ◄───────────────┘  • hijyen bağlamı
    ▼
genişletilmiş AST
    │
    │  geçiş 3: tür denetimi, CBGR, bağlamlar, doğrulama
    ▼
VBC bayt kodu → yorumlayıcı / AOT
```

Çok geçişli mimari, tavuk-yumurta sorununu çözer: makrolar incelemek için
bildirimlere ihtiyaç duyarken, tür denetimi makroların önce genişletilmesini
gerektirir. Genişletmeden önce tüm modüllerdeki bildirimleri kaydederek her iki
geçişin de tutarlı bir program görmesi sağlanır. Bkz. [Derleme modeli](./compilation-model).

## Bir bakışta yüzey biçimleri {#the-surface-forms-at-a-glance}

### Öznitelikler — derleme zamanı ek açıklamaları {#attributes-compile-time-annotations}

Bildirim konumundaki her `@`-ön ekli yapı, derleyicinin öznitelik kayıt
defterine göre doğrulanan bir özniteliktir:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — `implement P for T` sentezler. Olağan kaynak yolunda genişletilen
  türetmeler için bkz. [Türetmeler](./derives).
- `@verify(strategy)` — öğe için doğrulama stratejisini seçer.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` —
  türün bellek yerleşimini denetler.
- `@cfg(predicate)` — öğeler, metotlar, alanlar, varyantlar ve bloklar üzerinde
  koşullu derleme sağlar.
- `@differentiable(wrt = "...")` — otomatik türev alma (differentiation).
- `@specialize` — protokol uygulaması özelleştirmesi.

Tam liste için bkz. [Öznitelikler](/tr/docs/language/attributes) ve
[Öznitelik Kayıt Defteri](/tr/docs/reference/attribute-registry).

### `meta fn` — derleme zamanı işlevi {#meta-fn-the-compile-time-function}

`meta fn`, saf bir derleme zamanı işlevidir. Parametreler, genel sınırlar,
iyileştirme türleri ve `using [...]` meta bağlamları için sıradan Verum
sözdizimini kullanır ve genellikle bir `TokenStream` döndürür:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

Bir `meta fn`, aşama 1'de (derleme zamanı)
[meta sanal alanı](./compilation-model#the-meta-sandbox) içinde çalışır.

### `quote { ... }` — yapılandırılmış kod oluşturma {#quote-structured-code-construction}

`quote { ... }`, derleme zamanı değerlerini içeri çeken ekleme (splice)
operatörleriyle doğrudan Verum sözdiziminden bir `TokenStream` oluşturur:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` bir değeri alıntılanmış sözdiziminin içine ekler (splice). Adlar,
  sabit değerler ve akışlardan programatik oluşturma için bkz.
  [Token akışları oluşturma](./quote-and-hygiene#building-token-streams).
- `$var`, bir tanımlayıcı üzerinde `${var}` için kısayoldur.
- `$[for x in xs { ... }]`, bir token şablonunu bir dizi üzerinde yineler.
- `$(stage N){ expr }`, `expr` ifadesini `N` aşamasında değerlendirir ve sonucu ekler.
- `$$var`, iç içe geçmiş alıntıların içinde bir aşama sınırını geçer (bkz.
  [Aşamalandırma](./staging)).
- `lift(value)`, bir derleme zamanı değerini geçerli aşamada token'lara yükseltir.

Tam başvuru: [Quote ve hijyen](./quote-and-hygiene).

### Token akışları ve yansıma {#token-streams-and-reflection}

Bir meta işlevin token'ları veya tür meta verilerini doğrudan incelemesi
gerektiğinde, `core.meta.token` içinden `TokenStream` / `TokenTree` / `Token`,
`AstAccess` aracılığıyla opak AST tanıtıcıları (`MetaExpr`,
`core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) ve
`core.meta.reflection` içinden yansıma kayıtları (`FieldInfo`, `VariantInfo`,
`FunctionInfo`, `ProtocolInfo`, `TypeKind`) kullanır. Bkz.
[Token akışı API'si](./token-api).

### Sabit değer işleyicileri {#literal-handlers}

Etiketli sabitler (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`, `sh#"..."`)
`verum_types` içinde adsal alan türleri atar ve `LiteralRegistry` içindeki
derleme zamanı ayrıştırıcılarıyla eşleşir (`verum_compiler::api::compile_with_config`
içinde `MacroExpansionPhase` sırasında çağrılır). Varsayılan CLI
`CompilationPipeline` (`verum check`, `verum run`, `verum build`) içinde
`LiteralRegistry` içerik doğrulaması çalıştırılmaz — `json#` ve `sh#`
ayrıştırma zamanında temel yapısal denetimlerden geçer ve `sh#` doğrudan
`ShellCommand.new(...)` çağrısına indirgenir. Kullanıcı tanımlı işleyiciler
`@tagged_literal("tag")` ve `@interpolation_handler("name")` ile bildirilir.
Bkz. [Etiketli sabitler](/tr/docs/language/tagged-literals) ve
[Sabit değer işleyicileri](./literal-handlers).

### Dört makro türü {#the-four-macro-kinds}

Verum, derleme zamanı sözdizimi üretimini dört yüzey biçiminde düzenler (bkz.
[Makro türleri](./macro-kinds)):

- **Türetme (Derive)** — bir tür bildiriminde `@derive(P)`; `implement` blokları üretir.
- **Öznitelik (Attribute)** — bir öğe üzerinde `@name(args)`; bildirimleri inceler
  veya dönüştürür.
- **İşlev benzeri (Function-like)** — ifade veya deyim konumunda `@` ön ekiyle
  (asla `!` değil) `@name(args)` / `@name[...]` / `@name{...}`.
- **Bildirimsel (Declarative)** — `meta name(x: expr) { pattern => expr }` kural
  tabanlı yeniden yazım (`grammar/verum.ebnf` `meta_def`).

## On dört derleme zamanı bağlamı {#the-fourteen-compile-time-contexts}

Her meta işlev, derleme zamanı yeteneklerini `using [...]` ile bildirir.
`core.meta.contexts` içinde on dört meta bağlam tanımlıdır:

| Bağlam | Birincil rolü |
|--------|---------------|
| `TypeInfo` | Tür yansıması — adlar, alanlar, varyantlar, geneller (generics), protokoller, yerleşim |
| `AstAccess` | Token akışlarını AST tanıtıcılarına ayrıştırma, AST gezme, biçimlendirme, aralıklar (spans) |
| `CompileDiag` | Hatalar, uyarılar, notlar, yardım iletileri ve yapılandırılmış tanılama oluşturucuları |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Proje kapsamlı dosya okumaları (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Derleme yapılandırması, derleyici sürümü, etkin sanal alan kaynak sınırları |
| `MacroState` | Çağrılar arası önbellekleme (`cache_get`, `cache_set`, `memo`) ve bağımlılık izleme |
| `SourceMap` | Üretilen kod için köken izleme ve aralık (span) eşleme |
| `StageInfo` | Geçerli aşama, alıntı hedef aşaması, üretim zinciri, aşama başına sınırlar |
| `ProjectInfo` | Cog bildirim dosyası meta verileri, bağımlılıklar, etkin özellikler, hedef üçlüsü (target triple) |
| `CodeSearch` | İşlevler, türler, kullanımlar ve modüller için kod tabanı sorguları |
| `Schema` | Üretilen `TokenStream`'lerin yapısal doğrulaması |
| `DepGraph` | Modül bağımlılık çizgesi, döngü algılama, topolojik sıralama |
| `MetaBench` | Derleme zamanı zamanlaması, bellek kullanımı ve sayaçlar |

Standart bağlam grupları (yine `core.meta.contexts` içindedir) yaygın alt
kümeleri paketler: `MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
ve `MetaFull`. Tüm API ayrıntıları **[stdlib → meta](/tr/docs/stdlib/meta)**
sayfasında yer alır.

## Tek cümlede hijyen {#hygiene-in-one-sentence}

Bir `quote { ... }` içine eklenen tanımlayıcılar çağıranın bağlamındaki
bağlamaları (bindings) yanlışlıkla yakalayamaz ve bir alıntının içine eklenen
tanımlayıcılar özgün kapsam işaretlerini (scope marks) korur. Bkz.
[Quote ve hijyen](./quote-and-hygiene).

## Tek paragrafta aşamalandırma {#staging-in-one-paragraph}

Sıradan bir `meta fn` aşama 1'de çalışır; içindeki `quote { ... }` veya
`quote(0) { ... }`, aşama-0 çalışma zamanı kodu üretir. Başka bir derleme zamanı
işlevi üreten bir derleme zamanı işlevine gereksinim duyduğunuzda,
`quote(1) { ... }` ile birlikte `meta(2) fn` yazın (hedef aşama her zaman
geçerli aşamadan kesinlikle küçüktür). Aşamalar arası değerler `lift(value)`
veya `$(stage N){ expr }` kullanır. Bkz. [Aşamalandırma](./staging).

## Tek paragrafta meta sanal alanı {#the-meta-sandbox-in-one-paragraph}

Her `meta fn`, ağ G/Ç'sini, saatleri, rastgeleliği, süreç başlatmayı, `unsafe`
kodu ve değiştirilebilir genelleri (mutable globals) yasaklayan belirlenimci
bir sanal alanda çalışır. İzin verilen tek dosya sistemi erişimi `BuildAssets`
üzerinden salt okunur proje kapsamlı yüklemedir. Bu, derlemeyi girdilerinin saf
bir işlevi olarak tutarak yeniden üretilebilir derlemeleri ve artımlı
önbelleklemeyi olanaklı kılar. Bkz.
[Derleme modeli → sanal alan](./compilation-model#the-meta-sandbox).

## Hangi durumda neye başvurmalı {#when-to-reach-for-what}

| Sorun | Araç |
|-------|------|
| `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord` veya `Default` eklemek | `@derive(...)` |
| Özel bir türetme işleyicisi tanımlamak | Bir `meta fn` üzerinde `@derive_macro("Name")` |
| Derleme zamanı değerlendirmesini bir sabitin içine satır içi işlemek | `@const(expr)` veya bir `meta fn` |
| Alana göre türlendirilmiş bir SQL, regex, JSON, URI veya kabuk sabiti yazmak | Yerleşik etiketli sabit (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Alana özgü bir etiketli sabit eklemek | Bir `meta fn` üzerinde `@tagged_literal("tag")` |
| Enterpolasyonlu değerleri otomatik olarak kaçışlamak | Bir `meta fn` üzerinde `@interpolation_handler("name")` |
| Sözdizimini örüntü eşleme ile daha yalın sözdizimine dönüştürmek | Bildirimsel `meta name(params) { pattern => expr }` |
| Bir proje şema dosyasından kod üretmek | `using [BuildAssets, Schema, CompileDiag]` ile `meta fn` |
| Aşama-2 bir üreteçten aşama-1 bir `meta fn` üretmek | `quote(1) { ... }` döndüren `meta(2) fn` |

## Tamamlanmış küçük bir örnek {#a-complete-small-example}

`TypeInfo`, `Hygiene` ve `CompileDiag` kullanarak bir kayıt türü için
`to_url_query()` ve `from_url_query()` işlevlerini sentezleyen özel bir türetme
işleyicisi:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError` ve `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`), `core.net.url` içinde yer alır (`parse_query_map`, `k=v&...`
çiftlerini bir `Map<Text, Text>` yapısına bölen uygulama-yerel bir yardımcı
işlevdir). `$[for item in list { ... }]` yapısının (`list.iter()` değil) yalın
bir liste tanımlayıcısı aldığına ve ham alıntılanmış belirteç ağaçlarını
genişlettiğine dikkat edin — aşama-1 tanımlayıcılarını (`Token.ident`, `lift`)
`quote` öncesinde hesaplayın ve ortaya çıkan belirteç akışlarını yinelemenin
içine ekleyin.

:::note{title="Kullanıcı tanımlı türetmeler için mevcut genişletme durumu"}

`@derive_macro("Name")`, Geçiş 1 sırasında işleyicileri derleyicinin
`MetaRegistry` defterine kaydeder. Olağan kaynak derleme yolunda, yerleşik
türetmeler (`Clone`, `PartialEq`, `Eq`, `Hash`, ayrıca proje derlemelerinde `Ord`
ve `Default`) doğrudan genişletilirken, uygulanmayan türetme adları `W0507`
üretir. Bkz. [Türetilmiş protokol uygulamaları](./derives).

:::

## Gözlemlenebilirlik {#observability}

- `CompileDiag` tanılama iletileri standart derleyici hattı (`verum build`,
  `verum check`, LSP ve CI) üzerinden akar.
- Derleme zamanı zamanlama ve bellek ölçümleri `MetaBench` bağlamı üzerinden
  programatik olarak kullanılabilir.
- Özel CLI makro genişletme döküm bayrakları (`expand-macros`,
  `--show-expansions`) şu anda `verum build` veya `verum check` üzerinde
  uygulanmamıştır.

## Ek okumalar {#further-reading}

Metaprogramlama kılavuzunun geri kalanı:

- **[Derleme modeli](./compilation-model)** — çok geçişli hat, sanal alan,
  belirlenimcilik garantileri ve kaynak sınırları.
- **[Makro türleri](./macro-kinds)** — türetme, öznitelik, işlev benzeri ve
  bildirimsel biçimler.
- **[Quote ve hijyen](./quote-and-hygiene)** — `quote { ... }`, ekleme
  operatörleri, `QuoteBuilder` ve kapsam kümeleri hijyeni.
- **[Aşamalandırma](./staging)** — çok aşamalı `meta(N)` ve `quote(M)`, `lift`,
  `$(stage N){ ... }` ve `$$` kaçışları.
- **[Token akışı API'si](./token-api)** — `TokenStream`, `Token`, `Literal`,
  `MetaSpan`, `CompileDiag` ve `core.meta.reflection`.
- **[Türetmeler](./derives)** — kullanıma hazır türetmeler ve tam üretilen kod
  anlambilimi.
- **[Sabit değer işleyicileri](./literal-handlers)** — yerleşik etiketli
  sabitler, `@tagged_literal` ve `@interpolation_handler`.
- **[Tanılama kodları](./error-codes)** — `M0xx`–`M6xx`, `E0410`,
  `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002` ve `MetaLinter`
  önerileri.

İlgili bölümlerde ayrıca:

- **[Öznitelikler](/tr/docs/language/attributes)** — bildirim öznitelikleri için
  kullanım kılavuzu.
- **[Başvuru → meta işlevler](/tr/docs/reference/meta-functions)** — ifade
  konumundaki `@name(...)` işlevlerinin tam kayıt defteri.
- **[Başvuru → öznitelik kayıt defteri](/tr/docs/reference/attribute-registry)** —
  hedefleri ve anlambilimleriyle birlikte kayıtlı her bildirim özniteliği.
- **[stdlib → meta](/tr/docs/stdlib/meta)** — her meta bağlamın API yüzeyi.
- **[Tarif Kitabı → bir türetme yazma](/tr/docs/cookbook/write-a-derive)** —
  görev odaklı adım adım kılavuz.
- **[Kanıt DSL'si](/tr/docs/language/proof-dsl)** — taktik ve kanıt tümleştirmesi.
