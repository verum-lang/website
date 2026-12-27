---
sidebar_position: 24
title: Yineleyiciler
description: "Iterator protokolü, tembel bağdaştırıcılar, sonlandırıcılar ve bir kapanış parametresinin kaç yıldız gerektirdiğini belirleyen referans kuralları."
locale: "tr"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/tr/docs/language/iterators"
---

# Yineleyiciler {#iterators}

Yineleyici (iterator), `next` yöntemini yanıtlayan herhangi bir türdür:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Bu sayfadaki diğer her şey — bağdaştırıcılar, sonlandırıcılar, `for` döngüleri, liste/küme kavrayışları (comprehensions) — bu tek yöntem üzerine kuruludur. Bu yöntemi uygulayan bir tür, protokolün varsayılan yöntemleri aracılığıyla tüm yüzeyi ek çaba olmadan elde eder.

## Hızlı Başlangıç {#quick-start}

`&List<Int>` üzerinde ödünç alan bir `for` döngüsünün yanında `while let` ile `Maybe` üreten durumlu bir adımleyiciyi çalıştırın:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## Bir yineleyici edinme {#getting-one}

Bir koleksiyon üzerinde `iter()`, **ödünç alan** bir yineleyici üretir:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // &Int üretir — xs dokunulmadan kalır
```

Bu, ilk göründüğünden daha önemlidir; bir kapanışın tür denetiminden geçmeyi reddetmesi durumunda aşağıdaki [referanslar](#references-and-how-many-stars) bölümünü okumanız gerekir.

## Tembel bağdaştırıcılar ve istekli yöntemler {#lazy-adapters-vs-eager-methods}

Verum size ikisini de sunar ve aradaki fark türde görünür:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — henüz hiçbir şey hesaplanmadı
let b = xs.map(|x| x + 1);          // List<Int>   — hesaplandı, bellek ayrıldı
```

`xs.iter().map(f)`, kaynak yineleyiciyi ve kapanışı tutan küçük bir kayıt oluşturur. Hiçbir öğeye dokunulmamıştır. `xs.map(f)` ise listeyi hemen dolaşır ve yeni bir liste döndürür.

Zincirleme yapacağınız zaman tembel biçime başvurun — tüm zinciri tek bir geçişte birleştirir ve arada hiçbir bellek ayırmaz:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // tek geçiş, ara List yok
```

Konteynerin kendisini istediğinizde ve birleştirilecek bir zincir olmadığında istekli biçimi seçin. `xs.map(f)` bunu açıkça ifade eder ve bağdaştırıcıyı atlar.

Bir zincir, bir **sonlandırıcı** (terminator) değer isteyene kadar hiçbir şey yapmaz. `count`, `sum`, `fold`, `collect`, `any`, `for` — zinciri bunlar yürütür. Bunlardan biri olmadan zincir yalnızca bir değişkende duran bir değerdir.

## Referanslar ve kaç yıldız gerektiği {#references-and-how-many-stars}

`iter()` öğeleri `&T` olarak üretir; dolayısıyla `List<Int>` için `Self.Item` türü `&Int` olur. Bundan iki kural doğar ve ikisi birlikte yazacağınız her `*` işaretini açıklar:

**Aritmetik işlemler bir referansın içini görür.** `Self.Item` alan bir kapanış `&Int` alır ve aritmetik işlem değeri okur:

```verum
xs.iter().map(|x| x + 1)      // x, &Int türündedir; x + 1 değerleri 11, 16, 18 olur
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Yüklemler (predicates) öğeye bir referans alır**, yani bir düzey daha derindedir. `filter`, `any`, `all`, `find` ve `position`, `fn(&Self.Item) -> Bool` olarak bildirilmiştir. Doğrudan `xs.iter()` üzerinde çağrıldığında `Self.Item` türü `&Int` olduğundan parametreleri `&&Int` olur ve karşılaştırma için iki yıldız gerekir (buna karşılık `.map(|x| x + 1)` sonrasında `Self.Item` sahiplenilmiş `Int` olduğundan `.filter(|x| *x > 12)` yalnızca tek yıldız gerektirir):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | `*n` değil, `n` değil |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

Akılda tutulacak kural şudur: **dönüştürme kapanışları öğeyi, yüklem kapanışları ise öğeye bir referansı alır.** Bir karşılaştırma hata verirse bir yıldız ekleyin; hâlâ hata veriyorsa dönüştürme tarafındasınızdır ve bir yıldız eksiltmeniz gerekir.

Değerin istendiği yerde açık bir `*` yazılmasına her zaman izin verilir ve ifade yoğun olduğunda yazılmaya değer:

```verum
xs.iter().map(|x| *x * *x)    // |x| x * x ile aynı, okuması daha kolay
```

**Yazdırma işlemi de bir referansın içini görür.** Öğeyi bir `match` içinden çıkarmak bir `&Int` bağlar ve hem f-dizgisi hem de açık bir `*`, arkasındaki adres yerine değeri okur:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Aynı durum bir kayıt öğesi için de geçerlidir: bağlı bir `&Point` üzerindeki `p.x` alanı okur, yıldız gerekmez.

## Bağdaştırıcılar {#adapters}

Her biri yeni bir tembel yineleyici döndürür. Bunların tümü birbirleriyle ve herhangi bir sonlandırıcıyla birleştirilebilir.

