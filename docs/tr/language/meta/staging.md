---
sidebar_position: 5
title: "Çok Aşamalı Alıntılama"
description: "Verum'da N seviyeli aşamalı metaprogramlama — meta(N), quote(M), aşamalar arası lift, $(stage N){ ... } ve $$ kaçışları."
locale: "tr"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/tr/docs/language/meta/staging"
---

# Çok aşamalı alıntılama {#multi-stage-quoting}

Tek aşamalı metaprogramlamada bir `meta fn` **aşama 1**'de çalışır ve
**aşama 0** (çalışma zamanı) için kod üretir. Verum bunu **N aşamalı
alıntılamaya** (N-stage quoting) genelleştirir: aşama-2 bir işlev aşama-1 meta
işlevler üretir, aşama-3 bir işlev aşama-2 işlevler üretir ve bu böyle devam
eder.

## Hızlı Başlangıç {#quick-start}

Derleme zamanı aşamalandırmasını (`const` sabitlerine değerlendirilen `@const fn`)
`fn main()` içindeki aşama-0 çalışma zamanı yürütmesinden ayırın:

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## Aşamalar ve aşama aritmetiği {#stages-and-stage-arithmetic}

| Aşama | Sözdizimi | Ürettiği |
|:-----:|-----------|----------|
| 0 | `fn` (çalışma zamanı) | Çalışma zamanında yürütülür |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` veya `quote(0) { ... }` → aşama-0 kodu |
| 2 | `meta(2) fn` | `quote { ... }` veya `quote(1) { ... }` → aşama-1 `meta fn` kodu |
| 3 | `meta(3) fn` | `quote { ... }` veya `quote(2) { ... }` → aşama-2 `meta(2) fn` kodu |

Temel aşama tutarlılığı değişmezi (`grammar/verum.ebnf` `meta_modifier` ve
`quote_expr`, **`M405`** hata koduyla zorunlu kılınır):

> `N` aşamasındaki bir işlevin içinde yalın `quote { ... }`, `N - 1` aşamasını
> hedefler. Açık bir `quote(M) { ... }` **mutlaka `M < N` koşulunu sağlamalıdır**.

Doğrudan bir `meta(2) fn` içinde `quote(2) { ... }` yazmak bir aşama hatasıdır
(`M405: Quote stage 2 >= current stage 2`); aşama-2 bir işlev `quote(1) { ... }`
(veya yalın `quote { ... }`) ile **aşama-1** kodu alıntılar ve üretilen bu
aşama-1 `meta fn` içinde `quote(0) { ... }` (veya yalın `quote { ... }`)
**aşama-0** kodu alıntılar.

## Çok aşamalı yaklaşım ne zaman değerlidir {#when-multi-stage-is-worth-it}

Çoğu derleme zamanı kodu yalnızca aşama 1'e gereksinim duyar. Gerçek bir iki
seviyeli üretim sorununuz olduğunda `meta(2)`'ye başvurun:

- **Makro üreten kütüphaneler** — bir kütüphane, kullanıcı tarafından sağlanan
  bir şema veya protokole göre uyarlanmış özelleşmiş aşama-1 türetmeler veya
  kodekler üretir.
- **Aşamalı özelleştirme** — aşama 2, sabit boyutlara veya yerleşimlere göre
  özelleştirilmiş bir aşama-1 üreteç üretir; ardından aşama 1 bunu çalışma
  zamanı çekirdeklerine (kernels) genişletir.
- **Taktik üreteçleri** — aşama 2, yeniden kullanılabilir aşama-1 kanıt
  taktikleri üretir.

## Aşama-2 işlevi bildirme {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Stage 2 generates Stage 1 code with quote(1) (or bare quote):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Stage 1 generates Stage 0 runtime code with quote(0) (or bare quote):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Dıştan içe doğru okursak:

1. `meta(2) fn generator_for<T>` aşama 2'de çalışır.
2. `quote(1) { ... }` aşamayı 2'den 1'e düşürerek bir aşama-1 `meta fn inner()`
   token'larını üretir.
3. `inner()` içinde `quote(0) { ... }` aşamayı 1'den 0'a düşürerek bir çalışma
   zamanı işlevi üretir.

## Aşamalar arası başvurular {#cross-stage-references}

`N` aşamasında oluşturulan bir bağlama, `N - 1` veya daha düşük bir aşamayı
hedefleyen alıntılanmış bir blok içinde **örtük olarak görünür değildir**;
aşama sınırını açıkça geçmelisiniz. Bunu üç mekanizma sağlar:

### `lift(expr)` — bir değeri token'lara yükseltme {#lift-expr-lift-a-value-into-tokens}

`lift(expr)`, `expr` ifadesini geçerli aşamada değerlendirir ve değerini
alıntılanmış çıktıya bir token sabiti olarak gömer (`$(stage current){ expr }`
için sözdizimsel şeker):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // stage-1 binding
    quote(0) {
        let y: Int = lift(x);    // baked as literal 42 in stage-0 code
    }
}
```

### `$(stage N){ expr }` — açık aşama kaçışı {#stage-n-expr-explicit-stage-escape}

`expr` ifadesini `N` aşamasında değerlendirir ve sonucu kapsayan alıntının içine
ekler (splice):

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### Çok aşamalı ekleme derinliği (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

