---
sidebar_position: 2
title: Koleksi
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — setiap koleksi yang jujur secara semantik."
status: partial
status_detail: "Rangkaian uji kesesuaian interpreter mencakup seluruh 21 submodul core.collections: LruCache (complete) serta List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind, dan Graph (partial); paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/id/docs/stdlib/collections"
---

# `core.collections` — Daftar, Peta, Himpunan, Deque {#core-collections-lists-maps-sets-deques}

Struktur data yang jujur secara semantik di dua cincin ketergantungan dalam `core/rings.toml`:
`collections.{list, map, set, slice}` berada di **Ring 0 (`primitive`)** (dengan `List`, `Map`, dan `Set` diekspor ulang secara otomatis oleh `core.prelude`), sedangkan modul payung `core.collections` dan seluruh struktur lainnya (deque, multiset, heap, B-tree, cache, sketsa probabilistik, trie, graf, disjoint-set forest, dan pengambilan sampel berbobot) berada di **Ring 2 (`data`)**.

### Memilih wadah {#choosing-a-container}

| Wadah | Pengurutan | Pencarian | Sisip / Dorong | Paling cocok untuk |
|---|---|---|---|---|
| `List<T>` | Urutan sisip / indeks | `O(1)` per indeks | `O(1)` diamortisasi di akhir | Urutan dinamis bawaan (`core.prelude`) |
| `Deque<T>` | Urutan sisip / cincin | `O(1)` per indeks | `O(1)` kedua ujung | Antrean FIFO, jendela geser, daftar kerja |
| `Map<K, V>` | Tak terurut (hash) | `O(1)` rata-rata | `O(1)` rata-rata | Pencarian kunci-nilai cepat (`core.prelude`) |
| `BTreeMap<K, V>` | Terurut menurut `K: Ord` | `O(log n)` | `O(log n)` | Pemindaian rentang, iterasi terurut deterministik |
| `Set<T>` | Tak terurut (hash) | `O(1)` rata-rata | `O(1)` rata-rata | Deduplikasi dan uji keanggotaan (`core.prelude`) |
| `BTreeSet<T>` | Terurut menurut `T: Ord` | `O(log n)` | `O(log n)` | Himpunan unik terurut dan kueri min/maks |
| `BinaryHeap<T>` | Max-heap (`Reverse<T>` untuk min) | `O(1)` intip | `O(log n)` | Antrean prioritas, penjadwal, Dijkstra |
| `LruCache<K, V>` | Urutan keterbaruan | `O(1)` | `O(1)` dengan pengusiran | Cache berkapasitas tetap terbatas |

## Mulai cepat {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map, dan Set tersedia melalui core.prelude; mount struktur lainnya secara eksplisit.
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

### Panduan ringkas mount — ekspor ulang root vs mount submodul {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` mengekspor ulang wadah inti dan beberapa sketsa di root `core.collections`, sementara struktur khusus harus di-mount dari submodul pendefinisinya:

