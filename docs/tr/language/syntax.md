---
sidebar_position: 2
title: Sözdizimi
description: Verum'un eksiksiz sözcüksel ve sözdizimsel yüzeyi.
locale: "tr"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/tr/docs/language/syntax"
---

# Sözdizimi {#syntax}

Verum'un somut sözdizimi, [dilbilgisi referansı](/tr/docs/reference/grammar-ebnf)
tarafından tanımlanır. Bu sayfa, EBNF dilbilgisinin bir katman altında ve
özellik bazlı referans sayfalarının bir katman üstünde yer alan, okuyucu
dostu bir gezintidir.

Rust, TypeScript, Go veya C++ geçmişinden geliyorsanız, temel yüzey
kurallarının yan yana bir haritası için
**[Zihinsel Model ve Rosetta Taşı](/tr/docs/getting-started/mental-model)**
sayfasıyla başlayın:

- **Tek tür biçimi**: `type Name is ...;` kayıtları, toplam türlerini, yeni türleri (newtypes), takma adları, iyileştirmeleri ve protokolleri tanımlar.
- **Her yerde nokta**: `.` modülleri, türleri, varyantları ve ilişkili öğeleri ayırır — Verum hiçbir zaman `::` kullanmaz.
- **Derleme zamanı için `@`, asla `!` değil**: öznitelikler (`@derive(...)`), meta-fonksiyonlar (`@cfg(...)`) ve makrolar (`@sql_query(...)`) `@` kullanır; yerleşik fonksiyonlar (`print(...)`, `assert(...)`, `panic(...)`) sıradan çağrılardır.
- **İfade odaklı bloklar**: `if`, `match`, `loop` ve `{ ... }` değer üretir; sondaki `;` bir bloğun değerini `()` değerine atar.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## Sözdizimi hızlı başvuru tablosu {#syntax-quick-reference}

| Yapı | Verum sözdizimi | Not |
|---|---|---|
| Kayıt (struct) | `type Point is { x: Float, y: Float };` | Noktalı virgül `type` bildirimlerini sonlandırır |
| Toplam türü (enum) | `type Result<T, E> is Ok(T) \| Err(E);` | `.` ile nitelenir (`Result.Ok(v)`) |
| Protokol (trait) | `type Show is protocol { fn show(&self) -> Text; };` | `implement Show for T { ... }` ile uygulanır |
| Yeni tür ve iyileştirme | `type Port is Int { 1 <= self && self <= 65535 };` | Statik olarak veya SMT ile denetlenir |
| İçe aktarma | `mount core.collections.{List, Map};` | Her yerde nokta — asla `::` değil |
| Biçim dizgisi | `f"x={x}, y={y:.2}"` | `format!` makrosu yok |
| Yerleşikler ve makrolar | `print("hi")`, `assert(ok)`, `@derive(Clone)` | Derleme zamanı için `@`; asla `!` değil |
| Örüntü testi | `val is Maybe.Some(x)` | `matches!` yerine geçer |

## Sözcüksel yapı {#lexical-structure}

### Anahtar sözcükler {#keywords}

Verum çekirdek ayrılmış sözcük dağarcığını küçük tutar: tüm dilbilgisi
boyunca yalnızca **3 çekirdek anahtar sözcük** koşulsuz olarak ayrılmıştır:

```
let   fn   is
```

Buna ek olarak, **51 ek anahtar sözcük** bağlama konumunda (`let <name> = ...`,
fonksiyon parametreleri ve örüntü bağlamaları) reddedilir — bunlar denetim akışı
sözcüklerini (`if`, `else`, `match`, `for`, `while`, `loop`, `return`, `break`,
`continue`), bildirim ve niteleyici sözcüklerini (`type`, `mount`, `async`,
`mut`, `ref`, `const`, `static`, `unsafe`, `public`, `pub`, `private`,
`where`, `move`, `with`, `checked`, `view`) ve mantıksal değişmezleri (`true`,
`false`) kapsar.

Geri kalan anahtar sözcükler **bağlamsaldır** — yalnızca dilbilgisinin onları
beklediği yerlerde anahtar sözcük olarak, diğer yerlerde ise sıradan tanımlayıcı
olarak davranırlar. Örneğin `protocol`, `type Show is protocol { ... };`
ifadesinde bir protokol başlatırken, `let protocol = "https";` ifadesinde
sıradan bir değişken adıdır.

