---
sidebar_position: 3
title: Operatörler
description: "Eksiksiz operatör tablosu — öncelik, birleşme yönü, aşırı yükleme protokolü."
locale: "tr"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/tr/docs/reference/operators"
---

# Operatörler {#operators}

Kategorilere göre Verum'daki her operatör; önceliği, birleşme yönü ve
davranışını değiştirmek için aşırı yükleyeceğiniz protokol ile birlikte.

## Hızlı başlangıç {#quick-start}

Aritmetik önceliği, bit düzeyinde maskeleri, null birleştirmeyi (`??`) ve
kapsayıcı aralıkları (`..=`) tek bir çalıştırılabilir örnekte uygulayın:

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## Öncelik tablosu {#precedence-table}

**En sıkı** (ilk değerlendirilen) olandan **en gevşek** olana doğru.

| Önc. | Operatörler                                                      | Birleşme yönü | Aşırı yükleme protokolü   |
|-----:|------------------------------------------------------------------|---------------|---------------------------|
| 1    | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | sol           | `Index`, `IndexMut`       |
| 2    | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | önek | `Neg`, `Not`, `Deref` |
| 3    | `as` (tür dönüştürme)                                            | sol           | — (derleyici denetimli tür dönüştürme) |
| 4    | `**` (üs)                                                        | sağ           | — (yerleşik sayısal)      |
| 5    | `*`, `/`, `%`                                                    | sol           | `Mul`, `Div`, `Rem`       |
| 6    | `+`, `-`                                                         | sol           | `Add`, `Sub`              |
| 7    | `<<`, `>>`                                                       | sol           | `Shl`, `Shr`              |
| 8    | `&` (bit düzeyinde VE)                                           | sol           | `BitAnd`                  |
| 9    | `^` (bit düzeyinde XOR)                                          | sol           | `BitXor`                  |
| 10   | `\|` (bit düzeyinde VEYA)                                        | sol           | `BitOr`                   |
| 11   | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | sol           | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12   | `&&` (mantıksal VE)                                              | sol           | kısa devre                |
| 13   | `\|\|` (mantıksal VEYA)                                          | sol           | kısa devre                |
| 14   | `..`, `..=` (aralık)                                             | sol           | —                         |
| 15   | `??` (null birleştirme), `->` / `implies`, `=>`, `<->` (gerektirme / çift gerektirme) | sağ | —                |
| 16   | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | sağ         | `AddAssign`, `SubAssign`, … |
| 17   | `\|>` (boru hattı)                                               | sol           | —                         |

**Daha küçük sayı = daha sıkı bağlanma.** `a + b * c` ifadesi
`a + (b * c)` olarak ayrıştırılır; çünkü `*` (5), `+` (6) operatöründen
daha sıkı bağlanır.

**Aralıklar `??` ve gerektirmeden daha sıkı bağlanırken, `??` ve gerektirme
operatörleri düzey 15'i paylaşır**: `..` / `..=` işleci düzey 14'te sol
birleşmelidir ve `??`, `->` / `implies`, `=>` ile `<->` sağ birleşmeli
düzey 15'i paylaşır (`a ?? b implies c` ifadesi `a ?? (b implies c)` olarak,
`a ?? b ?? c` ifadesi `a ?? (b ?? c)` olarak ve `P implies Q implies R`
ifadesi `P implies (Q implies R)` olarak gruplanır). `iff` sözcüğü genel
bir ifade operatörü olarak değil, yalnızca `calc { ... }` kanıt zincirleri
içinde bir adım ilişkisi olarak kabul edilir.

**Üç bit düzeyinde operatör tek bir düzey değil, üç ayrı düzeydir** — C'deki
gibi `&`, `^` operatöründen; `^` ise `|` operatöründen daha sıkıdır.
Dolayısıyla `a | b & c` ifadesi `a | (b & c)` anlamına gelir ve
`diff | a ^ b` ifadesi `diff | a` sonucuna XOR uygulamak yerine `a ^ b`
sonucunu `diff` üzerinde biriktirir.