| Bağdaştırıcı | Ürettikleri |
|---|---|
| `map(f)` | Her öğeye `f` uygulanmış hali |
| `filter(p)` | `p` koşulunun sağlandığı öğeler — `p`, `&Item` alır |
| `filter_map(f)` | `f` çağrısının `Maybe.Some` döndürdüğü öğeler |
| `flat_map(f)` / `flatten()` | Her öğenin bir yineleyiciye eşlenip düzleştirilmiş hali |
| `take(n)` | İlk `n` öğe |
| `skip(n)` | İlk `n` öğeden sonraki her şey |
| `take_while(p)` | `p` ilk kez başarısız olana kadarki öğeler |
| `skip_while(p)` | `p` ilk kez başarısız olduktan sonraki öğeler |
| `step_by(n)` | Her `n`. öğe |
| `enumerate()` | `(index, item)` çiftleri |
| `zip(other)` | Kısa olan tarafta duran çiftler |
| `chain(other)` | Önce bu yineleyici, sonra diğeri |
| `rev()` | Sondan başa — `DoubleEndedIterator` gerektirir |
| `peekable()` | Tüketmeden bakmak için `peek()` / `peek_mut()` ekler |
| `inspect(f)` | Her öğe üzerinde `f` çağrılırken öğeler değişmeden geçer |
| `dedup()` | Ardışık yinelenenlerin daraltıldığı öğeler |
| `copied()` / `cloned()` | `&T` yineleyicisinden sahiplenilmiş değerler |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // iki uzunluğun minimumu
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Sonlandırıcılar {#terminators}

Her biri yineleyiciyi tüketir ve bir değer üretir.

| Sonlandırıcı | Döndürdüğü |
|---|---|
| `count()` | Kaç öğe olduğu (`Int`) |
| `sum()` / `product()` | Toplam / çarpım (`Self.Item`, tür argümanı yok; ayrıca `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | Öğeler üzerinden soldan katlanan `f` sonucu |
| `reduce(f)` | İlk öğeyle başlatılan `fold` benzeri — `Maybe<Self.Item>` |
| `collect()` | `FromIterator<Self.Item>` uygulayan bir konteyner |
| `any(p)` / `all(p)` | Kısa devre yapan `Bool` |
| `find(p)` / `position(p)` | İlk eşleşme / dizini — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | İki konteyner — `p` koşulunun sağlandığı öğeler, ardından geri kalanlar |
| `for_each(f)` | Hiçbir şey; her öğe üzerinde `f` çağırır |

`collect`, ne inşa edeceğini bilmek ister. Bağlamaya tür açıklaması ekleyin (`let doubled: List<Int> = ...collect();`) — veya `print(...)` gibi bir ifade bağlamında çağrı sırasında konteyner türünü belirtin:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` da aynı kuralı izler — iki sonuç konteyneri bağlama tür açıklamasıyla adlandırılır:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## for döngüleri {#for-loops}

Bir `for` döngüsü her öğeyi bildirilen `Item` türüyle bağlar. Bir koleksiyon için `IntoIterator.IntoIter`, bu öğeleri üreten yineleyiciyi adlandırır. Genel (generic) kodda çağıran taraf, seçilen uygulama üzerindeki sınırları sağlamalıdır. Örneğin bir `BTreeMapIter<K, V>` üzerinde yineleme yapmak `K: Ord` gerektirir ve `(&K, &V)` üretir.

Paylaşılan bir dilim `&[T]` üzerindeki döngü, özgün depolama alanına işaret eden `&T` üretir. `&mut [T]` üzerindeki bir döngü ise `&mut T` aracılığıyla her yuvaya yazma erişimi sağlar. Döngüden erken ayrılmak her öğeyi sahibinde korur. Bir yuvanın kendisi bir referans tutuyorsa, paylaşılan bir döngü o yuvayı `&&T` olarak ödünç alır.

Bir tamsayı listesi için yineleyici, öğeler üzerinde aritmetik işlemleri destekler.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Kendi yineleyicinizi yazma {#writing-your-own}

`next` yöntemini uygulayın, yüzeyin geri kalanı kendiliğinden gelir:

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

Sondan da dolaşılabilen bir tür, `Iterator` protokolünü genişleten (`extends Iterator`) ve `next_back` ekleyen `DoubleEndedIterator` protokolünü uygular. `rev()` yönteminin gerektirdiği budur.

## Güncel sınırlama {#current-limitation}

Bir bağdaştırıcıdan **sonra** uygulanan `rev()` şu anda bağdaştırıcının dönüştürmesini taşımaz:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map kaybolur
```

Bağdaştırıcı uygulanmamış bir yineleyici üzerindeki (veya `map` işleminden **önce** uygulanan) `rev()` beklendiği gibi çalışır:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

Aynı durum, `next_back` yöntemi iç yineleyicinin `next_back()` çağrısına bir yöntem zincirleyen, kullanıcı tarafından yazılmış herhangi bir `DoubleEndedIterator` uygulamasını da etkiler. Ara sonucu tür açıklamalı bir yerel değişkene bağlamak güvenilir bir geçici çözümdür:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## Ayrıca bakınız {#see-also}

- **[Kavramalar (Comprehensions)](/tr/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}` ve `gen{...}`.
- **[Üreteç işlevleri](/tr/docs/language/functions#generator-functions)** — `yield` ile `fn*` ve `async fn*`.
- **[`core.collections`](/tr/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set` ve koleksiyon yineleyici yöntemleri.