Anahtar sözcük kategorileri (3 çekirdek ayrılmış anahtar sözcüğün, bağlama
konumunda reddedilen 51 anahtar sözcüğün ve tüm bağlamsal anahtar sözcüklerin
tam kural koyucu dökümü için **[Anahtar Sözcükler](/tr/docs/reference/keywords)**
sayfasına bakın):

| Kategori            | Temsili üyeler                                                       |
|---------------------|----------------------------------------------------------------------|
| **Çekirdek ayrılmış** | `let`, `fn`, `is`                                                  |
| **Birincil**        | `type`, `where`, `using`                                             |
| **Denetim**         | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Eşzamansız ve hatalar** | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Niteleyiciler**   | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **Görünürlük**      | `public`, `pub`, `internal`, `protected`, `private`                  |
| **Modül ve bağlam** | `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **Sözleşmeler**     | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some`    |
| **Kanıt**           | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **Türler**          | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **Değerler**        | `true`, `false`                                                      |

Verum'da `null` anahtar sözcüğü veya değişmezi yoktur; yokluk
`Maybe.None` ile temsil edilir. Eksiksiz liste kural koyucudur ve
**[Anahtar Sözcükler](/tr/docs/reference/keywords)** sayfasında yer alır.

### Tanımlayıcılar {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Tanımlayıcılar bir harf veya alt çizgiyle başlayan Unicode harfleri, rakamlar
ve alt çizgilerden oluşan dizilerdir. Tür adları ve kurucular geleneksel olarak
`UpperCamelCase`; fonksiyonlar ve değişkenler `snake_case`; sabitler ise
`SCREAMING_SNAKE_CASE` kullanır. Bu kurallar derleyici tarafından zorunlu
kılınmaz.

### Sayısal değişmezler {#numeric-literals}

Tam sayı ve kayan noktalı değişmezler, basamak ayırıcı olarak alt çizgi ve
isteğe bağlı tür sonekleri içerebilir.

```verum
42             // Int (varsayılan, 64 bit işaretli)
42i32          // Int32
42u64          // UInt64
1_000_000      // alt çizgi ayırıcı
0xFF           // onaltılık
0o77           // sekizlik
0b1010         // ikilik
0xDEAD_BEEF    // ayırıcılı onaltılık
0xFF_u8        // sonekli onaltılık (alt çizgi onaltılık basamakları sonekten ayırır)

3.14           // Float (varsayılan, Float64)
3.14f32        // Float32
2.7e-3         // bilimsel gösterim
1.5e10f64      // açık Float64
```

Ondalık, ikilik ve sekizlik tam sayı değişmezleri doğrudan sonekleri (`42u64`,
`0b1010u8`) veya alt çizgiyle ayrılmış sonekleri (`42_u64`) kabul eder.
Onaltılık değişmezler, `a–f` onaltılık basamaklarının belirsiz olmaması için
sonekten önce bir alt çizgi gerektirir (`0xFF_u8`).

Tam sayı sonekleri:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Kayan nokta sonekleri:

```
f32  f64
```

### Dizge değişmezleri {#string-literals}

Dört biçim:

```verum
"hello"                           // düz dizge, kaçış dizileri işlenir
"""raw
multiline
no \n escapes"""                  // ham çok satırlı dizge

b"bytes only, ASCII"              // bayt dizgesi — &[Byte] üretir
f"interpolated {expr}"            // biçim değişmezi — Text üretir
```

