---
title: "Koleksiyonlar"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap — her işlem için deyimler ve tarifler."
locale: "tr"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/tr/docs/cookbook/collections"
---

# Koleksiyonlar {#collections}

Verum'un standart koleksiyonları — `List`, `Map`, `Set`, `Deque`,
`BinaryHeap`, `BTreeMap`, `BTreeSet` — tutarlı ve anlamsal olarak dürüst bir
adlandırma şemasını paylaşır. Koleksiyonlar `IntoIterator`, `Clone`, `Debug`,
`Eq` ve `Default` protokollerini uygular ve `.iter()` / `.iter_mut()`
yineleyicilerini sunar.

Her türün normatif API yüzeyi için bkz.
[`stdlib/collections`](/tr/docs/stdlib/collections).

## Oluşturma {#constructing}

```verum
// Boş
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Sabit ve açık oluşturucu
let xs = [1, 2, 3, 4, 5];                    // liste sabiti
let ys = [0; 10];                             // 0'ın 10 kopyası
let zs = List.from([1, 2, 3]);               // diziden açık oluşturucu

// Yineleyiciden
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Kapasiteli oluşturucu
let big: List<Int> = List.with_capacity(1024);

// Aralıktan
let r: List<Int> = (0..100).collect();
```

`Map`, `Set` vb. için benzer şekilde:

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## Erişim {#access}

Aşağıdaki çağrı biçimleri bağımsız programlar değil, API başvuru alıntılarıdır.

```verum
xs[0]                                // sınır dışı (OOB) durumda panikler
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // eksik olduğunda panikler
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

İndeks veya anahtar mevcut olmayabileceğinde `[]` yerine `.get` tercih edin —
`.get`, `Maybe` döndürür ve `?` ile temiz bir şekilde kısa devre yapar.

### Map değerleri ve değiştirilebilir erişim {#map-values-and-mutable-access}

`get` anahtarını değer olarak alır. Döndürdüğü `Maybe<V>` sonucu, `V` içindeki
referanslar başka nesnelerle takma ad (alias) paylaşabilse de, eşlemin
depolamasının bir ödünç alması (borrow) değildir. `get_mut` ödünç alınmış bir
anahtar alır ve mevcut değer yuvasına değiştirilebilir bir referans döndürür.
Bu ödünç almayı eşlemin yaşam süresi içinde tutun ve eklemeler, silmeler,
temizleme, kapasite değişiklikleri veya diğer tablo yeniden oluşturma
işlemlerinden önce sonlandırın. Ödünç alma sözdizimi, geçersiz kılınan her
referansın tespit edileceğinin garantisi değildir.

Aşağıdaki tam örnek, `get` tarafından döndürülen skaler bir değeri `get_mut`
üzerinden yapılan bir yazma işlemiyle karşılaştırır. Yorumlayıcı altında
çalışır; yerel AOT ve diğer Map işlemlerinin ayrı
[destek sınırları](/tr/docs/stdlib/collections#map-support) vardır.

```verum
mount core.collections.map.Map;
mount core.base.maybe.Maybe;

fn main() {
    let mut counts: Map<Text, Int> = Map.new();
    counts.insert("apple", 3);
    let before = counts.get("apple").unwrap();
    assert(counts.get("pear") is Maybe.None);
    assert(counts.get_mut(&"pear") is Maybe.None);

    match counts.get_mut(&"apple") {
        Maybe.Some(value) => { *value = *value + 1; },
        Maybe.None => panic("missing key"),
    }

    assert_eq(before, 3);
    assert_eq(counts.get("apple").unwrap(), 4);
    print("map-access: ok");
}
```

```text
map-access: ok
```

## Değiştirme {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); sırayı değiştirir

map.insert(key, value) -> Maybe<V>  // eski değeri döndürür
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // yeni eklendiyse true
set.remove(value) -> Bool           // mevcut idiyse true
```

## Entry API'si {#the-entry-api}

**Entry API**, standart kütüphanenin "ekle veya güncelle" için bildirdiği
biçimdir:

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

`.contains_key + .get + .insert` dansı yerine tek bir arama.

:::warning