Baştaki `$` karakterlerinin sayısı, bir eklemenin (splice) kaç alıntı seviyesi
yukarıdan okuyacağını seçer:

- `$var` — kapsayan alıntının üreticisinden ekler (bir aşama-`N` üretecinin
  içinde aşama `N - 1` veya bir aşama-0 alıntısı içinde aşama 1).
- `$$var` — bir alıntı seviyesi daha dışarıdan ekler (aşama-1 bir alıntının
  içine yuvalanmış aşama-0 bir alıntıya aşama 2'den).
- `$$$var` — iki seviye daha dışarıdan ekler (aşama 3'ten aşama 0'a).

Aynı kural ifade eklemeleri (`${expr}`, `$${expr}`) ve yinelemeler
(`$[for ...]`, `$$[for ...]`) için de geçerlidir.

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // spliced verbatim from stage 2 into stage 0
            }
        }
    }
}
```

İçteki `quote(0)` içinde `$body` yazmak, aşama-2 parametresi yerine `body`
adında bir aşama-1 bağlaması arar.

## Aşama uyumsuzluğu hataları {#stage-mismatch-errors}

Derleyici her işlevin, alıntının ve bağlamanın aşamasını izler; ihlallerde
yapılandırılmış `M` serisi hatalar ve `W10xx` lint uyarıları üretir:

| Kod | Neden | Çözüm |
|-----|-------|-------|
| `M006` | `meta(N)` veya `quote(M)` içinde geçersiz aşama seviyesi | Geçerli, negatif olmayan bir tamsayı aşama seviyesi kullanın |
| `M007` | Aşama tutarlılığı ihlali | Aşamalar arası çağrıları yüksek aşamadan düşük aşamaya doğru sıralı tutun |
| `M405` | `QuoteStageError`: `quote(target)` için `target >= current` | `target < current` olmasını sağlayın (ör. `meta(2) fn` içinde `quote(1)`) |
| `M406` | `LiftTypeMismatch`: değer token'lara yükseltilemiyor | `lift(...)` çağırmadan önce yükseltilebilir bir temsil (ilkel tür, `Text`, `TokenStream`, `List`) çıkarın |
| `W1000` / `W1001` / `W1002` | Aşama lint'i: alıntı aşama uyumsuzluğu, kullanılmayan aşama veya aşama düşürme | Aşama ek açıklamalarını gerçek alıntı iç içe geçmesiyle hizalayın |

## `lift` sınırları {#lift-limits}

Kurallı (canonical) bir derleme zamanı token temsiline sahip değerler
yükseltilebilir (`Int`, `Float`, `Bool`, `Char`, `Text`, `TokenStream`, `Token`
gibi ilkeller ve yükseltilebilir değerlerin `List`'leri). Kaynak temsili
olmayan değerler yükseltilemez ve **`M406`** ile başarısız olur:

- İşlev işaretçileri veya kapanışlar (closures).
- Referanslar (`&T`, `&checked T`, `&unsafe T`).
- Opak çalışma zamanı tanıtıcıları (yuvalar, dosya tanımlayıcıları, muteksler).

`lift(...)` çağırmadan önce serileştirilebilir meta verileri (adlar, sayılar,
ilkel sabitler) çıkarın.

## Aşamalandırma ve hijyen {#staging-and-hygiene}

Her aşama kendi hijyen kapsam kümesini tutar. İç içe geçmiş aşamalar arasında
ayrı kalması gereken tanımlayıcılar üretirken `Hygiene.stage_unique_ident(base)`
(veya `StageInfo.stage_unique_ident(base)`) kullanın:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // distinct stage-2 generated binding
                let $inner_name = 2;   // distinct stage-1 generated binding
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Çok aşamalı kodda hata ayıklama {#debugging-multi-stage-code}

1. **`StageInfo` bağlamı (`core.meta.contexts.StageInfo`)** — doğrudan bir
   `meta fn` içinde aşama durumunu sorgulayın ve `CompileDiag.emit_note(...)`
   aracılığıyla günlüğe yazın:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Aşama başına sınırlar: `stage_iteration_limit()`, `stage_recursion_limit()`,
     `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Aşama uyumsuzluğu tanılama iletileri** — hatalı aralığı (span), geçerli
   aşamayı, hedef aşamayı ve düzeltici ipucunu tanılama iletisinde birlikte
   bildirir.

## Uygulamalı örnek — aşamalı çekirdek (kernel) özelleştirme {#practical-example-staged-kernel-specialisation}

Aşama-2 bir üreteç, derleme zamanı tensör boyutlarını kabul eder ve bu şekle
göre uyarlanmış aşama-1 bir meta işlev üretir; o da hesaplanan döşeme (tile)
boyutu içine işlenmiş aşama-0 bir çalışma zamanı işlevi üretir:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## Ayrıca bkz. {#see-also}

- **[Derleme modeli](./compilation-model)** — çok geçişli hat ve sanal alan
  garantileri.
- **[Quote ve hijyen](./quote-and-hygiene)** — tek aşamalı alıntılama ve
  kapsam kümeleri hijyeni.
- **[Token akışı API'si](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  ve `StageInfo`.
- **[Tanılama kodları](./error-codes)** — `M006`, `M007`, `M405`, `M406` ve
  `W1000`–`W1002`.
