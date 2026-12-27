---
sidebar_position: 26
title: Kavrayışlar
description: Birleşik yan tümce söz dizimiyle liste, akış, eşlem, küme ve üreteç kavrayışları.
locale: "tr"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/tr/docs/language/comprehensions"
---

# Kavrayışlar {#comprehensions}

Verum, tamamı aynı yan tümce dil bilgisini paylaşan beş kavrayış
biçimine sahiptir. Tek farklı olan **kapsayıcı**dır — ifadenin
ürettiği şeydir.

| Biçim                             | Söz dizimi                             | Sonuç türü          |
|-----------------------------------|----------------------------------------|---------------------|
| Liste kavrayışı                   | `[expr for p in iter …]`               | `List<T>`           |
| Akış kavrayışı                    | `stream[expr for p in iter …]`         | `Stream<T>`         |
| Eşlem kavrayışı                   | `{key: val for p in iter …}`           | `Map<K, V>`         |
| Küme kavrayışı                    | `set{expr for p in iter …}`            | `Set<T>`            |
| Üreteç ifadesi                    | `gen{expr for p in iter …}`            | varoluşsal `Iterator<T>` (`some I: Iterator<Item = T>`) |

Yan tümce dil bilgisi ortaktır:

```text
for pattern in iterable         // elemanları çek
let pattern [: Type] = expr     // bir ara değer bağla
if condition                    // filtrele
```

İlk `for` yan tümcesinden sonra herhangi bir sayıda yan tümce,
herhangi bir sırada zincirlenebilir.

İstekli (eager) bir liste, sabit dizi, eşlem veya küme referanslar
saklayabilir. Her referans, bir `let` yan tümcesi ona yeni bir ad
verse bile, adreslediği depolama alanının yaşam süresini korur. Bir
işlev, çağıran taraf dilimi canlı tuttuğu sürece girdi dilimine
referanslar döndürebilir. Yerel bir değişkene veya yineleme başına
bir değere yapılan referans, sahibi kapsamdan çıktığında sona erer.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## Listeler — `[expr for ... ]` {#lists-expr-for}

Liste kavrayışı istekli olarak değerlendirilir. Varsayılan sonucu
bir `List<T>`'dir. Beklenen tür sabit bir dizi olduğunda,
filtrelenmemiş tek bir yarı açık aralık kesin uzunluğunu
belirleyebilir. Örneğin, `let sequence: [Int; 3] = [i for i in 1..4];`
1, 2 ve 3 değerlerini saklar. `N` aynı sabit parametre olduğunda
`0..N` aralığı da `[T; N]` ile eşleşir. Çalışma zamanı sınırı veya
filtre dizi uzunluğunu belirleyemez.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

Derleyici, eleman türünü belirlemek için ifade türünü birleştirir;
çıkarım başarısız olursa anlam belirsizliğini gidermek için hedef
bağlamaya tür açıklaması ekleyin.

## Akışlar — `stream[expr for ...]` {#streams-stream-expr-for}

Tembel, çekme tabanlı kavrayış söz dizimi (`stream[yield n for n in source]`
örneğindeki gibi açık `yield` kullanımını da kabul eder). İfade,
`Stream<T>` türüne denetlenir.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="stream[...] kavrayışlarındaki mevcut sınırlar"}
Mevcut tür denetleyicisinde, bir `stream[...]` kavrayışı genel
`Stream<T>` türünü üretir; bu tür henüz `StreamExt` birleştiricilerini
(`take`, `collect`, `next`, …) veya doğrudan bir `Iterator`
gerçekleştirimini sunmamaktadır:

- Bir `stream[...]` değeri üzerinde `.collect()`, `.take()` veya `.next()` çağırmak `error<E400>: no method named ... found for type 'Stream<Int>'` ile reddedilir.
- Bir `stream[...]` değeri üzerinde `for` ile yineleme yapmak `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator` ile reddedilir.

Birleştiricilere (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …) sahip çalışan asenkron akışlar için, `core.async.stream` kurucularını (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) ve `Stream` / `StreamExt` protokollerini kullanarak somut bir akış oluşturun.
:::

Akış kavrayışları, bir metindeki satırlar gibi herhangi bir
yinelenebilir veya `Stream<T>` kaynağını kabul eder:

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

`Stream` ve `StreamExt` birleştiricileri (`take`, `filter`, `map`,
`chunks`, `throttle`, …) için [`stdlib/async`](/tr/docs/stdlib/async)
sayfasına bakın.

## Eşlemler — `{key: val for ... }` {#maps-key-val-for}