**Bilinen sınırlama:** yorumlayıcının entry API'si eksiktir.
Boş eşlemlerde olduğu kadar dolu eşlemlerde de başarısız olabilir. Yorumlayıcı,
`entry`, `get_key_value` ve `remove_entry` gibi kaynak yöntemlerinin
güvenilir bir şekilde okuyamadığı ayrı bir `Map` girdi gösterimi taşır.
Buradaki entry parçacıkları bildirilen API'yi açıklar; desteklenen tarifler
değildir. Mevcut arka uç sınırı için bkz.
[Map desteği](/tr/docs/stdlib/collections#map-support).

Temel arama ve güncelleme işlemleri yorumlayıcının çalışma zamanı yolu
tarafından işlenir; başarılı bir arama entry API'sini doğrulamaz.

Açık bir arama ardından ekleme kullanın:

```verum
mount core.collections.{Map, List};

fn main() {
    let words: List<Text> = List.from([ "a", "b", "a" ]);
    let mut counts: Map<Text, Int> = Map.new();
    for word in words.iter() {
        let n = counts.get_or(word.clone(), 0);
        counts.insert(word.clone(), n + 1);
    }
    print(f"a={counts.get_or(\"a\", 0)} b={counts.get_or(\"b\", 0)}");
}
```

```text
a=2 b=1
```

Bu, ikinci bir arama maliyetine neden olur ve eksik olan entry API'sinden
kaçınır.

:::

```verum
// Or-insert, or-insert-with, or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Girdi üzerinde örüntü eşleme:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Yineleme {#iteration}

Her koleksiyon yinelenir:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - sahipli T (xs'yi tüketir)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // sahipli (K, V) (map'i tüketir)
```

Map için `iter_mut` ve `values_mut` ödünç alınmış değerler üretirken, `drain`
girdileri kaldırır ve sahipli `(K, V)` çiftleri üretir. Tablonun yapısını
değiştirmeden önce yineleyicileri ve bekleyen ödünç almaları sonlandırın.
Yineleyici sınırları için bkz. [Map desteği](/tr/docs/stdlib/collections#map-support).

### Birleştirici (combinator) yığını {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Gruplama bir yineleyici bağdaştırıcısı değil, `List` üzerinde bir yöntemdir:
// `into_group_map` yoktur. `group_by` doğrudan bir `Map<K, List<T>>` döndürür,
// bu nedenle bir sayım her grup üzerinde `len()` ile yapılır.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Sayma {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Bu, entry API'sini kullanır; bu nedenle yukarıdaki
[Entry API'si](#the-entry-api) ile aynı yorumlayıcı sınırlamasını taşır;
bunun yerine `fold` içinde `get_or` + `insert` kullanın.

Veya bir liste/küme üreteci (comprehension) ile:

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(Bkz. [language/comprehensions](/tr/docs/language/comprehensions).)

## Gruplama {#grouping}

```verum
// `List.group_by(&self, key_fn)` — listenin kendisi üzerindedir ve zaten
// eşlemi döndürür. `into_group_map_by` mevcut değildir.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections`, yöntemin yanı sıra iki serbest `group_by` işlevi taşır
ve ne döndürdükleri açısından farklılık gösterirler: `map.vr` içindeki bir
yineleyici alır ve `Map<K, List<T>>` döndürürken, `list.vr` içindeki bir
`&List` alır ve bir eşlem değil bir ilişkilendirme listesi olan
`List<(K, List<T>)>` döndürür. İstediğiniz dönüş türüne göre seçim yapın.

Veya elle:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

[Entry API'si](#the-entry-api) ile aynı sınırlama geçerlidir. Grubu `get_or`
ile okuyun, `push` yapın, ardından `insert` ile geri yazın.

## Sıralama {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // kararlı, yerinde
xs.sort_unstable();                   // daha hızlı, kararlı değil
xs.sort_by(|a, b| a.cmp(b));          // özel karşılaştırıcı
xs.sort_by_key(|x| key(x));           // T → K

// Yeni bir sıralı liste üret:
let ys = xs.sorted();                 // klonla + sırala

// BTreeMap/BTreeSet zaten sıralıdır — anahtar sırasıyla yinelenir.
for (k, v) in &btree_map { ... }
```

### En büyük K (Top-K) {#top-k}

En büyük K öğe için `BinaryHeap`, O(n log n) değil O(n log k) sürer:

```verum
// `BinaryHeap` zaten `top_k` ve `bottom_k` sunar; bu onun sahip olduğu
// biçimdir, yazmanın `Reverse` sarmalayıcısını göstermesi nedeniyle tutulmuştur.
// Gerçek kodda `heap.top_k(k)` kullanın.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` bir max-heap'i min-heap'e dönüştürür. `BinaryHeap` (varsayılan
olarak max) + `Reverse`, deyimsel top-K örüntüsüdür.

## Tekilleştirme {#deduplication}

```verum
// İlk görülme sırasını korur:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Sırasız benzersiz öğeler (karma Set sırayı korumaz):
let unique: Set<Int> = xs.iter().cloned().collect();

// Sıralı düzen:
xs.sort();
xs.dedup();                           // ardışık yinelemeleri kaldır

// Anahtara göre:
xs.dedup_by_key(|x| x.id);
```

## Kayan pencereler ve parçalar {#sliding-windows-and-chunks}

`List<T>` üzerinde `windows` ve `chunks`, hemen hesaplanan (eager) bir
`List<List<T>>` döndürür (`T: Clone` gerektirir). Dilimler (`&[T]`) üzerinde
ise `&[T]` üreten tembel `Windows<T>` ve `Chunks<T>` yineleyicileri döndürürler:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Küme işlemleri {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Dördü de doğrudan bir `Set<T>` döndürür — tembel bir görünüm değil,
// hemen oluşturulmuştur. Burada `.cloned().collect()` yapılacak bir yineleyici yoktur.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — baş ve son {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // döndür
d.rotate_right(3);
```

## BTreeMap — sıralı eşlem {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Sıralı yineleme ile sınırlı dilim (BTreeMap.range, yerleşik Range türlerinin
// henüz uygulamadığı RangeBounds<K> bekler):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 ve 2
}
```

**Sıralı yineleme** veya sıralı anahtar dolaşımı (`first_key_value`,
`last_key_value`, `keys`, `values`) gerektiğinde `BTreeMap` kullanın.
`Map` (karma tabanlı), düz anahtar araması için daha hızlıdır ancak
sırayı korumaz.

## Kapasite ve yeniden ayırma {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // 500 tane daha sığmasını sağla
xs.shrink_to_fit();                   // kullanılmayanı küçült
xs.shrink_to(100);                    // en az 100'e kadar küçült

let cap = xs.capacity();
let n = xs.len();
```

Son boyutu bildiğinizde önceden yer ayırmak, yeniden karmalama/yeniden
büyüme ek yükünü önler.

## Bellek yerleşimi notları {#memory-layout-notes}

[Anlamsal dürüstlük](/tr/docs/foundations/semantic-honesty) uyarınca:

- `List<T>` bitişik bir arabellek, bir halka arabellek veya bir ip (rope)
  olabilir — profil güdümlü iyileştirme ile seçilir. Belirli bir yerleşime
  güvenmeyin.
- `Map<K, V>` Swiss-table, B-tree veya mükemmel karma olabilir.
- `Set<T>` arka planda `Map<T, ()>`'dir.
- `Deque<T>` ve `BinaryHeap<T>` adlarıyla kendi uygulamalarına bağlıdır.

`with [...]` yan tümcesi **yetenek (capability)** daraltmasıdır — bir değerin
nasıl yerleştirildiğini değil, ne için kullanılabileceğini daraltır (`Read`,
`Write`, `Network`, `FileSystem` veya kendi adlandırdığınız bir yetenek):

```verum
type ReadOnlyLog is List<Text> with [Read];
```

**Belirli** bir yerleşim için anlamsal türler üzerinde bir ayar düğmesi
yoktur. Bayt yönelimli FFI için
[paketlenmiş bayt-arabelleği kurulumunu](../language/types.md#byte-buffers-and-ffi)
kullanın: `[Byte; 64]` gibi bir tür tek başına rastgele bir döndürülen
değerin depolama yerleşimini garanti etmez. `@repr(C)` bir kaydın alan
sırasını FFI için sabitler. Desteklenen
[diziden listeye dönüş dönüştürmesi](../language/types.md#returning-an-array-as-a-list)
liste depolaması ayırır ve öğeleri kopyalar; sonucu bitişik ham baytların
vaadi değildir.

## Dikkat edilmesi gerekenler {#pitfalls}

### `xs.remove(i)` O(n)'dir {#xs-remove-i-is-o-n}

Sonraki her öğeyi kaydırır. Sırayı korumayan O(1) silme için
`.swap_remove(i)` kullanın.

### `map[key]` eksik olduğunda panik oluşturur {#map-key-panics-on-missing}

Üretim kodunda `map[key]` yerine `.get(key)` ve `match`/`?` kullanın.

### Yineleyici geçersiz kılınması {#iterator-invalidation}

Bir `List`/`Map` üzerinde değişiklik yapmak ona yapılan ödünç almaları
geçersiz kılar:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // DERLEME HATASI: &xs etkin
```

Ödünç almayı kapsam dışına taşıyın veya yeniden yapılandırın.

### Okumak için koleksiyonu `clone()` etmeyin {#don-t-clone-a-collection-to-read}

```verum
// Yanlış — tüm koleksiyonu klonlar:
for x in xs.clone() { ... }

// Doğru:
for x in &xs { ... }
```

## Ayrıca bakınız {#see-also}

- **[`stdlib/collections`](/tr/docs/stdlib/collections)** — normatif
  API başvurusu.
- **[`stdlib/base`](/tr/docs/stdlib/base)** — `Iterator`, bağdaştırıcılar.
- **[language/types](/tr/docs/language/types)** — tür gramerinde
  koleksiyon türleri.
- **[Üreteçler (Comprehensions)](/tr/docs/language/comprehensions)** — liste/eşlem/küme
  üreteçleri.
- **[Jenerikler](/tr/docs/language/generics)** — koleksiyon öğe türleri
  üzerinde parametrelendirme.