| Permukaan impor | Item yang tersedia |
|---|---|
| `core.prelude` *(otomatis)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(ekspor ulang root)* | `List` (+ iterator, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, iterator, `map`), `Set` (+ iterator, `set`), `Multiset` (+ iterator), `Deque` (+ iterator, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ entri, iterator, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, konstanta `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Mount submodul wajib** *(tidak diekspor ulang di root)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Status modul {#module-status}

Setiap modul `core.collections.*` membawa status kesesuaian eksplisit
sehingga Anda mengetahui apa yang dicakup setiap modul dalam rangkaian kesesuaian.
Status tersebut merupakan tabel kebenaran atas permukaan API modul sebagaimana diuji
oleh `core-tests/collections/<module>/` baik di bawah `verum test --interp`
(interpreter VBC Tingkat 0) maupun `verum test --aot` (AOT LLVM Tingkat 1).

:::note{title="Cakupan backend"}

Status modul mencatat cakupan kesesuaian, bukan jaminan bahwa
semua operasi koleksi berperilaku sama antara interpreter dan eksekusi
native. Audit per modul mencakup subset yang berbeda; gunakan keterbatasan backend
khusus API saat memilih mode eksekusi.

**Keterbatasan yang diketahui:** alokasi `List<Byte>` native
dapat mengembalikan handle yang tidak valid pada jalur penyusutan-dan-pertumbuhan-ulang. Jangan mengandalkan
pengubahan ukuran byte-list native di produksi sampai jalur tersebut diverifikasi.
Pemeriksaan penyusutan, push, reserve, dan pelestarian nilai pada `List<Byte>` dan `List<Int>`
yang kosong maupun berisi lulus di bawah interpreter. Hasil ini
mencakup operasi tersebut, bukan setiap metode `List` atau koleksi lainnya.

:::

| Status | Arti |
|---|---|
| **complete** | Semua yang disyaratkan **stable**, ditambah ambang cakupan yang ditetapkan inventaris kesesuaian untuk nilai tertingginya: hukum aljabar yang dikunci oleh uji properti, integrasi lintas pustaka standar terverifikasi, dan temuan audit modul telah mendarat atau dirutekan. Penyelesaian juga mensyaratkan pemeriksaan menyeluruh di interpreter maupun backend AOT native; **stable** saja tidak menyiratkan hal ini. |
| **stable** | Rangkaian yang dicakup lulus di bawah interpreter. Cakupan native harus dinyatakan secara terpisah; status ini tidak menetapkan kesetaraan backend. Lihat [konvensi status bersama](./status-convention.md#status-keywords). |
| **partial** | Hanya sebagian subset API yang memiliki cakupan kesesuaian. Konsultasikan keterbatasan khusus backend sebelum menggunakannya; satu pengujian yang lulus atau tidak diabaikan saja bukan jaminan keamanan produksi. |
| **regression-only** | Modul terhambat oleh cacat hulu pustaka standar / tingkat bahasa. Pengujian API publik tetap dinonaktifkan; hanya regresi beranotasi `@ignore` yang mengunci bentuk cacat. Jangan gunakan di produksi. |
| **undocumented** | Dokumentasi dalam referensi ini bersifat otoritatif, dan modul tidak dirutekan melalui rangkaian kesesuaian `core-tests/`. Halaman saat ini merupakan potret upaya terbaik dari sumber; halaman ini dapat menyimpang dari perilaku runtime. |
| **unverified** | Rangkaian kesesuaian belum dijalankan terhadap modul ini, sehingga tidak ada satu pun pada barisnya yang merupakan pengukuran. Berbeda dari **undocumented**: modul MEMANG dirutekan ke `core-tests/`, tetapi belum ada hasil yang tercatat sejak pemeriksaan keaktifan yang mulai mensyaratkannya. |

| Modul | Status | Rangkaian kesesuaian |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — pemeriksaan shrink/regrow dan reserve di interpreter melestarikan nilai Byte dan Int. Alokasi byte-list native tetap tidak aman pada jalur tersebut; lihat keterbatasan backend di atas. Cakupan metode lain tetap parsial. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — cakupan interpreter mencakup pencarian, penyisipan, penghapusan, dan mutasi melalui `get_mut`. Operasi entry, pembantu iterator, dan penyalinan peta masih belum lengkap. Lihat [Dukungan Map](#map-support). Cakupan native tidak ditetapkan oleh hasil interpreter. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — cakupan unit, properti, integrasi, dan regresi yang dikunci. `Set.insert` mengembalikan `Bool`; `Set.union` dan `Set.intersection` melakukan dereferensi otomatis terhadap nilai acuan referensi CBGR. |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — konstruktor, kueri pinjaman, aljabar hitungan, dan retensi yang terputus lulus di interpreter. Penyisipan duplikat native dengan kunci affine dapat melaporkan hitungan yang salah. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — cakupan interpreter mencakup `get`, `get_mut` melewati wrap-around, `contains`, `clear` + isi ulang, `with_capacity`, kasus tepi singleton, `push_front` berulang, pengisian ulang setelah dikuras hingga kosong, serta push/pop bergantian. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — konstruksi, `push_pop` dan `replace` di setiap varian, `try_push`, singleton, penyisipan dalam urutan apa pun, duplikat, konversi daftar, `clear`, dan pengurasan massal dicakup menggunakan pengakses berindeks yang aman. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — interpreter menguji penyisipan, pencarian mutable, penghapusan, pemecahan akar, penggabungan, dan pengurutan kunci yang didefinisikan pengguna di seluruh rangkaian unit, properti, integrasi, dan regresi. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — akses pinjaman, pencarian berdasarkan kunci, pengurutan stabil elemen affine, chunk berturutan, dan hasil pertama iterator window dan split dicakup di interpreter. [Utilitas slice](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup pembatasan kapasitas, pembaruan kebaruan (recency), pengusiran, tabrakan, statistik, dan nilai pengganti milik sendiri. [Cache](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — peminjaman nilai aktif, kedaluwarsa tenggat waktu, pembersihan, dan pengusiran kapasitas lulus di bawah interpreter di seluruh rangkaian unit, properti, integrasi, dan regresi. [Cache](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — konstruktor, keanggotaan, penghitung, reset, `BloomFilter.try_new`, dan varian kesalahan tercakup.  |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — konstruktor, konstanta presisi, varian kesalahan, dan kasus ketidakcocokan presisi pada `merge` semuanya tercakup.  |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — konstruksi dan aljabar kesalahan tercakup.  |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) mencakup pengisian, penggantian seragam, kepemilikan, reset, dan batas hitungan aliran di bawah interpreter. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — permukaan ring kosong (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) tercakup; integrasi `add_node` tidak tercakup dalam rangkaian kesesuaian. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — simpul terisolasi, sisi paralel, swa-kalang (self-loop), dan daftar sisi pinjaman dicakup di interpreter. [Koleksi graf](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — konstruksi `Edge<V, L>` berarah, akses bidang, `Clone`, dan alias `UEdge<V>` tanpa label tercakup di bawah interpreter. |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah interpreter dengan mencakup varian `AliasError` serta metadata sampler. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Koleksi graf](#graph-collections) menjelaskan urutan ketergantungan, tabrakan, sisi duplikat, siklus, dan penelusuran konsumtif yang tercakup di bawah interpreter. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — pencarian persis, enumerasi prefiks, kunci kosong, dan kepemilikan nilai affine dicakup di interpreter. [Byte trie](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — forest himpunan saling lepas padat (`UnionFindInt`) dan generik (`UnionFind<T>`) dengan kompresi jalur dan penanganan tabrakan tercakup di bawah interpreter. [Disjoint-set union](#unionfindint-and-unionfind-disjoint-set-union) |

### Byte trie {#byte-trie}

`Trie<V>` menerima slice byte sebarang, termasuk kunci kosong. `insert`
mengembalikan nilai sebelumnya untuk kecocokan persis. `remove` memindahkan nilai
tersebut ke pemanggil dan menjaga kunci yang lebih panjang tetap dapat dijangkau. Kedua operasi menerima
nilai non-`Clone`. `contains` hanya menguji kunci yang persis.

`get`, `longest_prefix`, dan `entries_with_prefix` mengembalikan salinan milik sendiri dan
mensyaratkan `V: Clone`. Pencarian prefiks terpanjang dapat mengembalikan kunci kosong sebagai
cadangan. Enumerasi prefiks mengembalikan kunci lengkap dalam urutan yang tidak ditentukan dan
menelusuri cabang yang dalam secara iteratif.

Di macOS arm64, menyisipkan, mengenumerasi, dan menghapus kunci yang didukung daftar berukuran 2048-byte
berhasil dalam kode native. Pencarian prefiks terpanjang setelah mengisi beberapa
kunci terkait dapat mengalami fault. Kompilator native juga dapat menolak kunci array tetap
saat mengonversinya menjadi slice byte.

### Koleksi graf {#graph-collections}

#### Kosakata sisi (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph` mendefinisikan tipe sisi berarah bersama yang digunakan baik oleh `core.collections.adjacency_list` maupun `core.math.graph`. Mount langsung melalui `mount core.collections.graph.{Edge, UEdge};` (tidak diekspor ulang di `core.collections`).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // sisi berarah tanpa label
```

`Edge<V, L>` mengimplementasikan `Clone` ketika `V: Clone` dan `L: Clone`.

#### `AdjacencyList<V, L>` dan `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` mempertahankan urutan penyisipan simpul. `add_edge` mendaftarkan
kedua titik ujung, mempertahankan sisi paralel sesuai urutan penyisipannya, dan memindahkan
label ke dalam sisi tersebut. Untuk simpul terisolasi, `out_edges_ref(&v)` mengembalikan
`Some` dengan daftar kosong. Simpul yang tidak dikenal menghasilkan `None`. Daftar sisi tetap
dipinjam dari graf.

`TopoGraph<N>` menyimpan setiap simpul berbeda satu kali. Simpul mengimplementasikan `Hash + Eq`.
Saat hash cocok, graf membandingkan kesetaraan kunci. Sisi yang berulang
dihitung sebagai satu prasyarat. Setiap gelombang simpul yang siap mengikuti urutan penyisipan simpul.
Siklus mengembalikan `TopoError.Cycle` dengan label seperti `"node 0"` untuk
posisi penyisipan berbasis nol dari simpul yang belum terselesaikan, termasuk simpul
yang prasyaratnya bergantung pada sebuah siklus.

`toposort()` mengembalikan salinan milik sendiri dan mensyaratkan `N: Clone`.
`append_sorted(&mut output)` mengonsumsi graf dan memindahkan nilai asli
setelah prefiks keluaran yang ada. Adanya siklus membiarkan seluruh keluaran tidak berubah.

Di macOS, klien native yang memeriksa label sisi paralel dan klien lain yang
mengurutkan kunci rekaman dengan hash sama dapat mengembalikan hasil yang berbeda dari
interpreter.

### Struktur data inti {#core-data-structures}

| Berkas | Isinya |
|---|---|
| `list.vr` | `List<T>` + adaptor (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (hash bag dengan multiplisitas positif ketat) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, iterator rentang |
| `slice.vr` | utilitas slice — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | kosakata sisi graf — `Edge<V, L>`, `UEdge<V>` |

### Cache + sketsa probabilistik {#caches-probabilistic-sketches}

| Berkas | Isinya |
|---|---|
| `lru.vr` | `LruCache<K,V>` — LRU murni berbatas kapasitas |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + TTL per entri |
| `bloom.vr` | `BloomFilter` — himpunan probabilistik "apakah X ada?" |
| `hyperloglog.vr` | `HyperLogLog` — kardinalitas "berapa banyak yang berbeda?" |
| `count_min.vr` | `CountMinSketch` — frekuensi "seberapa sering X terlihat?" |
| `reservoir.vr` | `Reservoir<T>` — sampel aliran seragam Algoritma R |
| `consistent_hash.vr` | `ConsistentHashRing` — distribusi yang kompatibel dengan Ketama |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — metode alias Walker untuk pengambilan sampel berbobot O(1) |

Setiap koleksi mendeklarasikan protokol yang tersedia bagi tipe elemennya.
Sebagai contoh, `List<T>` mengimplementasikan `IntoIterator`, dan `list.iter()` mengembalikan
`ListIter<T>` yang mengimplementasikan baik `Iterator` maupun `IntoIterator`. Setiap
iterator koleksi di `core.collections` — termasuk `DequeIter<T>`,
`DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`,
`MultisetIter<T>`, dan `MultisetDistinctIter<T>` — mengimplementasikan `IntoIterator`,
sehingga setiap iterator yang dikembalikan oleh `.iter()`, `.into_iter()`, atau `.values_mut()`
dapat digunakan langsung dalam perulangan `for`. Sebuah `Set<T>` mensyaratkan
`T: Hash + Eq` untuk iterasi. Bagian-bagian koleksi memberikan batasan untuk
kloning, perbandingan, dan hashing. Koleksi yang setara harus menghasilkan
hash yang sama meskipun urutan penyisipannya berbeda, jika kesetaraannya mengabaikan
urutan penyisipan.

---

## `List<T>` — array dinamis {#list-dynamic-array}

### Penyimpanan milik sendiri dan elemen pinjaman {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>`, dan `Deque<T>` memiliki penyimpanan pendukungnya sendiri.
Pointer alokasinya tidak dengan sendirinya membuat hasil milik sendiri
meminjam variabel lokal pemanggilnya. Kompilator membedakan penyimpanan
tersebut dari referensi yang dibawa oleh tipe elemen, kunci, atau nilai yang sebenarnya:
mengembalikan `List<Int>` berbeda dari mengembalikan `List<&Int>` yang elemen-elemennya
masih meminjam nilai lain. Rekaman bersarang dan alias tipe mempertahankan
perbedaan ini.

Memiliki alokasi tidak memperpanjang masa hidup sebuah tampilan (view) ke dalamnya.
Callback yang mengembalikan referensi ke dalam koleksi harus mempertahankan
masa hidup koleksi tersebut, dan koleksi referensi tidak dapat hidup lebih lama dari
referennya. Aturan yang sama berlaku ketika deklarasi berasal dari cog yang
dikompilasi. Tipe pengguna dengan nama pendek yang sama tidak mewarisi kontrak
penyimpanan koleksi standar.

### Operasi {#operations}

Operasi push atau pop di akhir memerlukan waktu teramortisasi O(1). Pengindeksan memerlukan
O(1). Menyisipkan di tengah memerlukan O(n) karena elemen-elemen berikutnya bergeser.

| Operasi | Persyaratan elemen | Hasil |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Memformat setiap elemen dan menyisipkan pemisah di antara elemen yang berdekatan. Daftar kosong menghasilkan teks kosong. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Menjumlahkan elemen yang dikloning dari kiri ke kanan, dimulai dengan `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Mengalikan elemen yang dikloning dari kiri ke kanan, dimulai dengan `T.one()`. |
| `rows.flatten()` | `List<List<T>>` dengan `T: Clone` | Mengembalikan `List<T>` baru yang berisi elemen terkloning dari setiap baris secara berurutan. Baris kosong tidak menyumbangkan elemen. |

### Konstruksi {#construction}

| Operasi | Hasil |
| --- | --- |
| `List.new()` | Daftar kosong. Anotasi `List<T>` di sekitarnya dapat menyediakan tipe elemen. |
| `List.with_capacity(n)` | Daftar kosong dengan ruang untuk jumlah elemen yang diminta. Kegagalan alokasi memicu panic. |
| `List<T>.try_with_capacity(n)` | `Result<List<T>, AllocError>`. Kapasitas negatif menghasilkan `AllocError.CapacityOverflow`. |
| `List.from(array)` | Memindahkan elemen dari array milik sendiri ke dalam daftar sesuai urutan sumbernya. |
| `List.from_slice(slice)` | Mengkloning elemen dari slice pinjaman ke dalam sebuah daftar. |

Array yang berisi nilai affine dikonsumsi oleh `List.from`. Gunakan
`List.from_slice(&values[..])` untuk mengkloning elemen dan mempertahankan array asli.
Sebuah daftar juga dapat membawa referensi eksklusif independen ke nilai aslinya.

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

Reservasi yang berhasil membiarkan panjangnya tidak berubah. Jika daftar menyimpan
referensi, menumbuhkan buffernya mempertahankan referen mereka. Peminjaman
slot elemen harus berakhir sebelum operasi yang dapat merelokasi buffer.
Konstruktor khusus dapat muncul langsung dalam ekspresi `match`,
termasuk ketika tipe elemennya adalah sebuah referensi.

`[1, 2, 3]` membangun literal array. `[0; 10]` mengulang elemennya sepuluh kali.
Konstruksi literal array menggunakan deklarasi koleksi kanonik dan
operasi konstruksi yang didukungnya. Tipe pengguna bernama `List`, argumen
tipe generik, atau penanda `ArrayCoercible` saja tidak memberikan operasi
tersebut.

Fungsi atau closure yang mengembalikan `List<T>` dapat menyalin array numerik padat
yang diproduksi langsung ke dalam daftar baru yang mendukung pertumbuhan. Konversi ini
memiliki [batasan batas pengembalian khusus](../language/types.md#returning-an-array-as-a-list);
konversi ini tidak berlaku untuk setiap ekspresi bernilai array atau argumen fungsi.

### Kapasitas & ukuran {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` dan `Deque.len()` dapat dipanggil dari `pure fn`, termasuk ketika wadah menyimpan elemen affine. Keduanya meminjam wadah dan membiarkan elemennya tetap hidup.

### Akses {#access}

| Operasi | Hasil | Di luar batas atau kosong |
|---|---|---|
| `xs[i]` | Elemen pada indeks `i` | Panic |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Gunakan pengakses mutable untuk menyunting elemen di tempat. Pencarian yang berhasil memberi
pemanggil akses eksklusif ke slot tersebut. Daftar dapat tumbuh atau berpindah lagi
setelah penggunaan terakhir dari pinjaman itu. Indeks negatif juga mengembalikan `None`.

```verum
mount core.collections.list.List;
mount core.base.maybe.Maybe;

fn main() {
    let mut xs: List<Int> = [10, 20, 30];
    match xs.get_mut(1) {
        Maybe.Some(item) => *item = *item + 3,
        Maybe.None => panic("elemen tengah tidak ditemukan"),
    };
    assert(xs[1] == 23);
}
```

### Pointer mentah {#raw-pointers}

`xs.as_ptr()` mengembalikan `*const T`. Dengan akses eksklusif, `xs.as_mut_ptr()` mengembalikan `*mut T`. Jaga agar pemilik tetap hidup dan alokasi tetap stabil saat menggunakan pointer. Rentang yang diinisialisasi berisi `xs.len()` elemen. Daftar dengan kapasitas nol dapat mengembalikan pointer null.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)`, dan literal dengan tujuan `List<Byte>` yang dideklarasikan menyimpan byte secara berurutan. Kode generik mendapatkan tata letak yang sama ketika tipe elemennya terselesaikan ke `Byte`. Daftar ini dapat memasok rentang byte mentah ke fungsi asing (foreign function).

Daftar yang dipasok oleh host atau dimuat dari bytecode dapat menyimpan setiap byte dalam slot nilai yang lebih lebar. Kedua metode pointer memeriksa stride sebelum mengeluarkan rentang multi-elemen. Pengindeksan, iterasi, dan slice pinjaman juga bekerja dengan slot yang lebih lebar ini. Untuk memperoleh byte yang berurutan dari daftar semacam itu, buat pemilik yang dipadatkan (packed) dan salin elemen-elemennya.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Untuk alokasi `List<Int>` dan `Deque<Int>` yang didukung slot nilai (Value-slot), pembacaan dan penulisan mentah 8-byte (`ptr_read`, `ptr_write`) melalui `as_ptr()` dan `as_mut_ptr()` melacak pendukung heap yang diekspor di seluruh Tingkat 0 dan Tingkat 1 sehingga representasi slot nilai Verum didekode dan dienkode secara konsisten serta dicabut sebelum pendukungnya dibebaskan. Alokasi mentah, `List<Byte>` yang dipadatkan, dan buffer asing mempertahankan semantik word mesin polos; API asing tetap mensyaratkan tata letak skalar atau rekaman eksplisitnya sendiri.

### Mutasi {#mutation}

| | |
|---|---|
| `xs.push(value)` | Menambahkan satu elemen di akhir. |
| `xs.try_push(value) -> Result<(), AllocError>` | Pada kegagalan pertumbuhan, mengembalikan kesalahan alokator dan mempertahankan elemen serta kapasitas yang ada. Nilai yang ditolak di-drop. |
| `xs.pop() -> Maybe<T>` | Memindahkan keluar elemen terakhir. |
| `xs.pop_front() -> Maybe<T>` | Memindahkan keluar elemen pertama. Daftar kosong mengembalikan `None`. |
| `xs.append(&mut other)` | Memindahkan semua elemen ke akhir secara berurutan. Daftar yang dikosongkan tetap mempertahankan kapasitasnya. |
| `xs.split_off(at) -> List<T>` | Memindahkan sufiks mulai dari `at` ke dalam daftar baru. |
| `xs.extract_if(predicate) -> List<T>` | Memindahkan elemen yang cocok ke dalam daftar baru. Kedua daftar mempertahankan urutan aslinya. Jika predikat panic, daftar sumber mempertahankan semua elemennya. |
| `xs.insert(index, value)` | Memindahkan nilai ke dalam daftar dan menggeser elemen berikutnya satu posisi ke kanan. |
| `xs.remove(index) -> T` | Memindahkan keluar elemen yang tersimpan dan menggeser elemen berikutnya ke kiri. Referensi yang dibawa oleh nilai kembalian tetap meminjam referen aslinya. |
| `xs.swap_remove(index) -> T` | Memindahkan keluar elemen pada `index` dan mengisi kekosongan dengan elemen terakhir dalam waktu O(1). |
| `xs.swap(i, j)` | Menukar dua elemen di tempat. Indeks yang sama membiarkan daftar tidak berubah. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | memperluas dari iterator |
| `xs.retain(\|x\| pred(x))` | hanya mempertahankan elemen yang cocok |
| `xs.dedup()` | menghapus duplikat berurutan (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | T: Ord |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | T: Ord, lebih cepat, tidak stabil |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Meminjam nilai (`&T`) dan mengkloningnya sekali per elemen. Mensyaratkan `T: Clone`. |
| `xs.fill_with(\|\| make())` | Memanggil generator sekali per elemen. Daftar kosong tidak melakukan panggilan sama sekali. |
| `xs.resize(new_len, value)` | T: Clone |

Baik `swap` maupun `swap_remove` akan panic pada indeks di luar batas. Penerima `@noescape &mut self`-nya membatasi peminjaman eksklusif daftar hanya pada pemanggilan tersebut. Jika Anda menghapus elemen dari `List<&Int>`, referensi yang dikembalikan tetap meminjam bilangan bulat aslinya.

### Pemotongan (slicing) {#slicing}

```verum
xs[a..b]              // panic pada rentang di luar batas
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Untuk `T: Clone`, `xs.take(n)`, `xs.skip(n)`, dan `xs.slice(start, end)` masing-masing
mengembalikan `List<T>` milik sendiri secara independen. Mereka memanggil `clone()` elemen
sekali per posisi yang dipilih, sesuai urutan sumber. Hasil kosong tidak memanggil
metode elemen apa pun. Kedua batas `slice` dijepit ke daftar dan batas
akhir bersifat eksklusif.

