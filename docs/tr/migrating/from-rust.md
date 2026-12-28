---
sidebar_position: 1
title: "Rust'tan"
description: "Rust'tan Verum'a geçen geliştiriciler için kavram kavram eşleştirme."
locale: "tr"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/tr/docs/migrating/from-rust"
---

# Rust'tan Geçiş {#migrating-from-rust}

Verum, Rust geliştiricilerine tanıdık gelecektir. Aşağıdaki genel
eşleştirme hızlıca kod yazmaya başlamanızı sağlar; ince ayrımlar ise
**Farklar** olarak belirtilmiştir.

:::tip{title="Rust geliştiricilerinin karşılaştığı ilk 5 derleyici hatası"}
1. **Dizgi değişmezinden `&Text` parametresine (`E400`):** `"hello"` sahipli `Text` türündedir; bir işlev `&Text` beklediğinde `&"hello"` geçin.
2. **`!` içeren Rust makroları:** `!` makro sözdizimi yoktur — `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"` ve `@derive(...)` yazın.
3. **Ayrılmış/bağlanamaz kısa sözcükler (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` değişken adı olarak kullanılamaz.
4. **Yollar `::` değil `.` kullanır:** `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` yazın (Verum kaynak kodunda asla `::` kullanmayın).
5. **Sözleşmelerin `verum check` altında başarısız olmaması:** `verum check` yalnızca tür denetimi yapar; `requires`/`ensures`/iyileştirmeler üzerinde SMT çözücüsünü çağırmak için `verum verify` çalıştırın.
:::

## Hızlı başlangıç {#quick-start}

Verum'un Rust'taki `struct`, `impl`, `Vec`, `String` ve `Option` yapılarının doğrudan karşılıklarını hissetmek için bu kısa örneği çalıştırın:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Hızlı başvuru {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (aynı) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (atomik referans sayımlı; ayrı bir atomik olmayan `Rc` yok) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — işlev + biçim değişmezi |
| `format!("x = {}", x)` | `f"x = {x}"` — değişmez, makro yok |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — operatör, makro yok |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (aynı) |
| `?` operator | `?` operatörü (aynı) |
| `async fn f() -> T` | `async fn f() -> T` (aynı) |
| `.await` | `.await` (aynı) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (alt modül; noktalı `module a.b;` geçerli dosyanın modül yolunu bildirir) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` kabul edilen bir eşanlamlıdır), `public(cog)`, `public(super)` |
| (karşılığı yok) | `public(in path)` — adlandırılmış bir alt ağaçla sınırla |
| (karşılığı yok) | `protected` — erişim denetleyicisi tarafından tanımlayan modülle sınırlandırılır |
| `unsafe { ... }` | `unsafe { ... }` (aynı) |
| `&T` | `&T` (ancak CBGR denetimli) |
| `&'a T` | `&T` — dereferansı CBGR denetler; `'a` ayrıştırılır ancak atılır |
| (karşılığı yok) | `&checked T` — güvenli olduğu kanıtlanmış sıfır maliyetli referans |
| (karşılığı yok) | `&unsafe T` — denetimsiz sıfır maliyetli referans |
| `*const T`, `*mut T` | `*const T`, `*mut T` (aynı) |

