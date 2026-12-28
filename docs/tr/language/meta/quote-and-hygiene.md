---
sidebar_position: 4
title: "Quote, Ekleme ve Hijyen"
description: "quote { ... } şablon dili, ekleme (splice) biçimleri, QuoteBuilder ve kapsam kümeleri (sets-of-scopes) hijyeni."
locale: "tr"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/tr/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, ekleme (splicing) ve hijyen {#quote-splicing-and-hygiene}

Verum, derleme zamanında kod oluşturmak için iki yol sunar: bildirimsel
`quote { ... }` şablonu (`meta fn` gövdelerindeki birincil biçim) ve zorunlu
(imperative) `QuoteBuilder` / `TokenStream` API'si ([Token akışları
oluşturma](#building-token-streams) ve [Token akışı API'si](./token-api)
bölümlerinde ele alınmıştır).

Bu sayfa alıntılamayı (quoting), `grammar/verum.ebnf` içindeki her ekleme
(splice) operatörünü ve yanlışlıkla ad yakalamayı önleyen **kapsam kümeleri
hijyen modelini** (sets-of-scopes hygiene model) açıklar.

## Hızlı Başlangıç {#quick-start}

Derleme zamanı bir `@const` hesaplamasının yanında `@stringify(...)` ile bir
tanımlayıcının derleme zamanındaki token yazımını yakalayın:

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` — bir token akışı ifadesi {#quote-a-token-stream-expression}

`quote { tokens }`, küme parantezleri içindeki dengeli token ağacını içeren bir
`TokenStream` olarak değerlendirilir. Alıntılanan token'lar, alıntı zamanında
dengeli bir token ağacı olarak sözdizimsel açıdan denetlenir ve genişletildikten
sonra ekleme noktasında tür denetiminden geçirilir:

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### Çok token'lı alıntılar {#multi-token-quotes}

Bir alıntı, hedef ekleme noktasında geçerli olan herhangi bir dilbilgisel birimi
üretebilir:

- **İfade alıntısı**: `quote { x + 1 }`
- **Deyim alıntısı**: `quote { let y = f(); }`
- **Öğe alıntısı**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Blok alıntısı**: `quote { { let a = 1; a + 1 } }`

Bozuk alıntı sözdizimi veya uyumsuz ekleme biçimleri `M400`
(`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407`
(`InvalidTokenTree`) veya `M409` (`RepetitionMismatch`) hatalarını üretir.

## Ekleme (splice) biçimleri {#splice-forms}

Dilbilgisi (`grammar/verum.ebnf` `quote_expr`), `quote { ... }` içinde beş
ekleme yapısı tanımlar:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — ifade eklemesi {#expr-expression-splice}

`expr` ifadesini derleme zamanında değerlendirir ve ortaya çıkan token'ları
kapsayan alıntının içine ekler. `TokenStream`, `Token`, sabit değerleri veya
`ToTokens` uygulayan değerleri kabul eder:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // 42 sabit değerini ekler
}
```

Derleyici tarafından sağlanan dört AST tanıtıcısı (`MetaExpr`,
`core.meta.contexts.Type`, `Item` ve `Pattern`, `TokenStream` ile birlikte),
`ToTokens` protokolünü uygular (`Statement` ve `MetaBlock`, `ToTokens`
uygulamaz). `to_tokens()` çağrısı token sırasını ve kaynak aralıklarını (spans)
korur (not: yalın `Type` bir evreni adlandırdığı için tür sözdizimi tanıtıcısını
`core.meta.contexts.Type` olarak yazın):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — tanımlayıcı kısayolu {#var-identifier-shorthand}

Tek bir değişken bağlaması eklenirken `${var}` için kısayoldur:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Bileşik ifadeleri, alan erişimlerini veya metot çağrılarını eklerken her zaman
`${expr}` kullanın.

### `$[for pattern in iter { ... }]` — yineleme {#for-pattern-in-iter-repetition}

Alıntılanmış bir şablonu, yalın bir tanımlayıcıya bağlanmış bir derleme zamanı
listesi üzerinde yineler (`iter`, `fields.iter()` gibi bir metot çağrısı değil
bir tanımlayıcı olmalıdır ve `{ ... }` gövdesi 1. aşama deyimleri olarak değil
ham alıntılanmış token ağaçları olarak genişler):

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

Yinelenen akışlar arasında açık ayırıcılara (örneğin bir argüman listesindeki
virgüller) gereksinim duyduğunuzda, bir `List<TokenStream>` oluşturun ve bunları
`core.meta.quote.join_with(streams, sep)` ile birleştirin.

### Koşullu üretim {#conditional-emission}

`quote` ayrı bir `$[if ...]` sözdizimi getirmez. Koşullu parçaları sıradan
Verum `if` ifadeleriyle hesaplayın ve ortaya çıkan `TokenStream`'i ekleyin:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`, `$(stage N){ expr }` ve `lift(expr)` — çok aşamalı eklemeler {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }`, açık bir alt aşama `M` hedefler (her zaman kapsayan
aşamadan kesinlikle küçüktür — örneğin `meta(2) fn` içinde `quote(1) { ... }`
ve `meta(3) fn` içinde `quote(2) { ... }`). İç içe geçmiş alıntıların içinde:

- `$var`, hemen kapsayan alıntının içine ekler (aşama `N - 1`).
- `$$var`, bir dış alıntı sınırını geçer (aşama `N - 2`); `$$$var` iki sınır
  geçer ve böyle devam eder.
- `$(stage N){ expr }`, `expr` ifadesini açıkça `N` aşamasında değerlendirir.
- `lift(expr)`, geçerli aşamadaki bir derleme zamanı değerini token'lara yükseltir.

Tam örnekler ve aşama aritmetiği için bkz. [Çok aşamalı alıntılama](./staging).

## Token akışları oluşturma {#building-token-streams}

`core.meta.quote.QuoteBuilder` token akışlarını programatik olarak oluşturur.
Adlar için `ident`, `core.meta.token.Keyword` tarafından temsil edilen kaynak
yazımları için `keyword` kullanın. Yazımlar büyük/küçük harf duyarlıdır:
`"fn"`, `"Some"` ve `"mount"` farklı anahtar sözcük token'ları üretir.
`Keyword.from_name(&name)` tanınmayan bir yazım için `Maybe.None` döndürür;
tanınmayan bir yazımı doğrudan `QuoteBuilder.keyword` işlevine geçirmek panik
üretir.

`new_spanned(span)` ve `with_span(span)` yeni üretilen yapraklar ve grup
sınırlayıcıları için `MetaSpan` değerini ayarlar. `splice(stream)` sağlanan
ağaçları ve bunların özgün aralıklarını (spans) korur. `operator("->")` ilki
`Spacing.Joint` ve ikincisi `Spacing.Alone` olan iki noktalama token'ı üretir.

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)`, grup sınırlarını korurken
komşu akışların arasına ayırıcının bir kopyasını yerleştirir. Boş bir listeyle
`TokenStream.empty()` döndürür; tek elemanlı liste özgün token'larını korur.

Derleme zamanında `QuoteBuilder.interpolate`, bir `T: ToTokens` değerini
`to_tokens()` üzerinden dönüştürür ve oluşan akışı ekler. `QuoteBuilder.join`,
aynı sınırla bir `List<T>` alır ve öğeler arasına ayırıcı noktalama işaretleri
ekler. Her iki metot da `AstAccess` bağlamını gerektirir.

## Hijyen modeli {#the-hygiene-model}

Verum **kapsam kümeleri hijyenini** (`crates/verum_compiler/src/hygiene/`)
uygular: her tanımlayıcı opak kapsam işaretlerinden oluşan bir küme
(`ScopeSet` / `SyntaxContext`) taşır. Çözümleme, kapsam kümesi başvurunun
kapsam kümesinin bir alt kümesi olan bağlamayı seçer ve en özgün eşleşmeyi
tercih eder.

### İşaretler yanlışlıkla yakalamayı önler {#marks-prevent-accidental-capture}

Her alıntı genişletmesi yeni bir işaret üretir. Bir alıntı içinde tanıtılan
bağlamalar bu işareti taşır ve çağıran koddaki bağlamalarla çakışamaz:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // The macro's `y` and caller's `y` carry different scope sets;
    // caller's `y` remains 100.
}
```

### Eklenen tanımlayıcılar çağıran işaretlerini korur {#spliced-identifiers-keep-caller-marks}