**Karşılaştırma tek bir sol-birleşmeli düzeydir**, bu yüzden `a == b < c`
ifadesi `(a == b) < c` şeklinde gruplanır. Zincirleme karşılaştırmalar
ayrıştırılır ve ardından tür denetleyicisi tarafından reddedilir (bir
`Bool` değerinin bir sayıyla karşılaştırılması); bunun yerine
`a < b && b < c` yazın. `is` ve `in` de bu düzeyde yer alır.

**Atama tüm sağ tarafı kapsar**: `x = a ?? b` ifadesi `x = (a ?? b)`
şeklindedir. Yalnızca `|>` boru hattı (düzey 17) daha gevşektir; bu nedenle
`x = a |> f` ifadesi `(x = a) |> f` olarak gruplanır — değeri boruya
aktarmak istiyorsanız parantez kullanın: `x = (a |> f)`.

**Önek operatörler `as` operatöründen daha sıkı bağlanır**: `-a as Int`
ifadesi `(-a) as Int` ve `-2 ** 2` ifadesi `(-2) ** 2` anlamına gelir.

## Aşırı yüklenebilir operatörler {#overloadable-operators}

Bir operatörün kendi türünüz üzerinde çalışması için listelenen protokolü
uygulayın.

| Operatör       | Protokol                 | Yöntem imzası                                         |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (benzer şekilde `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` için) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

`T: Neg<Output = Int>` için, `value` değeri `T` türünde bir kayıt olsa bile
`-value` bir `Int` döndürür. Kalıtılan bir `Neg` kısıtı da aynı sonuç
türünü sağlar. `T` üzerindeki ayrı bir protokol kendi `Output` türünü
bildirebilir.

İçe aktarılan nominal ikili operatörler (`==`, `!=`, `<`, `<=`, `>`, `>=`,
`-` ve `Ord.cmp` — `Device.CPU == Device.CPU`, `GPUBackend.Metal` ve genel
varyant sarmalayıcıları gibi yalın ve uygulanmış toplam yapıcıları dâhil)
hem Katman 0 hem de Katman 1 AOT genelinde işlenenin kanonik bildirici
nominal sahibi üzerinden çözümlenir. Başka bir modüldeki aynı ada sahip bir
tür, kardeş bir modülün operatör uygulamasını ele geçiremez.

## Çağrılabilir kısıtlar {#closure-protocols}

Verum, Rust tarzı `Fn` / `FnMut` / `FnOnce` protokollerini **tanımlamaz**.
Bunun yerine, yüksek mertebeden işlevler çağrılabilirleri doğrudan
işlev-türü sözdizimiyle kısıtlar:

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

İşlev türleri ayrıca `async fn(...) -> ...`, `using [...]` bağlam
tümcecikleri ve 2. mertebeden çok biçimli bağlayıcılarla (`fn<R>(...) -> ...`)
birleşir.

## Aşırı yüklenemeyen operatörler {#non-overloadable-operators}

Bu operatörlerin sabit anlam bilimi vardır:

| Operatör  | Anlam                                                   |
|-----------|---------------------------------------------------------|
| `&&`      | Mantıksal VE, kısa devre (sol taraf false ise sağ taraf atlanır). |
| `\|\|`    | Mantıksal VEYA, kısa devre.                             |
| `**`      | Üs alma (yerleşik sayısal işlem; sağ birleşmeli).       |
| `=`       | Atama.                                                  |
| `..`      | Hariç tutan aralık (exclusive range).                   |
| `..=`     | Dâhil eden aralık (inclusive range).                    |
| `?`       | `Result.Err` / `Maybe.None` yayılımı.                   |
| `.await`  | Future askıya alma.                                     |
| `is`      | Kalıp testi (`value is Pattern`, `x is Type`).          |
| `as`      | Tür dönüştürme (`x as Int`, `&x as *mut T`).            |
| `\|>`     | Boru — `a \|> f(args)` ifadesi `f(a, args)` biçimine açılır. |
| `??`      | Null birleştirme — `a ?? b` = `a.unwrap_or(b)`.         |
| `.`       | Alan / yöntem erişimi.                                  |
| `?.`      | İsteğe bağlı zincirleme — `a?.b` = `a.and_then(\|x\| x.b)`. |
| `..`      | Kalan / kayıt güncelleme (kalıplarda ve kayıt ifadelerinde). |
| `@`       | Kalıp takma ad bağlaması; `x @ Pattern` `x`'i bağlar *ve* test eder. |
| `->`      | İşlev türü / dönüş türü oku.                            |
| `=>`      | Match kolu oku / kapanım / lambda.                      |

