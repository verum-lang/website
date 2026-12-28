---
sidebar_position: 9
title: Meta İşlevler
description: "@ önekli derleme zamanı işlevlerinin ve ifade konumundaki derleyici ilkel öğelerinin eksiksiz kayıt defteri."
locale: "tr"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/tr/docs/reference/meta-functions"
---

# Meta İşlevler {#meta-functions}

Verum, derleme zamanı ve derleyiciye özgü (intrinsic) yapılar için tutarlı
olarak `@` önekini kullanır: bildirim öznitelikleri (`@derive(Clone)`),
kullanıcı tanımlı makrolar (`@sql_query("...")`) ve burada belgelenen ifade
konumundaki **meta işlevler**. Dilin hiçbir yerinde Rust tarzı `!` soneki
yoktur.

Derleyici, ifade konumundaki her `@name(...)` çağrısını ayrıştırıcı
(`verum_fast_parser`), tür denetleyicisi (`verum_types`) ve VBC kod
üreticisi (`verum_vbc`) tarafından paylaşılan tek bir yetkili kayıt
defterine (`crates/verum_ast/src/meta_fn.rs::REGISTRY`) göre doğrular.

## Zihinsel model ve dilbilgisi {#mental-model-and-grammar}

Dilbilgisi, yirmi bir çekirdek meta işlev adını doğrudan `meta_function_name`
altında sıralar; kalan kayıtlı ifade konumu biçimleri ise ifade konumuna
`meta_call` üzerinden ulaşır:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Derleme zamanı yapılandırması, belirteç (token) dizeleştirme ve çok biçimli
sayısal işlemleri birleştiren minimal bir örnek:

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### Kayıt defteri denetimi ve tanılar {#registry-enforcement-and-diagnostics}

İfade konumundaki her `@name(...)` çağrısı, tür çıkarımı bir sonuç türü
atamadan önce `verum_ast::meta_fn::REGISTRY` (artı açık `@builtin_*` ad
alanı) ile karşılaştırılarak denetlenir. Hiçbir şey sessizce `Unit` veya
`nil` değerine düşmez.