Bayt dizgesi değişmezleri değişmez `&[Byte]` değerleri üretir. Uzunlukları
gömülü sıfır baytlarını da içerir. `\xNN` kaçışı tek bir baytı kodlar.
Bağlamayı değiştirilebilir (mutable) yapmak, değişmezin salt okunur
depolamasını korurken referansın değiştirilmesine izin verir.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)`, aradeğerlemeli bir dizge değişmezine yeniden yazılan ve
`f"…"` ile aynı indirgeme (lowering) ardışık düzenini paylaşan bir **derleme
zamanı sözdizimsel açılımıdır**. Her iki biçim de bir `Text` değeri üretir.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (belirtici soyulur)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

`format` içinde desteklenen yer tutucu biçimleri:

| Biçim        | Anlamı                                           |
|--------------|--------------------------------------------------|
| `{}`         | anonim konumsal yerleştirme                      |
| `{:spec}`    | belirticili anonim (belirtici atılır)            |
| `{{` / `}}`  | kaçırılmış düz `{` / `}`                         |

Konumsal (`{0}`) ve adlandırılmış (`{x}`) yer tutucular `format(...)` açılımı
tarafından **desteklenmez**. Adlandırılmış yerleştirmeler için doğrudan `f"{x}"`
kullanın.

Argüman sayısı (arity) kuralı: `{…}` yer tutucularının sayısı `fmt` sonrasında
sağlanan argümanların sayısına eşit olmalıdır. Bir uyuşmazlık çağrıyı olduğu
gibi bırakır ve tür denetimi `undefined function: format` hatası bildirir.

### `f"…"` içindeki biçim belirticileri {#format-specifiers-in-f}

Yukarıdaki belirticileri atan `format(...)` açılımının aksine, bir **f-dizgesi
değişmezi bunları işler**. Aşağıdaki biçimler aradeğerlenen değere uygulanır:

| Belirtici | Etkisi | Örnek → çıktı |
|-----------|--------|---------------|
| `{:?}` | Hata ayıklama gösterimi | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Onaltılık, küçük / büyük harf | `f"{255:x}"` → `ff` |
| `{:b}` | İkilik | `f"{5:b}"` → `101` |
| `{:o}` | Sekizlik | `f"{8:o}"` → `10` |
| `{:N}` | Minimum genişlik `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Sıfır doldurmalı genişlik | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Sola / sağa hizalama | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | Ortaya hizalama | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | Kayan nokta duyarlılığı (`N` kesir basamağı) | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | Açık işaret | `f"{42:+}"` → `+42` |

Sayılar varsayılan olarak sağa hizalanır; `<`, `>` ve `^` hizalamayı geçersiz
kılar. Duyarlılık ve genişlik birleştirilebilir (`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}` kabul edilir ve yok sayılır"}
`f"{31415.9:e}"` ifadesi `3.14159e4` yerine `31415.9` yazdırır — belirtici
ayrıştırılır ve reddedilmek yerine atılır, bu nedenle bilimsel gösterim isteyen
bir program hiçbir tanılama olmadan düz ondalık çıktı alır. `LowerExp` ve
`UpperExp` protokolleri `core/text/format.vr` içinde mevcuttur ancak biçim
belirticisi indirgemesi henüz bunlara yönlendirme yapmaz.
:::

Ham çok satırlı dizgeler (`"""..."""`) kaçış dizilerini işlemez ve
aradeğerleme yapmaz. Gömülü `"` ve `""` kaçış gerektirmez; üç veya daha
fazla ardışık `"` dizisi değişmezi kapatır ve kapanış `"""` dışındaki
fazla tırnaklar sonda yer alan düz tırnaklar olarak korunur:

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 kapanış tırnağı -> 1 düz " + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 kapanış tırnağı -> 2 düz "" + """)
```

Aradeğerlemeli çok satırlı dizgeler için `f"""..."""` (`{expr}` yerleştirmeleri
ve ham değişmez bölümleriyle) veya `sql#"""..."""` gibi etiketli çok satırlı
değişmezler (`${expr}` aradeğerlemesini destekleyen) kullanın.

### Etiketli değişmezler {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Etiketli değişmezler, düz `Text` yerine adsal bir tür (`Json`, `SqlQuery`,
`Regex`, `Uri`, `DateTime`, `IpAddr`, `ShellCommand`, …) atayan bir alan
etiketi taşır. Varsayılan CLI hattında `json#` ve `sh#` ayrıştırma
zamanında yapısal denetimlerden geçer ve `sh#` doğrudan `ShellCommand`
türüne indirgenir; `LiteralRegistry` üzerinden tam derleme zamanı içerik
ayrıştırması `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`)
içinde çalışır. Tam kayıt defteri ve mevcut doğrulama sınırları için
**[Etiketli Değişmezler](/tr/docs/language/tagged-literals)** sayfasına bakın.