### Iterasi {#iteration}

```verum
xs.iter()                 // ListIter<T>      malas (lazy), Item = &T
xs.iter_mut()             // ListIterMut<T>   malas (lazy), Item = &mut T
xs.into_iter()            // IntoList<T>      malas (lazy), Item = T; mengonsumsi xs
xs.drain(start, end)      // Drain<T> memiliki rentang yang dihapus, Item = T

xs.chunks(n)              // List<List<T>>    TERMATERIALISASI
xs.chunks_exact(n)        // List<List<T>>    TERMATERIALISASI, sisa DI-DROP
xs.chunks_exact_remainder(n)  // List<T>      bagian yang dibuang chunks_exact
xs.windows(n)             // List<List<T>>    TERMATERIALISASI
xs.enumerate()            // List<(Int, T)>   TERMATERIALISASI
```

Iterator daftar yang memiliki kepemilikan memindahkan elemen-elemennya. Untuk `List<(Int, &Int)>`, setiap pasangan mempertahankan referensinya ke bilangan bulat asli. Mengumpulkan pasangan ini mempertahankan kedua referensi dalam urutan aslinya.

:::caution{title="Sebagian metode ini mengembalikan alamat heap alih-alih elemen"}
Diperiksa pada Tingkat 0 pada `[1, 2, 3, 4]`, dan pemisahannya tidak berada
di tempat yang mungkin Anda duga:

| Menjawab dengan benar | Menjawab dengan pointer atau lebih buruk |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` membaca string yang tidak terkait dari heap. Panjang
dan pemisahnya benar di seluruh bagian, itulah yang membuat masalah ini
lolos dalam pengujian asap (smoke test): hanya ELEMEN-nya yang salah.

**Mengapa pemisahan terjadi di situ.** Meskipun `List<T>` mendeklarasikan `{ len: Int, cap: Int, ptr: *mut T }`, isi pustaka standar VBC Tingkat-0 yang mengindeks langsung dari bidang pointer mentah masih dapat salah menyelesaikan elemen, sedangkan metode yang menjawab dengan benar dicegat secara native oleh interpreter sehingga isinya tidak pernah dijalankan. Ada 41 pencegatan semacam itu dibandingkan 96 metode yang menyentuh pointer tersebut.

Sampai hal itu diperbaiki, pilihlah ejaan yang dicegat di atas, dan periksa
metode pengembali daftar mana pun yang Anda andalkan dengan mencetaknya satu kali.
:::

`xs.drain(start, end)` langsung menghapus rentang setengah terbuka. Daftar
dapat digunakan sementara elemen yang dihapus dikonsumsi dari kedua ujung.
Men-drop iterator melepaskan setiap elemen yang tersisa satu kali. Kedua batas
harus memenuhi `0 <= start <= end <= xs.len()`. Rentang kosong membiarkan
daftar tetap utuh.

**Kelompok bawah melakukan alokasi.** `List` tidak mengimplementasikan `Iterator` —
`chunks`, `windows`, dan `enumerate` adalah metode pada `List` itu sendiri dan masing-masing
membangun seluruh hasil sebelum mengembalikannya, sehingga `xs.chunks(n)` pada daftar
sejuta elemen mengalokasikan chunk senilai sejuta elemen
entah Anda mengonsumsi semuanya atau tidak. Bentuk malasnya ada dan dicapai
melalui `iter()`, yang memang mengimplementasikan `Iterator`:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — malas
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — malas
xs.iter().enumerate()     // malas
```

### Pencarian {#searching}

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

### Konversi {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // kloning ke dalam List baru
```

### Contoh {#example}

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

### Jebakan — `swap_remove` merusak urutan {#pitfall-swapremove-destroys-order}

`swap_remove(i)` berbiaya O(1) karena menukar dengan elemen terakhir. Jika
urutan penting, gunakan `remove(i)` (O(n)).

---

## `Map<K, V>` — peta hash {#map-hash-map}

Peta hash dengan `K: Hash + Eq`.
[Implementasi sumber](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
menggunakan probing Robin Hood; interpreter menggunakan representasi runtime yang terpisah. Lihat
[Dukungan Map](#map-support) untuk keterbatasan API yang diakibatkannya.

Dua peta bernilai setara ketika keduanya berisi kunci yang sama dan setiap nilai
yang bersesuaian bernilai setara, terlepas dari urutan penyisipannya. `V: PartialEq` mendukung
perbandingan. `V: Eq` secara tambahan memberi peta kesetaraan refleksif. Kunci dan
nilai dapat berpartisipasi tanpa mengimplementasikan `Debug`.

Tanda tangan dan bentuk pemanggilan di bagian ini adalah kutipan referensi,
bukan program mandiri. Untuk contoh pencarian yang lengkap, lihat
[buku resep koleksi](/id/docs/cookbook/collections#map-values-and-mutable-access).

### Konstruksi {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Ukuran {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Akses {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // panic jika tidak ada
```