| Kod | Koşul | Örnek |
|-----|-------|-------|
| `E0410` | Bilinmeyen meta işlev (kesin derleme hatası): `@name` ne `verum_ast::meta_fn::REGISTRY` içinde, ne `@builtin_*` içinde ne de kapsamdaki bir `meta` bildirimidir. Düzenleme mesafesi 3 içindeyken "bunu mu demek istediniz" önerisi içerir. | `@zzznotathing(1)` |
| `E0441` | `@name` modülde bildirilen bir `meta` makroyla eşleşir, ancak ifade düzeyinde makro açılımı henüz alçaltılmamıştır (lowered). | `@my_macro(1)` |
| `E0442` | `@name`, `Status::Unimplemented` ile kayıtlıdır (dil tarafından ayrılmıştır, alçaltması yoktur). `nil` döndürmek yerine adıyla reddedilir. | `@type_name(Int)` |
| `E0443` | Argüman sayısı kayıtlı `Arity` sözleşmesini (`Exact`, `Range` veya `AtLeast`) ihlal eder. | `@abs(1, 2, 3)` veya `@abs()` |
| `E0444` | Argüman türü kayıtlı `ArgKind` sözleşmesini (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`) ihlal eder ya da değer konumunda bir kübik tür işaretçisi kullanılmıştır. | `@sqrt("text")` veya `@intrinsic(foo)` |
| `E0445` | Programın kendi `@error("...")` çağrısı tarafından üretilen derleme zamanı tanısı. | `@error("unsupported target")` |
| `E0446` | Sıfır olmayan argüman sayısına sahip meta işlev parantezsiz olarak yalın adlandırılmıştır (birinci sınıf değer olarak geçirilemez; bir lambda içine sarın). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="Yalın @name ve @name() karşılaştırması"}

Sıfır argümanlı meta işlevler (`@file`, `@line`, `@column`, `@module`,
`@function`, `@builtin_i0`, `@builtin_i1`) parantezli veya parantezsiz
yazılabilir: `@file` ve `@file()` özdeştir.

Sıfırdan farklı kesin argüman sayısına sahip meta işlevler, işlev değeri
olarak yalın biçimde geçirilemez. Bunları bir lambda içine sarın:

```verum
// E0446 ile reddedilir:
// integrate(@sin, 0.0, 3.14159265, 100000)

// Geçerli:
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## Derleme zamanı değerlendirmesi ve kübik aralıklar {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **Argüman sayısı (Arity):** `AtLeast(1)` (`[Any]`) · **Dilbilgisi listesi:** evet · **Durum:** Uygulandı

Sabit değerlendirmenin gerekli olduğu bağlamlarda (örneğin dizi boyutları
veya sabit bildirimleri) bir ifadenin derleme zamanında değerlendirilmesini
zorlar. `@const` derleme zamanı değer alçaltması gerektirir; VBC kod
üretiminden önce somutlaştırılamayan bir ifade reddedilir.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### Kübik aralık ilkel öğeleri {#cubical-interval-primitives}

Kayıtlı altı aralık işlemi, denetlenmiş `Interval` işlenenleriyle kübik tür
çekirdeğinde yürütülür:

| İşlev | Argüman sayısı | Argümanlar | Dönüş | Durum |
|-------|----------------|------------|-------|-------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | Uygulandı |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | Uygulandı |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | Uygulandı |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Uygulandı |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Uygulandı |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | Uygulandı |

- `@builtin_i0` ve `@builtin_i1`, `0` ve `1` aralık uç noktalarını üretir.
- `@builtin_interval_rev(i)` uç nokta terslemesini (`1 - i`) hesaplar.
- `@builtin_interval_meet(i, j)` ve `@builtin_interval_join(i, j)`, De Morgan
  kafes kesişimini (`i ∧ j`) ve birleşimini (`i ∨ j`) hesaplar.
- `@builtin_interval_eq(i, j)` iki aralık terimini eşitlik açısından karşılaştırır.

### Boş yüz üzerinde `Glue` {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` çağrısı,
`Glue<A>(@builtin_i0, family, evidence)` değerini oluşturur. İlkel uç noktayı
doğrudan geçirin. `i0` adlı bir değişken yüzün boş olduğunu kanıtlayamaz.
Derleyici `family: pure fn(Interval) -> Type`,
`evidence: fn(i: Interval) -> Equiv<family(i), A>` (`core.math.hott.I` bu
bağlamda `Interval` için standart kütüphane takma adıdır) ve `base: A`
koşullarını denetler. Bu yüz üzerinde duvar olmadığından hiçbir denklik
eşlemesi çalışmaz.

Yinelenen projeksiyonlar aynı tabanı döndürebilir. Sahipliği korumak için
`@builtin_glue_empty`, afin bir tabanı veya münhasır (exclusive) bir ödünç
almayı `E405` ile reddeder.

`@builtin_unglue(g)`, denetlenmiş `g` değerinde saklanan `A` türündeki genel
tabanı döndürür. `Glue` dışından bir değer geçirmek `E0444` hatasına yol açar.
Bu çalışma zamanı kuralı, boş olmayan yüzler üzerinde grafik oluşturmaz veya
çekirdek içinde denetlenmemiş `Glue` terimlerini kabul etmez.

### Açık `@builtin_*` ad alanı {#the-open-builtin-namespace}

`@builtin_*` ad alanı yukarıdaki kayıtlı aralık ve `Glue` işlemlerini içerir.
`REGISTRY` içinde girdisi bulunmayan adlar için derleyici, standart kütüphane
bildirimini ve varsa özel tipleme kuralını kullanır. Aşağıdaki kübik
işlemlerin kendi kuralları vardır.

- `@builtin_hcomp(phi, walls, base)` — bir `phi: Interval` aralık uzantısı,
  `Interval -> A` duvar ailesi ve `base: A` taban tanığı üzerinde homojen
  bileşim (3 argüman).
- `@builtin_path_app(p, i)` — kübik bir `Path` `p` değerini `i: Interval`
  noktasında uygular (2 argüman).
- `@builtin_transport(p, x)` — `x` değerini `p` türler yolu boyunca taşır
  (2 argüman).

Değer konumunda kübik bir **tür** işaretçisinin (örneğin tür düzeyinde bir
`@builtin_*` takma ad hedefinin) kullanılması `E0444` ile reddedilir.

## Derleme zamanı tanıları {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **Argüman sayısı:** `Exact(1)` (`[TextLiteral]`) · **Dilbilgisi listesi:** evet · **Durum:** Uygulandı

Sabit iletiyi taşıyan bir derleme zamanı hatası (`E0445`) üretir ve
derlemeyi durdurur. Argüman bir metin değişmezi (text literal) olmalıdır
(aksi hâlde `E0444`).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **Argüman sayısı:** `Exact(1)` (`[TextLiteral]`) · **Dilbilgisi listesi:** evet · **Durum:** Uygulandı

Sabit iletiyi taşıyan bir derleme zamanı uyarısı üretir ve `()` olarak
değerlendirilerek derlemeye devam eder. Argüman bir metin değişmezi olmalıdır.

```verum
@warning("deprecated configuration flag enabled");
```

## Belirteç işleme {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **Argüman sayısı:** `Exact(1)` (`[Any]`) · **Dilbilgisi listesi:** evet · **Durum:** Uygulandı

`expr` ifadesini değerlendirmeden biçimlendirilmiş kaynak metnini derleme
zamanı `Text` sabiti olarak döndürür.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **Argüman sayısı:** `AtLeast(0)` (`[Any]`) · **Dilbilgisi listesi:** evet · **Durum:** Uygulandı

Sıfır veya daha fazla değişmez argümanı derleme zamanında tek bir `Text`
sabiti hâlinde birleştirir. Sıfır argümanla `@concat()` geçerlidir ve boş
dize `""` olarak değerlendirilir. Değişmez olmayan argümanlar alçaltma
sırasında reddedilir.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## Derleme yapılandırması {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **Argüman sayısı:** `Exact(1)` (`[CfgPredicate]`) · **Dilbilgisi listesi:** evet · **Durum:** Uygulandı

`CfgEvaluator` aracılığıyla bir derleme zamanı yapılandırma yüklemini
değerlendirir ve bir `Bool` sabiti üretir. Desteklenen yüklem biçimleri:

- Özellik bayrağı: `@cfg(feature = "async")`
- Hedef İS / mimari / işaretçi genişliği / bayt sırası: `@cfg(target_os = "linux")`,
  `@cfg(target_arch = "aarch64")`, `@cfg(target_pointer_width = "64")`
- Platform ailesi / kip: `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`,
  `@cfg(test)`
- Birleştiriciler: `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`,
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

Bir bildirim veya blok özniteliği olarak `@cfg`, tür denetiminden önce etkin
olmayan öğeleri, yöntemleri, varyant durumlarını, yük alanlarını ve deyim
bloklarını dışlar. Bkz.
[Öznitelikler](/tr/docs/language/attributes#conditional-compilation-cfg) ve
[Öznitelik Kayıt Defteri](/tr/docs/reference/attribute-registry#conditional-compilation).

## Kaynak konumu {#source-location}

Beş kaynak konumu meta işlevinin tümü sıfır argüman alır (`Exact(0)`),
`meta_function_name` içinde listelenir ve yalın (`@file`) ya da çağrı
biçiminde (`@file()`) yazılabilir.

:::caution{title="@file, @line ve @column için mevcut kod üretimi çıktısı"}

`@module()` ve `@function()`, kapsayan modül yolunu ve işlev adını üretir.
`@line()` ve `@column()` şu anda `0` olarak değerlendirilir ve çağrı başı
kaynak konumları henüz VBC kod üretimine aktarılmadığından `@file()` kapsayan
modül önekini döndürür.

:::

### `@file()` {#file}

Geçerli kaynak konumu dosya tanımlayıcısını `Text` olarak döndürür.

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

Kaynak satır numarasını `Int` olarak döndürür.

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

1 tabanlı kaynak sütun numarasını `Int` olarak döndürür.

### `@module()` {#module}

Geçerli modülün noktalı yolunu `Text` olarak döndürür (örneğin
`"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

Kapsayan işlevin yalın adını `Text` olarak döndürür.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## Sayısal {#numeric}

On dört sayısal meta işlev doğrudan tekli VBC yönergelerine alçaltılır.
İfade konumuna `meta_call` üzerinden girerler ve her biri sabit argüman
sayısı ve sayısal argüman denetimleriyle uygulanmıştır.

Beşi **`Numeric` üzerinde çok biçimlidir** (`Int` veya `Float`): tüm
argümanlar `Int` ise sonuç `Int` olur; herhangi bir argüman `Float` ise
sonuç `Float` türüne genişler:

| İşlev | Argüman sayısı | Argümanlar | Dönüş | Durum |
|-------|----------------|------------|-------|-------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` veya `Float` | Uygulandı |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` veya `Float` | Uygulandı |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` veya `Float` | Uygulandı |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` veya `Float` | Uygulandı |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` veya `Float` | Uygulandı |

Dokuzu **kayan nokta giriş, `Float` çıkış** şeklindedir (tamsayı argümanlar dönüştürülür):

| İşlev | Argüman sayısı | Argümanlar | Dönüş | Durum |
|-------|----------------|------------|-------|-------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | Uygulandı |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | Uygulandı |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | Uygulandı |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | Uygulandı |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | Uygulandı |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | Uygulandı |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | Uygulandı |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | Uygulandı |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | Uygulandı |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// Çok biçimli Int yineleme bağıntısı:
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## Arka uç kaçış kapıları {#backend-escape-hatches}

Bu düşük düzeyli biçimler doğrudan VBC, satır içi assembly, LLVM veya MLIR
hedefler. Uygulama kodu normal standart kütüphane işlevlerini yeğlemelidir;
bu adlar öncelikle `core/` ve düşük düzeyli sistem kodu içindir.

| İşlev | Argüman sayısı | Argümanlar | Dönüş | Durum | Notlar |
|-------|----------------|------------|-------|-------|--------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | içsel öğeden çıkarılır | Uygulandı | Adlandırılmış bir VBC içsel öğesini (intrinsic) gönderir. İlk argüman bir metin değişmezi olmalıdır (yalın tanımlayıcılarda `E0444`). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | bağlamdan çıkarılır | Uygulandı | Yalın opcode tanımlayıcısıyla bir VBC içsel öğesi yayar (`core/math/` içinde kullanılır). İlk argüman bir tanımlayıcı olmalıdır. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | Uygulandı | Satır içi assembly / bariyer deyimi (örn. `@asm("lfence")`). Sıralı Katman 0 yorumlayıcısında etkisiz işlem olarak `()` değerlendirilir; yerel kod üretimi Katman 1'i hedefler. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | bağlamdan çıkarılır / `()` | Uygulandı | İfade konumunda LLVM arka ucu kaçış kapısı; Katman 0'da `()` olarak değerlendirilir. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | bağlamdan çıkarılır / `()` | Uygulandı | Genellikle bildirim özniteliği olarak yazılır (`@llvm_only(reason = "...")`); ifade konumunda da `@llvm` ile aynı alçaltmayla kabul edilir. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **Uygulanmadı** (`E0442`) | Ayrılmış; çağrı zamanında reddedilir. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Uygulanmadı** (`E0442`) | Ayrılmış; çağrı zamanında reddedilir. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Uygulanmadı** (`E0442`) | Ayrılmış; çağrı zamanında reddedilir. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **Uygulanmadı** (`E0442`) | Ayrılmış; çağrı zamanında reddedilir. |

## Çalışma zamanı iç gözlemi {#runtime-introspection}

| İşlev | Argüman sayısı | Argümanlar | Dönüş | Durum | Notlar |
|-------|----------------|------------|-------|-------|--------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | Uygulandı | VBC `GetTag` aracılığıyla bir toplam türü değerinin ayrıştırıcı etiket indeksini çıkarır. |
| `@has_gpu()` | `Exact(0)` | — | — | **Uygulanmadı** (`E0442`) | Ayrılmış; çağrı zamanında reddedilir. |

## Hata yönetimi ve asenkron {#error-handling-and-async}

| İşlev | Argüman sayısı | Argümanlar | Dönüş | Durum | Notlar |
|-------|----------------|------------|-------|-------|--------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Uygulandı | `expr` ifadesini (verilmişse sıfır argümanlı bir kapanımı çağırarak) bir VBC `TryBegin`/`TryEnd` sınırı içinde değerlendirir; `Result.Ok(v)` veya `Result.Err(exc)` döndürür. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Uygulandı | `expr` veya sıfır argümanlı bir kapanımdan kaynaklanan CBGR bellek güvenliği ihlallerini `Result.Err(...)` olarak yakalar. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | Uygulandı | Asenkron bir ifadeyi Katman 0'da eşzamanlı olarak çalıştırır ve sonucunu üretir. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | Uygulandı | 1 veya 2 argüman kabul eder (hem `nursery @timeout(100.ms) { ... }` gibi 1 argümanlı nursery değiştiricisi hem de 2 argümanlı çağrı biçimi olarak kullanılır); değerlendirilmiş ilk argümanı verir. |

## Bellek ve CBGR {#memory-and-cbgr}

| İşlev | Argüman sayısı | Argümanlar | Dönüş | Durum | Notlar |
|-------|----------------|------------|-------|-------|--------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | Uygulandı | `val` sahipliğini aktarır ve yıkıcısını (destructor) bastırır. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | Uygulandı | Referans/işaretçi özdeşliğini sınar (`CmpI::Eq`). |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Uygulandı | Bir referans tarafından taşınan CBGR neslini okur. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Uygulandı | Tahsis başlığında saklanan CBGR neslini okur. |

## Koleksiyonlar ve açma {#collections-and-unwrapping}

| İşlev | Argüman sayısı | Argümanlar | Dönüş | Durum | Notlar |
|-------|----------------|------------|-------|-------|--------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | Uygulandı | Bir `Maybe<T>` veya veri taşıyan varyantın 0. yük alanını çıkarır; yoksa panik oluşturur. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | Uygulandı | İsteğe bağlı kapasite ipucuyla boş bir `List<T>` tahsis eder. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | Uygulandı | Boş bir sıkıştırılmış bayt `List<Byte>` tahsis eder (öğe başına 1 bayt; atlandığında varsayılan kapasite 16'dır). |

## Tür iç gözlemi {#type-introspection}

:::caution{title="Ayrılmış ve reddedilmiş (E0442)"}

Aşağıdaki ifade konumundaki on üç tür iç gözlemi meta işlevinin tümü
`verum_ast::meta_fn::REGISTRY` içinde `Status::Unimplemented` ile
kayıtlıdır. Bunlardan herhangi birini ifade konumunda çağırmak, `nil`
döndürmek yerine meta işlevi adlandıran `E0442` hatasıyla reddedilir:

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Boyut, hizalama, adım aralığı (stride), tür adı ve tür kimliği için
[Tür Özellikleri](/tr/docs/language/type-properties) (`T.size`, `T.alignment`,
`T.stride`, `T.name`, `T.id`) kullanın. `meta fn` bildirimlerinin içinde
`TypeInfo` meta bağlamını (`core.meta.contexts.TypeInfo`) kullanın.

:::

Tür alan tüm biçimler, türü genel tür argümanı olarak değil, parantez
içinde **konumsal bir argüman** olarak geçirir (`@type_name(T)`,
`@fields_of(T)`, `@size_of(T)`).

| İşlev | Argüman sayısı | Argümanlar | Dilbilgisi listesi | Amaçlanan dönüş | Durum |
|-------|----------------|------------|--------------------|-----------------|-------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | evet | `Text` (`T.name` yeğleyin) | **Uygulanmadı** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | evet | `List<(Text, Type)>` | **Uygulanmadı** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | evet | `Type` | **Uygulanmadı** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | evet | `List<(Text, Type)>` | **Uygulanmadı** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | evet | `List<(Text, Type)>` | **Uygulanmadı** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | evet | alan ifadesi | **Uygulanmadı** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | evet | `Bool` | **Uygulanmadı** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | evet | `Bool` | **Uygulanmadı** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | evet | `Bool` | **Uygulanmadı** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | evet | `Bool` | **Uygulanmadı** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | hayır | `Int` (`T.size` kullanın) | **Uygulanmadı** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | hayır | `Int` (`T.alignment` kullanın) | **Uygulanmadı** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | hayır | `Int` (`T.id` kullanın) | **Uygulanmadı** (`E0442`) |

### Amaçlanan yüzey imzaları {#intended-surface-signatures}

- **`@type_name(T)`** — `Text` olarak `T` türünün kanonik adı (örneğin
  `"cog.models.User"`). `T.name` ile eşdeğerdir.
- **`@type_of(expr)`** — `expr` ifadesinin derleme zamanı tür değeri.
- **`@type_fields(T)` / `@fields_of(T)`** — bir kayıt türünün bildirim
  sırasındaki alan tanımlayıcıları.
- **`@variants_of(T)`** — bir toplam türünün varyant tanımlayıcıları.
- **`@field_access(instance, "field")`** — değişmez alan adına göre derleme
  zamanı alan erişimi.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — `Bool`
  sınıflandırma yüklemleri.
- **`@implements(T, P)`** — `Bool` protokol uyumluluk testi.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — yerini `T.size`,
  `T.alignment` ve `T.id` tür özellikleri almıştır.

```verum
// Bir meta fn içindeki amaçlanan yansıma biçimi (TypeInfo yöntemlerini kullanarak):
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## Derleme varlığı ve proje bilgisi meta yerleşikleri {#build-asset-and-project-info-meta-builtins}

:::caution{title="@ ifade kayıt defterinde değildir (@ ile çağrılırsa E0410)"}

Aşağıdaki varlık yükleme ve sürüm damgalama yardımcıları
`verum_ast::meta_fn::REGISTRY` içine **değil**, `BuildAssets` ve
`ProjectInfo` (`crates/verum_compiler/src/meta/builtins/build_assets.rs`
ve `project_info.rs`) altında meta-yorumlayıcı yerleşikleri olarak
kayıtlıdır. Sıradan ifade konumunda `@embed(...)`, `@embed_glob(...)`,
`@codegen(...)`, `@version_stamp()`, `@project_git_revision()` veya
`@project_build_time_ms()` yazmak kesin `E0410` derleme hatasıyla
başarısız olur.

Bir `meta fn` içinde derleme varlıklarına ve proje meta verilerine
`BuildAssets` ve `ProjectInfo` bağlamları (`core.meta.contexts`)
aracılığıyla erişin.

:::

### Derleme varlığı sanal alanı yerleşikleri (`BuildAssets`) {#build-asset-sandbox-builtins-buildassets}

Tüm yollar proje köküne ve yapılandırılmış varlık dizinlerine göre
çözümlenir:

- Mutlak yollar (örneğin `/etc/passwd`) herhangi bir dosya sistemi
  çağrısından önce reddedilir.
- Yol gezintisi (`..`) bir sanal alan hatasıyla başarısız olur.
- Proje kökünden kaçan sembolik bağlantılar yol çözümleme denetiminde
  başarısız olur.
- Yollar, ortam değişkeni genişletmesi olmayan değişmez proje-göreli
  yollardır.

| Yerleşik | İmza | Açıklama | `@`-ifade durumu |
|----------|------|----------|-----------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | Proje köküne göre dosya baytlarını yükler | `@embed` olarak `E0410` (yalnızca meta yerleşiği) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | Sözlükbilimsel (lexicographic) sırada proje dosyalarını özyinelemeli olarak eşler (azami gezinme derinliği 64; `*`, `?` ve tek başına `**` destekler) | `@embed_glob` olarak `E0410` (yalnızca meta yerleşiği) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | Proje köküne göre UTF-8 metni okur | yalnızca meta yerleşiği |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | Bir kök tablo TOML dosyasını derleme zamanı `Map` yapısına ayrıştırır | yalnızca meta yerleşiği |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | Bir TOML dosyasını ayrıştırır (`1` argüman `Map<Text, Any>` döndürür); `fn_name` verildiğinde (`2` argüman), bu eşleme üzerinde kullanıcı `meta fn` `fn_name` işlevini çağırır ve `Any` (genellikle `List<Item>`) döndürür | `@codegen` olarak `E0410` (yalnızca meta yerleşiği) |
| `asset_exists(path)` | `(Text) -> Bool` | Bir varlık yolunun var olup olmadığını denetler | yalnızca meta yerleşiği |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | Proje kökü altındaki dizin girdilerini listeler | yalnızca meta yerleşiği |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | `(size, mtime_ns, is_dir, is_file, is_symlink)` demetini döndürür | yalnızca meta yerleşiği |

### Sürüm damgalama yerleşikleri (`ProjectInfo`) {#version-stamping-builtins-projectinfo}

Ardışık düzen, proje meta verilerini (`Verum.toml` sürümü, git revizyonu ve
derleme zaman damgası) meta bağlamına doldurur. Git revizyonu veya sistem
saati yakalama kullanılamadığında (veya meta bağlamında doldurulmadığında),
`project_git_revision()` yedeği `""` ve `project_build_time_ms()` yedeği
`0` olur:

| Yerleşik | İmza | Yedek değer | `@`-ifade durumu |
|----------|------|-------------|-----------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `@version_stamp` olarak `E0410` (yalnızca meta yerleşiği) |
| `project_git_revision()` | `() -> Text` | `""` | `@project_git_revision` olarak `E0410` (yalnızca meta yerleşiği) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `@project_build_time_ms` olarak `E0410` (yalnızca meta yerleşiği) |

## Eksiksiz kayıt defteri özeti {#complete-registry-summary-all-66-rows-builtin}

Aşağıdaki 68 kayıtlı girdinin tamamı
`crates/verum_ast/src/meta_fn.rs::REGISTRY` ile birebir eşleşir (artı açık
`@builtin_*` ad alanı). **Uygulanmadı** olarak işaretlenen satırlar çağrı
zamanında `E0442` ile reddedilir.

| Meta işlev | Argüman sayısı | Argüman türleri | Dilbilgisi listesi | Dönüş | Durum |
|------------|----------------|-----------------|--------------------|-------|-------|
| `@const` | `AtLeast(1)` | `[Any]` | evet | ifadenin değeri | Uygulandı |
| `@builtin_i0` | `Exact(0)` | `[]` | hayır | `Interval` | Uygulandı |
| `@builtin_i1` | `Exact(0)` | `[]` | hayır | `Interval` | Uygulandı |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | hayır | `Interval` | Uygulandı |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | hayır | `Interval` | Uygulandı |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | hayır | `Interval` | Uygulandı |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | hayır | `Bool` | Uygulandı |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | hayır | `Glue<A>(@builtin_i0, family, evidence)` | Uygulandı |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | hayır | `A` | Uygulandı |
| `@builtin_*` (açık ad alanı) | bildirim tanımlı | bildirim tanımlı | hayır | bildirim tanımlı | bildirim tanımlı |
| `@error` | `Exact(1)` | `[TextLiteral]` | evet | `!` (`E0445`) | Uygulandı |
| `@warning` | `Exact(1)` | `[TextLiteral]` | evet | `()` | Uygulandı |
| `@stringify` | `Exact(1)` | `[Any]` | evet | `Text` | Uygulandı |
| `@concat` | `AtLeast(0)` | `[Any]` | evet | `Text` | Uygulandı |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | evet | `Bool` | Uygulandı |
| `@file` | `Exact(0)` | `[]` | evet | `Text` | Uygulandı (modül öneki) |
| `@line` | `Exact(0)` | `[]` | evet | `Int` | Uygulandı (`0` döndürür) |
| `@column` | `Exact(0)` | `[]` | evet | `Int` | Uygulandı (`0` döndürür) |
| `@module` | `Exact(0)` | `[]` | evet | `Text` | Uygulandı |
| `@function` | `Exact(0)` | `[]` | evet | `Text` | Uygulandı |
| `@type_name` | `Exact(1)` | `[TypeName]` | evet | — | Uygulanmadı (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | evet | — | Uygulanmadı (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | evet | — | Uygulanmadı (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | evet | — | Uygulanmadı (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | evet | — | Uygulanmadı (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | evet | — | Uygulanmadı (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | evet | — | Uygulanmadı (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | evet | — | Uygulanmadı (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | evet | — | Uygulanmadı (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | evet | — | Uygulanmadı (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | hayır | — (`T.size` kullanın) | Uygulanmadı (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | hayır | — (`T.alignment` kullanın) | Uygulanmadı (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | hayır | — (`T.id` kullanın) | Uygulanmadı (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | hayır | içsel öğe tanımlı | Uygulandı |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | hayır | bağlamdan çıkarılır | Uygulandı |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | hayır | — | Uygulanmadı (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | hayır | — | Uygulanmadı (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | hayır | — | Uygulanmadı (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | hayır | `()` | Uygulandı |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | hayır | bağlamdan çıkarılır | Uygulandı |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | hayır | bağlamdan çıkarılır | Uygulandı |
| `@with_params` | `AtLeast(1)` | `[Any]` | hayır | — | Uygulanmadı (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | hayır | `Int` | Uygulandı |
| `@has_gpu` | `Exact(0)` | `[]` | hayır | — | Uygulanmadı (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | hayır | `Int` veya `Float` | Uygulandı |
| `@sqrt` | `Exact(1)` | `[Float]` | hayır | `Float` | Uygulandı |
| `@sin` | `Exact(1)` | `[Float]` | hayır | `Float` | Uygulandı |
| `@cos` | `Exact(1)` | `[Float]` | hayır | `Float` | Uygulandı |
| `@tan` | `Exact(1)` | `[Float]` | hayır | `Float` | Uygulandı |
| `@log` | `Exact(1)` | `[Float]` | hayır | `Float` | Uygulandı |
| `@exp` | `Exact(1)` | `[Float]` | hayır | `Float` | Uygulandı |
| `@floor` | `Exact(1)` | `[Float]` | hayır | `Float` | Uygulandı |
| `@ceil` | `Exact(1)` | `[Float]` | hayır | `Float` | Uygulandı |
| `@round` | `Exact(1)` | `[Float]` | hayır | `Float` | Uygulandı |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | hayır | `Int` veya `Float` | Uygulandı |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | hayır | `Int` veya `Float` | Uygulandı |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | hayır | `Int` veya `Float` | Uygulandı |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | hayır | `Int` veya `Float` | Uygulandı |
| `@catch` | `Exact(1)` | `[Any]` | hayır | `Result<T, E>` | Uygulandı |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | hayır | `Result<T, E>` | Uygulandı |
| `@block_on` | `Exact(1)` | `[Any]` | hayır | `T` | Uygulandı |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | hayır | `T` | Uygulandı |
| `@forget` | `Exact(1)` | `[Any]` | hayır | `()` | Uygulandı |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | hayır | `Bool` | Uygulandı |
| `@get_generation` | `Exact(1)` | `[Any]` | hayır | `Int` | Uygulandı |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | hayır | `Int` | Uygulandı |
| `@unwrap` | `Exact(1)` | `[Any]` | hayır | `T` | Uygulandı |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | hayır | `List<T>` | Uygulandı |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | hayır | `List<Byte>` | Uygulandı |

## Ayrıca bkz. {#see-also}

- **[Öznitelikler](/tr/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg` ve bildirim özniteliği kuralları.
- **[Öznitelik Kayıt Defteri](/tr/docs/reference/attribute-registry)** —
  hedefleri ve anlam bilimiyle kayıtlı her bildirim özniteliği.
- **[Meta Programlama](/tr/docs/language/meta/overview)** — `meta fn`,
  `quote` ve aşamalı makrolar.
- **[Yerleşik İşlevler](/tr/docs/reference/builtins)** — çalışma zamanı
  karşılıkları (`print`, `assert`, `panic`).
- **[Tür Özellikleri](/tr/docs/language/type-properties)** — `T.name`,
  `T.size`, `T.alignment`, `T.stride` ve `T.id`.
