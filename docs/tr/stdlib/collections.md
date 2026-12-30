---
sidebar_position: 2
title: Koleksiyonlar
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — anlam bakımından dürüst tüm koleksiyonlar."
status: partial
status_detail: "Yorumlayıcı uyumluluk paketleri 21 core.collections alt modülünün tamamını kapsar: LruCache (complete) ile List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind ve Graph (partial); yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/tr/docs/stdlib/collections"
---

# `core.collections` — Listeler, Eşlemler, Kümeler, Çift Uçlu Kuyruklar {#core-collections-lists-maps-sets-deques}

`core/rings.toml` içinde iki bağımlılık halkasına yayılan anlam bakımından dürüst veri yapıları:
`collections.{list, map, set, slice}` **Halka 0 (`primitive`)** içinde yaşarken (`List`, `Map` ve `Set`, `core.prelude` tarafından otomatik olarak yeniden dışa aktarılır), `core.collections` şemsiyesi ve kalan tüm yapılar (çift uçlu kuyruklar, çoklu kümeler, yığınlar, B-ağaçları, önbellekler, olasılıksal özetler, trie yapıları, çizgeler, ayrık-küme ormanları ve ağırlıklı örnekleme) **Halka 2 (`data`)** içinde yer alır.

### Kapsayıcı seçimi {#choosing-a-container}

| Kapsayıcı | Sıralama | Arama | Ekleme / İtme | En iyi kullanım alanı |
|---|---|---|---|---|
| `List<T>` | Ekleme / dizin | Dizinle `O(1)` | Amortize `O(1)` itme | Varsayılan dinamik dizi (`core.prelude`) |
| `Deque<T>` | Ekleme / halka | Dizinle `O(1)` | İki uçta `O(1)` | FIFO kuyrukları, kayan pencereler, iş listeleri |
| `Map<K, V>` | Sırasız (hash) | Ortalama `O(1)` | Ortalama `O(1)` | Hızlı anahtar-değer araması (`core.prelude`) |
| `BTreeMap<K, V>` | `K: Ord` ile sıralı | `O(log n)` | `O(log n)` | Aralık taramaları, deterministik sıralı yineleme |
| `Set<T>` | Sırasız (hash) | Ortalama `O(1)` | Ortalama `O(1)` | Tekilleştirme ve üyelik sınamaları (`core.prelude`) |
| `BTreeSet<T>` | `T: Ord` ile sıralı | `O(log n)` | `O(log n)` | Sıralı benzersiz kümeler ve min/maks sorguları |
| `BinaryHeap<T>` | Maks-yığın (min için `Reverse<T>`) | `O(1)` tepeye bakma | `O(log n)` | Öncelik kuyrukları, zamanlayıcılar, Dijkstra |
| `LruCache<K, V>` | Son kullanım sırası | `O(1)` | Çıkarma ile `O(1)` | Sabit kapasiteli sınırlı önbellekler |

## Hızlı başlangıç {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map ve Set core.prelude üzerinden kullanılabilir; diğer yapıları açıkça bağlayın.
    let mut scores: Map<Text, Int> = Map.new();
    scores.insert("alice".clone(), 95);
    assert_eq(scores.get(&"alice".clone()), Maybe.Some(95));

    let mut queue: Deque<Int> = Deque.new();
    queue.push_back(10);
    queue.push_back(20);
    assert_eq(queue.pop_front(), Maybe.Some(10));

    let mut heap: BinaryHeap<Int> = BinaryHeap.from_list([3, 9, 1]);
    assert_eq(heap.pop(), Maybe.Some(9));
}
```

### İçe aktarma (mount) özet tablosu — kök yeniden dışa aktarımları ve alt modül bağlantıları {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` temel kapsayıcıları ve çeşitli özetleri `core.collections` kökünde yeniden dışa aktarırken, özelleşmiş yapılar tanımlandıkları alt modülden bağlanmalıdır:

| İçe aktarma yüzeyi | Kullanılabilir öğeler |
|---|---|
| `core.prelude` *(otomatik)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(kök yeniden dışa aktarımları)* | `List` (+ yineleyiciler, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, yineleyiciler, `map`), `Set` (+ yineleyiciler, `set`), `Multiset` (+ yineleyiciler), `Deque` (+ yineleyiciler, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ girdiler, yineleyiciler, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, sabitler `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Alt modül bağlantısı gerekli** *(kökte yeniden dışa aktarılmaz)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Modül durumu {#module-status}

Her `core.collections.*` modülü, uyumluluk paketi kapsamında neyi kapsadığını
bilmeniz için açık bir uyumluluk durumu taşır. Bu durum, modülün API yüzeyinin
hem `verum test --interp` (Katman 0 VBC (Verum bayt kodu) yorumlayıcısı) hem de
`verum test --aot` (Katman 1 LLVM AOT) altında `core-tests/collections/<module>/`
tarafından sınanan doğruluk tablosudur.

:::note{title="Arka uç kapsamı"}

Modül durumları uyumluluk kapsamını kaydeder; tüm koleksiyon işlemlerinin
yorumlayıcı ve yerel yürütme arasında uyuştuğunun garantisi değildir. Modül
bazındaki denetimler farklı alt kümeleri kapsar; bir yürütme modu seçerken
API'ye özgü arka uç sınırlamalarını kullanın.

**Bilinen sınırlama:** Yerel `List<Byte>` tahsisi, küçültme ve yeniden
büyütme (shrink-and-regrow) yolunda geçersiz bir tanıtıcı döndürebilir. Bu yol
doğrulanana kadar üretimde yerel bayt listesi yeniden boyutlandırmasına
güvenmeyin. Boş ve boş olmayan `List<Byte>` ve `List<Int>` küçültme, ekleme
(`push`), yer ayırma (`reserve`) ve değer koruma denetimleri yorumlayıcı
altında geçer. Bu sonuçlar yalnızca o işlemleri kapsar; her `List` yöntemini
veya başka bir koleksiyonu kapsamaz.

:::

| Durum | Anlam |
|---|---|
| **complete** | **stable** durumunun gerektirdiği her şey ve buna ek olarak uyumluluk envanterinin en üst düzey işareti için belirlediği kapsam çıtası: özellik testleriyle sabitlenmiş cebirsel yasalar, doğrulanmış standart kütüphane çapraz tümleşimi ve modülün denetim bulgularının çözüme kavuşturulmuş veya yönlendirilmiş olması. Tamamlanma ayrıca hem yorumlayıcıda hem de yerel AOT arka ucunda uçtan uca denetimler gerektirir; tek başına **stable** bunu ima etmez. |
| **stable** | Kapsanan test paketi yorumlayıcı altında geçer. Yerel kapsam ayrıca belirtilmelidir; bu durum arka uç denkliğini tesis etmez. Bkz. [ortak durum kuralı](./status-convention.md#status-keywords). |
| **partial** | API'nin yalnızca bir alt kümesi uyumluluk kapsamına sahiptir. Kullanmadan önce arka uca özgü sınırlamalara başvurun; tek başına geçen veya yoksayılmamış bir test üretim güvenliği garantisi değildir. |
| **regression-only** | Modül, üst düzey standart kütüphane / dil düzeyindeki kusurlar nedeniyle kapılıdır. Genel API testleri devre dışı bırakılmıştır; yalnızca `@ignore` ile işaretlenmiş gerileme testleri kusur biçimlerini kilitler. Üretimde kullanmayın. |
| **undocumented** | Bu başvurudaki dokümantasyon yetkilidir ve modül `core-tests/` uyumluluk paketi üzerinden yönlendirilmez. Geçerli sayfa kaynağın en iyi çabayla alınmış bir anlık görüntüsüdür; çalışma zamanı davranışından sapabilir. |
| **unverified** | Uyumluluk paketi bu modüle karşı çalıştırılmamıştır; dolayısıyla satırındaki hiçbir şey bir ölçüm değildir. **undocumented** durumundan farklıdır: modül `core-tests/` içine yönlendirilmiştir, ancak bir sonuç talep etmeye başlayan canlılık denetiminden bu yana hiçbir sonuç kaydedilmemiştir. |

| Modül | Durum | Uyumluluk paketi |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — yorumlayıcı küçültme/yeniden büyütme ve yer ayırma denetimleri `Byte` ve `Int` değerlerini korur. Yerel bayt listesi tahsisi bu yolda hâlâ güvensizdir; yukarıdaki arka uç sınırlamasına bakın. Diğer yöntem kapsamı kısmi kalmaktadır. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — yorumlayıcı kapsamı arama, ekleme, silme ve `get_mut` aracılığıyla değiştirmeyi içerir. Girdi (`Entry`) işlemleri, yineleyici yardımcıları ve eşlem kopyalama eksik kalmaktadır. Bkz. [Map desteği](#map-support). Yerel kapsam yorumlayıcı sonuçlarıyla tesis edilmez. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — birim, özellik, tümleşim ve sabitlenmiş gerileme kapsamı. `Set.insert` `Bool` döndürür; `Set.union` ve `Set.intersection` CBGR referans iğnelerini otomatik olarak dereferans eder. |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — yapıcılar, ödünç alınmış sorgular, sayı cebiri ve kesintiye uğrayan tutma (`retain`) yorumlayıcıda geçer. Afin bir anahtarla yerel yinelemeli ekleme yanlış sayı bildirebilir. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — yorumlayıcı kapsamı sarma sınırında `get`, `get_mut`, `contains`, `clear` + yeniden doldurma, `with_capacity`, tekil uç durumları, tekrarlı `push_front`, boşalana kadar tüketip yeniden doldurma ve dönüşümlü ekleme/çıkarmayı içerir. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — oluşturma, her varyantta `push_pop` ve `replace`, `try_push`, tekiller, her iki sırada ekleme, yinelenenler, liste dönüşümleri, `clear` ve toplu boşaltma güvenli dizinli erişiciler kullanılarak kapsanmıştır. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — yorumlayıcı; birim, özellik, tümleşim ve gerileme paketleri genelinde ekleme, değiştirilebilir arama, silme, kök bölünmeleri, birleştirme ve kullanıcı tanımlı anahtarların sıralanmasını sınar. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — ödünç alınmış erişim, anahtara göre arama, afin elemanların kararlı sıralanması, ardışık parçalar (`chunks`) ve pencere ile bölme yineleyicilerinin ilk sonucu yorumlayıcıda kapsanmıştır. [Dilim yardımcıları](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — birim, özellik, tümleşim ve gerileme paketleri `--interp` altında geçer; kapasite sınırlaması, yenilik sırası güncellemeleri, tahliye, çakışmalar, istatistikler ve sahiplenilmiş değiştirme değerlerini kapsar. [Önbellekler](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — canlı değer ödünç alma, son tarih dolumu, temizleme ve kapasite tahliyesi birim, özellik, tümleşim ve gerileme paketleri genelinde yorumlayıcı altında geçer. [Önbellekler](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — yapıcılar, üyelik, sayaçlar, sıfırlama, `BloomFilter.try_new` ve hata varyantları kapsanmıştır. |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — yapıcılar, duyarlılık sabitleri, hata varyantı ve `merge` işleminin duyarlılık uyuşmazlığı durumu kapsanmıştır. |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — oluşturma ve hata cebiri kapsanmıştır. |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) yorumlayıcı altında doldurma, tekdüze değiştirme, sahiplik, sıfırlama ve akış sayısı sınırını kapsar. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — boş halka yüzeyi (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) kapsanmıştır; `add_node` tümleşimi uyumluluk paketinde kapsanmamıştır. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — izole köşeler, paralel kenarlar, öz-döngüler ve ödünç alınmış kenar listeleri yorumlayıcıda kapsanmıştır. [Çizge koleksiyonları](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — yönlü `Edge<V, L>` oluşturma, alan erişimi, `Clone` ve etiketsiz `UEdge<V>` takma adı yorumlayıcı altında kapsanmıştır. |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — birim, özellik, tümleşim ve gerileme paketleri `AliasError` varyantlarını ve örnekleyici üst verilerini kapsayarak yorumlayıcı altında geçer. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Çizge koleksiyonları](#graph-collections) yorumlayıcı altında kapsanan bağımlılık sırasını, çakışmaları, yinelenen kenarları, döngüleri ve tüketen gezinmeyi açıklar. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — tam arama, ön ek sıralama, boş anahtarlar ve afin değer sahipliği yorumlayıcıda kapsanmıştır. [Bayt trie](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — yol sıkıştırma ve çakışma işlemeli yoğun (`UnionFindInt`) ve jenerik (`UnionFind<T>`) ayrık-küme ormanları yorumlayıcı altında kapsanmıştır. [Ayrık küme birleşimi](#unionfindint-and-unionfind-disjoint-set-union) |

### Bayt trie {#byte-trie}

`Trie<V>` boş anahtar da dahil olmak üzere keyfi bayt dilimlerini kabul eder. `insert`
tam bir eşleşme için önceki değeri döndürür. `remove` bu değeri çağırana aktarır
ve daha uzun anahtarları erişilebilir tutar. Her iki işlem de `Clone` olmayan
değerleri kabul eder. `contains` yalnızca tam bir anahtarı sınar.

`get`, `longest_prefix` ve `entries_with_prefix` sahiplenilmiş kopyalar döndürür
ve `V: Clone` gerektirir. En uzun ön ek araması geri dönüş olarak boş anahtarı
döndürebilir. Ön ek sıralama tam anahtarları belirtilmemiş sırada döndürür ve
derin dalları yinelemeli olarak gezer.

macOS arm64 üzerinde, 2048 baytlık liste destekli bir anahtarın eklenmesi,
sıralanması ve silinmesi yerel kodda çalışır. İlgili birkaç anahtar doldurulduktan
sonra yapılan bir en uzun ön ek araması hata verebilir. Yerel derleyici ayrıca
sabit boyutlu dizi anahtarlarını bayt dilimlerine dönüştürürken reddedebilir.

### Çizge koleksiyonları {#graph-collections}

#### Kenar sözlüğü (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph`, hem `core.collections.adjacency_list` hem de `core.math.graph` tarafından kullanılan paylaşılan yönlü kenar türlerini tanımlar. Doğrudan `mount core.collections.graph.{Edge, UEdge};` yoluyla bağlayın (`core.collections` üzerinde yeniden dışa aktarılmaz).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // etiketsiz yönlü kenar
```

`Edge<V, L>`, `V: Clone` ve `L: Clone` olduğunda `Clone` uygular.

#### `AdjacencyList<V, L>` ve `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` köşe ekleme sırasını korur. `add_edge` her iki uç noktayı
da kaydeder, paralel kenarları ekleme sırasıyla korur ve etiketi kenarın içine
taşır. İzole bir köşe için `out_edges_ref(&v)` boş bir listeyle `Some` döndürür.
Bilinmeyen bir köşe `None` verir. Kenar listeleri çizgeden ödünç alınmış olarak kalır.

`TopoGraph<N>` her farklı düğümü bir kez saklar. Düğümler `Hash + Eq` uygular.
Karmalar eşleştiğinde çizge anahtarları eşitlik açısından karşılaştırır.
Tekrarlanan kenarlar tek bir ön koşul olarak sayılır. Her hazır düğüm dalgası
köşe ekleme sırasını izler. Bir döngü, ön koşulları bir döngüye bağlı olan
düğümler dahil olmak üzere çözülmemiş düğümlerin sıfır tabanlı ekleme konumları
için `"node 0"` gibi etiketlerle `TopoError.Cycle` döndürür.

`toposort()` sahiplenilmiş kopyalar döndürür ve `N: Clone` gerektirir.
`append_sorted(&mut output)` çizgeyi tüketir ve özgün değerleri mevcut çıktı
ön ekinin ardından taşır. Bir döngü tüm çıktıyı değişmeden bırakır.

macOS üzerinde, paralel kenar etiketlerini denetleyen bir yerel istemci ve eşit
karmalara sahip kayıt anahtarlarını sıralayan bir diğer yerel istemci yorumlayıcıdan
farklı sonuçlar döndürebilir.

### Temel veri yapıları {#core-data-structures}

| Dosya | İçindekiler |
|---|---|
| `list.vr` | `List<T>` + bağdaştırıcılar (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (kesinlikle pozitif çokluklu karma torba) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, aralık yineleyicileri |
| `slice.vr` | dilim yardımcıları — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | çizge kenar sözlüğü — `Edge<V, L>`, `UEdge<V>` |

### Önbellekler + olasılıksal özetler {#caches-probabilistic-sketches}

| Dosya | İçindekiler |
|---|---|
| `lru.vr` | `LruCache<K,V>` — salt kapasite sınırlı LRU |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + girdi başına TTL |
| `bloom.vr` | `BloomFilter` — "X mevcut mu?" olasılıksal kümesi |
| `hyperloglog.vr` | `HyperLogLog` — "kaç tane farklı?" kardinalitesi |
| `count_min.vr` | `CountMinSketch` — "X ne sıklıkla görüldü?" frekansı |
| `reservoir.vr` | `Reservoir<T>` — Algorithm R tekdüze akış örneklemi |
| `consistent_hash.vr` | `ConsistentHashRing` — Ketama uyumlu dağılım |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — O(1) ağırlıklı örnekleme için Walker'ın takma ad yöntemi |

Her koleksiyon, eleman türleri için kullanılabilir olan protokolleri bildirir.
Örneğin `List<T>`, `IntoIterator` uygular ve `list.iter()`, hem `Iterator` hem de
`IntoIterator` uygulayan bir `ListIter<T>` döndürür. `core.collections` içindeki
her koleksiyon yineleyicisi — `DequeIter<T>`, `DequeIntoIter<T>`, `MapIter<K, V>`,
`MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`, `MultisetIter<T>` ve
`MultisetDistinctIter<T>` dahil — `IntoIterator` uygular; böylece `.iter()`,
`.into_iter()` veya `.values_mut()` tarafından döndürülen herhangi bir yineleyici
doğrudan `for` döngülerinde çalışır. Bir `Set<T>`, yineleme için `T: Hash + Eq` gerektirir.
Koleksiyon bölümleri klonlama, karşılaştırma ve karma alma için sınırları verir.
Eşitliği ekleme sırasını yoksayıyorsa, eşit koleksiyonlar ekleme sıraları farklı
olsa bile aynı karmayı üretmelidir.

---

## `List<T>` — dinamik dizi {#list-dynamic-array}

### Sahiplenilmiş depolama ve ödünç alınmış elemanlar {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` ve `Deque<T>` kendi destekleyici depolamalarının
sahibidir. Tahsis işaretçileri tek başlarına sahiplenilmiş bir sonucun çağıranın
yerel değişkenlerini ödünç almasına neden olmaz. Derleyici bu depolamayı gerçek
eleman, anahtar veya değer türlerinin taşıdığı referanslardan ayırt eder: `List<Int>`
döndürmek, elemanları hâlâ başka değerleri ödünç alan `List<&Int>` döndürmekten
farklıdır. İç içe kayıtlar ve tür takma adları bu ayrımı korur.

Tahsise sahip olmak, içine açılan bir görünümün yaşam süresini uzatmaz.
Bir koleksiyonun içine referans döndüren bir geri çağırma koleksiyonun yaşam
süresini korumalıdır ve referanslardan oluşan bir koleksiyon gönderme yaptığı
değerlerden daha uzun yaşayamaz. Bildirimler derlenmiş bir `cog` üzerinden
geldiğinde de aynı kurallar geçerlidir. Aynı kısa ada sahip kullanıcı tanımlı bir
tür, standart bir koleksiyonun depolama sözleşmesini miras almaz.

### İşlemler {#operations}

Sona ekleme veya sondan çıkarma amortize O(1) zaman alır. Dizinleme O(1)
alır. Ortaya ekleme sonraki elemanlar taşındığı için O(n) alır.

| İşlem | Eleman gereksinimleri | Sonuç |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Her elemanı biçimlendirir ve bitişik elemanların arasına ayırıcıyı ekler. Boş bir liste boş metin üretir. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Klonlanmış elemanları `T.zero()` ile başlayarak soldan sağa toplar. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Klonlanmış elemanları `T.one()` ile başlayarak soldan sağa çarpar. |
| `rows.flatten()` | `T: Clone` ile `List<List<T>>` | Her satırın klonlanmış elemanlarını sırayla içeren yeni bir `List<T>` döndürür. Boş satırlar eleman katkısı yapmaz. |

### Oluşturma {#construction}

| İşlem | Sonuç |
| --- | --- |
| `List.new()` | Boş bir liste. Çevreleyen bir `List<T>` açıklaması eleman türünü sağlayabilir. |
| `List.with_capacity(n)` | İstenen elemanlar için yeri olan boş bir liste. Tahsis hatası panik fırlatır. |
| `List<T>.try_with_capacity(n)` | Bir `Result<List<T>, AllocError>`. Negatif bir kapasite `AllocError.CapacityOverflow` verir. |
| `List.from(array)` | Sahiplenilmiş bir dizinin elemanlarını kaynak sırasıyla bir listeye aktarır. |
| `List.from_slice(slice)` | Ödünç alınmış bir dilimin elemanlarını bir listeye klonlar. |

Afin değerler içeren bir dizi `List.from` tarafından tüketilir. Elemanları
klonlamak ve özgün diziyi korumak için `List.from_slice(&values[..])` kullanın.
Bir liste ayrıca özgün değerlerine bağımsız özel referanslar da taşıyabilir.

```verum
fn update(first: &mut Int, second: &mut Int) {
    let loans: List<&mut Int> = List.from([first, second]);
    let mut increment: Int = 5;
    for target in loans {
        *target += increment;
        increment += 3;
    }
}
```

Başarılı bir yer ayırma uzunluğu değiştirmez. Bir liste referanslar saklıyorsa,
arabelleğini büyütmek bunların gönderme yaptığı değerleri korur. Bir eleman
yuvasının ödünç alınması, arabelleği yeniden konumlandırabilen bir işlemden önce
sona ermelidir. Özelleşmiş yapıcı, eleman türü bir referans olduğunda da dahil
olmak üzere doğrudan bir `match` ifadesinde görünebilir.

`[1, 2, 3]` bir dizi sabiti oluşturur. `[0; 10]` elemanını on kez tekrarlar.
Dizi sabiti oluşturma, kanonik koleksiyon bildirimini ve desteklenen oluşturma
işlemini kullanır. `List` adlı bir kullanıcı türü, jenerik tür argümanları veya
yalnızca bir `ArrayCoercible` işaretleyicisi bu işlemi kazandırmaz.

`List<T>` döndüren bir işlev veya kapanış, doğrudan üretilen paketlenmiş bir
sayısal diziyi büyümeyi destekleyen yeni bir listeye kopyalayabilir. Bu dönüşümün
[belirli dönüş sınırı kısıtlamaları](../language/types.md#returning-an-array-as-a-list)
vardır; her dizi değerli ifadeye veya işlev argümanına uygulanmaz.

### Kapasite ve boyut {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` ve `Deque.len()`, kapsayıcı afin elemanlar tuttuğunda dahil
olmak üzere bir `pure fn` içinden çağrılabilir. Her ikisi de kapsayıcıyı ödünç
alır ve elemanlarını canlı bırakır.

### Erişim {#access}

| İşlem | Sonuç | Sınır dışı veya boş |
|---|---|---|
| `xs[i]` | `i` dizinindeki eleman | Panikler |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Bir elemanı yerinde düzenlemek için değiştirilebilir bir erişici kullanın.
Başarılı bir arama çağırana o yuvaya özel erişim verir. Ödünç almanın son
kullanımından sonra liste yeniden büyüyebilir veya taşınabilir. Negatif dizinler
de `None` döndürür.

```verum
mount core.collections.list.List;
mount core.base.maybe.Maybe;

fn main() {
    let mut xs: List<Int> = [10, 20, 30];
    match xs.get_mut(1) {
        Maybe.Some(item) => *item = *item + 3,
        Maybe.None => panic("eksik orta eleman"),
    };
    assert(xs[1] == 23);
}
```

### Ham işaretçiler {#raw-pointers}

`xs.as_ptr()` `*const T` döndürür. Özel erişimle `xs.as_mut_ptr()` `*mut T`
döndürür. Bir işaretçiyi kullanırken sahibini canlı ve tahsisi kararlı tutun.
Başlatılmış aralık `xs.len()` eleman içerir. Sıfır kapasiteli bir liste boş
(null) işaretçi döndürebilir.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` ve bildirilmiş `List<Byte>`
hedefi olan sabitler ardışık baytlar depolar. Jenerik kod, eleman türü `Byte`
olarak çözümlendiğinde aynı yerleşimi alır. Bu listeler yabancı bir işleve
ham bayt aralığı sağlayabilir.

Bir konak tarafından sağlanan veya bayt kodundan yüklenen bir liste, her baytı
daha geniş bir değer yuvasında tutabilir. Her iki işaretçi yöntemi de çok
elemanlı bir aralık vermeden önce adımı (`stride`) denetler. Dizinleme, yineleme
ve ödünç alınmış dilimler bu daha geniş yuvalarla da çalışır. Böyle bir listeden
ardışık baytlar elde etmek için paketlenmiş bir sahip oluşturun ve elemanları kopyalayın.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Value-yuvası destekli `List<Int>` ve `Deque<Int>` tahsisleri için, `as_ptr()`
ve `as_mut_ptr()` aracılığıyla yapılan 8 baytlık ham okumalar ve yazmalar
(`ptr_read`, `ptr_write`), Verum'un Value-yuvası temsilinin tutarlı biçimde
çözümlenmesi, kodlanması ve destek geri verilmeden önce iptal edilmesi için
dışa aktarılan yığın desteğini Katman 0 ve Katman 1 arasında izler. Ham
tahsisler, paketlenmiş `List<Byte>` ve yabancı arabellekler düz makine sözcüğü
semantiğini korur; yabancı API'ler yine de kendi açık skaler veya kayıt
yerleşimlerini gerektirir.

### Değiştirme {#mutation}

| | |
|---|---|
| `xs.push(value)` | Sona bir eleman ekler. |
| `xs.try_push(value) -> Result<(), AllocError>` | Büyüme hatasında ayırıcı hatasını döndürür ve mevcut elemanları ile kapasiteyi korur. Reddedilen değer düşürülür (`drop`). |
| `xs.pop() -> Maybe<T>` | Son elemanı dışarı taşır. |
| `xs.pop_front() -> Maybe<T>` | İlk elemanı dışarı taşır. Boş bir liste `None` döndürür. |
| `xs.append(&mut other)` | Tüm elemanları sırayla sona taşır. Boşaltılan liste kapasitesini korur. |
| `xs.split_off(at) -> List<T>` | `at` konumundan başlayan son eki yeni bir listeye taşır. |
| `xs.extract_if(predicate) -> List<T>` | Eşleşen elemanları yeni bir listeye taşır. Her iki liste de özgün sırasını korur. Yüklem paniklerse, kaynak liste tüm elemanlarını korur. |
| `xs.insert(index, value)` | Değeri listeye taşır ve sonraki elemanları bir konum sağa kaydırır. |
| `xs.remove(index) -> T` | Saklanan elemanı dışarı taşır ve sonraki elemanları sola kaydırır. Döndürülen değerin taşıdığı referanslar hâlâ özgün gönderme yapılan değerlerini ödünç alır. |
| `xs.swap_remove(index) -> T` | `index` konumundaki elemanı dışarı taşır ve boşluğu O(1) sürede son elemanla doldurur. |
| `xs.swap(i, j)` | İki elemanı yerinde takas eder. Eşit dizinler listeyi değişmeden bırakır. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | bir yineleyiciden genişletir |
| `xs.retain(\|x\| pred(x))` | yalnızca eşleşen elemanları tutar |
| `xs.dedup()` | ardışık yinelenenleri kaldırır (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | T: Ord |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | T: Ord, daha hızlı, kararlı değil |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Değeri (`&T`) ödünç alır ve eleman başına bir kez klonlar. `T: Clone` gerektirir. |
| `xs.fill_with(\|\| make())` | Üreteci eleman başına bir kez çağırır. Boş bir liste sıfır çağrı yapar. |
| `xs.resize(new_len, value)` | T: Clone |

Hem `swap` hem de `swap_remove` sınır dışı bir dizinde panikler. `@noescape &mut self`
alıcıları, listenin özel ödünç alınmasını çağrıyla sınırlar. Bir `List<&Int>`
içinden bir eleman çıkarırsanız, döndürülen referans hâlâ özgün tamsayıyı
ödünç alır.

### Dilimleme {#slicing}

```verum
xs[a..b]              // sınır dışı aralıkta panikler
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

`T: Clone` için `xs.take(n)`, `xs.skip(n)` ve `xs.slice(start, end)` her biri
bağımsız olarak sahiplenilmiş bir `List<T>` döndürür. Seçilen her konum için
elemanın `clone()` yöntemini kaynak sırasıyla bir kez çağırırlar. Boş bir sonuç
hiçbir eleman yöntemi çağırmaz. `slice` işleminin iki sınırı listeye kırpılır
ve bitiş dışlayıcıdır.

### Yineleme {#iteration}

```verum
xs.iter()                 // ListIter<T>      tembel, Item = &T
xs.iter_mut()             // ListIterMut<T>   tembel, Item = &mut T
xs.into_iter()            // IntoList<T>      tembel, Item = T; xs'i tüketir
xs.drain(start, end)      // Drain<T> kaldırılan aralığa sahip olur, Item = T

xs.chunks(n)              // List<List<T>>    SOMUTLAŞTIRILMIŞ
xs.chunks_exact(n)        // List<List<T>>    SOMUTLAŞTIRILMIŞ, kalan ATILIR
xs.chunks_exact_remainder(n)  // List<T>      chunks_exact'in attığı kısım
xs.windows(n)             // List<List<T>>    SOMUTLAŞTIRILMIŞ
xs.enumerate()            // List<(Int, T)>   SOMUTLAŞTIRILMIŞ
```

Sahiplenici bir liste yineleyicisi elemanlarını taşır. Bir `List<(Int, &Int)>`
için her çift özgün tamsayıya referansını korur. Bu çiftleri toplamak, her iki
referansı da özgün sıralarıyla korur.

:::caution{title="Bunların bazıları elemanlar yerine yığın adresleri döndürür"}
Katman 0'da `[1, 2, 3, 4]` üzerinde denetlenmiştir ve ayrım tahmin
edeceğiniz yerde değildir:

| Doğru yanıt verenler | İşaretçilerle veya daha kötüsüyle yanıt verenler |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` yığından ilgisiz bir dizge okuyor. Uzunluklar ve ayırıcılar
baştan sona doğru, ki bu da bir duman testinde bunun gözden kaçabilmesinin
nedenidir: yalnızca ELEMANLAR yanlıştır.

**Ayrımın tam burada oluşmasının nedeni.** `List<T>` yapısı `{ len: Int, cap: Int, ptr: *mut T }` olarak bildirilse de doğrudan ham işaretçi alanından dizinleme yapan Katman-0 VBC standart kütüphane gövdeleri elemanları yine de yanlış çözümleyebilir; buna karşın doğru yanıt veren yöntemler yorumlayıcı tarafından yerel olarak araya girilerek yakalandığı (intercept) için gövdeleri hiç çalışmaz. İşaretçiye dokunan 96 yönteme karşı bu şekilde yakalanan 41 yöntem vardır.

Bu düzeltilene kadar yukarıdaki yakalanan yazılışları tercih edin ve
güvendiğiniz liste döndüren her yöntemi bir kez yazdırarak denetleyin.
:::

`xs.drain(start, end)` yarı açık aralığı hemen kaldırır. Kaldırılan elemanları
her iki uçtan tüketilirken liste kullanılabilir. Yineleyiciyi düşürmek kalan her
elemanı bir kez serbest bırakır. Her iki sınır da `0 <= start <= end <= xs.len()`
koşulunu sağlamalıdır. Boş bir aralık listeyi sağlam bırakır.

**Alt grup bellek tahsisi yapar.** `List`, `Iterator` uygulamaz — `chunks`,
`windows` ve `enumerate` doğrudan `List` üzerindeki yöntemlerdir ve her biri
döndürmeden önce tüm sonucu oluşturur; bu nedenle bir milyon elemanlı bir
listedeki `xs.chunks(n)`, hepsini tüketseniz de tüketmeseniz de bir milyon
elemanlık parça tahsis eder. Tembel biçimler mevcuttur ve `Iterator` uygulayan
`iter()` üzerinden ulaşılır:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — tembel
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — tembel
xs.iter().enumerate()     // tembel
```

### Arama {#searching}

```verum
xs.contains(&value) -> Bool                    // T: Eq
xs.position(&value) -> Maybe<Int>              // T: Eq
xs.rposition(&value) -> Maybe<Int>             // T: Eq
xs.position_by(|x| pred(x)) -> Maybe<Int>
xs.binary_search(&value) -> Result<Int, Int>   // T: Ord
xs.binary_search_by(|probe| cmp)
xs.binary_search_by_key(&target, |x| key(x))
xs.partition_point(|x| pred(x)) -> Int
```

### Dönüşüm {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // yeni bir List içine klonla
```

### Örnek {#example}

```verum
let mut words = ["hello", "world", "verum"];
words.sort();
words.dedup();
for (i, w) in words.iter().enumerate() {
    print(f"{i}: {w}");
}

let counts: Map<Int, Int> = words.iter()
    .map(|w| w.len())
    .fold(Map.new(), |mut m, len| {
        *m.entry(len).or_insert(0) += 1;
        m
    });
```

### Tuzak — `swap_remove` sırayı bozar {#pitfall-swapremove-destroys-order}

`swap_remove(i)` son elemanla takas yaptığı için O(1) sürelidir. Sıra
önemliyse `remove(i)` (O(n)) kullanın.

---

## `Map<K, V>` — karma eşlem {#map-hash-map}

`K: Hash + Eq` ile karma eşlem.
[Kaynak gerçeklemesi](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
Robin Hood yoklaması kullanır; yorumlayıcı ayrı bir çalışma zamanı temsili
kullanır. Ortaya çıkan API sınırlamaları için bkz. [Map desteği](#map-support).

İki eşlem, ekleme sırasından bağımsız olarak aynı anahtarları içerdiğinde ve her
karşılık gelen değer eşit karşılaştırıldığında eşit kabul edilir. `V: PartialEq`
karşılaştırmayı destekler. `V: Eq` ek olarak eşleme yansımalı eşitlik verir.
Anahtarlar ve değerler `Debug` uygulamadan katılabilir.

Bu bölümdeki imzalar ve çağrı biçimleri bağımsız programlar değil, başvuru
alıntılarıdır. Tam bir arama örneği için
[koleksiyonlar tarif kitabına](/tr/docs/cookbook/collections#map-values-and-mutable-access)
bakın.

### Oluşturma {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Boyut {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Erişim {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // eksikse panikler
```

`get` anahtarını değer olarak alır ve `Maybe` içinde `V` döndürür; eşlemin
değer yuvasına bir referans döndürmez. Bu bir derin kopya vaadi değildir:
referanslar içeren değerler hâlâ başka nesnelerle takma ad paylaşabilir.
`get_mut` anahtarı ödünç alır ve mevcut olduğunda saklanan değere
değiştirilebilir bir referans döndürür. Bu referans üzerinden `*value`
değerini değiştirmek özgün eşlemi günceller.

Girdi eklemeden, silmeden veya temizlemeden, kapasite ayırmadan, küçültmeden
ya da tablosunu başka bir şekilde yeniden oluşturmadan önce eşlemi canlı tutun
ve döndürülen ödünç almayı sonlandırın. Bu işlemler yuvaları kaldırabilir veya
yeniden konumlandırabilir. Saklanan değeri `&mut V` üzerinden değiştirmek,
eşlemin yapısında eşzamanlı bir değişikliğe izin vermez. Bu bir geçerlilik
gereksinimidir; her bayat referans kullanımının tespit edildiği iddiası
değildir.

### Değiştirme {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // varsa eski değeri döndürür
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter (K, V) üretir
```

`m.insert_if_absent(key, value)` ile boş bir anahtar, yeni saklanan değere
değiştirilebilir bir referansla birlikte `Result.Ok` döndürür. Yinelenen bir
anahtar saklanan anahtarı ve değeri korur. Bu durumda `Result.Err` sağlanan
değeri çağırana geri döndürür. Girdileri silmeden veya kapasite ayırmadan
önce değiştirilebilir ödünç almayı sonlandırın.

### Map desteği {#map-support}

Odaklanmış yorumlayıcı denetimleri mevcut ve eksik anahtarları, `get_mut`
aracılığıyla skaler değiştirmeyi ve iç içe varyant değerleri içindeki
mutasyonu kapsar. Sonraki bir `get` değiştirilen girdiyi gözlemler. Bu,
eksiksiz `Map` desteği tesis etmez.

Kaynak yöntemleri ile çalışma zamanı temsili tek bir girdi yerleşimini
paylaşmaz: kaynak anahtar, değer, karma ve yoklama mesafesi içeren yuvalar
kullanırken yorumlayıcı anahtar/değer çiftleri depolar.

Girdi (`Entry`) API'si ve `get_key_value` ile `remove_entry` dahil kaynak
yerleşimine erişen diğer yöntemler eksik kalmaktadır. Hatalar boş eşlemlerle
sınırlı değildir. Başarılı bir `get`, bu yöntemlerin aynı tabloyu doğru
okuyabileceğini tesis etmez. Yineleyici yardımcıları ve eşlem kopyalamanın
da [açık kusurlar](#open-defects-in-collections) altında listelenen ayrı
sınırlamaları vardır.

Ekle-veya-güncelle kodu için `get` veya `get_or` ardından `insert` kullanın;
[tarif kitabı](../cookbook/collections.md#the-entry-api) bu örüntüyü gösterir.
Bu yorumlayıcı sonuçları yerel AOT desteğini, genel girdi-API desteğini veya
her ödünç alma geçersizleştirme kuralının uygulandığını tesis etmez.

### Girdi API'si — çift arama olmadan ekle-veya-güncelle {#entry-api-insert-or-update-without-double-lookup}

```verum
type MapEntry<K: Hash + Eq, V> is
    | Occupied(OccupiedEntry<K, V>)
    | Vacant(VacantEntry<K, V>);

m.entry(key) -> MapEntry<K, V>

entry.or_insert(default) -> &mut V
entry.or_insert_with(|| compute()) -> &mut V
entry.or_insert_with_key(|k| compute(k)) -> &mut V
entry.or_default() -> &mut V           // V: Default
entry.and_modify(|v| mutate(v)) -> MapEntry<K, V>
entry.key() -> &K

// Yalnızca Occupied üzerinde:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // eskiyi döndürür
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Yineleme {#iteration-1}

| Yöntem | Yineleyici | Öğe |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; eşlemi tüketir |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; girdileri tüketir |

Bir eşlem boşaltıcısı (`drain`) üzerinde `next()` her çağrıldığında dolu bir
anahtar ve değeri çağırana taşır. Boşaltıcıyı erken düşürmek kalan girdileri
düşürür. Boşalan eşlem sonraki eklemeler için kapasitesini korur.

`keys()` ve `values()` yineleyiciler döndürür. Bunları ilerletmek için `next()`
çağırın; tükenme `Maybe.None` döndürür. `keys_list()` ve `values_list()`
sahiplenilmiş değerleri listeler halinde toplar ve ilgili öğe türü için `Clone`
gerektirir. Bir anahtar veya değer yineleyicisi için `len()`, hâlâ erişilebilir
olan girdileri sayar. Başarılı bir `next()` bu sayıyı bir azaltır. Boş bir eşlem
üzerindeki yineleyicinin uzunluğu sıfırdır. Bu işlemler dolu ve boş eşlemler
için yorumlayıcı kapsamına sahiptir.

Yorumlayıcı her iki alanı da yerinde okur ve bu örnekte 76 hesaplar.
macOS üzerinde yerel program bir parçalama hatasıyla (segmentation fault)
sonlanır.

```verum
fn main() {
    let mut scores: Map<Int, Int> = Map.new();
    scores.insert(3, 7);
    scores.insert(5, 11);

    let mut entries = scores.iter();
    let mut total = 0;
    while let Maybe.Some((key, score)) = entries.next() {
        total += *key * *score;
    }
    assert(total == 76);
}
```

**Yineleme sırası BELİRTİLMEMİŞTİR.** `Map`, mezar taşlı (tombstone) açık
adresleme kullanır ve `resize` girdileri taşır; bu nedenle sıra, karmaların
ve ekleme geçmişinin bir işlevidir — örneğin `zebra, apple, mango, kiwi`
ekleyip anahtarları yinelemek `mango kiwi apple zebra` üretebilir.
`core/collections/map.vr` içinde aksini vaat eden hiçbir şey yoktur ve
aşağıdaki `Hash` gerçeklemesi de aynı nedenle bilinçli olarak sıradan
bağımsızdır. Bir sıraya gereksinim duyduğunuzda anahtarları sıralayın ve bir
testte `Map` yinelemesini asla bir sabitle karşılaştırmayın.

Paylaşılan yineleme sahipliği eşlemde tutar. Afin anahtarlar ve değerler,
birkaç anahtar aynı karmayı paylaştığında dahil olmak üzere döndürülen
referanslar aracılığıyla incelenebilir. `into_iter()` her anahtarın ve değerin
sahipliğini çağırana aktarır.

`iter_mut()` eşlemi özel olarak ödünç alır ve paylaşılan bir anahtar ile
değiştirilebilir bir değer üretir. Döndürülen değer üzerinden yapılan bir yazma
`get()` tarafından görülen girdiyi değiştirir. `values_mut()` yalnızca
değiştirilebilir değeri üretir. Yineleyicisi ve ödünç alınmış girdileri bitene
kadar eşlemi canlı tutun. `drain()` girdileri kaldırır ve sahiplenilmiş çiftler
üretir.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Girdi API'si taslakları {#entry-api-sketches}

Bu başvuru taslakları bildirilen girdi API'sini açıklar ve yukarıdaki
[yorumlayıcı sınırlamasını](#map-support) korur.

```verum
// sözcükleri say
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// anahtara göre grupla
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// ekle veya güncelle
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Tuzak — yinelerken değiştirme {#pitfall-mutating-while-iterating}

Yineleyicisi kullanımdayken eşleme ekleme, silme, temizleme veya yeniden
boyutlandırma yapmayın. Değişiklikleri toplayıp yinelemeden sonra uygulayın
veya `retain` kullanın.

---

## `Set<T>` — karma küme {#set-hash-set}

`T: Hash + Eq`.

### Oluşturma {#construction-2}

| Yapıcı | Sonuç |
|---|---|
| `Set.new()` | Boş bir küme |
| `Set.with_capacity(cap)` | En az `cap` eleman için yeri olan boş bir küme |
| `Set.from(values)` | Diziden gelen farklı değerleri içeren bir küme |

### Boyut ve erişim {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // saklanan değeri döndürür
```

`s.iter()` kümeyi ödünç alır ve öğe türü `&T`dir. Hem `s.into_iter()` hem de
`s.drain()` sahiplenilmiş elemanlar üretir. Yinelenen bir değer eklemek `false`
döndürür ve saklanan anahtarı korur. Elemanları `Clone` uygulayan bir kümeyi
klonlamak bağımsız bir küme üretir. macOS üzerinde, `Set<Text>` oluşturan ve
kopyalayan ya da özel yıkıcısı olan anahtarlar saklayan yerel programlar
yürütme sırasında sonlanabilir.

Bir küme boşaltıcısı (`drain`) kaldırılmış anahtarları atlar. Tükendikten
sonra `next()` için yapılan sonraki çağrılar `Maybe.None` döndürür.

`find(predicate)` gezinme sırasında eşleşen ilk anahtarla birlikte `Maybe.Some`
veya yüklem hiçbir anahtarla eşleşmediğinde `Maybe.None` döndürür. Döndürülen
referans kümeden saklanan anahtarı ödünç alır.

### Değiştirme {#mutation-2}

```verum
s.insert(value) -> Bool        // yeniyse true
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // kaldır + saklanan değeri döndür
s.replace(value) -> Maybe<T>   // mevcutsa değiştir
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` eksik bir anahtarı ekler ve `Maybe.None` döndürür. Eşit bir
anahtar için küme gelen anahtarı saklar ve önceki anahtarı `Maybe.Some` içinde
döndürür. `into_list()` kümeyi tüketir ve anahtarlarını belirtilmemiş sırada
döndürür. Liste saklanan her anahtarın sahipliğini korur. Her iki işlem de
`Hash` ve `Eq` uygulayan afin anahtarları kabul eder.

### Küme cebiri {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — bir yineleyici değil, YENİ bir küme
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Dördü de doğrudan bir `Set<T>` döndürür**, hemen oluşturulur — `union`,
`self` kümesini klonlar ve diğer tarafın elemanlarını ekler. Bunlar tembel
görünümler değildir, `.collect()` yapılacak bir şey yoktur ve `Set<T>` üzerinde
`.copied()` bulunmaz. Bu nedenle her biri `T: Clone` gerektirir.

`a.extend_from_set(&b)` anahtarları ekler ve kümeler eşit anahtarlar
içerdiğinde `a` içindeki temsilciyi korur. `a.remove_from_set(&b)` ortak
anahtarlarını kaldırır. `a.symmetric_difference_update(&b)` ortak anahtarları
kaldırır ve yalnızca `b` içinde bulunan anahtarları ekler. Her güncelleme
çağrı süresince kaynak kümeyi ödünç alır.

Yerinde kesişim `a.retain_from_set(&b)`, `a` kümesinin `b` içinde eşit
anahtarı olmayan her anahtarını kaldırır. Hayatta kalan her anahtar alıcı
kümedeki özgün değerini korur. Bu işlem afin anahtarları da kabul eder.

### Örnek {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Protokol gerçeklemeleri {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // sıradan bağımsız
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Ayrıca &Set<T> üzerinde küme işleçleri: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// ve yerinde BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

`Eq` ve `Hash` gerçeklemeleri sıradan bağımsızdır — aynı elemanlara sahip
ancak farklı ekleme sıralarına sahip iki küme eşit karşılaştırılır ve aynı
karmayı üretir. Gerçekleme alttaki `Map<T, ()>` yapısına devredilir; böylece
küme semantiği eşlemin sıradan bağımsız değişmezlerinden kendiliğinden ortaya
çıkar.

---

## `Multiset<T>` — çokluklu karma torba {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. `Set<T>`'nin genelleştirmesi: her eleman ≥ 1 olan bir tamsayı
**çokluk** (multiplicity) taşır. Zaten mevcut bir değeri eklemek → çokluğu
artırır; kaldırmak → azaltır; sıfıra ulaşmak girdiyi çıkarır.

Tam olarak `Set<T>`'nin `Map<T, ()>` ile desteklenmesi gibi `Map<T, Int>` ile
desteklenir — aynı Robin-Hood karması, aynı amortize O(1) eleman başı işlemler.

### İki ayrı boyut {#two-distinct-sizes}

Çoklu kümelerin (Multiset) her ikisi de dışa açılan iki doğal "boyut" kavramı vardır:

| Yöntem | Döndürdüğü | Maliyet |
|---|---|---|
| `distinct_len()` | benzersiz eleman sayısı (= \|destek\|) | O(1) |
| `cardinality()` | çoklukların toplamı (Σ sayılar) | O(1) — önbellekli |

Kullanımdan kaldırılmış `len()` seçimi zorlamak için **sağlanmaz** —
`Set.len()` tek bir yanıta sahiptir, `Multiset.len()` ise iki yanıta sahip
olurdu; çağıranı seçmeye zorlamak sessiz yanlış-boyut hatalarını önler.

### Oluşturma {#construction-3}

| Yapıcı | Davranış |
|---|---|
| `Multiset.new()` | Boş bir torba oluşturur. |
| `Multiset.with_capacity(cap)` | Farklı anahtarlar için kovaları önceden tahsis eder. |
| `Multiset.try_with_capacity(cap)` | Torbayı veya bir `AllocError` döndürür. Kapasite taşması istenen boyutu korur. |
| `Multiset.from(values)` | Bir anahtar dizisi alır ve her geçişi sayar. |
| `Multiset.from_counts(pairs)` | Anahtar ve sayı çiftlerinden oluşan bir dizi alır. Pozitif sayılar toplanır. Sıfır ve negatif sayılar hiçbir katkıda bulunmaz. |

Her iki dizi yapıcısı da anahtarlarının sahipliğini alır. Anahtarlar `Hash + Eq`
gerektirir. Ödünç alınmış aramalar ve silmeler `Clone` gerçeklemesi olmayan
anahtarlar için de çalışır.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Erişim {#access-2}

```verum
m.distinct_len() -> Int        // |destek|
m.cardinality()  -> Int        // Σ çokluklar
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // v'nin çokluğu (yoksa 0)
m.contains(&v) -> Bool         // count(v) > 0
```

### Değiştirme {#mutation-3}

```verum
m.insert(value)            -> Int      // yeni çokluğu döndürür
m.insert_n(value, n)       -> Int      // n kadar artır; n ≤ 0 etkisizdir
m.remove(&value)           -> Int      // 1 azalt; 0'da doygunlaşır
m.remove_n(&value, n)      -> Int      // n kadar azalt; doygunlaşır
m.remove_all(&value)       -> Int      // tamamen çıkar; çıkarılan sayıyı döndürür
m.clear()
m.retain(|v, count| pred(v, count))    // `cardinality` tutarlılığını korur
```

Hata döndürebilen karşılıklar (`try_insert`, `try_insert_n`, `try_reserve`),
büyüme sırasında paniklemek yerine `Result<_, AllocError>` döndürür.

### Cebirsel işlemler {#algebraic-operations}

(ℕ, +, max, min) üzerinde standart çoklu küme cebiri (Knuth TAOCP §4.6.3):

| İşlem | Eleman başına semantik | Gösterim |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (çoklu küme ayrık toplamı) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` çoklu küme tanımlarını izler
(sırasıyla her eleman çokluğu ≤, ≥, ortak destek yok).

### Yineleme {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — farklı + çokluk
m.distinct_iter()              // Iterator<&T>                  — yalnızca farklılar
m.to_list()       -> List<T>   // çokluğa göre genişlet (cardinality adet girdi)
m.to_count_list() -> List<(T, Int)>   // genişletme olmadan (eleman, sayı)
```

Her iki imleç de saklanan anahtarları ödünç verir. Cebir yöntemleriyle başka
bir sahiplenilmiş torba oluşturmak veya içeriğini `to_list` ya da `to_count_list`
ile genişletmek `T: Clone` gerektirir.

Bir `retain` yüklemi hata fırlatırsa, önceden reddedilen girdiler kaldırılmış
olarak kalır. Torba hayatta kalan anahtarların doğru toplam çokluğunu korur.

macOS üzerinde, halihazırda iki kez mevcut olan afin bir anahtarın üç
örneğini daha eklemek yerel bir yürütülebilir dosyada yanlış çokluk
döndürebilir. Yorumlayıcı beş döndürür.

### İstatistikler {#statistics}

```verum
m.mode() -> Maybe<&T>          // en büyük çokluğa sahip eleman (eşitlikler keyfi bozulur)
```

### Ne zaman Multiset, ne zaman Set seçilmeli {#when-to-choose-multiset-vs-set}

* **Set** — yalnızca kimlik / üyelik; "x mevcut mu?".
* **Multiset** — sıklık sayma; "x kaç kez ortaya çıktı?". İstatistiksel toplamalar, sayılarla tekilleştirme, MVCC torba semantiği, simpleks-çoklu küme yapıları, fraktal-holon alt-holon çoklu kümeleri.

### Protokol gerçeklemeleri {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // her eleman aynı çoklukta
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

Çoklu küme eşitliği yapısaldır — aynı destek, eleman başına aynı çokluk.
Aynı elemanlara sahip ancak farklı ekleme sıralarına sahip iki çoklu küme
eşit karşılaştırılır.

---

## `Deque<T>` — çift uçlu kuyruk {#deque-double-ended-queue}

Halka arabellek. Her iki uçta O(1) ekleme/çıkarma.

| Yapıcı | Davranış |
|---|---|
| `Deque.new()` | Boş bir çift uçlu kuyruk oluşturur. |
| `Deque.with_capacity(cap)` | En az `cap` eleman için önceden yer ayırır (tahsis hatasında panikler). |
| `Deque.try_with_capacity(cap)` | `Maybe<Deque<T>>` döndüren hata verebilir ön tahsis. |
| `Deque.from(list)` | Sahiplenilmiş bir `List<T>` içinden elemanları taşır (`From<List<T>>`). |
| `Deque.from_list(&list)` | Ödünç alınmış bir `List<T>` içinden elemanları klonlar (`T: Clone`). |
| `Deque.from_iter(iter)` | Herhangi bir `Iterator<Item = T>` tüketerek bir çift uçlu kuyruk oluşturur. |
| `deque(&[1, 2, 3])` | Bir dilimden (`T: Clone`) klonlayan kolaylık yardımcısı (`core.collections` üzerinde yeniden dışa aktarılır). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = ön
q[i]                      // sınır dışındaysa panikler
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>`; `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>` ve `Length` uygular.

FIFO (`push_back` + `pop_front`) veya LIFO (`push_back` + `pop_back`) olarak kullanın.

Bir `Deque<&Int>`'in önünden bir eleman çıkarmak saklanan referansı döndürür.
Gönderme yaptığı değer daha uzun yaşadığında bu referans çift uçlu kuyruktan
daha uzun yaşayabilir. Kuyruğa giren yerel bir tamsayıya referans döndürmek
reddedilir.

`Deque.from_iter(cursor)` imleci tüketir ve her öğeyi `next()` tarafından
döndürülen sırada sona ekler. Bir çift uçlu kuyruk imlecin dış değerlere tuttuğu
referansları saklayabilir. Tüketilen imlecin içine yönelik bir referans
depolamasından daha uzun yaşayacağından reddedilir.

`q.split_off(at)` son eki özgün sırasıyla yeni bir çift uçlu kuyruğa taşır.
İlk `at` eleman `q` içinde kalır. Bölme afin elemanları destekler ve `at`
negatifse veya `q.len()` değerini aşarsa panikler.

`q.truncate(n)` sondan fazla elemanları düşürür ve ayrılmış kapasiteyi korur.
Negatif bir uzunluk çift uçlu kuyruğu boşaltır.

`q.resize(n, &value)` eklenen eleman başına `value.clone()` yöntemini bir kez
çağırır. Küçültme elemanları sondan düşürür. `q.intersperse(&separator)`
elemanları yeni bir çift uçlu kuyruğa klonlar ve her çiftin arasına ayırıcının
bir klonunu ekler. Bir klon kaynağına referans tutabilir; bu nedenle ödünç
alınan örnek sonuçtaki bu tür herhangi bir referanstan daha uzun yaşamalıdır.

`q.fold(seed, step)` elemanları önden arkaya ziyaret eder. `step` işlevine
yapılan her çağrı önceki biriktiriciyi değer olarak alır ve geçerli elemanı
ödünç alır. Boş bir çift uçlu kuyruk başlangıç değerini (`seed`) döndürür.
Başlangıç değerinin taşıdığı, bir elemandan ödünç alınan veya geri çağırma
tarafından yakalanan referanslar özgün yaşam sürelerini korur.

`q.is_sorted()` bitişik elemanları mantıksal sırada karşılaştırır.
`is_sorted_by` işlevine geçirilen karşılaştırma işlevi ve `is_sorted_by_key`
işlevine geçirilen anahtar işlevi özgün elemanları ödünç alır. Bu işlemler
afin elemanlarla da çalışır.

`q.extract_if(predicate)` her elemanı önden arkaya ziyaret eder. Eşleşen
elemanları bir listeye taşır ve diğerlerini çift uçlu kuyrukta tutar. Her
ikisi de özgün sırasını korur. Yüklem hata fırlatırsa, her eleman özgün
yuvasında kalır.

`q.dedup()` her eşit değer dizisinde ilk elemanı tutar ve kaldırılan sayıyı
döndürür. `dedup_by` eşitlik testini sağlar ve `dedup_by_key` tutulan son
eleman ile geçerli elemanın anahtarlarını karşılaştırır. Bir karşılaştırma veya
anahtar işlevi hata fırlatırsa, çift uçlu kuyruk tüm özgün elemanlarını sırayla
korur.

---

## `BinaryHeap<T>` / `MinHeap<T>` — öncelik kuyruğu {#binaryheap-minheap-priority-queue}

Maks-yığın: `BinaryHeap<T>`. Min-yığın: `MinHeap<T>`. `T: Ord`.

```verum
let mut heap: BinaryHeap<Int> = BinaryHeap.new();
heap.push(8);
heap.push(5);
assert_eq(heap.push_pop(4), 8);
assert_eq(heap.replace(6).unwrap(), 5);
assert_eq(heap.pop().unwrap(), 6);
assert_eq(heap.pop().unwrap(), 4);
```

```verum
BinaryHeap.new()  BinaryHeap.with_capacity(cap)
BinaryHeap.from_list(list)   // O(n) sürede yığınlaştırma

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // sırasız boşaltma; HeapDrain
h.drain_sorted()          // yığın sırasıyla üretir; HeapDrainSorted
h.into_sorted_list() -> List<T>   // artan sırada; `to_list` yığın sırasını korur
h.iter()                  // sırasız
```

`push_pop(value)` yığın boşsa veya girdi geçerli en büyük değerden en az o
kadar yüksek sıralanıyorsa girdiyi döndürür. Aksi durumda eski en büyük değeri
döndürür ve girdiyi saklar. `replace(value)` her zaman girdiyi saklar ve
önceki en büyük değeri `Maybe<T>` olarak döndürür. Boş olmayan bir yığında
`PeekMut.replace(value)` korumayı tüketir ve doğrudan eski en büyük değeri
döndürür. Her üç işlem de döndürülen elemanın sahipliğini aktarır ve `Ord`
uygulayan afin değerleri kabul eder.

`BinaryHeap.from_list(items)` listeyi tüketir ve yığını doğrusal zamanda mevcut
tahsisinin içinde oluşturur. `into_sorted_list()` elemanları o tahsis içinde
artan sırada döndürür. Bu işlemler ve `heap.extract_if(predicate)` afin
değerler dahil elemanları taşır. Çıkarma işlemi tutulan elemanlar için yığın
sırasını geri yükler. Yüklem paniklerse, yığın tüm elemanlarını korur.

`BinaryHeap.from_iter(cursor)` öğeleri toplar ve doğrusal zamanda bir yığın
oluşturur. `extend` ve `try_extend` öğeleri mevcut yığına ekler. Eşit öğeler
çıkarılırken çokluklarını korur.

`heap.iter()` elemanları yığın sırasıyla ziyaret eder. Boş olmayan bir
maks-yığında `next()` için yapılan ilk çağrı en büyük elemanına bir referans
üretir. Referans yığını ödünç alır ve kendisini üreten yerel imleçten daha
uzun yaşayabilir.

`heap.top_k(k)` en büyük elemanları azalan sırada klonlar. `heap.bottom_k(k)`
en küçükleri artan sırada klonlar. Her ikisi de `k <= 0` olduğunda boş bir
liste döndürür ve yinelenenleri içerir.

```verum
let items: List<Int> = [4, 1, 5, 2, 5, 3];
let mut heap = BinaryHeap.from_list(items);
let high = heap.top_k(3);
assert_eq(high[0], 5);
assert_eq(high[2], 4);
let removed = heap.extract_if(|item: &Int| *item % 2 == 0);
assert_eq(removed.len(), 2);
assert_eq(heap.pop().unwrap(), 5);
```

### Sarmalama yoluyla min-yığın {#min-heap-via-wrapping}

"Özel anahtara göre en küçük" için değerleri `Reverse<T>` içine sarın:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Protokol gerçeklemeleri {#protocol-implementations-2}

| sınırlar | protokol | tür | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | elemanları öncelik sırasıyla karşılaştırır |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | elemanları artan sırada karmalar |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

Eşitlik ve karma alma elemanların konumlarını sıralar ve yığınları sağlam
bırakır. Aynı elemanlara ve çokluklara sahip yığınlar farklı ekleme sıraları
boyunca eşit karşılaştırılır ve aynı karmayı üretir.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — sıralı {#btreemap-btreeset-ordered}

Bir B-ağacı anahtarları `K: Ord` tarafından tanımlanan sırada tutar. Her düğüm
en fazla on bir anahtar tutar. Bir düğüm dolduğunda, ekleme işlemi onu böler ve
ortanca anahtarı ile değerini üst düğüme taşır.

Ekleme ve silme anahtarları ve değerleri taşır. Afin bir anahtar bir `Ord`
gerçeklemesine gereksinim duyar ve değer de afin olabilir. Eşit bir anahtar
saklanan değeri değiştirir. `insert` önceki değeri `Maybe.Some` içinde
döndürür ve girdi sayısını korur. Yeni bir anahtar eklemek `Maybe.None`
döndürür. `get(&key)` aynı sıralamayı kullanır ve anahtar yoksa `Maybe.None`
döndürür.

`get_mut(&key)` mevcut bir anahtar için değere değiştirilebilir bir referans
döndürür. Ödünç alınan değeri değiştirmek girdiyi yerinde günceller.
`remove_entry(&key)` anahtarı argümana eşit karşılaştırılan girdiyi kaldırır.
Döndürülen çift saklanan anahtarı ve değerini içerir. Her iki işlem de anahtar
yoksa `Maybe.None` döndürür. `pop_first()` en küçük girdiyi, `pop_last()` ise
en büyük girdiyi kaldırır.

`iter_mut()` girdileri anahtar sırasıyla ziyaret eder. Her çift paylaşılan
anahtarını ve değiştirilebilir değerini aynı ağaç düğümünden ödünç alır.
Değeri güncellemek, anahtar yalnızca alanlarından birine göre sıralandığında
dahil olmak üzere sonraki bir `get` üzerinden görünür olur.

`keys_list()` anahtarları klonlar, `values_list()` değerleri klonlar ve
`to_entries()` her çiftin her iki alanını da klonlar. Üç liste de anahtarların
sıralamasını izler. Bir klon saklanan girdinin bir alanını ödünç alabilir. Bu
referans kullanımdayken ağaç canlı kalmalıdır.

`filter` ve `partition` yüklemi anahtar sırasıyla girdi başına bir kez çağırır.
Filtreleme yalnızca yüklemi geçen girdileri klonlar. `fold` girdileri aynı
sırada ziyaret eder. Eşlenen bir değer özgün girdinin bir alanını ödünç
alabilir. Bu alanı kullanırken ağacı canlı tutun.

`into_iter()` ağacı tüketir ve saklanan girdilerini anahtar sırasıyla üretir.
Bir eşlem `(K, V)`, bir küme ise `T` üretir. Yineleyiciyi düşürmek kalan
girdilerini düşürür. Saklanan bir referans gönderme yaptığı değer canlı olduğu
sürece kullanılabilir kalır. Girdileri ödünç almak ve ağacı sonraki işlemler
için tutmak üzere `iter()` kullanın.

`drain()` eşlemi boşaltır ve saklanan anahtar-değer çiftlerini anahtar sırasıyla
üretir. Boşaltma yineleyicisi hâlâ kullanımdayken eşlem yeni girdiler kabul
edebilir. `into_keys()` ve `into_values()` eşlemi tüketir ve saklanan
anahtarları veya değerleri aynı sırada döndürür. `destination.append(&mut source)`
girdileri hedefe taşır ve kaynağı boşaltır. Eşit anahtarlar için hedef
saklanan anahtarını korur ve değeri kaynaktan alır.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Burada `previous` değeri `Maybe.Some(34)`, `current` değeri `Maybe.Some(73)` ve
`prices.len()` değeri `1` olur.

### Ortak işlemler (hem BTreeMap hem BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove`, `T: Clone` gerektirir |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` ayrıca `.get_mut(&k) -> Maybe<&mut V>` sağlar |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | artan sırada sıralı |
| `.keys() / .values() / .values_mut()` | yalnızca eşlem |
| `.into_iter()` | ağacı tüketir ve sahiplenilmiş girdiler üretir |
| `.drain()` | tüm girdileri boşalt (eşlemde `K: Clone, V: Clone`; kümede `T: Clone`) |
| `.retain(\|k, v\| pred) / \|v\| pred` | tutulan anahtarlar/değerler için `Clone` gerektirir |
| `.clear()` |  |

### Sıralı işlemler {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // en küçük
m.last_key_value()  -> Maybe<(&K, &V)>    // en büyük
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // aralıkta yineleyici (paylaşılan referanslar)
m.iter_mut()  m.values_mut()     // değiştirilebilir yineleme tüm eşlem üzerinedir
m.split_off(&key) -> BTreeMap<K,V>   // iki yarıya böl (K: Clone, V: Clone)
```

### Girdi API'si {#entry-api}

`Map` girdi API'si ile aynı biçim (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`); `BTreeEntry` değiştirme yöntemlerinde
`where K: Clone, V: Clone` kısıtı bulunur.

### Örnek — pencereli metrikler {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … doldur …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Seçim rehberi {#choice-guide}

| Gereksinim | Kullanılacak tür |
|---|---|
| anahtar arama, herhangi bir sıra | `Map<K,V>` (karma) |
| anahtar arama **+** sıralı yineleme | `BTreeMap<K,V>` |
| küme üyeliği, herhangi bir sıra | `Set<T>` |
| küme üyeliği **+** sıralı yineleme / aralık sorguları | `BTreeSet<T>` |
| FIFO/LIFO kuyruğu | `Deque<T>` |
| öncelik kuyruğu | `BinaryHeap<T>` (veya min-yığın için `Reverse` ile sarın) |
| "yalnızca bir liste" | `List<T>` |

---

## Dilim yardımcıları (`slice.vr`) {#slice-utilities-slice-vr}

> **Durum: partial**.
> `&[T]` ardışık bir `T` dizisinin ödünç alınmış görünümü için kaynak
> düzeyindeki türdür; ancak VBC çalışma zamanında dilim alıcıları `List` çalışma
> zamanı türünü paylaşır, bu nedenle `implement<T> [T] { ... }` içinde bildirilen
> ve `List<T>` üzerinde de bulunmayan yöntemler `CallM` aracılığıyla yönlendirilir
> ve `method 'List.<name>' not found` hatasıyla başarısız olabilir. Çalışan
> yüzey — paralel bir `List<T>` gerçeklemesine sahip yöntemler — `--interp`
> altında uyumluluk testlerinden geçmiştir:
>
> | Yöntem | Uyumluluk |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | destekleniyor |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | destekleniyor |
> | `min`, `max`, `contains` | destekleniyor |
> | `iter()` → `SliceIter.next()` | destekleniyor |
>
> Yalnızca dilime özgü yöntemler — `eq_slice`, `cmp_slice`, `to_list`,
> `binary_search`, `partition_point`, `position` / `rposition`,
> `is_sorted`, `starts_with` / `ends_with` — `&[T]` o çağrı noktalarında
> `List` çalışma zamanı yönlendirme türünü paylaştığı için sınırlı kalmaktadır.

`&[T]` "ardışık bir `T` dizisinin ödünç alınmış görünümü" için paylaşılan türdür.
Tüm koleksiyonların `.iter()` ve dizinleme işlemleri anlamlı olduğu yerde
dilimler üretir.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // kayan, n boyutlu, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // alt dilim yineleyicisi
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // güvensiz köprü ([T] üzerinde as_mut_ptr yoktur)
```

`List<T>.as_slice()` ve `List<T>.as_mut_slice()`, dilim kabul eden işlevlerle
birlikte çalışabilirlik için size `&[T]` / `&mut [T]` verir.

### Bir bölünme boyunca eleman takası {#exchanging-elements-across-a-split}

Değiştirilebilir bir dilim için `split_at_mut(middle)` `middle` öncesi kısmı
ve oradan başlayan kısmı döndürür. İki parça aynı sahibi ödünç alır. Her iki
parçadan birer eleman aynı çağrıda `swap` işlevine geçirilebilir. Sıfırda
bölmek ilk parçayı boş bırakır. Uzunlukta bölmek ikinciyi boş bırakır.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Bir dilimin ayrıca bir `swap(a, b)` yöntemi vardır. Her iki dizin de o dilime
göredir. Eşit dizinler elemanı yerinde bırakır ve dilimin dışındaki herhangi
bir dizin bir sınır doğrulaması (`assert`) tetikler.

### Ödünç alınmış dilimlerde arama ve sıralama {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` ödünç alınmış bir sorgu ve her elemandan sıralı bir
anahtar çıkaran bir işlev alır. Dilim zaten o anahtara göre sıralanmış
olmalıdır. Bir isabet eşleşen bir elemanda `Result.Ok(index)` döndürür. Bir
ıskalama her iki uç dahil olmak üzere ekleme konumunda `Result.Err(index)`
döndürür.

`sort_by` ve `sort_by_key` eşit elemanların özgün sırasını korur. Ödünç
alınmış elemanları karşılaştırır ve onları takas ederek taşırlar; böylece
afin elemanlar ve anahtarlar katılabilir. Geçici depolamaları dilim
uzunluğuyla orantılıdır ve tamsayı konumları tutar.

```verum
mount core.collections.slice.*;

fn decade(element: &Int) -> Int { *element / 10 }

fn main() -> Int {
    let mut rows: List<Int> = [31, 9, 30, 51];
    rows.as_mut_slice().sort_by_key(decade);
    let values = rows.as_slice();
    let target = 3;
    match values.binary_search_by_key(&target, decade) {
        Result.Ok(index) => {
            if (index == 1 || index == 2) && values[1] == 31 && values[2] == 30 {
                0
            } else { 1 }
        },
        Result.Err(_) => 1,
    }
}
```

`fill` vericisini ödünç alır ve her elemanın içine klonlar. `fill(42)` gibi
bir tamsayı otomatik olarak ödünç alınır. `copy_from` ve `copy_from_slice`
eşit dilim uzunlukları ve `Copy` elemanlar gerektirir.

`rows.as_slice().chunks(2)`, `rows` listesinden ödünç alır. `[11, 13, 17]`
ile `next()` işlevine yapılan ardışık çağrılar `[11, 13]`, ardından `[17]`,
ardından `Maybe.None` üretir. `rows` canlı kaldığı sürece ikinciyi elde
ettikten sonra da ilk parçayı okuyabilirsiniz. Yorumlayıcı ayrıca ilk tam
parçayı (`chunks_exact`), kayan pencereyi veya yüklemle sınırlanmış parçayı
döndürür.
macOS üzerinde, yerel derleme ayrıca `binary_search_by_key` için dilim yöntem
hedefini veya `sort_by` içindeki karşılaştırıcı çağrısını reddedebilir.


---

## Gerçekleme özeti {#implementation-summary}

| Koleksiyon | Varsayılan gerçekleme | Notlar |
|---|---|---|
| `List<T>` | büyüyebilir ardışık arabellek, çarpan = 2 | `@repr(contiguous, growth = N)` geçersiz kılınabilir |
| `Map<K,V>` | kaynakta Robin Hood yoklaması; ayrı yorumlayıcı depolaması | Bkz. [Map desteği](#map-support); kaynak ve yorumlayıcı ayrı girdi temsilleri kullanır. |
| `Set<T>` | Robin Hood `Map<T, ()>` | `Map<T, ()>` üzerinde ince sarmalayıcı; sıradan bağımsız `Eq` ve `Hash` miras alır |
| `Multiset<T>` | Robin Hood `Map<T, Int>` | önbellekli toplam `cardinality()` ve farklı sayı `distinct_len()` |
| `BTreeMap<K,V>` | minimum derecesi 6 olan B-ağacı | düğüm başına en fazla on bir anahtar |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | `T: Ord` ile sıralı |
| `BinaryHeap<T>` | dizi destekli ikili yığın | ikili yerleşim |
| `Deque<T>` | halka arabellek | döndürme yalnızca işaretçi güncellemesidir |

## Karmaşıklık karşılaştırması {#complexity-comparison}

| Koleksiyon | Arama / Erişim | Ekleme | Silme | Uçlardan ekleme / çıkarma | Sıralı yineleme |
|---|---|---|---|---|---|
| `List<T>` | Dizine göre `O(1)`; arama `O(n)` | Sona `O(1)`*, ortaya `O(n)` | Sondan / `swap_remove` `O(1)`, sıralı `O(n)` | Sona `O(1)`*, başa `O(n)` | Dizin sırası |
| `Deque<T>` | Dizine göre `O(1)` | Başa/sona `O(1)`*, ortaya `O(n)` | Baştan/sondan `O(1)`, ortadan `O(n)` | Her iki uç `O(1)`* | Ekleme / kuyruk sırası |
| `Map<K, V>` | Ort. `O(1)` | Ort. `O(1)`* | Ort. `O(1)` | — | Belirtilmemiş |
| `Set<T>` | Ort. `O(1)` | Ort. `O(1)`* | Ort. `O(1)` | — | Belirtilmemiş |
| `Multiset<T>` | Ort. `O(1)` | Ort. `O(1)`* | Ort. `O(1)` | — | Belirtilmemiş |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | Min/maks `O(log n)` (`pop_first`/`pop_last`) | Artan `Ord` sırası |
| `BinaryHeap<T>` / `MinHeap<T>` | Maks/min bakma `O(1)` | `O(log n)` | Maks/min çıkarma `O(log n)` | `O(log n)` | `drain_sorted` / `into_sorted_list` üzerinden (`O(n log n)`) |
| `LruCache<K, V>` | Ort. `O(1)` | Ort. `O(1)` | Ort. `O(1)` | LRU tahliyesi `O(1)` | Yenilik sırası |
| `Trie<V>` | `O(\|key\|)` bayt | `O(\|key\|)` bayt | `O(\|key\|)` bayt | — | Ön ek gezintisi |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | Ağırlıklı çekim başına `O(1)` | Kurulum `O(n)` (`from_weights`) | — | — | — |

*\* Yeniden boyutlandırma veya yol sıkıştırma adımları boyunca amortize karmaşıklık.*

---

## Önbellekler {#caches}

### `LruCache<K, V>` {#lrucache}

Eşit bir anahtar eklemek değerini değiştirir ve önceki değeri döndürür.
`get(&mut self, key: &K) -> Maybe<V>` eşleşen girdiyi en son kullanılan
konuma taşır ve sahiplenilmiş bir kopya döndürür (`V: Clone` gerektirir).
`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` de benzer şekilde
mevcut bir anahtarı en son kullanılan olarak işaretler ve `hits()` /
`misses()` sayaçlarını günceller, ancak `V: Clone` gerektirmeden saklanan
değeri yerinde değiştirilebilir biçimde ödünç alır — yerinde güncellemeler
veya `Clone` olmayan durumlu değerler için uygundur (`@noescape` anahtar
bağı döndürülen `&mut V` referansını yalnızca `&mut self` ile bağlı tutar;
önbelleği `insert`, `remove` veya `clear` ile değiştirmeden önce ödünç
almayı sonlandırın). `peek` girdinin konumunu değişmeden bırakır ve
sahiplenilmiş bir kopya döndürür (`V: Clone`). Anahtarlar `Hash + Eq`
gerektirir. `remove` afin değerler dahil olmak üzere saklanan değeri
çağırana aktarır.

```verum
mount core.collections.lru.LruCache;

fn main() -> Int {
    let mut cache: LruCache<Int, Int> = LruCache.new(2);
    cache.insert(10, 100);
    cache.insert(20, 200);
    if let Maybe.Some(slot) = cache.get_mut(&10) {
        *slot += 5;
    }
    let value = cache.get(&10).unwrap_or(-1);
    cache.insert(30, 300);
    if value == 105 && !cache.contains(&20) && cache.stats().evicted() == 1_u64 {
        0
    } else { 1 }
}
```

`stats()` salt okunur `size()`, `hits()`, `misses()` ve `evicted()`
sayaçlarını sağlar. Her iki önbellek de birin altındaki kapasiteleri bire
kırpar ve `clear()` boyunca sayaçlarını korur.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` kapasiteyi ve varsayılan yaşam
süresini ayarlar. `insert_with_ttl` tekil bir girdinin yaşam süresini ayarlar.
`get` monoton son tarihi denetler ve girdi canlıyken saklanan değere bir
referans döndürür. Açıkça türlendirilmiş bir `Maybe<&V>` tutmadan önce
sorguyu bağlayın ve önbelleği değiştirmeden önce referansı kullanmayı bitirin.

```verum
mount core.collections.ttl_cache.{TtlCache, TtlCacheConfig};
mount core.time.duration.Duration;

fn main() -> Int {
    let config = TtlCacheConfig.new(2, Duration.from_secs(300));
    let mut cache: TtlCache<Int, Int> = TtlCache.new(config);
    cache.insert(10, 100);
    cache.insert_with_ttl(20, 200, Duration.zero());
    let removed = cache.purge_expired();
    let query = 10;
    let found = match cache.get(&query) {
        Maybe.Some(value) => *value,
        Maybe.None => -1,
    };
    if removed == 1 && found == 100 { 0 } else { 1 }
}
```

`purge_expired()` kaldırılan girdi sayısını döndürür. Süresi dolmuş bir
girdiyi kaldıran bir arama veya temizleme `expired()` sayacını artırır.
Kapasite tahliyesi `evicted()` sayacını artırır. Kalan istatistikler
`LruCache` ile aynı erişicileri kullanır.

macOS yerel derlemelerinde ilk `insert(5, 19)` her iki önbellekte de
tamamlanır ve LRU bir boyutunu bildirir. Sonraki `get(&5)` her iki
önbellekte de yanlış bir sonuç verebilir. Yorumlayıcı her ikisinden de 19
alır.

---

## Olasılıksal özetler {#probabilistic-sketches}

Bloom / HLL / Count-Min üçlüsü — "X orada mı?", "kaç tane farklı?", "ne
sıklıkla?" sorularına sınırlı bellekli yanıtlar. Her özet, düşmanca girdilerin
kuramsal hata sınırını aşamaması için `core.random.secure.fill_secure`
aracılığıyla filtre başına CSPRNG anahtarlarıyla tohumlanmış HMAC-SHA256
anahtarlı karma kullanır.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // beklenen öğe sayısı
    1000,      // hedef yanlış pozitif oranı × 1.000.000 (%0,1)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // atomik kontrol-ve-ayarla
bf.clear();                                 // yeni HMAC anahtarı üretilir
```

Kirsch-Mitzenmacher çift karma: tek bir HMAC çağrısı → iki 64 bitlik yarı →
`h1 + i × h2 mod m` yoluyla k yoklama ötelemesi. Tipik işlem: uçtan uca ~150 ns.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, %0,81 hata
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Süreçler arası birleştirilebilir özetler 32 baytlık bir anahtar paylaşır.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Küçük aralık doğrusal sayım düzeltmeli Flajolet vd. 2007. Duyarlılık
`p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) bellek ve doğruluğu denetler;
`DEFAULT_PRECISION` (`14`) Redis `PFCOUNT` varsayılanıyla eşleşir.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// %99,9 güvende (1 - δ) ≤ %0,1 hata (ε) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // fazla bildirebilir ama asla eksik bildirmez
```

Cormode ve Muthukrishnan 2005. Genişlik w = ⌈e / ε⌉, derinlik d =
⌈ln(1/δ)⌉. Doygunlaşan `UInt32` hücreleri — 4 milyarı aşan sıcak öğelerde bile
taşma sarması olmaz.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` kapasiteyi en az bire kırpar. `offer(item)` ilk
`capacity()` öğeyi tutar. Dolduğunda, işletim sisteminin rastgele kaynağından
yansız bir sıra çeker. Sıra kapasitenin altındaysa, yeni öğe o yuvanın yerini
alır. Dönüş değeri bu sunumun öğeyi tutup tutmadığını bildirir. `n` öğe
gözlemlendikten sonra her birinin tutulma olasılığı `min(1, capacity / n)`
olur.

```verum
mount core.collections.reservoir.Reservoir;

fn main() -> Int {
    let mut sample: Reservoir<Int> = Reservoir.new(1);
    if !sample.offer(17) { return 1; }
    let retained = sample.offer(33);
    let rows = sample.take();
    if (retained && rows[0] == 33) || (!retained && rows[0] == 17) { 0 } else { 1 }
}
```

`len()` tutulan örneklemleri sayar ve `seen()`, girdilerini atan çağrılar da
dahil olmak üzere kabul edilen `offer` çağrılarını sayar. Sayaç tam `UInt64`
aralığını destekler. `UInt64.MAX` gözlemden sonra bir öğe daha sunmak örneklem
değişmeden önce panikler.

`reset()` tutulan elemanları düşürür, kapasiteyi korur ve sayacı sıfıra
sıfırlar. `take()` rezervuarı tüketir ve afin kayıtlar dahil örneklemlerini
sahiplenilmiş bir `List<T>` içine aktarır. Örneklem elemanları `Clone`
gerektirmez.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // varsayılan 160 sanal düğüm (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Ketama uyumlu konum türetme — sanal düğüm konumları küçük sonlu (little-endian)
`UInt64` olarak `sha256(node_name + "-" + decimal(vnode_idx))[..8]` şeklindedir. Memcached
Ketama, Redis ring_hash, Envoy `ring_hash` yük dengeleyicisi ile kablo
uyumludur.

Tek bir düğüm eklemek/kaldırmak yalnızca `key_count / node_count` kadar
girdiyi taşır (tutarlı karma alma özelliği). `nodes_for_key(key, N)`
tercih sırasıyla N farklı düğüm döndürür — önce birincil, ardından
kopyalar.

---

## `AliasSampler` — O(1) ağırlıklı örnekleme (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

Walker'ın takma ad yöntemi (Vose'un `O(n)` iki kuyruklu algoritmasıyla oluşturulur), modulo yanlılığını ortadan kaldırmak için reddetme örneklemeli CSPRNG entropisi (`random_u64`) kullanarak sonlu, negatif olmayan keyfi ağırlıklardan çekim başına `O(1)` sürede ayrık dizinler çeker. Açıkça `core.collections.alias_sampler` üzerinden bağlayın (`core.collections` üzerinde yeniden dışa aktarılmaz).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* olasılık + takma ad tabloları */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // 0..self.len() aralığında dizin
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // örneklenen öğenin klonu
    public fn len(&self) -> Int;
}
```

`AliasError`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular. Ağırlıklar normalize edilmemiş olabilir; sıfır ağırlık hiçbir zaman örneklenmezken, boş bir dilim veya tümü sıfır olan bir ağırlık vektörü `AliasError.EmptyWeights` döndürür.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Geçerli uyumluluk durumu"}
`core.collections.alias_sampler`, uyumluluk envanterinde **partial** durumunu taşır: birim, özellik, tümleşim ve gerileme paketleri yorumlayıcı altında geçer (`AliasError` varyantları ve örnekleyici üst verileri); daha geniş yerel AOT denkliği ise ayrı olarak izlenmeye devam etmektedir.
:::

---

## `UnionFindInt` ve `UnionFind<T>` — Ayrık Küme Birleşimi (Disjoint-Set Union) {#unionfindint-and-unionfind-disjoint-set-union}

Kenarlar geldikçe bileşenleri izlemek için ayrık küme ormanı kullanın.
Başarılı bir birleştirme iki bileşeni birleştirir. Birleştirmeyi tekrarlamak
`false` döndürür. Sorgular üyeliği, bileşen boyutunu veya her üyenin
paylaştığı temsilciyi belirleyebilir.

### Yoğun tamsayı anahtarları {#dense-integer-keys}

`UnionFindInt.new(n)` `0..n` içindeki her tamsayı için bir bileşen oluşturur.
Paylaşılan bir ödünç alma ormanı `representative` ile inceleyebilir. Özel bir
ödünç alma ile `find` ayrıca yolu sıkıştırarak sonraki sorguları daha ucuz
hale getirir.

```verum
mount core.collections.union_find.UnionFindInt;

fn connected(forest: &UnionFindInt, left: Int, right: Int) -> Bool {
    forest.representative(left) == forest.representative(right)
}

fn main() -> Int {
    let mut forest = UnionFindInt.new(4);
    assert(forest.union(0, 1));
    assert(forest.union(2, 3));
    assert(!connected(&forest, 0, 3));
    assert(forest.union(1, 2));
    assert(connected(&forest, 0, 3));
    assert(forest.component_size(3) == 4);
    forest.clear();
    assert(forest.component_count() == 4);
    0
}
```

### Jenerik anahtarlar {#generic-keys}

`UnionFind<T>` `Hash` ve `Eq` uygulayan anahtarları kabul eder. Her farklı
anahtarı bir kez saklar ve karma çakışmalarını eşitlik kullanarak çözer.
Yoğun bir tamsayı ormanı bileşenleri izler. Yalnızca sahiplenilmiş bir anahtar
döndüren `find`, `T: Clone` gerektirir.

```verum
mount core.collections.union_find.UnionFind;

fn main() -> Int {
    let mut forest: UnionFind<Int> = UnionFind.new();
    forest.make(41);
    forest.make(41);
    assert(forest.len() == 1);
    assert(forest.union(41, 93));
    assert(forest.same_set(&41, &93));
    assert(forest.component_count() == 1);
    assert(forest.find(&41) == forest.find(&93));
    assert(forest.component_size(&500) == 1);
    assert(forest.len() == 2);
    0
}
```

`make` bir anahtarı kaydeder ve `union` her iki uç noktayı da kaydeder.
Sorgular kayıtlı olmayan bir anahtarı kendi tekili olarak ele alır ve
kayıtlı anahtar sayısını değişmeden bırakır. Temsilci bir birleştirmeden
sonra değişebilir. Üyeliği sınamak için `same_set` kullanın.

### İşlem maliyetleri {#operation-costs}

| İşlem | Yoğun orman |
| --- | --- |
| Paylaşılan ödünç alma üzerinden `representative` | Dereceye göre birleştirme ile en kötü durumda `O(log n)` |
| `find`, `union`, `same_set`, `component_size` | Yol sıkıştırma ile amortize `O(α(n))` |
| `len`, `component_count` | `O(1)` |
| `UnionFindInt` üzerinde `clear` | `O(n)` |

Jenerik işlemler ayrıca sorgulanan her anahtarın karmasını alır ve aynı
karmayı paylaşan anahtarları karşılaştırır. Her anahtar aynı karmaya sahip
olduğunda, bir arama tüm kayıtlı anahtarları inceleyebilir.

---

## Koleksiyonlardaki açık kusurlar {#open-defects-in-collections}

Kaydedilmiş dolu eşlem kontrolleri üç hata ailesini belirler. Bu sonuçlar
sınanmış yorumlayıcı yüzeyine uygulanır; eksiksiz yerel kapsam tesis etmezler.

| Kusur | Görüldüğü yer | Kanıt |
|---|---|---|
| Kaynak yerleşimi erişimi başarısız olabilir: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | dolu eşlemleri içerir; yöntem ve yol önemlidir | alan erişim hataları; bkz. [Map desteği](#map-support) |
| `clone` ve `partition` tuzaklayabilir (trap) | bir eşlemi kopyalama ve bölümleme | `Map.clone` ve `Map.partition` içinde boş (null) dereferans |
| `extend` alıcısı üzerinde `next` yöntemini hiç bulamıyor | bir eşlemi diğerine birleştirme | yineleyici beklenen yere eşlem geliyor |

`entry` ayrıca başarısız olan bir dolu eşlem kontrolüne sahiptir. Boş bir
eşlem bu hata için yeterli bir açıklama değildir.

Temel arama ve güncelleme işlemleri yorumlayıcı kapsamına sahiptir. Bu, her
girdi işleminin, yineleyici yardımcısının, kapasite değişikliğinin veya
yerel yürütme yolunun doğruluğunu tesis etmez; [Map desteği](#map-support)
bölümüne başvurun.

`keys_list()` ve `values_list()` dahil anahtar ve değer yineleyicileri
yorumlayıcı yürütme kapsamına sahiptir. Eşlem kopyalama ayrı bir sınırlama
olarak kalır: `core.base.data` içindeki `Data.merge`, `Map.clone` çağırır
ve bunun hatasıyla karşılaşabilir.

### Geçici çözümler {#workarounds}

`to_entries()` yanıt verir; dolayısıyla çift üreten bir arama onun üzerinde
bir süzmedir (`filter`). `entry` biçimli kod için, ayrı bir arama ve güncelleme
işleme uyduğunda `get` ardından `insert` kullanın.

### Odaklanmış çalışan denetimler {#focused-working-controls}

Bu davranışların bireysel yürütme kontrolleri vardır:

* **Bir ıskalamada `Map.get`** `Maybe.None` üretir.
* **`Map.get_mut`** bir ıskalamada `Maybe.None` ve bir isabette değiştirilebilir
  bir referans üretir. Skaler değiştirme ve iç içe varyant mutasyonu
  yorumlayıcı altında sonraki bir arama üzerinden görünürdür.
* **`Map.contains_key`** mevcut bir anahtar için `true`, eksik bir anahtar
  için `false` yanıtı verir.
* **Bayt olarak özdeş sabitlerde `Text` eşitliği** `true`, farklı olanlarda
  `false` olur.
* **`Text.from_utf8_unchecked`**, `as_bytes().len()` değeri `len()` ile
  eşleşen bir `Text` oluşturur — iki bayt girdi, iki bayt çıktı.
* **`Reservoir.offer`** `random_u64` tarafından sağlanan işletim sistemi
  entropisini kullanır.

İlgili API'yi ve yürütme arka ucunu değerlendirmek için çalıştırılabilir
kontrolleri ve bağlantılı modül bazındaki denetimleri kullanın.

## Koleksiyon mimarisi {#collection-architecture}

Yorumlayıcı altında koleksiyon modülleri arasında kapsam farklılık gösterir;
tablo desteklenen yüzeyleri ve bilinen sınırlamaları özetler.

| Modül | Durum | Bilinen sınırlamalar |
|---|---|---|
| `lru` | kararlı | — |
| `deque` | kararlı | — |
| `reservoir` | kullanılabilir | [Reservoir](#reservoir) değiştirme, aktarım ve sayaç taşmasını açıklar. |
| `toposort` | kısmi | [Çizge koleksiyonları](#graph-collections) sıralama ve macOS yerel kapsamını açıklar. |
| `heap` | kullanılabilir | `Heap.into_inner` jenerik bir alıcı üzerinde yönlendirme yapmaz |
| `set` | kullanılabilir | `into_list` ve `extract_if` |
| `map` | kısmi | [Map desteği](#map-support) arama, mutasyon, girdi ve yineleyici sınırlamalarını açıklar. |
| `list` | kullanılabilir | `List.of`, `from_elem`, `fill` ve karıştırma yardımcıları |
| `slice` | kullanılabilir | `position` yanlış yönteme yönlenir |
| `multiset` | sınırlı | `iter()` sarmalayıcı üzerinden yönlendirme yapmaz |
| `trie` | kısmi | Yorumlayıcı tam ve ön ek işlemlerini destekler. macOS yerel yürütmesi sabit boyutlu dizi anahtarları ve en uzun ön ek araması için sınırlamalara sahiptir. [Bayt trie](#byte-trie) |
| `btree` | kısmi | Yorumlayıcı düğüm bölünmeleri ve birleştirmeleri boyunca eklemeyi, değiştirilebilir aramayı, saklanan girdilerin kaldırılmasını ve her iki ucun çıkarılmasını destekler. macOS üzerinde yerel yürütme, eşlemi birden fazla düğüm bölünmesi boyunca büyüten bir program sırasında hata verebilir. |
| `bloom` / `hyperloglog` / `count_min` | sınırlı | paylaştıkları karma yardımcısı modül sınırları boyunca çözümlenmez |
| `alias_sampler` | sınırlı | oluşturma aynı çözümleme kusuru nedeniyle engellenmiştir |

Üç olasılıksal yapı ve `alias_sampler` tek bir nedeni paylaşır: bir modül
sınırını aşan bir çağrı üreten modül içinde sayısal kimlikle çözümlenir;
dolayısıyla geçişli olarak ulaşılan bir standart kütüphane gövdesi — ana
modülünü programın hiçbir zaman doğrudan bağlamadığı (`mount`) bir gövde —
ilgisiz bir işleve düşebilir. Dördü de bu modüller arası çağrı çözümleme
sınırlamasını paylaşır.

---

## Ayrıca bkz. {#see-also}

- **[base](/tr/docs/stdlib/base)** — `Iterator` protokolü ve bağdaştırıcılar.
- **[text](/tr/docs/stdlib/text)** — `Text` (anlamsal olarak "Unicode skalerleri koleksiyonu").
- **[math](/tr/docs/stdlib/math)** — sabit genişlikli bit vektörleri (`core.math.bitvec.BitVec`) ve matematiksel koleksiyonlar.
- **[sync](/tr/docs/stdlib/sync)** — kilitleme sarmalayıcıları (`Mutex<List<T>>`, vb.).
- **[Dil → örüntüler](/tr/docs/language/patterns)** — bu türler üzerinde dilim, kayıt, kalan örüntüleri.
