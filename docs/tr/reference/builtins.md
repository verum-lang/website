---
sidebar_position: 8
title: "Yerleşik İşlevler"
description: "Verum'un derleyici tarafından sağlanan yerleşik işlevlerinin, ilkel türlerinin ve makrosuz dil yapılarının yetkili kayıt defteri."
locale: "tr"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/tr/docs/reference/builtins"
---

# Yerleşik İşlevler {#built-in-functions}

Verum'da **`!` sonekli makro yoktur**. `print`, `assert`, `panic` ve `join`
gibi günlük işlemler sıradan işlev çağrısı sözdizimiyle çağrılır; dizgi
enterpolasyonu `f"..."` değişmezlerini kullanır, örüntü sınamaları `is`
işlecini kullanır ve derleme zamanı metaprogramlama `@` ön ekini kullanır
(`@cfg`, `@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Dilbilgisi referansı (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## G/Ç {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

`value` değerini biçimlendirir ve standart çıktıya ardından bir yeni satır
karakteriyle yazar. Birden çok değeri veya biçimlendirilmiş alanları yazdırırken
`f"..."` biçim değişmezi kullanın:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print`, derleme zamanı `IO` **Hesaplama Özelliğine** sahip bir derleyici
yerleşiğidir (bu nedenle bir `pure fn` içinde çağrılması derleme zamanında
reddedilir). Bir `using [...]` çalışma zamanı Bağlam tümcesi **gerektirmez** —
kullanıcı tarafından bildirilen çalışma zamanı Bağlamları (`Logger`, `Database`,
`Clock`, …) `using [...]` ve `provide` aracılığıyla açık kalmaya devam eder.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

`value` değerini standart hataya yazar. `print` gibi, `IO` Hesaplama Özelliğini
taşır ve `using [...]` Bağlam tümcesi gerektirmez.

```verum
eprint(f"Error: could not open {path}");
```

Daha alt düzey akış tutamaçları (`stdout()`, `stderr()`, `stdin()`,
`read_line()`) için `core.io.stdio` modülünü bağlayın.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

`value` değerini `Debug` gerçeklenimini kullanarak biçimlendirir,
standart hataya ardından bir yeni satır karakteriyle yazar ve doğrudan
bir ifadenin içine yerleştirilebilmesi için `value` değerini değiştirmeden
döndürür. `core.base.panic` modülünden dışa aktarılır ve `core.prelude`
içine dahildir.

```verum
let total = dbg(a + b) * 2;
```

---

## Doğrulamalar {#assertions}

Doğrulamalar çalışma zamanında değişmezleri denetler ve başarısızlık durumunda
`panic` çağırır. `@verify(static)` veya `@verify(formal)` altında doğrulayıcı
bunları statik olarak da denetler; böylece kanıtlanabilir bir karşı örnek
derleme zamanında yakalanır.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

`condition` değeri `true` olmadığı sürece panikler.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Her iki doğrulama da `left` ve ardından `right` ifadesini birer kez değerlendirir
ve `left == right` ile aynı eşitlik karşılaştırmasını kullanır. `assert_eq`
bunlar farklı olduğunda panikler; `assert_ne` eşit karşılaştırıldıklarında
panikler. Varsayılan başarısızlık iletisini geçersiz kılmak için üçüncü bir
`Text` argümanı geçirin.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Hata ayıklama derlemelerinde `assert` ile birebir aynıdır ve **sürüm
derlemelerinde tamamen elenir** (`verum build --release`) — hata ayıklama
doğrulamaları devre dışı bırakıldığında koşulun kendisi değerlendirilmez. Sıcak
yollardaki maliyetli değişmez denetimleri için kullanın.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

`core.base.panic` modülü (`core.prelude` içinde yeniden dışa aktarılır) ayrıca
`debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`,
`assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`,
`assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`,
`catch_unwind_async`, `resume_unwind` ve `unsafe fn unreachable_unchecked`
öğelerini sağlar.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

`condition` ifadesini derleme zamanında değerlendirir (değişmezleri, aritmetiği,
karşılaştırmaları, `offset_of(T, field)` işlevini ve `T.size`, `T.alignment`,
`T.stride` gibi tür özelliklerini katlar). Başarı durumunda çalışma zamanı kodu
üretmez; koşul `false` ise veya derleme zamanında katlanamıyorsa derlemeyi
başarısız kılar.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Denetim akışı {#control-flow}

Denetim akışı yerleşikleri **hiçbir zaman türü** (`!`) döndürür ve `Divergent`
Hesaplama Özelliğini taşır. Derleyici, bir çağrıyı izleyen herhangi bir kodu
erişilemez olarak değerlendirir.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Geçerli görevi veya süreci bir hata iletisiyle (gerektiğinde `f"..."` ile
biçimlendirilmiş) sonlandırır. Geri sarmanın (unwinding) etkin olduğu barındırılan
bir çalışma zamanında panikler kapsayan kreşe (nursery) veya `catch_unwind`
sınırına yayılır; yalın donanım (bare-metal) yapılandırmalarında
(`@cfg(runtime = "embedded")` veya `@cfg(runtime = "no_runtime")`), `panic`
gömülü panik işleyicisini çağırır veya durdurur.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Program değişmezlerinin çalışamayacağını garanti ettiği bir dalı işaretler;
çalışma zamanında ulaşılırsa panikler.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

`"not implemented"` (veya sağlanan ileti) ile panikler. Kasıtlı olarak
uygulanmadan bırakılan protokol veya arayüz saplamaları için kullanın.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Varsayılan `"not yet implemented"` iletisiyle (veya sağlanan iletiyle)
panikler. Geliştirme sırasında tamamlanmamış dal yer tutucusu olarak kullanın;
`verum lint` kalan `todo()` çağrılarını işaretler.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Eşzamansız ilkeller {#async-primitives}

Eşzamansız birleştiriciler eşzamansız bir yürütme bağlamı gerektirir; bkz.
[Eşzamansızlık ve Eşzamanlılık](/tr/docs/language/async-concurrency).
Dilbilgisi, derleyici ve `core.async` / `core.base.memory` tarafından desteklenen
altı yerleşik eşzamansız ad tanımlar (`join`, `try_join`, `join_all`,
`select_any`, `ready`, `pin`).

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// Derleyici yerleşiği 2+ gelecek (future) destekler; core.async ayrıca join3, join4, join_all dışa aktarır (join5 ise core.async.select içinde yer alır).
```

`join(...)`, derleyici tarafından işlenen **değişken sayılı argüman alan
(variadic)** bir yerleşiktir: iki veya daha fazla gelecek kabul eder,
bunları eşzamanlı olarak yoklar ve her gelecek tamamlandığında
çıktılarının eşleşen sayıda üye içeren bir demetine çözümlenir
(`core.async` tarafından yeniden dışa aktarılan sabit argümanlı `join3` ve
`join4` yardımcılarından ve `core.async.select` içindeki `join5`'ten
farklıdır).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

`join` gibidir, ancak ilk `Result.Err` değerinde kısa devre yapar.
`core.async.select` ayrıca `try_join3` ve `try_join_all` sağlar.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

Türdeş geleceklerden oluşan dinamik bir listeyi eşzamanlı olarak çalıştırır ve
çıktılarını girdi sırasıyla `List<T>` olarak döndürür.

### `select_any` / `select_all` {#selectany-selectall}

Dilbilgisinde `select_any` dinamik yarış çağrısı adını ayırır; `core.async`
içinde bir gelecek listesi üzerinde dinamik yarış `select_all` tarafından sağlanır
(iki gelecek için `select_either` ve `race` ile ayrışık dallar için yerleşik
`select { ... }` ifadesinin yanı sıra):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` değeri `{ value, index, remaining }` döndürür; burada
`remaining` tamamlanmamış gelecekleri tutar. Boş bir liste
`Result.Err(SelectError.EmptyInput)` üretir.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Eşzamanlı bir değeri, ilk yoklamasında hemen çözümlenen bir `Future<Output = T>`
içine sarar (`core.async` tarafından dışa aktarılır).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// core.base.memory içindeki başlangıç (prelude) türü:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Kendi kendine başvuran geleceklerin ve üreteçlerin güvenle yoklanabilmesi için
bir değeri kararlı bir adreste sabitler. `Pin<T>`, `core.base.memory` içinde yer
alır (`core.prelude` içine dahildir); sabitlenmiş bir değeri `Pin.new(value)`
ile oluşturun.

---

## İlkel türler ve başlangıç (prelude) {#primitive-types-and-prelude}

### Dilbilgisi ilkel türleri {#grammar-primitive-types}

Dilbilgisi (`grammar/verum.ebnf`) ve ayrıştırıcı aşağıdaki yerleşik türleri
doğrudan tanımlar:

| Tür | Anlam |
|---|---|
| `Int` | Varsayılan 64 bit işaretli tam sayı (`Int64`). |
| `Float` | Varsayılan 64 bit IEEE 754 kayan nokta sayısı (`Float64`). |
| `Bool` | Mantıksal değer (`true` / `false`). |
| `Char` | Unicode skaler değeri (`'a'`, `'λ'`). |
| `Text` | Sahiplenilmiş UTF-8 anlamsal metin türü. |
| `()` | Birim (unit) türü (tek değer `()`). |
| `!` | Hiçbir zaman / taban türü (ıraksayan ifadeler; tüm türlerin alt türü). |
| `unknown` | Tepe türü (tüm türlerin üst türü; `is` veya `match` ile daraltma gerektirir). |
| `Interval` | `i0` ve `i1` uç noktalarına sahip kübik aralık türü. |
| `Prop` | Kanıttan bağımsız önermeler evreni (`Prop : Type(1)`). |

### Sabit genişlikli sayısal türler (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

`Int` ve `Float` türlerine ek olarak, `core.base.primitives` (`core.prelude`
içine dahildir) açık genişlikli tam sayı ve kayan nokta türleri sağlar:

- **İşaretli tam sayılar**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **İşaretsiz tam sayılar**: `UInt8` (`Byte` takma adlı), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **IEEE 754 kayan nokta sayıları**: `Float32`, `Float64`

### Özenle seçilmiş başlangıç (`core/mod.vr` içinde `core.prelude`) {#curated-prelude-core-prelude-in-core-mod-vr}

Her Verum modülü, yalnızca dilin kendisinin dayandığı adları içeren
`core.prelude` modülünü otomatik olarak bağlar:

- **Çekirdek taşıyıcılar**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`),
  `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Anlamsal koleksiyonlar ve metin**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Bellek ve hücreler**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`,
  `drop`
- **Çekirdek protokoller ve yineleme**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`,
  `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`,
  `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`,
  `range_inclusive`
- **Panik ve doğrulama yardımcıları**: `panic`, `abort`, `exit`, `assert`,
  `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Geri kalan her şey — dosya sistemi G/Ç, eşzamanlama ilkelleri, matematik,
ağ iletişimi, zaman ve standart bağlamlar — `mount` aracılığıyla açıkça
bağlanır.

---

## Zaman ve sistem içselleri {#time-system-intrinsics}

`core.intrinsics.runtime.time` içinde bildirilmiştir (ve `core.intrinsics`
tarafından yeniden dışa aktarılır). Gerektiğinde açıkça bağlayın:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Bunlar Linux (VDSO `clock_gettime`), macOS (`libSystem` `mach_absolute_time` /
`gettimeofday`) ve Windows (`kernel32` `QueryPerformanceCounter` /
`GetSystemTimeAsFileTime`) üzerinde libc bağımlılığı olmadan doğrudan OS saat
ilkellerine indirgenir.

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Opak, monotonik olarak artan bir saatten nanosaniye cinsinden değer. Yalnızca
geçen süre farkları için kullanın — duvar saati ayarlamalarından (NTP adımları,
DST) etkilenmez:

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Unix başlangıcından (`1970-01-01T00:00:00Z` UTC) bu yana nanosaniye. Zaman
damgaları ve günlükler için kullanın; duvar saati geriye sıçrayabileceği için
aralık ölçümünde kullanmayın.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Unix başlangıcından bu yana tam saniye. `realtime_nanos` ile aynı uyarılara
tabidir.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

İşletim sistemi tarafından bildirilen mantıksal CPU sayısı. İşçi havuzlarını
boyutlandırırken kullanışlıdır.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Geçerli işletim sistemi iş parçacığını en az istenen süre boyunca engeller.
`async` işlevlerin içinde, yürütücü iş parçacığının engellenmemesi için
`core.async.timer` içindeki iptal edilebilir zamanlayıcıları
(`sleep_ms(...).await` / `sleep(...).await`) tercih edin.

---

## Biçim dizgileri (`f"..."`) {#format-strings-f}

Verum, `{expr}` enterpolasyonları doğrudan ayrıştırılan ve tür denetlenen
birinci sınıf biçim değişmezleri `f"..."` (ve ham çok satırlı `f"""..."""`)
sağlar. Tam değişmez sözdizimi için bkz.
[Etiketli Değişmezler](/tr/docs/language/tagged-literals).

Biçim belirtimleri `{...}` içinde iki nokta üst üste karakterini izler:

```verum
f"{value:04}"                 // 4 genişliğe sıfırlarla doldur
f"{price:.2}"                 // 2 ondalık basamak
f"{p:>10}"                    // sağa hizala, genişlik 10
f"{msg:^.20}"                 // ortala, 20 karakterde kes
f"{bytes:#x}"                 // 0x ön ekiyle onaltılık
f"{value:?}"                  // hata ayıklama biçimi
```

Biçim belirtimi mini dili:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Makrosuz dil yapıları {#macro-less-language-constructs}

Başka dillerde makro olan birkaç yapı Verum'da yerel dilbilgisi biçimleri veya
`@` ön ekli derleme zamanı işlevleridir:

| İhtiyaç | Verum sözdizimi | Tür |
|---|---|---|
| Biçimlendirilmiş dizgi | `f"x = {x}, y = {y}"` | Biçim dizgisi değişmezi |
| Örüntü yüklemi | `value is Some(x)` | `is` karşılaştırma ifadesi |
| Eşzamansız çoklama | `select { a = f1.await => ..., b = f2.await => ... }` | `select` ifadesi |
| Yapılandırılmış eşzamanlılık | `nursery { spawn task_a(); spawn task_b(); }` | `nursery` ifadesi |
| Dizi / koleksiyon değişmezleri | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Değişmezler ve yapıcılar |
| Derleme zamanı meta işlevleri | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | `@` ön ekli meta işlevler (`verum_ast::meta_fn::REGISTRY`) |
| Derleme zamanı düzen ve kimlik özellikleri | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Tür özellikleri |

İfade konumundaki `@name(...)` çağrıları `verum_ast::meta_fn::REGISTRY`
(artı açık `@builtin_*` ad alanı) karşısında doğrulanır. `Status::Unimplemented`
durumundaki ayrılmış yansıma adları (`@type_name`, `@type_fields`, `@type_of`
ve `@size_of` gibi) sessizce `nil` döndürmek yerine `E0442` ile reddedilir;
bunun yerine tür özelliklerini (`T.name`, `T.size`, `T.alignment`, `T.id`)
kullanın.

---

## Ayrıca bkz. {#see-also}

- **[Meta İşlevler](/tr/docs/reference/meta-functions)** — `@` ön ekli derleme
  zamanı karşılıkları (`@const`, `@cfg`, `@stringify`, `@concat`, `@file`,
  `@line`) ve tam `meta_fn::REGISTRY` durum tablosu.
- **[Eşzamansızlık ve Eşzamanlılık](/tr/docs/language/async-concurrency)** —
  `select`, `nursery`, `spawn` ve `core.async`.
- **[Etiketli Değişmezler](/tr/docs/language/tagged-literals)** — `f"..."` ve
  etiketli değişmezler (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Dilbilgisi (EBNF)](/tr/docs/reference/grammar-ebnf)** — tam sözdizimi
  belirtimi.