`get` menerima kuncinya berdasarkan nilai dan mengembalikan `V` di dalam `Maybe`; metode ini tidak
mengembalikan referensi ke slot nilai peta. Ini bukan janji salinan
mendalam (deep copy): nilai yang berisi referensi masih dapat menjadi alias bagi objek lain.
`get_mut` meminjam kunci dan, jika ada, mengembalikan referensi mutable
ke nilai yang tersimpan. Mengganti `*value` melalui referensi tersebut memperbarui
peta asli.

Jaga agar peta tetap hidup dan akhiri pinjaman yang dikembalikan sebelum menyisipkan,
menghapus, atau membersihkan entri, mencadangkan kapasitas, menyusutkan, atau
membangun ulang tabelnya. Operasi-operasi ini dapat menghapus atau merelokasi slot.
Mengubah nilai yang tersimpan melalui `&mut V` tidak mengizinkan perubahan
konkuren pada struktur peta. Ini adalah persyaratan validitas; ini bukan
klaim bahwa setiap penggunaan referensi usang akan terdeteksi.

### Mutasi {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // mengembalikan nilai lama jika ada
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter menghasilkan (K, V)
```

Dengan `m.insert_if_absent(key, value)`, kunci yang kosong mengembalikan `Result.Ok` dengan referensi mutable ke nilai yang baru disimpan. Kunci duplikat mempertahankan kunci dan nilai yang tersimpan. Dalam kasus ini `Result.Err` mengembalikan nilai yang diberikan kepada pemanggil. Akhiri pinjaman mutable sebelum menghapus entri atau mencadangkan kapasitas.

### Dukungan Map {#map-support}

Pemeriksaan interpreter yang terfokus mencakup kunci yang ada dan yang hilang, penggantian skalar
melalui `get_mut`, dan mutasi di dalam nilai varian bersarang. Pemanggilan `get`
berikutnya mengamati entri yang telah berubah. Ini tidak menetapkan dukungan Map yang lengkap.

Metode sumber dan representasi runtime tidak berbagi satu tata letak
entri: sumber menggunakan slot yang berisi kunci, nilai, hash, dan jarak
probe, sementara interpreter menyimpan pasangan kunci/nilai.

API entry dan metode lain yang mengakses tata letak sumber, termasuk
`get_key_value` dan `remove_entry`, masih belum lengkap. Kegagalan tidak
terbatas pada peta kosong. Keberhasilan `get` tidak menetapkan bahwa metode-metode ini
dapat membaca tabel yang sama dengan benar. Pembantu iterator dan penyalinan peta
juga memiliki keterbatasan terpisah yang tercantum di bawah [cacat terbuka](#open-defects-in-collections).

Gunakan `get` atau `get_or` diikuti oleh `insert` untuk kode sisip-atau-perbarui;
[buku resep](../cookbook/collections.md#the-entry-api) menunjukkan pola ini.
Hasil interpreter ini tidak menetapkan dukungan AOT native, dukungan
entry-API umum, atau penegakan setiap aturan invalidasi pinjaman.

### API Entry — sisip-atau-perbarui tanpa pencarian ganda {#entry-api-insert-or-update-without-double-lookup}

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

// Hanya pada Occupied:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // mengembalikan nilai lama
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Iterasi {#iteration-1}

| Metode | Iterator | Item |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; mengonsumsi peta |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; mengonsumsi entri |

Setiap pemanggilan `next()` pada drain peta memindahkan satu kunci dan nilai yang terisi ke pemanggil. Men-drop drain lebih awal men-drop entri yang tersisa. Peta kosong mempertahankan kapasitasnya untuk penyisipan berikutnya.

`keys()` dan `values()` mengembalikan iterator. Panggil `next()` untuk memajukannya;
saat habis akan mengembalikan `Maybe.None`. `keys_list()` dan `values_list()` mengumpulkan
nilai milik sendiri ke dalam daftar dan mensyaratkan `Clone` untuk tipe item yang bersangkutan.
Untuk iterator kunci atau nilai, `len()` menghitung entri yang masih tersedia.
Pemanggilan `next()` yang berhasil mengurangi hitungan ini sebanyak satu. Iterator atas peta kosong
memiliki panjang nol.
Operasi-operasi ini memiliki cakupan interpreter untuk peta yang terisi maupun kosong.

Interpreter membaca kedua bidang di tempat dan menghitung 76 pada contoh ini.
Di macOS, program native berhenti dengan segmentation fault.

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

**Urutan iterasi TIDAK DITENTUKAN.** `Map` menggunakan pengalamatan terbuka (open-addressed) dengan
tombstone dan `resize` memindahkan entri, sehingga urutannya merupakan fungsi dari
hash dan riwayat penyisipan — misalnya, menyisipkan
`zebra, apple, mango, kiwi` lalu mengiterasi kuncinya dapat menghasilkan
`mango kiwi apple zebra`. Tidak ada apa pun di `core/collections/map.vr` yang menjanjikan
hal lain, dan implementasi `Hash` di bawah ini sengaja bersifat tidak bergantung pada urutan
dengan alasan yang sama. Urutkan kunci ketika Anda membutuhkan urutan, dan jangan pernah
membandingkan iterasi `Map` terhadap literal dalam pengujian.

Iterasi bersama mempertahankan kepemilikan di dalam peta. Kunci dan nilai affine dapat
diperiksa melalui referensi yang dikembalikan, termasuk ketika beberapa kunci berbagi
hash yang sama. `into_iter()` memindahkan kepemilikan setiap kunci dan nilai ke pemanggil.

`iter_mut()` meminjam peta secara eksklusif dan menghasilkan kunci bersama serta nilai
mutable. Penulisan melalui nilai yang dikembalikan mengubah entri yang dilihat oleh `get()`.
`values_mut()` hanya menghasilkan nilai mutable. Jaga agar peta tetap hidup sampai
iterator dan entri pinjamannya selesai digunakan. `drain()` menghapus entri
dan menghasilkan pasangan milik sendiri.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Sketsa API Entry {#entry-api-sketches}

Sketsa referensi ini menjelaskan API entry yang dideklarasikan dan tetap mempertahankan
[keterbatasan interpreter](#map-support) di atas.

```verum
// menghitung kata
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// mengelompokkan berdasarkan kunci
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// sisip atau perbarui
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Jebakan — melakukan mutasi saat mengiterasi {#pitfall-mutating-while-iterating}

Jangan menyisipkan, menghapus, membersihkan, atau mengubah ukuran peta saat iteratornya sedang
digunakan. Kumpulkan perubahan dan terapkan setelah iterasi, atau gunakan `retain`.

---

## `Set<T>` — himpunan hash {#set-hash-set}

`T: Hash + Eq`.

### Konstruksi {#construction-2}

| Konstruktor | Hasil |
|---|---|
| `Set.new()` | Himpunan kosong |
| `Set.with_capacity(cap)` | Himpunan kosong dengan ruang untuk setidaknya `cap` elemen |
| `Set.from(values)` | Himpunan yang berisi nilai-nilai unik dari array |

### Ukuran & akses {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // mengembalikan nilai yang tersimpan
```

`s.iter()` meminjam himpunan dan memiliki tipe item `&T`. Baik `s.into_iter()`
maupun `s.drain()` menghasilkan elemen milik sendiri. Menyisipkan duplikat mengembalikan `false`
dan mempertahankan kunci yang tersimpan. Mengkloning himpunan yang elemennya mengimplementasikan `Clone`
menghasilkan himpunan yang independen. Di macOS, program native yang membuat dan
menyalin `Set<Text>` atau menyimpan kunci dengan destruktor kustom dapat berhenti
saat eksekusi.

Drain himpunan melewati kunci yang dihapus. Setelah habis, pemanggilan `next()` selanjutnya mengembalikan `Maybe.None`.

`find(predicate)` mengembalikan `Maybe.Some` dengan kunci pertama yang cocok dalam urutan penelusuran, atau `Maybe.None` ketika predikat tidak cocok dengan kunci mana pun. Referensi yang dikembalikan meminjam kunci yang tersimpan dari himpunan.

### Mutasi {#mutation-2}

```verum
s.insert(value) -> Bool        // true jika baru
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // hapus + kembalikan nilai yang tersimpan
s.replace(value) -> Maybe<T>   // ganti jika ada
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` menyisipkan kunci yang belum ada dan mengembalikan `Maybe.None`. Untuk kunci yang setara, himpunan menyimpan kunci yang masuk dan mengembalikan kunci sebelumnya dalam `Maybe.Some`.
`into_list()` mengonsumsi himpunan dan mengembalikan kuncinya dalam urutan yang tidak ditentukan. Daftar tersebut mempertahankan kepemilikan setiap kunci yang tersimpan.
Kedua operasi menerima kunci affine yang mengimplementasikan `Hash` dan `Eq`.

### Aljabar himpunan {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — himpunan BARU, bukan iterator
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Keempatnya langsung mengembalikan `Set<T>`**, dibangun secara eager — `union` mengkloning
`self` dan menyisipkan elemen sisi lainnya. Mereka bukan tampilan malas,
tidak ada yang perlu di-`.collect()`, dan `Set<T>` tidak memiliki `.copied()`. Oleh karena itu,
masing-masing mensyaratkan `T: Clone`.

`a.extend_from_set(&b)` menambahkan kunci dan mempertahankan perwakilan di `a` ketika kedua himpunan berisi kunci yang setara. `a.remove_from_set(&b)` menghapus kunci persekutuannya. `a.symmetric_difference_update(&b)` menghapus kunci persekutuan dan menambahkan kunci yang hanya ditemukan di `b`. Setiap pembaruan meminjam himpunan sumber selama pemanggilan berlangsung.

Irisan di tempat `a.retain_from_set(&b)` menghapus setiap kunci dari `a` yang tidak memiliki kunci yang setara di `b`. Setiap kunci yang bertahan mempertahankan nilai aslinya dalam himpunan penerima. Operasi ini juga menerima kunci affine.

### Contoh {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Implementasi protokol {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // tidak bergantung urutan
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Ditambah operator himpunan pada &Set<T>: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// serta operator di-tempat BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

Implementasi `Eq` dan `Hash` tidak bergantung pada urutan — dua himpunan dengan
elemen yang sama tetapi urutan penyisipan berbeda bernilai setara dan menghasilkan hash
yang identik. Implementasi mendelegasikan ke `Map<T, ()>` yang mendasarinya
sehingga semantik himpunan otomatis mengikuti invarian tidak-bergantung-urutan milik peta.

---

## `Multiset<T>` — hash bag dengan multiplisitas {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Generalisasi dari `Set<T>`: setiap elemen membawa
**multiplisitas** bilangan bulat ≥ 1. Menyisipkan nilai yang sudah ada →
multiplisitas bertambah; menghapus → berkurang; mencapai nol mengusir
entri tersebut.

Didukung oleh `Map<T, Int>` persis seperti `Set<T>` didukung oleh
`Map<T, ()>` — hashing Robin-Hood yang sama, operasi per elemen O(1)
teramortisasi yang sama.

### Dua ukuran yang berbeda {#two-distinct-sizes}

Multiset memiliki dua gagasan "ukuran" yang alami, keduanya diekspos:

| Metode | Mengembalikan | Biaya |
|---|---|---|
| `distinct_len()` | jumlah elemen unik (= \|support\|) | O(1) |
| `cardinality()` | jumlah seluruh multiplisitas (Σ hitungan) | O(1) — ter-cache |

`len()` yang sudah usang **tidak** disediakan untuk memaksa pilihan —
`Set.len()` memiliki satu jawaban, `Multiset.len()` akan memiliki dua; membuat
pemanggil memilih mencegah bug salah-ukuran secara diam-diam.

### Konstruksi {#construction-3}

| Konstruktor | Perilaku |
|---|---|
| `Multiset.new()` | Membuat bag kosong. |
| `Multiset.with_capacity(cap)` | Mengalokasikan bucket terlebih dahulu untuk kunci-kunci unik. |
| `Multiset.try_with_capacity(cap)` | Mengembalikan bag atau `AllocError`. Luapan kapasitas mempertahankan ukuran yang diminta. |
| `Multiset.from(values)` | Menerima array kunci dan menghitung setiap kemunculan. |
| `Multiset.from_counts(pairs)` | Menerima array pasangan kunci dan hitungan. Hitungan positif dijumlahkan. Hitungan nol dan negatif tidak menyumbangkan apa pun. |

Kedua konstruktor array mengambil kepemilikan kuncinya. Kunci memerlukan `Hash + Eq`. Pencarian dan penghapusan pinjaman juga bekerja untuk kunci tanpa implementasi `Clone`.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Akses {#access-2}

```verum
m.distinct_len() -> Int        // |support|
m.cardinality()  -> Int        // Σ multiplisitas
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // multiplisitas v (0 jika tidak ada)
m.contains(&v) -> Bool         // count(v) > 0
```

### Mutasi {#mutation-3}

```verum
m.insert(value)            -> Int      // mengembalikan multiplisitas baru
m.insert_n(value, n)       -> Int      // tambah sebesar n; n ≤ 0 tidak melakukan apa-apa
m.remove(&value)           -> Int      // kurangi sebesar 1; jenuh pada 0
m.remove_n(&value, n)      -> Int      // kurangi sebesar n; jenuh
m.remove_all(&value)       -> Int      // usir seluruhnya; mengembalikan hitungan yang diusir
m.clear()
m.retain(|v, count| pred(v, count))    // menjaga `cardinality` tetap konsisten
```

Padanan yang dapat gagal (`try_insert`, `try_insert_n`, `try_reserve`)
mengembalikan `Result<_, AllocError>` alih-alih panic saat pertumbuhan.

### Operasi aljabar {#algebraic-operations}

Aljabar multiset standar (Knuth TAOCP §4.6.3) atas (ℕ, +, max, min):

| Operasi | Semantik per elemen | Notasi |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (jumlah terpisah multiset) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` mengikuti definisi multiset
(masing-masing multiplisitas setiap elemen ≤, ≥, tidak berbagi support).

### Iterasi {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — unik + multiplisitas
m.distinct_iter()              // Iterator<&T>                  — hanya yang unik
m.to_list()       -> List<T>   // bentangkan berdasarkan multiplisitas (sejumlah cardinality entri)
m.to_count_list() -> List<(T, Int)>   // (elemen, hitungan) tanpa pembentangan
```

Kedua kursor meminjamkan kunci yang tersimpan. Membuat bag milik sendiri lainnya dengan metode aljabar atau membentangkan isinya dengan `to_list` atau `to_count_list` mensyaratkan `T: Clone`.

Jika predikat `retain` melempar pengecualian, entri yang sudah ditolak tetap terhapus. Bag mempertahankan total multiplisitas yang benar dari kunci-kunci yang bertahan.

Di macOS, menambahkan tiga kemunculan kunci affine yang sudah ada dua kali dapat mengembalikan multiplisitas yang salah dalam eksekutabel native. Interpreter mengembalikan lima.

### Statistik {#statistics}

```verum
m.mode() -> Maybe<&T>          // elemen dengan multiplisitas terbesar (seri diputus secara sebarang)
```

### Kapan memilih Multiset vs Set {#when-to-choose-multiset-vs-set}

* **Set** — identitas / keanggotaan saja; "apakah x ada?".
* **Multiset** — penghitungan frekuensi; "berapa kali x muncul?". Agregasi statistik, deduplikasi-dengan-hitungan, semantik bag MVCC, struktur simpleks-multiset, multiset sub-holon fraktal-holon.

### Implementasi protokol {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // setiap elemen bermultiplisitas sama
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

Kesetaraan multiset bersifat struktural — support yang sama, multiplisitas per elemen
yang sama. Dua multiset dengan elemen yang sama tetapi urutan
penyisipan berbeda bernilai setara.

---

## `Deque<T>` — antrean ujung ganda {#deque-double-ended-queue}

Buffer melingkar (ring buffer). Push/pop O(1) di kedua ujung.

| Konstruktor | Perilaku |
|---|---|
| `Deque.new()` | Membuat deque kosong. |
| `Deque.with_capacity(cap)` | Mengalokasikan ruang di awal untuk setidaknya `cap` elemen (panik saat alokasi gagal). |
| `Deque.try_with_capacity(cap)` | Pra-alokasi yang dapat gagal dan mengembalikan `Maybe<Deque<T>>`. |
| `Deque.from(list)` | Memindahkan elemen dari `List<T>` milik sendiri (`From<List<T>>`). |
| `Deque.from_list(&list)` | Mengkloning elemen dari `List<T>` pinjaman (`T: Clone`). |
| `Deque.from_iter(iter)` | Membangun deque dengan mengonsumsi sembarang `Iterator<Item = T>`. |
| `deque(&[1, 2, 3])` | Pembantu praktis (diekspor ulang di `core.collections`) yang mengkloning dari slice (`T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = depan
q[i]                      // panic jika di luar batas
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` mengimplementasikan `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>`, dan `Length`.

Gunakan sebagai FIFO (`push_back` + `pop_front`) atau LIFO (`push_back` + `pop_back`).

Menghapus elemen dari depan `Deque<&Int>` mengembalikan referensi yang
tersimpan. Referensi tersebut dapat hidup lebih lama dari deque ketika referennya juga demikian.
Mengembalikan referensi ke bilangan bulat lokal yang masuk ke dalam antrean akan ditolak.

`Deque.from_iter(cursor)` mengonsumsi kursor dan menambahkan setiap item sesuai urutan
yang dikembalikan oleh `next()`. Sebuah deque dapat menyimpan referensi yang dipegang kursor ke nilai
eksternal. Referensi ke dalam kursor yang dikonsumsi akan hidup lebih lama dari penyimpanannya dan
ditolak.

`q.split_off(at)` memindahkan sufiks ke dalam deque baru sesuai urutan aslinya.
`at` elemen pertama tetap berada di `q`. Pemecahan mendukung elemen affine dan
panic jika `at` negatif atau melebihi `q.len()`.

`q.truncate(n)` membuang elemen berlebih dari belakang dan mempertahankan kapasitas yang
telah dialokasikan. Panjang negatif mengosongkan deque.

`q.resize(n, &value)` memanggil `value.clone()` sekali per elemen yang ditambahkan. Penyusutan
membuang elemen dari belakang. `q.intersperse(&separator)` mengkloning elemen
ke dalam deque baru dan menyisipkan satu klon pemisah di antara setiap pasangan.
Sebuah klon dapat mempertahankan referensi ke sumbernya, sehingga eksemplar yang dipinjam harus
hidup lebih lama dari referensi semacam itu dalam hasilnya.

`q.fold(seed, step)` mengunjungi elemen dari depan ke belakang. Setiap pemanggilan ke `step`
mengambil akumulator sebelumnya berdasarkan nilai dan meminjam elemen saat ini.
Deque kosong mengembalikan seed. Referensi yang dibawa oleh seed, dipinjam
dari elemen, atau ditangkap oleh callback mempertahankan masa hidup aslinya.

`q.is_sorted()` membandingkan elemen yang berdekatan dalam urutan logis. Fungsi perbandingan
yang diteruskan ke `is_sorted_by` dan fungsi kunci yang diteruskan ke
`is_sorted_by_key` meminjam elemen aslinya. Operasi-operasi ini juga bekerja
dengan elemen affine.

`q.extract_if(predicate)` mengunjungi setiap elemen dari depan ke belakang. Metode ini memindahkan
elemen yang cocok ke dalam daftar dan menjaga yang lainnya tetap di deque. Keduanya mempertahankan
urutan aslinya. Jika predikat melempar pengecualian, setiap elemen tetap berada di slot
aslinya.

`q.dedup()` mempertahankan elemen pertama dalam setiap deretan nilai yang sama dan mengembalikan
jumlah yang dihapus. `dedup_by` menyediakan uji kesetaraan, dan `dedup_by_key`
membandingkan kunci dari elemen terakhir yang dipertahankan dan elemen saat ini.
Jika fungsi perbandingan atau kunci melempar pengecualian, deque mempertahankan semua elemen
aslinya secara berurutan.

---

## `BinaryHeap<T>` / `MinHeap<T>` — antrean prioritas {#binaryheap-minheap-priority-queue}

Max-heap: `BinaryHeap<T>`. Min-heap: `MinHeap<T>`. `T: Ord`.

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
BinaryHeap.from_list(list)   // heapify dalam O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // pengurasan tak terurut; HeapDrain
h.drain_sorted()          // menghasilkan dalam urutan heap; HeapDrainSorted
h.into_sorted_list() -> List<T>   // menaik; `to_list` mempertahankan urutan heap
h.iter()                  // tak terurut
```

`push_pop(value)` mengembalikan masukan ketika heap kosong atau peringkat masukan
minimal setinggi maksimum saat ini. Jika tidak, metode ini mengembalikan maksimum lama dan
menyimpan masukan. `replace(value)` selalu menyimpan masukan dan mengembalikan maksimum
sebelumnya sebagai `Maybe<T>`. Pada heap yang tidak kosong, `PeekMut.replace(value)` mengonsumsi
penjaga (guard) dan mengembalikan maksimum lama secara langsung. Ketiga operasi memindahkan
kepemilikan elemen yang dikembalikan dan menerima nilai affine yang mengimplementasikan `Ord`.

`BinaryHeap.from_list(items)` mengonsumsi daftar dan membangun heap dalam alokasi yang
sudah ada dalam waktu linear. `into_sorted_list()` mengembalikan elemen-elemen
dalam urutan menaik dalam alokasi tersebut. Operasi-operasi ini dan
`heap.extract_if(predicate)` memindahkan elemen, termasuk nilai affine.
Ekstraksi memulihkan urutan heap untuk elemen yang dipertahankan. Jika predikat
panic, heap mempertahankan semua elemennya.

`BinaryHeap.from_iter(cursor)` mengumpulkan item dan membangun heap dalam waktu
linear. `extend` dan `try_extend` menyisipkan item ke dalam heap yang ada. Item
yang sama mempertahankan multiplisitasnya saat di-pop.

`heap.iter()` mengunjungi elemen dalam urutan heap. Pemanggilan pertama ke `next()` pada
max-heap yang tidak kosong menghasilkan referensi ke elemen terbesarnya. Referensi tersebut
meminjam heap dan dapat hidup lebih lama dari kursor lokal yang menghasilkannya.

`heap.top_k(k)` mengkloning elemen terbesar dalam urutan menurun.
`heap.bottom_k(k)` mengkloning yang terkecil dalam urutan menaik. Keduanya mengembalikan
daftar kosong ketika `k <= 0` dan menyertakan duplikat.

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

### Min-heap melalui pembungkusan {#min-heap-via-wrapping}

Untuk "min berdasarkan kunci kustom", bungkus nilai dalam `Reverse<T>`:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Implementasi protokol {#protocol-implementations-2}

| batasan | protokol | tipe | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | membandingkan elemen dalam urutan prioritas |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | meng-hash elemen dalam urutan menaik |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

Kesetaraan dan hashing memeringkat posisi elemen dan membiarkan heap
tetap utuh. Heap dengan elemen dan multiplisitas yang sama bernilai setara dan
menghasilkan hash yang sama meskipun urutan penyisipannya berbeda.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — terurut {#btreemap-btreeset-ordered}

B-tree menyimpan kunci dalam urutan yang didefinisikan oleh `K: Ord`. Setiap simpul menampung hingga sebelas kunci. Ketika sebuah simpul penuh, penyisipan memecahnya dan memindahkan kunci median beserta nilainya ke induknya.

Penyisipan dan penghapusan memindahkan kunci dan nilai. Kunci affine memerlukan implementasi `Ord` dan nilainya juga boleh bersifat affine. Kunci yang setara menggantikan nilai yang tersimpan. `insert` mengembalikan nilai sebelumnya dalam `Maybe.Some` dan mempertahankan jumlah entri. Menyisipkan kunci baru mengembalikan `Maybe.None`. `get(&key)` menggunakan pengurutan yang sama dan mengembalikan `Maybe.None` ketika kunci tidak ada.

`get_mut(&key)` mengembalikan referensi mutable ke nilai untuk kunci yang ada. Memutasi nilai pinjaman tersebut memperbarui entri di tempat. `remove_entry(&key)` menghapus entri yang kuncinya bernilai setara dengan argumen. Pasangan yang dikembalikan berisi kunci yang tersimpan dan nilainya. Kedua operasi mengembalikan `Maybe.None` ketika kunci tidak ada. `pop_first()` menghapus entri terkecil dan `pop_last()` menghapus yang terbesar.

`iter_mut()` mengunjungi entri dalam urutan kunci. Setiap pasangan meminjam kunci bersama dan nilai mutable-nya dari simpul pohon yang sama. Memperbarui nilai terlihat melalui `get` berikutnya, termasuk ketika kunci mengurutkan hanya berdasarkan salah satu bidangnya.

`keys_list()` mengkloning kunci, `values_list()` mengkloning nilai, dan `to_entries()` mengkloning kedua bidang dari setiap pasangan. Ketiga daftar mengikuti pengurutan kunci. Sebuah klon dapat meminjam bidang dari entri yang tersimpan. Pohon harus tetap hidup selama referensi tersebut digunakan.

`filter` dan `partition` memanggil predikat sekali per entri dalam urutan kunci. Penyaringan hanya mengkloning entri yang lolos predikat. `fold` mengunjungi entri dalam urutan yang sama. Nilai yang dipetakan dapat meminjam bidang dari entri asli. Jaga agar pohon tetap hidup saat menggunakan bidang tersebut.

`into_iter()` mengonsumsi pohon dan menghasilkan entri tersimpannya dalam urutan kunci. Peta menghasilkan `(K, V)` dan himpunan menghasilkan `T`. Men-drop iterator men-drop entri yang tersisa. Referensi yang tersimpan tetap dapat digunakan selama referennya hidup. Gunakan `iter()` untuk meminjam entri dan mempertahankan pohon untuk operasi selanjutnya.

`drain()` mengosongkan peta dan menghasilkan pasangan kunci-nilai yang tersimpan dalam urutan kunci. Peta dapat menerima entri baru saat iterator drain masih digunakan. `into_keys()` dan `into_values()` mengonsumsi peta dan mengembalikan kunci atau nilai yang tersimpan dalam urutan yang sama. `destination.append(&mut source)` memindahkan entri ke tujuan dan mengosongkan sumber. Untuk kunci yang setara, tujuan mempertahankan kunci tersimpannya dan mengambil nilai dari sumber.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Di sini `previous` adalah `Maybe.Some(34)`, `current` adalah `Maybe.Some(73)`, dan `prices.len()` adalah `1`.

### Operasi umum (keduanya BTreeMap/BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` mensyaratkan `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` juga menyediakan `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | terurut menaik |
| `.keys() / .values() / .values_mut()` | hanya untuk peta |
| `.into_iter()` | mengonsumsi pohon dan menghasilkan entri milik sendiri |
| `.drain()` | menguras semua entri (`K: Clone, V: Clone` pada peta; `T: Clone` pada himpunan) |
| `.retain(\|k, v\| pred) / \|v\| pred` | mensyaratkan `Clone` pada kunci/nilai yang dipertahankan |
| `.clear()` |  |

### Operasi terurut {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // terkecil
m.last_key_value()  -> Maybe<(&K, &V)>    // terbesar
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // iterator dalam rentang (referensi bersama)
m.iter_mut()  m.values_mut()     // iterasi mutable berlaku untuk seluruh peta
m.split_off(&key) -> BTreeMap<K,V>   // pecah menjadi dua bagian (K: Clone, V: Clone)
```

### API Entry {#entry-api}

Bentuknya sama dengan API entry milik `Map` (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), dengan `where K: Clone, V: Clone` pada
metode mutasi `BTreeEntry`.

### Contoh — metrik berjendela {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … isi …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Panduan pemilihan {#choice-guide}

| Kebutuhan | Gunakan |
|---|---|
| pencarian kunci, urutan sebarang | `Map<K,V>` (hash) |
| pencarian kunci **+** iterasi terurut | `BTreeMap<K,V>` |
| keanggotaan himpunan, urutan sebarang | `Set<T>` |
| keanggotaan himpunan **+** iterasi terurut / kueri rentang | `BTreeSet<T>` |
| antrean FIFO/LIFO | `Deque<T>` |
| antrean prioritas | `BinaryHeap<T>` (atau bungkus dalam `Reverse` untuk min-heap) |
| "sekadar daftar" | `List<T>` |

---

## Utilitas slice (`slice.vr`) {#slice-utilities-slice-vr}

> **Status: partial**.
> `&[T]` adalah tipe tingkat sumber untuk tampilan pinjaman dari deretan
> `T` yang bersebelahan, namun di runtime VBC penerima slice berbagi jenis
> runtime `List`, sehingga metode yang dideklarasikan di `implement<T> [T] { ... }` yang
> tidak juga ada pada `List<T>` didispatch melalui `CallM` dan dapat gagal dengan
> `method 'List.<name>' not found`. Permukaan yang berfungsi — metode
> dengan implementasi `List<T>` yang paralel — teruji kesesuaiannya
> di bawah `--interp`:
>
> | Metode | Kesesuaian |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | didukung |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | didukung |
> | `min`, `max`, `contains` | didukung |
> | `iter()` → `SliceIter.next()` | didukung |
>
> Metode khusus slice — `eq_slice`, `cmp_slice`, `to_list`,
> `binary_search`, `partition_point`, `position` / `rposition`,
> `is_sorted`, `starts_with` / `ends_with` — tetap terbatas karena `&[T]`
> berbagi jenis dispatch runtime `List` pada titik pemanggilan tersebut.

`&[T]` adalah tipe bersama untuk "tampilan pinjaman dari deretan `T` yang
bersebelahan". Semua `.iter()` dan pengindeksan koleksi menghasilkan slice bilamana
masuk akal.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // geser, ukuran-n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // iterator sub-slice
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // jembatan unsafe (tidak ada as_mut_ptr pada [T])
```

`List<T>.as_slice()` dan `List<T>.as_mut_slice()` memberi Anda `&[T]` /
`&mut [T]` untuk interoperabilitas dengan fungsi yang menerima slice.

### Menukar elemen melintasi pemecahan {#exchanging-elements-across-a-split}

Untuk slice mutable, `split_at_mut(middle)` mengembalikan bagian sebelum `middle`
dan bagian yang dimulai di sana. Kedua bagian meminjam pemilik yang sama. Satu elemen
dari masing-masing bagian dapat diteruskan ke `swap` dalam pemanggilan yang sama. Memecah di nol
membiarkan bagian pertama kosong. Memecah di panjangnya membiarkan bagian kedua kosong.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Sebuah slice juga memiliki metode `swap(a, b)`. Kedua indeks relatif terhadap slice
tersebut. Indeks yang sama membiarkan elemen di tempatnya, dan salah satu indeks di luar
slice memicu asersi batas.

### Mencari dan mengurutkan slice pinjaman {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` mengambil kueri pinjaman dan fungsi yang mengekstrak
kunci terurut dari setiap elemen. Slice tersebut harus sudah terurut berdasarkan kunci
tersebut. Keberhasilan mengembalikan `Result.Ok(index)` pada satu elemen yang cocok. Kegagalan
mengembalikan `Result.Err(index)` pada posisi penyisipan, termasuk di kedua ujung.

`sort_by` dan `sort_by_key` mempertahankan urutan asli elemen yang setara.
Keduanya membandingkan elemen pinjaman dan memindahkannya dengan menukar, sehingga elemen affine
dan kunci dapat berpartisipasi. Penyimpanan sementaranya sebanding dengan
panjang slice dan menyimpan posisi bilangan bulat.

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

`fill` meminjam pendonornya dan mengkloningnya ke dalam setiap elemen. Bilangan bulat seperti
`fill(42)` dipinjam secara otomatis. `copy_from` dan `copy_from_slice`
mensyaratkan panjang slice yang sama dan elemen `Copy`.

`rows.as_slice().chunks(2)` meminjam dari `rows`. Dengan `[11, 13, 17]`,
pemanggilan berturut-turut ke `next()` menghasilkan `[11, 13]`, lalu `[17]`, lalu `Maybe.None`.
Anda masih dapat membaca chunk pertama setelah memperoleh yang kedua selama `rows`
tetap hidup. Interpreter juga mengembalikan chunk persis pertama, jendela
geser, atau potongan yang dibatasi predikat.
Di macOS, kompilasi native juga dapat menolak target metode slice untuk
`binary_search_by_key` atau pemanggilan pembanding di `sort_by`.


---

## Ringkasan implementasi {#implementation-summary}

| Koleksi | Implementasi bawaan | Catatan |
|---|---|---|
| `List<T>` | buffer bersebelahan yang dapat tumbuh, faktor = 2 | `@repr(contiguous, growth = N)` dapat ditimpa |
| `Map<K,V>` | probing Robin Hood di sumber; penyimpanan interpreter terpisah | Lihat [Dukungan Map](#map-support); sumber dan interpreter menggunakan representasi entri yang berbeda. |
| `Set<T>` | `Map<T, ()>` Robin Hood | pembungkus tipis di atas `Map<T, ()>`; mewarisi `Eq` dan `Hash` yang tidak bergantung pada urutan |
| `Multiset<T>` | `Map<T, Int>` Robin Hood | menyimpan cache total `cardinality()` dan jumlah unik `distinct_len()` |
| `BTreeMap<K,V>` | B-tree dengan derajat minimum 6 | hingga sebelas kunci per simpul |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | diurutkan oleh `T: Ord` |
| `BinaryHeap<T>` | binary heap berbasis array | tata letak biner |
| `Deque<T>` | ring buffer | rotasi hanya berupa pembaruan pointer |

## Perbandingan kompleksitas {#complexity-comparison}

| Koleksi | Pencarian / Akses | Sisip | Hapus | Ujung Push / Pop | Iterasi terurut |
|---|---|---|---|---|---|
| `List<T>` | `O(1)` per indeks; `O(n)` pencarian | `O(1)`* belakang, `O(n)` tengah | `O(1)` belakang / `swap_remove`, `O(n)` terurut | `O(1)`* belakang, `O(n)` depan | Urutan indeks |
| `Deque<T>` | `O(1)` per indeks | `O(1)`* depan/belakang, `O(n)` tengah | `O(1)` depan/belakang, `O(n)` tengah | `O(1)`* kedua ujung | Urutan penyisipan / antrean |
| `Map<K, V>` | `O(1)` rata-rata | `O(1)`* rata-rata | `O(1)` rata-rata | — | Tidak ditentukan |
| `Set<T>` | `O(1)` rata-rata | `O(1)`* rata-rata | `O(1)` rata-rata | — | Tidak ditentukan |
| `Multiset<T>` | `O(1)` rata-rata | `O(1)`* rata-rata | `O(1)` rata-rata | — | Tidak ditentukan |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | `O(log n)` min/maks (`pop_first`/`pop_last`) | Urutan `Ord` menaik |
| `BinaryHeap<T>` / `MinHeap<T>` | `O(1)` intip maks/min | `O(log n)` | `O(log n)` pop maks/min | `O(log n)` | Melalui `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | `O(1)` rata-rata | `O(1)` rata-rata | `O(1)` rata-rata | `O(1)` pengusiran LRU | Urutan kebaruan (recency) |
| `Trie<V>` | `O(\|key\|)` byte | `O(\|key\|)` byte | `O(\|key\|)` byte | — | Penelusuran prefiks |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | `O(1)` per penarikan berbobot | `O(n)` pembangunan (`from_weights`) | — | — | — |

*\* Kompleksitas teramortisasi di seluruh pengubahan ukuran atau langkah kompresi jalur.*

---

## Cache {#caches}

### `LruCache<K, V>` {#lrucache}

Menyisipkan kunci yang setara menggantikan nilainya dan mengembalikan nilai sebelumnya.
`get(&mut self, key: &K) -> Maybe<V>` memindahkan entri yang cocok ke posisi
paling baru digunakan dan mengembalikan salinan milik sendiri (mensyaratkan `V: Clone`).
`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` juga menandai kunci
yang ada sebagai paling baru digunakan dan memperbarui `hits()` / `misses()`,
tetapi meminjam nilai yang tersimpan secara mutabel di tempat tanpa mensyaratkan
`V: Clone` — cocok untuk pembaruan di tempat atau nilai berkeadaan non-`Clone`
(ikatan kunci `@noescape` menjaga `&mut V` yang dikembalikan terikat semata-mata
pada `&mut self`; selesaikan peminjaman sebelum memutasi cache melalui `insert`,
`remove`, atau `clear`).
`peek` membiarkan posisi entri tidak berubah dan mengembalikan salinan milik
sendiri (`V: Clone`). Kunci mensyaratkan `Hash + Eq`. `remove` memindahkan
nilai yang tersimpan ke pemanggil, termasuk nilai affine.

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

`stats()` menyediakan penghitung hanya-baca `size()`, `hits()`, `misses()`, dan
`evicted()`. Kedua cache menjepit kapasitas di bawah satu menjadi satu
dan mempertahankan penghitungnya setelah `clear()`.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` mengatur kapasitas dan
masa hidup bawaan. `insert_with_ttl` mengatur masa hidup entri individual.
`get` memeriksa tenggat waktu monotonik dan mengembalikan referensi ke nilai yang tersimpan
selama entri masih aktif. Ikat kueri sebelum menyimpan `Maybe<&V>` bertipe
eksplisit, dan selesaikan penggunaan referensi sebelum memutasi cache.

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

`purge_expired()` mengembalikan jumlah entri yang dihapus. Pencarian atau
pembersihan yang menghapus entri kedaluwarsa menaikkan `expired()`. Pengusiran kapasitas
menaikkan `evicted()`. Statistik lainnya menggunakan pengakses yang sama
seperti `LruCache`.

Pada build native macOS, `insert(5, 19)` pertama selesai di kedua
cache dan LRU melaporkan ukuran satu. Pemanggilan `get(&5)` berikutnya dapat
memberikan hasil yang salah di salah satu cache. Interpreter mengambil 19
dari keduanya.

---

## Sketsa probabilistik {#probabilistic-sketches}

Trio Bloom / HLL / Count-Min — jawaban bermemori terbatas untuk
"apakah X ada?", "berapa banyak yang berbeda?", "seberapa sering?". Setiap sketsa menggunakan
hashing berkunci HMAC-SHA256 yang diberi seed kunci CSPRNG per filter melalui
`core.random.secure.fill_secure`, sehingga masukan adversial tidak dapat melenceng melewati
batas kesalahan teoretis.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // perkiraan item
    1000,      // target laju FP × 1.000.000 (0,1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // check-and-set atomik
bf.clear();                                 // kunci HMAC baru dibuat
```

Double hashing Kirsch-Mitzenmacher: satu pemanggilan HMAC → dua paruh 64-bit
→ k offset probe melalui `h1 + i × h2 mod m`. Operasi tipikal:
~150 ns secara menyeluruh.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, galat 0,81%
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Sketsa yang dapat digabungkan lintas proses berbagi kunci 32-byte.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet dkk. 2007 dengan koreksi linear-counting rentang kecil.
Presisi `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) mengontrol
memori dan akurasi; `DEFAULT_PRECISION` (`14`) cocok dengan bawaan
`PFCOUNT` Redis.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// galat ≤ 0,1% (ε) pada keyakinan 99,9% (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // dapat melapor berlebih tetapi tidak pernah kurang
```

Cormode & Muthukrishnan 2005. Lebar w = ⌈e / ε⌉, kedalaman d =
⌈ln(1/δ)⌉. Sel `UInt32` jenuh — tidak ada wraparound bahkan pada item
populer di atas 4 miliar pengamatan.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` menjepit kapasitas menjadi minimal satu. `offer(item)` mempertahankan
`capacity()` item pertama. Setelah penuh, ia menarik peringkat tak bias dari
sumber acak sistem operasi. Ketika peringkat berada di bawah kapasitas, item baru
menggantikan slot tersebut. Nilai kembaliannya memberi tahu apakah penawaran ini mempertahankan
item tersebut. Setelah mengamati `n` item, masing-masing memiliki probabilitas retensi
`min(1, capacity / n)`.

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

`len()` menghitung sampel yang dipertahankan dan `seen()` menghitung pemanggilan ke
`offer` yang diterima, termasuk pemanggilan yang membuang masukannya. Penghitung mendukung
rentang `UInt64` penuh. Menawarkan satu item lagi setelah `UInt64.MAX` pengamatan
akan panic sebelum sampel berubah.

`reset()` men-drop elemen yang dipertahankan, mempertahankan kapasitas, dan mereset hitungan
menjadi nol. `take()` mengonsumsi reservoir dan memindahkan sampelnya, termasuk
rekaman affine, ke dalam `List<T>` milik sendiri. Elemen sampel tidak memerlukan `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // bawaan 160 vnode (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Derivasi posisi yang kompatibel dengan Ketama — posisi simpul virtual
adalah `sha256(node_name + "-" + decimal(vnode_idx))[..8]` sebagai `UInt64`
little-endian. Kompatibel secara wire dengan Ketama memcached, ring_hash Redis,
dan penyeimbang beban `ring_hash` Envoy.

Menambahkan/menghapus satu simpul hanya memindahkan `key_count / node_count`
entri (properti consistent-hashing). `nodes_for_key(key, N)`
mengembalikan N simpul berbeda dalam urutan preferensi — primer terlebih dahulu,
lalu replika.

---

## `AliasSampler` — pengambilan sampel berbobot O(1) (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

Metode alias Walker (dibangun melalui algoritma dua-antrean `O(n)` Vose) menarik indeks diskret dari bobot non-negatif berhingga sebarang dalam waktu `O(1)` per penarikan menggunakan entropi CSPRNG (`random_u64` dengan *rejection sampling* untuk menghilangkan bias modulo). Mount secara eksplisit dari `core.collections.alias_sampler` (tidak diekspor ulang di `core.collections`).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* tabel probabilitas + alias */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // indeks dalam 0..self.len()
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // klon dari item yang disampel
    public fn len(&self) -> Int;
}
```

`AliasError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`. Bobot boleh tidak ternormalisasi; bobot nol tidak akan pernah terpilih, sementara slice kosong atau vektor bobot nol semua mengembalikan `AliasError.EmptyWeights`.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Status kesesuaian saat ini"}
`core.collections.alias_sampler` berstatus **partial** dalam inventaris kesesuaian: rangkaian unit, properti, integrasi, dan regresinya lulus di bawah interpreter (varian `AliasError` dan metadata sampler), sementara paritas AOT native yang lebih luas tetap dilacak secara terpisah.
:::

---

## `UnionFindInt` dan `UnionFind<T>` — Disjoint-Set Union {#unionfindint-and-unionfind-disjoint-set-union}

Gunakan forest himpunan saling lepas untuk melacak komponen saat sisi tiba. Penyatuan yang berhasil menggabungkan dua komponen. Mengulangi penyatuan mengembalikan `false`. Kueri dapat menentukan keanggotaan, ukuran komponen, atau perwakilan yang dimiliki bersama oleh setiap anggota.

### Kunci bilangan bulat padat {#dense-integer-keys}

`UnionFindInt.new(n)` membuat satu komponen untuk setiap bilangan bulat di `0..n`. Pinjaman bersama dapat memeriksa forest dengan `representative`. Dengan pinjaman eksklusif, `find` juga mengompresi jalur, menjadikan kueri berikutnya lebih murah.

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

### Kunci generik {#generic-keys}

`UnionFind<T>` menerima kunci yang mengimplementasikan `Hash` dan `Eq`. Ia menyimpan setiap kunci berbeda satu kali dan menyelesaikan tabrakan hash menggunakan kesetaraan. Forest bilangan bulat padat melacak komponennya. Hanya `find`, yang mengembalikan kunci milik sendiri, yang mensyaratkan `T: Clone`.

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

`make` mendaftarkan kunci dan `union` mendaftarkan kedua titik ujung. Kueri memperlakukan kunci yang belum terdaftar sebagai singleton-nya sendiri dan membiarkan jumlah kunci terdaftar tidak berubah. Perwakilan dapat berubah setelah penyatuan. Gunakan `same_set` untuk menguji keanggotaan.

### Biaya operasi {#operation-costs}

| Operasi | Forest padat |
| --- | --- |
| `representative` melalui pinjaman bersama | `O(log n)` kasus terburuk dengan union by rank |
| `find`, `union`, `same_set`, `component_size` | Teramortisasi `O(α(n))` dengan kompresi jalur |
| `len`, `component_count` | `O(1)` |
| `clear` pada `UnionFindInt` | `O(n)` |

Operasi generik juga meng-hash setiap kunci yang dikueri dan membandingkan kunci yang berbagi hash yang sama. Ketika setiap kunci memiliki hash yang sama, pencarian dapat memeriksa semua kunci yang terdaftar.

---

## Cacat terbuka dalam koleksi {#open-defects-in-collections}

Kontrol peta terisi yang tercatat mengidentifikasi tiga keluarga kegagalan.
Hasil ini berlaku untuk permukaan interpreter yang diuji; hasil tersebut tidak
menetapkan cakupan native yang lengkap.

| Cacat | Di mana munculnya | Bukti |
|---|---|---|
| Akses tata letak sumber dapat gagal: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | mencakup peta yang terisi; metode dan jalurnya berpengaruh | kegagalan akses bidang; lihat [Dukungan Map](#map-support) |
| `clone` dan `partition` dapat mengalami trap | menyalin dan mempartisi peta | dereferensi null pada `Map.clone` dan `Map.partition` |
| `extend` tidak dapat menemukan `next` pada penerimanya sama sekali | menggabungkan satu peta ke peta lain | peta tiba di tempat yang mengharapkan iterator |

`entry` juga memiliki kontrol peta terisi yang gagal. Peta kosong bukanlah
penjelasan yang memadai untuk kegagalan tersebut.

Operasi pencarian dan pembaruan dasar memiliki cakupan interpreter. Ini tidak
menetapkan kebenaran untuk setiap operasi entry, pembantu iterator,
perubahan kapasitas, atau jalur eksekusi native; konsultasikan [Dukungan Map](#map-support).

Iterator kunci dan nilai, termasuk `keys_list()` dan `values_list()`,
memiliki cakupan eksekusi interpreter. Penyalinan peta tetap menjadi keterbatasan
terpisah: `Data.merge` di `core.base.data` memanggil `Map.clone` dan dapat
mengalami kegagalannya.

### Solusi sementara {#workarounds}

`to_entries()` merespons dengan benar, sehingga pencarian yang menghasilkan pasangan adalah filter di atasnya.
Untuk kode berbentuk `entry`, gunakan `get` diikuti oleh `insert` ketika pencarian
dan pembaruan terpisah sesuai untuk operasi tersebut.

### Kontrol kerja terfokus {#focused-working-controls}

Perilaku ini memiliki kontrol eksekusi individual:

* **`Map.get` saat tidak ditemukan** menghasilkan `Maybe.None`.
* **`Map.get_mut`** menghasilkan `Maybe.None` saat tidak ditemukan dan referensi mutable
  saat ditemukan. Penggantian skalar dan mutasi varian bersarang terlihat
  melalui pencarian berikutnya di bawah interpreter.
* **`Map.contains_key`** menjawab `true` untuk kunci yang ada dan `false` untuk
  kunci yang tidak ada.
* **Kesetaraan `Text`** pada literal yang identik byte demi byte adalah `true`, dan `false`
  pada literal yang berbeda.
* **`Text.from_utf8_unchecked`** membangun `Text` yang `as_bytes().len()`-nya
  cocok dengan `len()`-nya — dua byte masuk, dua byte keluar.
* **`Reservoir.offer`** menggunakan entropi sistem operasi yang disediakan oleh `random_u64`.

Gunakan kontrol yang dapat dijalankan dan audit per modul yang tertaut untuk mengevaluasi
API dan backend eksekusi yang relevan.

## Arsitektur koleksi {#collection-architecture}

Cakupan berbeda di seluruh modul koleksi di bawah interpreter; tabel berikut
merangkum permukaan yang didukung dan keterbatasan yang diketahui.

| Modul | Status | Keterbatasan yang diketahui |
|---|---|---|
| `lru` | stabil | — |
| `deque` | stabil | — |
| `reservoir` | dapat digunakan | [Reservoir](#reservoir) menjelaskan penggantian, pemindahan, dan luapan hitungan. |
| `toposort` | parsial | [Koleksi graf](#graph-collections) menjelaskan pengurutan dan cakupan native macOS. |
| `heap` | dapat digunakan | `Heap.into_inner` tidak mendispatch pada penerima generik |
| `set` | dapat digunakan | `into_list` dan `extract_if` |
| `map` | parsial | [Dukungan Map](#map-support) menjelaskan keterbatasan pencarian, mutasi, entry, dan iterator. |
| `list` | dapat digunakan | `List.of`, `from_elem`, `fill`, dan pembantu pengacakan |
| `slice` | dapat digunakan | `position` mendispatch ke metode yang salah |
| `multiset` | terbatas | `iter()` tidak mendispatch melalui pembungkus |
| `trie` | parsial | Interpreter mendukung operasi persis dan prefiks. Eksekusi native macOS memiliki keterbatasan untuk kunci array tetap dan pencarian prefiks terpanjang. [Byte trie](#byte-trie) |
| `btree` | parsial | Interpreter mendukung penyisipan, pencarian mutable, penghapusan entri tersimpan, dan ekstraksi kedua ujung melintasi pemecahan serta penggabungan simpul. Eksekusi native di macOS dapat mengalami fault selama program yang menumbuhkan peta melintasi beberapa pemecahan simpul. |
| `bloom` / `hyperloglog` / `count_min` | terbatas | pembantu hashing yang mereka bagi tidak terselesaikan melintasi batas modul |
| `alias_sampler` | terbatas | konstruksi terhambat oleh cacat resolusi yang sama |

Ketiga struktur probabilistik dan `alias_sampler` berbagi satu penyebab:
pemanggilan yang melintasi batas modul diselesaikan berdasarkan ID numerik di dalam
modul penghasil, sehingga isi pustaka standar yang dijangkau secara transitif — yang modul
induknya tidak pernah di-mount secara langsung oleh program — dapat mendarat pada fungsi
yang tidak terkait. Keempatnya berbagi keterbatasan resolusi pemanggilan lintas modul tersebut.

---

## Lihat juga {#see-also}

- **[base](/id/docs/stdlib/base)** — protokol `Iterator` dan adaptornya.
- **[text](/id/docs/stdlib/text)** — `Text` ("koleksi skalar Unicode" secara semantik).
- **[math](/id/docs/stdlib/math)** — vektor bit lebar tetap (`core.math.bitvec.BitVec`) dan koleksi matematika.
- **[sync](/id/docs/stdlib/sync)** — pembungkus penguncian (`Mutex<List<T>>`, dll.).
- **[Bahasa → pola](/id/docs/language/patterns)** — pola slice, rekaman, dan sisa atas tipe-tipe ini.