Bir `Map<K, V>` üretir. Değer ifadesinden sonra gelen `for` anahtar
sözcüğü ile bir eşlem değişmezinden ayırt edilir.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Anahtarları/değerleri değiştir:
let inverse = {v: k for (k, v) in original};
```

Önce anahtar ifadesi, ardından değer değerlendirilir; yinelenen
anahtarlar eşlemin belgelenmiş davranışını izler (bkz.
[`stdlib/collections`](/tr/docs/stdlib/collections)).

## Kümeler — `set{expr for ... }` {#sets-set-expr-for}

`set` ön eki, bir bloktan ve bir eşlem değişmezinden ayrım sağlar.
Bir `Set<T>` üretir.

```verum
// `split_once`, `Maybe<(Text, Text)>` — ayırıcının her iki yanındaki
// yarımları döndürür. `Text.after_at` diye bir yöntem yoktur.
//
// Bir yan tümce `if <expression>`, `let <pattern> = <expression>` veya başka bir
// `for` olabilir (dil bilgisi: `comprehension_clause`). `if let` yoktur: koruma
// ve bağlama bu sırayla iki ayrı yan tümcedir.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="let yan tümcesi çürütülemez olmalıdır — filtreleme yapmaz"}

Bir kavrayışın `let` yan tümcesi satır başına bir kez bağlar ve her
zaman eşleşmelidir. `let Maybe.Some((_, domain)) = email.split_once(&"@")`
gibi çürütülebilir bir nitelikli varyant örüntüsü yazmak, derleme
zamanında `error<E429>: a qualified variant pattern cannot bind in a comprehension's 'let' clause — the clause binds once per row and must always match` hatasıyla reddedilir.

Önce bir `if` yan tümcesiyle filtreleyin, ardından `let` ile bağlayın:

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // Önce `if` filtreler, ardından `let` eşleşen değeri bağlar.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## Üreteçler — `gen{expr for ... }` {#generators-gen-expr-for}