Görünürlük yazımları birebir aynı Rust erişim kurallarını ima etmez.
`public(super)` (`pub(super)`) yalnızca doğrudan üst modüle erişim verir.
`internal`, `public(cog)` ile aynı değildir ve tanımlayan modülle sınırlı
kalır; `protected` ise erişim denetimi aracılığıyla gerçekleştiren türlere
veya alt modüllere erişim tanımaz. Kaynak içe aktarma ve proje yükleme
yolları da kısıtlı bildirimleri koruma biçimi açısından farklılık
gösterir. Bu değiştiricilere bir içe aktarma sınırı olarak güvenmeden
önce [Modüller → görünürlük](/tr/docs/language/modules#visibility)
bölümüne bakın.

---

## Sahiplik ve ödünç alma {#ownership-borrowing}

Temel model aynıdır. Farklar:

**İmzalarda yaşam süresi (lifetime) ek açıklaması yok.** CBGR'nin çalışma
zamanı nesil denetimi, Rust'ın yaşam süresi analizinin statik olarak
izlediği kısmı üstlenir. Sözdizimi hâlâ kabul edilir — `fn f<'a>(x: &'a T)`
ayrıştırılır — ancak yaşam süresi ek açıklaması atılır ve hiçbir şeyi
kısıtlamaz; dolayısıyla CBGR'nin ifade edemediği bir durum için bir kaçış
yolu değildir. Derleyicinin çalışma zamanı denetimi gerektirecek kodu
reddetmesini istediğinizde `&checked T` kullanın.

**Üç referans katmanı.** `&T`, CBGR denetimlidir (< 15 ns tasarım bütçesi,
genellikle dereferans başına düşük tek haneli nanosaniyeler — tek bir
önbellek satırı yerel nesil+dönem karşılaştırması). Kaçış analizi (escape
analysis), derleme zamanında çoğu `&T` referansını `&checked T` (sıfır
maliyet) düzeyine yükseltir. Derleyicinin aksi hâlde çalışma zamanı denetimi
zorlayacak kodu reddetmesini istediğinizde **açıkça** `&checked T` kullanın.
`&unsafe T` ise FFI ve ilkel işlemler içindir.

**"Ödünç denetleyicisiyle savaşmak" yok.** Bir Rust geliştiricisinin yaşam
süreleri uğruna yeniden yapılandırmak zorunda kaldığı kodların çoğunu
Verum doğrudan kabul eder — kaçış analizinin sıklıkla ortadan kaldırdığı
küçük bir çalışma zamanı maliyeti karşılığında.

---

## Enum'lar → toplam türleri {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Oluşturma `Shape.Circle { radius: 1.0 }` biçimindedir (nokta ile) —
varyant oluşturucuları türün ad alanı altında yer alır.

---

## Trait'ler → protokoller {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. İlişkili türler `type Item;` şeklindedir
(aynı). Varsayılan metotlar protokol gövdesinde sağlanır.

**Protokol genişletme**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Tutarlılık (coherence)**: Rust ile aynı "yetim kuralı" — protokolün veya
türün en az biri `implement` sağlayan cog'a ait olmalıdır. Varsayılan
`strict` tutarlılık altında `@specialize` olmadan örtüşen uygulamalar kesin
hatadır (`error<E405>`); oysa örtüşmeyen yetim uygulamalar şu anda derlemeyi
başarısız kılmak yerine bir `[coherence]` uyarısı yayar. Bu uyarıyı çözmeniz
gereken bir hata gibi ele alın (yabancı türler ve protokoller arasında köprü
kurarken yeni tür sarmalayıcısı kullanın).

---

## Hata yönetimi {#error-handling}

- `Result<T, E>` — birebir aynı API (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — birebir aynı API.
- `thiserror` tarzı hata toplam türleri: toplam türünüz üzerinde `Display`
  (ve `Debug`) protokollerini açıkça uygulayın (olağan derleme yolunda
  yerleşik türetmeler `Clone`, `Hash`, `PartialEq`, `Eq` ile kayıtlarda
  `Ord`/`Default` protokollerini genişletir; `@derive(Debug, Display, Error)`
  şu anda `W0507` yayar).
- `anyhow::Error`: `core.base.result.Error` (`core.base.Error` olarak da
  dışa aktarılır — `message: Text` taşıyan hafif bir genel hata türü) ile
  birlikte gereken yerlerde kendi tipli hatalarınızı kullanın.

**`throws(E)`**: belirli bir hata türü fırlatabilen işlevler için — Swift 6
gibi. İçeride `throw E`, yaymak için `?` kullanılır.

**`try { } recover { } finally { }`**: yapılandırılmış hata yönetimi.
Deyim düzeyinde bir `match` bloğu gibidir ve garantili temizlik sunar.

---

## Yineleyiciler {#iterators}

Zihinsel model aynıdır. Her koleksiyon `.iter()`, `.iter_mut()`,
`.into_iter()` metotlarına sahiptir. Tüm birleştiriciler (`map`,
`filter`, `fold`, vb.) mevcuttur. Bkz.
[std → base → Iterator](/tr/docs/stdlib/base#iterator-and-adapters).

---

## Makrolar {#macros}

`!` yok. Her şey `@` ile yazılır:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // işlev çağrısı + biçim değişmezi
let s = f"hi {x}";             // biçim değişmezi üzerinden Text
let xs = [1, 2, 3];            // liste değişmezi, hiç makro yok
@derive(Clone)
type Foo is { ... };            // öznitelik
```

**Kendi yordamsal makronuzu yazmak**: `meta fn` + `quote { ... }`.
Bkz. [meta programlama](/tr/docs/language/meta/overview).

---

## Asenkron {#async}

- `async fn`, `.await`, `Future<Output = T>` — aynı.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — makro yok, anahtar sözcük ifadesi.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (veya sınırsız için `channel<T>()`).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → yerleşik `nursery { ... }` — tam
  yapılandırılmış eşzamanlılık.
- async-trait için `Pin<Box<Future>>` kutulaması yok — protokoller
  asenkron metotları doğal olarak destekler.

---

## No-std / gömülü {#no-std-embedded}

`Verum.toml` (`verum.toml` da kabul edilir):

```toml
[language]
profile = "systems"          # unsafe + ham işaretçilere izin verir

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # veya kodda @cfg(runtime = "embedded") kullanın
```

`#![no_std]` yerine `systems` profilini bildirin ve ayırıcı gerektiren
kodu `@cfg(runtime = "embedded")` ile koruyun. Verum'un standart
kütüphanesi `core` altında birleştirilmiştir; gömülü çalışma zamanı
yapılandırması etkin olduğunda işletim sistemine bağımlı çalışma zamanı
katmanları dışarıda bırakılır ve gömülü kod yığın (stack) veya özel
ayırıcı depolamasını hedefler.

---

## Unsafe {#unsafe}

`unsafe { ... }` blokları, `unsafe fn`, `extern "C"` blokları — aynı
biçim. Ek olarak: açık bir referans katmanı olarak `&unsafe T` (birini
tutmak için `unsafe` bloğuna sarmalamanız gerekmez; dereferans etmek için
`unsafe` gerekir).

---

## Doğrulama — yeni olan kısım {#verification-the-new-part}

Verum'un varoluş nedeni budur. Rust'ta bir karşılığı yoktur.

**İyileştirme türleri**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Tür sistemi, `b != 0` koşulunu kanıtlayamayan çağıranları reddeder. Biçimsel
doğrulama motoru kanıtlayabildiği yerlerde bunu kanıtlar; akış analizi
denetim akışı boyunca türleri daraltır; derleyicinin kanıtlayamadığı her
yerde karşı örnek (counter-example) içeren ayrıntılı bir tanı iletisi
alırsınız.

**Sözleşmeler**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // statik olarak doğrulanır
{ ... }
```

Aşamalı olarak ilerleyin:
1. `@verify(runtime)` ile başlayın — iyileştirmeler iddia (assertion) olarak çalışır.
2. Değişmezin önemli olduğu yerlere iyileştirme türleri ekleyin.
3. `@verify(formal)` düzeyine yükseltin — biçimsel doğrulama motoru yükümlülükleri kanıtlar.
4. Zorunlu değişmez/çerçeve/sonlanma denetimleri için `@verify(thorough)`, bağımsız çift motorlu çapraz doğrulama için `@verify(reliable)` veya çekirdek tarafından denetlenen dışa aktarılabilir kanıt sertifikaları için `@verify(certified)` düzeyine çıkın.

Bkz. [kademeli doğrulama](/tr/docs/verification/gradual-verification).

---

## Araçlar {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (libtest uyumlu bayrak kümesi; aşağıya bakın) |
| `cargo bench` | `verum bench` (zaman bütçeli örnekleme, taban çizgileri) |
| `proptest!` makrosu | `@property fn(args)` özniteliği — yerleşik, crate yok |
| `cargo-llvm-cov` | `verum test --coverage` (işlev sayaçlarını enstrümante eder; disk/`llvm-cov` dışa aktarımı henüz uygulanmamıştır) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (`verum.toml` da kabul edilir) |
| `Cargo.lock` | `Verum.lock` (`verum.lock` da kabul edilir) |
| `rustup` | gerekmez — `verum` tek bir bağımsız ikili dosyadır |

---

## Test {#testing}

Verum'un test yüzeyi `verum` ikilisinin içinde yerleşiktir — kurulacak
ayrı `proptest`, `criterion` veya `insta` crate'leri yoktur
(`verum test --coverage` temel işlev sayacı enstrümantasyonu da ekler,
ancak disk/`llvm-cov` dışa aktarımı henüz uygulanmamıştır). Zihinsel
eşleştirme kabaca libtest biçimindedir ve özellik (property) testi yerleşik
olarak gelir:

```rust
// Rust — ayrı crate'ler
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — yerleşik
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Öne çıkan farklar:

- **`#[cfg(test)]` yok** — testler asla satır içinde değil, `tests/`
  altında yaşar. Dosya bazlı yapı, `mod tests` basmakalıp kodunun yerini
  alır.
- **`proptest!` bloğu yok** — `@property`, sıradan bir işlev üzerindeki
  sıradan bir özniteliktir. İyileştirme türleri üreteci besleyerek
  `Strategy` basmakalıp kodunun çoğunu ortadan kaldırır.
- **Yerleşik gerileme veritabanı** — başarısız tohumlar
  `target/test/pbt-regressions.json` dosyasına kaydedilir ve önce yeniden
  oynatılır; kalıcı CI kapsamı için bunu commit edin. `proptest-regressions/`
  gibi ayrı bir dosya yoktur.
- **Yerleşik taban çizgileri** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` ikili ile birlikte gelir.
  Çıktı biçimleri `table`, `json`, `csv` ve `markdown` seçeneklerini kapsar.
- **Çıktı biçimleri**: `--format pretty | terse | json | junit | tap | sarif`.
  `cargo2junit` veya `tap-junit` bağdaştırıcılarına gerek yoktur.

Tam başvuru kaynağı **[Araçlar → Test](/tr/docs/tooling/testing)**
adresindedir; **[Eğitimler → Test rehberi](/tr/docs/tutorials/testing-walkthrough)**
sayfası ise bir Rust geliştiricisinin bekleyeceği test güdümlü geliştirme
döngüsünü birebir yansıtır.

---

## İlk karşılaşılan yaygın zorluklar {#common-first-pain-points}

1. **"Neden yaşam süreleri yok?"** — CBGR çoğu durumu çalışma zamanında
   ele alır. Derleyicinin sıfır ek yük sözü vermesini istediğinizde
   `&checked T` kullanın.
2. **"Oluşturucu neden nokta kullanıyor?"** — Varyantlar ve ilişkili
   işlevler türün ad alanı altındadır (`Shape.Circle { ... }`,
   `List.new()`). Kayıtlar, toplam türleri ve protokoller genelinde
   tutarlıdır.
3. **"`cargo add` nerede?"** — `verum deps add <dep>`. Bağımlılık
   fiilleri `deps` altında (`add` / `remove` / `update` / `list`),
   kayıt defteri fiilleri ise `package` altında (`publish` / `search` /
   `install`) bulunur.
4. **"`Box<dyn Trait>` nasıl yazılır?"** — `Heap<dyn Protocol>`.
5. **"`mem::replace` / `mem::take` nerede?"** — `core.base.memory.replace`
   (ayrıca `core.intrinsics.memory.replace`) bir değeri yerinde değiştirir
   ve öncekini döndürür; `core.base.memory.take` bir `Default` değerini
   `T.default()` ile değiştirir ve öncekini döndürür. `Maybe<T>` ayrıca
   `take(&mut self) -> Maybe<T>` sağlar. (`List.take(n)` bununla ilgili
   değildir — ilk `n` elemanı döndürür.)
6. **"Neden `format!("{x}")` yerine `f"{x}"` kullanılıyor?"** — biçim
   dizgeleri makro değil, değişmezdir (literal). Derleyici bunları doğrular.

---

## Ayrıca bkz. {#see-also}

- **[Dil turu](/tr/docs/getting-started/tour)** — 10 dakikalık hızlandırılmış kurs.
- **[Mühendislik İlkeleri](/tr/docs/foundations/principles)** — Verum'un neden farklı
  tasarım seçimleri yaptığı.
- **[Doğrulama yelpazesi](/tr/docs/verification/gradual-verification)**
  — Rust'ta bulunmayan özellik.