## Aralık operatörleri {#range-operators}

Her iki sınırlı operatör de bir `core.base.iterator.Range<T>` oluşturur.
Değer, yinelemenin üst sınırı dâhil edip etmediğini kaydeder. `Range<Int>`
kabul eden bir işlev her iki yazımı da alabilir.

| İfade      | Üretilen değerler |
|------------|-------------------|
| `1..4`     | 1, 2, 3           |
| `1..=4`    | 1, 2, 3, 4        |
| `2..2`     | Boş               |

Bir dilim indeksinde sınırların herhangi birini atlayabilirsiniz. Örneğin,
`&bytes[1..]` 1 konumundan başlayan soneki ödünç alır ve `&bytes[0..=1]`
ilk iki baytı ödünç alır. Bir aralığı yinelemek, öğe türü için bir yineleyici
uygulaması gerektirir.

## Tekli referans operatörleri {#unary-reference-operators}

```verum
&x              // Katman 0 yönetilen (CBGR < 15 ns hedefi)
&checked x      // Katman 1 derleyici tarafından kanıtlanmış (0 ns)
&unsafe x       // Katman 2 programcı tarafından kanıtlanmış (0 ns), `unsafe` bloğu gerektirir
&mut x          // değişebilir (mutable) referans
&checked mut x
&unsafe mut x
*x              // referans çözme — &T/&checked T için güvenli; &unsafe T ve ham işaretçiler için güvensiz
```

Bkz. [language/references](/tr/docs/language/references).

## Bileşik atama {#compound-assignment}

`a += b` ifadesi `a = a + b` için sözdizimsel şekerdir, ancak uygulandığında
derleyici geçici bir kopyadan kaçınarak `AddAssign` protokolünü çağırır:

```verum
let mut total = 10;
total += 4;                     // total.add_assign(4) olarak açılır

let mut label = "hello";
label += " world";              // Text, AddAssign<Text> uygular
```

Her ikili aritmetik/bit düzeyinde operatörün bir `*Assign` karşılığı vardır.

## `is` operatörü {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // kalıp testi, x'i bağlar
while result is Pending()    { poll(); }             // döngü koşulu
if x is not None             { use(x); }             // olumsuzlama
```

`is`, `==`/`<`/`>` ile aynı önceliğe sahiptir (düzey 11). Bir kalıp
**testidir**; kalıp tarafından tanıtılan bağlamalar, erişilebilir oldukları
yerde test ifadesinin dışındaki kapsama yayılır.

:::note{title="is koruma koşulu almaz ve tür testi bir kalıptır"}

**Kalıptan sonra koruma koşulu (guard) yazmak ayrıştırma hatasıdır.**
`is P if cond` yoktur; korumalı bir kalıp testi, korumalı bir kola sahip
bir `match` olarak yazılmalıdır.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**Tür testi bir ifade değil, bir KALIPTIR.** `let flag = value is Int;`
reddedilir — "Pattern 'Int' is not a defined constant" — çünkü dilbilgisi
`x is Type` biçimini kalıplar altına yerleştirir. Kalıp konumunda çalışır:

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

Tür testi, değerin çalışma zamanı türünü bildirilen türle karşılaştırır.
Bir tür adı dizesi indeksini bir varyant etiketiyle karşılaştırmaz.

Bkz. [language/patterns](/tr/docs/language/patterns) ve
[language/active-patterns](/tr/docs/language/active-patterns).

:::

## `as` operatörü {#the-as-operator}

`as`, uyumlu ilkel, sayısal, karakter, mantıksal, işaretçi, referans ve
protokol nesnesi türleri arasında **derleyici denetimli bir dönüşüm**
gerçekleştirir:

```verum
let n: Int = 3.7 as Int;        // sıfıra doğru 3'e kırpar (kırpma uyarısıyla)
let code: Int = 'A' as Int;     // Unicode skaler değeri (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as`, `From` / `Into` protokollerine **yönlendirmez** ve `Text` ayrıştıramaz
(`"42" as Int` yazmak bir tür hatasıdır). Metin ayrıştırmak için
`Text.parse_int()` veya `FromStr.from_str` kullanın (örneğin
`"42".parse_int()` veya `Int.from_str(&"42")`). Kullanıcı tanımlı tür
dönüşümleri için `From.from(...)`, `.into()`, `TryFrom.try_from(...)`
veya `.try_into()` çağırın.