Kapsayıcı biçimlerinin en tembelidir — somutlaştırma yok, akış
tesisatı yok, yalnızca yineleyici protokolü vardır. Bir `gen{…}`
ifadesi `Generator<T>` olarak değerlendirilir; bir işlev onu bu somut
adla döndürebilir veya kurallı varoluşsal dönüş türü sözdizimi
`some I: Iterator<Item = T>` arkasına gizleyebilir (dil bilgisi statik
protokol türleri için `implement Protocol` ve `impl Protocol` biçimlerini
de kabul eder, ancak deyimsel varoluşsal biçim `some` biçimidir; bkz.
[Jenerikler → Varoluşsal türler](/tr/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Bir üreteci yineleyici protokolü üzerinden tüketin (veya
`some I: Iterator<Item = T>` arkasına gizleyin):

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="gen{...} ifadelerindeki mevcut sınır"}
`core.async.generator.Generator<T>`, `Iterator` protokolünü
gerçekleştirse de, bir `gen{...}` ifadesi için çıkarılan genel
`Generator<T>` türü henüz tür denetleyicisinde `Iterator` yöntem
gönderimini (dispatch) bağlamamaktadır: `.collect()` veya `.next()`
çağırmak `error<E400>`, `for` ile sürmek ise `error<E405>` üretir.
Çalıştırılabilir tembel yineleyiciler için `core.async.generator`
içindeki kurucuları (`Generator.from_fn`, `generator_from_fn`,
`generator_unfold`, `generator_range`, `generator_repeat`,
`generator_successors`) kullanın veya bir üreteç işlevi (`fn*`)
tanımlayın.
:::

Bir ayrıştırıcı notu: doğrudan yinelenebilir konumunda (`for v in gen{…}`)
`{` döngü gövdesi olarak okunur — önce üreteci bir `let`'e bağlayın
veya `(gen{…})` biçiminde paranteze alın. Bu, `if` koşullarındaki
kayıt değişmezleriyle aynı anlam belirsizliği giderme kuralıdır.

Üreteç ifadesi, adlandırılmış bir yineleyici türü tanımlamadan
yineleyici döndürmenin en basit yoludur. Durumlu yineleyiciler — `yield`
noktaları olanlar — için bunun yerine bir üreteç işlevi (`fn*`)
tanımlayın. Bkz. **[İşlevlerde üreteçler](/tr/docs/language/functions#generator-functions)**.

## Ayrıntılı olarak yan tümceler {#clauses-in-detail}

### `for` yan tümcesi {#for-clause}

Liste kavrayışı, `for` döngüsüyle aynı yineleyiciyi ve öğe türünü
kullanır. Ödünç alınmış bir liste üzerinde yineleme yapmak her elemanı
ödünç verir; böylece çağıran listeyi elinde tutarken bir ifade onun
alanlarını inceleyebilir.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Birden fazla `for` yan tümcesi iç içe geçer (en soldaki en dıştadır):

```verum
[(a, b)
    for a in xs
    for b in ys]       // xs × ys kartezyen çarpımı
```

### `let` yan tümcesi {#let-clause}

Bir ara değer bağlar — gövdede ve sonraki yan tümcelerde bir değeri
yeniden hesaplamaktan kaçınır:

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### `if` yan tümcesi {#if-clause}

Filtreler. Kendisinden önceki tüm `for`/`let` yan tümceleri kapsam
içindeyken çalışır:

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // r yarıçaplı disk
```

## Akış değişmezleri {#stream-literals}

Kavrayışların ötesinde, akışların yaygın biçimler için **değişmez**
(literal) söz dizimi de vardır:

```verum
let fives  = stream[5, 5, 5, ...];       // sonsuz 5 döngüsü
let nats   = stream[0, 1, 2, ...];       // algılanan örüntü: 0, 1, 2, 3, ...
let counts = stream[0..];                // sonsuz yukarı yönlü aralık
let lazy_r = stream[0..100];             // tembel [0, 100)
let inc    = stream[0..=100];            // tembel [0, 100]
```

Akış değişmezleri ayrıştırıcı (`stream_literal_expr`) tarafından kabul
edilir ve VBC indirmesine sahiptir; ancak akış değişmezleri için tek
başına tür çıkarımı şu anda ek tür bağlamı gerektirir.
Çalıştırılabilir akışlar için `core.async.stream` içindeki kurucuları
(`iter`, `stream_once`, `stream_empty`, `stream_repeat`,
`stream_repeat_n`, `stream_from_fn`, `stream_unfold`, `interval`; bkz.
[`stdlib/async`](/tr/docs/stdlib/async)) kullanın.

## Akış örüntüleri {#stream-patterns}

Akış değişmezlerinin ve kavrayışlarının tamamlayıcısı, akış ön ekleri
üzerinde **örüntü eşleme**dir:

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest`, kalan akışı (hâlâ tembel olarak) yakalayan bir
tanımlayıcıdır. `stream[...all]` tüm akışı tüketmeden bağlar.

Akış örüntüleri elemanları **tembel olarak** tüketir: `stream[a, b, ...rest]`
tam olarak iki değer çeker ve `rest` kısmını daha sonraki yinelemeler
için hazır bırakır.

## Söz dizimsel şeker açılımı (meraklısı için) {#desugaring-for-the-curious}

Bir kavrayış, alttaki yineleyici protokolü üzerindeki iç içe
çağrılara eşdeğerdir. Örneğin:

```verum
[f(x) for x in xs if p(x)]
```

şu biçime açılır:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

Derleyici, liste dışı kapsayıcılar için iç içe biçimi doğrudan üretir:
`Stream`, `Map`, `Set` ve varoluşsal `some I: Iterator`. Hiçbir ara
`List` ayrılmaz.

## Hangisini ne zaman seçmeli {#when-to-choose-which}

| Gereksiniminiz                                           | Kullanılacak biçim      |
|----------------------------------------------------------|-------------------------|
| Şu anda bellek içi bir koleksiyon                        | **liste kavrayışı**     |
| Sonsuz veya maliyetli girdiler                           | **akış kavrayışı**      |
| Hesaplanan anahtarlarla anahtarlanmış bir arama yapısı   | **eşlem kavrayışı**     |
| Yinelenenleri tekilleştirme                              | **küme kavrayışı**      |
| Başka bir birleştiriciye verilecek bir yineleyici        | **üreteç ifadesi**      |

## Dil bilgisi {#grammar}

[Dil bilgisi başvuru belgesinden](/tr/docs/reference/grammar-ebnf):

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## Ayrıca bakınız {#see-also}

- **[Örüntüler](/tr/docs/language/patterns)** — `for`/`let` yan tümcelerinde yapı bozma.
- **[İşlevler → üreteçler](/tr/docs/language/functions#generator-functions)** — `fn*` biçimi.
- **[`stdlib/async`](/tr/docs/stdlib/async)** — `Stream` API'si.
- **[`stdlib/collections`](/tr/docs/stdlib/collections)** — `List`, `Map`, `Set`.