### Karakter değişmezleri {#character-literals}

```verum
'a'          // basit Unicode skaler
'\n'         // kaçış
'\\'         // ters eğik çizgi
'\''         // kesme işareti
'\x7F'       // onaltılık bayt
'\u{1F600}'  // onaltılık kod noktasına göre Unicode skaler
```

Tek baytlık karakter değişmezleri `b` öneki kullanır (`b'a'`, `b'\n'`,
`b'\x41'`) ve `Byte` türüne sahiptir.

### Kaçış dizileri {#escape-sequences}

| Kaçış         | Anlamı                |
|---------------|-----------------------|
| `\n`          | yeni satır            |
| `\r`          | satır başı            |
| `\t`          | sekme                 |
| `\0`          | boş (null) bayt       |
| `\a`          | zil                   |
| `\b`          | geri silme            |
| `\f`          | sayfa besleme         |
| `\v`          | dikey sekme           |
| `\\`          | ters eğik çizgi       |
| `\'`          | kesme işareti         |
| `\"`          | çift tırnak           |
| `\xNN`        | onaltılık bayt        |
| `\u{NN..NN}`  | Unicode kod noktası   |

Kaçışlar `"..."` ve `f"..."` içinde işlenir; ancak `"""..."""`, `f"""..."""`
veya ham etiketli değişmezler (`tag#"""..."""`) içinde **işlenmez**.

### Mantıksal değişmezler {#boolean-literals}

```verum
true   false
```

### Bağlama uyarlanabilir değişmezler {#context-adaptive-literals}

Onaltılık renk değişmezleri özel tek başına değişmez sözdizimine sahiptir:

```verum
#FF0000             // onaltılık renk (RGB — 6 onaltılık basamak)
#FF0000FF           // onaltılık renk (RGBA — 8 onaltılık basamak)
```

Onaltılık renk değişmezleri tür soneki olmadan 6 (RGB) veya 8 (RGBA) onaltılık
basamak alır. Diğer mühür (sigil) biçimleri tek başına değişmezler yerine
belirli sözdizimsel bağlamlara aittir: `@name(...)` bir derleme zamanı meta
işlevini çağırır (bilinmeyen adlar `E0410` hatası verir) ve `$ident` / `${expr}`
yalnızca `quote { ... }` / `meta` gövdeleri içinde geçerli olan aşamalama
eklemeleridir (staging splices; dışarıda `M401`).

### Yorumlar {#comments}

```verum
// satır yorumu
/* blok yorumu /* iç içe blok yorumları desteklenir */ */
/// belge yorumu — takip eden öğeye bağlanır
//! iç belge yorumu — kapsayan öğeye bağlanır
```

Blok yorumları (`/* ... */`) keyfi derinliğe kadar **temiz biçimde iç içe
geçer**, böylece halihazırda blok yorumları içeren bölgeleri yorum satırı
haline getirebilirsiniz.

### İşleçler {#operators}

Tam öncelik ve protokol aşırı yükleme tablosu
**[İşleçler](/tr/docs/reference/operators)** sayfasındadır. Üst düzey aileler:

| Aile                | İşleçler                                         |
|---------------------|--------------------------------------------------|
| Aritmetik           | `+` `-` `*` `/` `%` `**`                         |
| Karşılaştırma       | `==` `!=` `<` `>` `<=` `>=`                      |
| Mantıksal           | `&&` `\|\|` `!`                                  |
| Bit düzeyinde       | `&` `\|` `^` `<<` `>>` `~`                       |
| Atama               | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Aralık              | `..` `..=`                                       |
| Boru                | `\|>`                                            |
| Ok                  | `->` `=>`                                        |
| Belirtim            | `implies` `<->`                                  |
| İsteğe bağlı        | `?.` `??` `?`                                    |
| Yol / üye           | `.`                                              |

Verum modül yolları, ilişkili öğeler, varyant kurucuları, alan erişimi ve
yöntem çağrıları için tek tip olarak `.` kullanır — asla `::` kullanmaz.

Anahtar sözcük benzeri davranışa sahip özel işleçler:

- `is` — örüntü ve tür testi (`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — tür dönüşümü / çevrimi (`x as Int`, `x as &T`).
- `in` — üyelik testi (`k in keys`) ve döngü/niceleyici yinelemesi.
- `.await` — gelecek (future) bekleme (`fut.await`).

## Üst düzey öğeler {#top-level-items}

Bir dosya (modül) öğelerden oluşan bir dizidir. Bir **öğe** aşağıdakilerden
herhangi biridir:

```verum
mount core.io;                                           // içe aktarma (stdlib modülü)
public type Color is Red | Green | Blue;                 // tür tanımı
public const MAX: Int = 1024;                            // sabit
public static mut LOG_LEVEL: Int = 0;                    // değiştirilebilir statik
module net { /* iç içe modül */ }                        // alt modül
fn main() { /* … */ }                                    // fonksiyon
implement Display for Color { /* … */ }                  // protokol uygulaması
context Database { /* … */ }                             // bağlam tanımı
layer AppLayer { provide Database = Pool.new(); }        // bağlam katmanı
type Serializable is protocol { /* … */ };               // protokol (bir tür çeşidi olarak)
extern "C" { fn c_fn(x: Int) -> Int; }                   // extern FFI bloğu
ffi OpenSSL extends Crypto { /* … */ }                   // FFI sınırı
pattern Even(n: Int) -> Bool = n % 2 == 0;               // etkin örüntü
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // meta fonksiyon
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // teorem
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // çerçeve aksiyomu
@verify(formal) fn critical() { /* … */ }                // öznitelikli öğe
```

### Görünürlük {#visibility}

`public`, kanonik görünürlük niteleyicisidir (`pub` da eşdeğer bir kısaltma
olarak kabul edilir). Bir bildirim kendisine ulaştığında modül erişim
denetleyicisi şu biçimleri ayırt eder:

- `public` — herhangi bir modüle görünür.
- `public(cog)` — aynı cog içinde görünür.
- `public(super)` — yalnızca doğrudan üst modüle görünür.
- `public(in path)` — adlandırılan modül ve alt ağacı içinde görünür.
- *(yok)* veya `private` — tanımlayan modüle özeldir.
- `internal` ve `protected` — mevcut denetleyici tarafından tanımlayan modülle
  sınırlandırılır. `internal`, `public(cog)` için bir takma ad değildir;
  `protected`, uygulayan türlere veya alt modüllere erişim vermez.

Kaynak içe aktarımları, bu kurallar uygulanmadan önce kısıtlanmış bildirimleri
reddedebilir ve bazı proje yükleme yolları kısıtlamalarını korumaz. İçe
aktarma ve nitelikli erişim sınırlamaları için
**[Modüller → Görünürlük](/tr/docs/language/modules#visibility)** bölümüne bakın.

### Öğeler üzerindeki öznitelikler {#attributes-on-items}

Öğelerin önüne bir veya daha fazla `@`-özniteliği getirilebilir:

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Bkz. **[Öznitelikler](/tr/docs/language/attributes)** ve
**[Öznitelik Kayıt Defteri](/tr/docs/reference/attribute-registry)**.

## İfade odaklı {#expression-oriented}

Neredeyse her şey bir ifadedir. `if`, `match`, `{}`, `loop` ve denetim akışı
yapılarının tümü değer üretir.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

Bir `{ s1; s2; expr }` bloğu `expr` değerini döndürür. Sondaki `;`, `expr`
ifadesini değeri `()` olan bir deyime dönüştürür.

```verum
fn two() -> Int { 1 + 1 }       // 2 döndürür
fn unit() -> ()  { 1 + 1; }     // () döndürür
```

### Iraksayan ifadeler {#divergent-expressions}

Hiçbir zaman geri dönmeyen ifadeler `!` (never) türüne sahiptir. Derleyici,
bunları izleyen herhangi bir ifadeyi ulaşılamaz olarak değerlendirir.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`,
`continue` ve `throw` ıraksayandır.

## Deyimler {#statements}

```verum
let x = 42;                        // bağlama
let (a, b) = pair;                 // yapı bozumlu bağlama
let mut counter = 0;               // değiştirilebilir bağlama
let Some(user) = find(id) else {   // `let else` — örüntü başarısız olursa ıraksa
    return not_found();
};
counter += 1;                      // atama
(a, b) = (b, a);                   // yapı bozumlu atama
defer cleanup();                   // kapsam çıkışında her zaman çalışır
errdefer log_error();              // yalnızca hata çıkışında çalışır
provide Clock = SystemClock.new(); // bağlam sağlama
foo();                             // ifade deyimi
```

Deyim konumundaki blok benzeri ifadeler (`if`, `match`, `loop`, `{}`)
dışında deyimler `;` ile biter; blok benzeri ifadeler kendiliğinden sonlanır.

### Örüntü konumları {#pattern-positions}

Örüntüler şu yerlerde görünür:

- `match` kolları
- `let` bağlamaları
- fonksiyon parametreleri
- `if let` / `while let` koruyucuları
- `for` döngüsü bağlamaları
- `let else` (çürütülebilir)
- yapı bozumlu atama hedefleri

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Tam dilbilgisi için **[Örüntüler](/tr/docs/language/patterns)** sayfasına bakın.

## Satır sonları ve noktalı virgüller {#line-endings-and-semicolons}

Noktalı virgüller deyimleri ayırır. Bir bloktaki son ifade bloğun değeridir
ve ardından `;` **gelmez**. `;` eklemek onu `()` değerine hesaplanan bir
deyime dönüştürür.

```verum
fn two() -> Int { 1 + 1 }          // 2 döndürür
fn unit() -> ()  { 1 + 1; }        // () döndürür
```

Satır sonları anlamlı değildir — bir Verum programı deyimlerin tek bir
satıra mı yoksa birçok satıra mı yayıldığına duyarsızdır.

## Yollar {#paths}

Bir **yol**, bir öğeyi adlandıran nokta ile ayrılmış bir tanımlayıcı dizisidir:

| Yol | Rol |
|-----|-----|
| `core.io.print` | Standart kütüphane fonksiyonu |
| `core.collections.Map` | Standart kütüphane türü |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | Çerçeve aksiyomu |
| `self.field` | Geçerli örnek veya geçerli modül |
| `super.function` | Üst modül öğesi |
| `cog.types.User` | Geçerli cog kök öğesi |

Kökler:

- `core` — her Verum kurulumuyla birlikte gelen standart kütüphane kökü
  (`core.io`, `core.collections`, `core.math`, `core.async`, `core.net`,
  `core.security`, …).
- `cog` — geçerli cog'un (paketin) kökü.
- `self` — geçerli modül.
- `super` — üst modül.

## Soysallık ve tür argümanları {#generics-and-type-arguments}

Tür parametreleri öğe adından sonra açılı parantezler içinde yazılır:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

Açık türlerle çağırma da aynı açılı parantezleri kullanır — hem tür
konumunda hem de çağrı yeri tür argümanları olarak:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum'da **Rust tarzı turbofish yoktur**: `::<T>`,
[dilbilgisi referansında](/tr/docs/reference/grammar-ebnf) geçerli Verum
sözdizimi değildir. Ayrıştırıcı `foo<T>(args)` ile `foo < T` ifadelerini
yalnızca ileri bakışla (lookahead) ayırt eder.

## `using` bağlam yan tümceleri {#using-context-clauses}

`using [...]` yan tümcesi çalışma zamanı bağımlılıklarını (bağlamları)
bildirir ve kanonik olarak bir fonksiyonun veya fonksiyon türünün dönüş
türünden sonra yer alır:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

Tek bir bağlam köşeli parantezleri düşürebilir:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

Tam sözdizimi **olumsuz**, **koşullu**, **dönüştürülmüş** ve **takma adlı**
bağlam belirtimlerini destekler:

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // olumsuz — kullanmamalıdır
fn maybe_track() using [Analytics if cfg.prod]       // koşullu
fn tx() using [Database.transactional()]             // dönüştürülmüş
fn dual() using [Database as primary,                // takma adlı
                 Database as replica]
```

:::note{title="Bağlam dönüştürme dilbilgisi ve birlikte gelen dönüştürücüler"}
Dönüştürülmüş bağlam biçimi, dilbilgisinde
`transformed_context = context_path, context_transform, { ... }` ve
`context_transform = '.', identifier, ['(', [transform_args], ')']` yoluyla
ayrıştırılır. Dönüştürme konumu herhangi bir tanımlayıcıyı kabul eder;
`transactional()` ve `scoped()` gibi adlar dilbilgisel şekli örnekler ve
`core/` içinde birlikte gelen yerleşik dönüştürücüler değildir.
:::

Ayrıntılar için **[Bağlam Sistemi](/tr/docs/language/context-system)**
sayfasına bakın.

## Where yan tümceleri ve sözleşmeler {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

İmza kısıtlamaları ve sözleşme yan tümceleri dört ayrı biçimi izler:

- **`where T: Bound`** / **`where type U.Item: Bound`** — soysal ve ilişkili
  tür kısıtlamaları.
- **`where meta ...`** — soysal meta parametreleri üzerindeki derleme zamanı
  değişmezleri.
- **Yalın `requires` / `ensures` / `decreases`** — fonksiyon ve teorem
  imzalarındaki sözleşme yan tümceleri. Hem virgülle birleştirilmiş ifadeler
  (`requires a > 0, b > 0` / `ensures result >= a, result >= b`) hem de ayrı
  satırlardaki yinelenen yan tümceler ayrıştırılır ve yüklemleri tümel
  bağlaçla (conjunction) birleştirilir. `decreases m, n` sözlüksel (lexicographic)
  bir sonlanma ölçüsü bildirir.
- **`where ensures ...`** — tek satırlık imzalarda kullanışlı, sıkışık son
  koşul kısaltması (`where ensures result >= 0` veya virgülle birleştirilmiş
  `where ensures p1, ensures p2`). Ön koşullar her zaman yalın `requires`
  kullanır (`where requires` ayrıştırılmaz).

Herhangi bir sözleşme yan tümcesinin önüne, çalışma zamanında silinen
yalnızca kanıt amaçlı belirtimler için `@ghost` getirilebilir ve
`contract#"..."` / `contract#"""..."""` sözleşme değişmezleri de kabul
edilir. Tam sözleşme anlambilimi için
**[Doğrulama → Sözleşmeler](/tr/docs/verification/contracts)** bölümüne bakın.

## Ek açıklamalar ve iyileştirmeler {#annotations-and-refinements}

Türler ve fonksiyonlar iyileştirmeler (sağlanması gereken yüklemler)
taşıyabilir:

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Bkz. **[İyileştirme Türleri](/tr/docs/language/refinement-types)**.

## Atamalar {#assignments}

Yapı bozumlu atama örüntü dilbilgisini yeniden kullanır. Biçimlerin tam
matrisi için **[Yapı Bozumu](/tr/docs/language/destructuring)** sayfasına bakın.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Bu sayfanın dışarıda bıraktıkları {#what-this-page-omits}

Birçok özelliğin kendi özel sayfaları vardır. Bu sayfa **yapısal** yüzeyi —
dilbilgisinin şeklini ve uç simgeler (terminals) için kuralları — kapsar.
Anlambilim ve ayrıntılar:

- Türler: **[Türler](/tr/docs/language/types)**
- Fonksiyonlar: **[Fonksiyonlar](/tr/docs/language/functions)**
- Örüntüler: **[Örüntüler](/tr/docs/language/patterns)**
- Bellek: **[Bellek Modeli](/tr/docs/language/memory-model)** ve **[Referanslar](/tr/docs/language/references)**
- Eşzamansızlık: **[Eşzamansızlık ve Eşzamanlılık](/tr/docs/language/async-concurrency)**
- Bağlamlar: **[Bağlam Sistemi](/tr/docs/language/context-system)**
- Kanıtlar: **[Kanıt DSL'i](/tr/docs/language/proof-dsl)**

## Ayrıca bkz. {#see-also}

- **[Zihinsel Model ve Rosetta Taşı](/tr/docs/getting-started/mental-model)** — Rust, TypeScript, Go ve C++'tan hızlı sözdizimi haritası.
- **[Dilbilgisi (EBNF)](/tr/docs/reference/grammar-ebnf)** — kural koyucu dilbilgisi.
- **[Anahtar Sözcükler](/tr/docs/reference/keywords)** — tam anahtar sözcük listesi.
- **[İşleçler](/tr/docs/reference/operators)** — öncelik tablosu.
- **[Etiketli Değişmezler](/tr/docs/language/tagged-literals)** — etiket kayıt defteri.