Çağıran bir makronun içine bir tanımlayıcı geçirdiğinde ve makro bunu `$name`
veya `${name}` aracılığıyla eklediğinde, tanımlayıcı kökenindeki kapsam
kümesini korur; böylece çağıranın bağlamasına çözümlenmeye devam eder:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Hijyen ihlalleri {#hygiene-violations}

Ekleme yerine koymasından sonra derleyici, genişletilmiş token'ları hijyen
ihlallerine karşı yeniden denetler (`M402` `HygieneViolation`, `M404`
`ScopeResolutionFailed`, `M408` `CaptureNotDeclared`). Bir makronun çağıranın
bir bağlamasına başvurması gerekiyorsa, bunu `quote` içinde örtük olarak
adlandırmak yerine açıkça bir parametre olarak alıp ekleyin.

### `Hygiene.gensym` {#hygiene-gensym}

Bir alıntı çağrılar arasında ayrı kalması gereken geçici değişkenler veya
etiketler tanıttığında, `Hygiene` bağlamından yeni adlar isteyin:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)`, kullanıcı koduyla veya diğer genişletmelerle
çakışmayacağı garanti edilen benzersiz bir `Text` adı döndürür. Çok aşamalı
kodlarda `Hygiene.stage_unique_ident(base)`, adların aşama sınırları boyunca
ayrı kalması için aşama bilgisini de içerir.

### `Hygiene.call_site()`, `def_site()` ve `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Üçü de bir `MetaSpan` döndürür:

- **`Hygiene.call_site()`** — makronun çağrıldığı kaynak konumu ve hijyen
  bağlamı. Çağıran taraflı tanılama iletileri için kullanın.
- **`Hygiene.def_site()`** — makronun tanımlandığı konum ve hijyen bağlamı.
  Makro içi yardımcılar ve iç hatalar için kullanın.
- **`Hygiene.mixed_site()`** — tanım yeri çözümleme anlambilimine sahip çağrı
  yeri konumu.

## Alıntı hata ayıklama ve genişletme izleri {#quote-debugging-and-expansion-traces}

Bir `meta fn` içinde, derleme sırasında üretilen token'ları ve aralıkları (spans)
incelemek için `CompileDiag.emit_note(...)` ile tanılama izleri yayınlayın.
(Bir CLI `--show-expansions` bayrağı şu anda `verum build` veya `verum check`
üzerinde uygulanmamıştır.)

### Programatik genişletme izi {#programmatic-expansion-trace}

Doğrudan `QuoteExpander`'ı çalıştıran derleyici araçları ve testler, altı
hijyen boğum noktasının sıralı bir izini kaydetmek için
`ExpansionConfig.debug_bindings = true` (varsayılan `false`, devre dışı
olduğunda sıfır bellek ayırması) ayarını etkinleştirebilir:

| Olay türü | Ne zaman kaydedilir |
|-----------|---------------------|
| `EnterQuote` | `enter_quote` alıntı iç içe geçme derinliğini artırdığında |
| `ExitQuote` | `exit_quote` alıntı iç içe geçme derinliğini azalttığında |
| `Binding(BindingKind)` | `process_binding` bir `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern` veya `Label` kaydettiğinde |
| `Reference` | `process_reference` bir tanımlayıcı kullanımını işlediğinde |
| `Splice` | Bir `$name` eklemesi bir bağlama aramasına çözümlendiğinde |
| `Lift` | Bir `lift(expr)` ifadesi işlendiğinde |

Her `DebugBindingEvent`, `debug_bindings_log()` (ödünç alma) ve
`take_debug_bindings_log()` (boşaltma) üzerinden sunulan `kind`, `name`, `span`
ve `depth` alanlarını taşır.

## Çözümlü örnek — hijyenik getter/setter üreteci {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## Ayrıca bkz. {#see-also}

- **[Derleme modeli](./compilation-model)** — alıntı genişletmesinin ne zaman
  çalıştığı.
- **[Makro türleri](./macro-kinds)** — alıntıların her makro türüne nasıl uyduğu.
- **[Aşamalandırma](./staging)** — çok aşamalı alıntılar, `lift` ve `$$`
  kaçışları.
- **[Token akışı API'si](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  ve `CompileDiag`.
- **[Tanılama kodları](./error-codes)** — `M400`–`M409` alıntı ve hijyen kodları.