## Boru `|>` ve yöntem borusu `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// şuna eşdeğerdir:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

Sıradan işlevler için:

```verum
value |> transform(extra_arg)
// şuna açılır:
transform(value, extra_arg)
```

Yöntem borusu biçimi (`|> .method(args)`), zincirlenebilir boru hatları
için dilbilgisi düzeyinde sözdizimsel şekerdir; bkz.
[language/syntax](/tr/docs/language/syntax).

## İsteğe bağlı zincirleme `?.` {#optional-chaining}

*Şuna eşdeğerdir:*

| | |
|---|---|
| `user?.address?.city?.name` | herhangi bir adım None ise `Maybe.None` döndürür |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

Her `?.method()` çağrısı `Maybe.None` durumunda kısa devre yapar; sonuç
türü `Maybe<Final>` olur.

## Null birleştirme `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred ve default Maybe<Text> türündedir; "anonymous" son yedek değerdir
```

`a ?? b`, `a.is_some()` doğruysa `a.unwrap()` döndürür, aksi hâlde `b`
döndürür. Sağ birleşmeli olarak zincirlenir (`a ?? b ?? c` ifadesi
`a ?? (b ?? c)` olarak gruplanır).

## Hata yayılımı `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // IoError → Error yayılımı
    let cfg  = parse(&text)?;                        // ParseError → Error yayılımı
    Result.Ok(cfg)
}
```

`?` sonek operatörüdür. `Result.Ok(v)` üzerinde `v` olarak değerlendirilir;
`Result.Err(e)` üzerinde `Result.Err(From.from(e))` ile erken döner ve iç
hata türünü `From` üzerinden dönüştürür.

`Maybe` üzerinde de çalışır:

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None yayılır
    Maybe.Some(*head * 2)
}
```

## Öncelik örnekleri {#precedence-examples}

```verum
a + b * c == b * c + a          // ayrıştırma: ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // ayrıştırma: let v = (x ?? y) |> .foo();
a && b || c                     // ayrıştırma: ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // ayrıştırma: match (x is Some(v) && v > 0)
-x.y                             // ayrıştırma: -(x.y)
```

Belirsiz görünen kodlarda parantez kullanın.

## Ayrıca bkz. {#see-also}

- **[Sözdizimi](/tr/docs/language/syntax)** — operatörlerin dilbilgisine
  nasıl yerleştiği.
- **[Protokoller](/tr/docs/language/protocols)** — `Add`, `Ord`,
  `Display`, …
- **[Kalıplar](/tr/docs/language/patterns)** — `is` kalıp testi.
- **[Hata Yönetimi](/tr/docs/language/error-handling)** — bağlam içinde `?`.
- **[Referanslar](/tr/docs/language/references)** — `&T` / `&checked T`
  / `&unsafe T`.
