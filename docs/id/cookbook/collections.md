---
title: Koleksi
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap — idiom dan resep untuk setiap operasi."
locale: "id"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/id/docs/cookbook/collections"
---

# Koleksi {#collections}

Koleksi standar Verum — `List`, `Map`, `Set`, `Deque`,
`BinaryHeap`, `BTreeMap`, `BTreeSet` — berbagi skema penamaan
yang jujur secara semantik dan konsisten. Koleksi mengimplementasikan `IntoIterator`,
`Clone`, `Debug`, `Eq`, dan `Default`, serta mengekspos iterator `.iter()` /
`.iter_mut()`.

Untuk permukaan API normatif dari setiap tipe, lihat
[`stdlib/collections`](/id/docs/stdlib/collections).

## Membangun koleksi {#constructing}

```verum
// Kosong
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Literal & konstruktor eksplisit
let xs = [1, 2, 3, 4, 5];                    // literal daftar
let ys = [0; 10];                             // 10 salinan dari 0
let zs = List.from([1, 2, 3]);               // konstruktor eksplisit dari larik

// Dari iter
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Konstruktor dengan kapasitas
let big: List<Int> = List.with_capacity(1024);

// Dari rentang
let r: List<Int> = (0..100).collect();
```

Demikian pula untuk `Map`, `Set`, dan lainnya:

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## Akses {#access}

Bentuk pemanggilan di bawah adalah cuplikan referensi API, bukan program mandiri.

```verum
xs[0]                                // panic jika di luar batas (OOB)
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // panic jika kunci tidak ada
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

Utamakan `.get` dibandingkan `[]` ketika indeks atau kunci mungkin tidak ada — `.get`
mengembalikan `Maybe` dan memutus-singkat dengan rapi menggunakan `?`.

### Nilai Map dan akses bermutasi {#map-values-and-mutable-access}

`get` mengambil kuncinya berdasarkan nilai. Hasil `Maybe<V>`-nya bukanlah peminjaman
dari penyimpanan map, meskipun referensi di dalam `V` tetap dapat mengalias objek
lain. `get_mut` mengambil kunci pinjaman dan mengembalikan referensi bermutasi
ke slot nilai yang ada. Jaga peminjaman tersebut tetap berada di dalam masa hidup map
dan akhiri sebelum penyisipan, penghapusan, pengosongan, perubahan kapasitas, atau
pembangunan ulang tabel lainnya. Sintaks peminjaman bukanlah jaminan bahwa setiap
referensi yang dibatalkan akan terdeteksi.

Contoh lengkap di bawah mempertentangkan nilai skalar yang dikembalikan oleh `get`
dengan penulisan melalui `get_mut`. Contoh ini berjalan di bawah interpreter; AOT
nativ dan operasi Map lainnya memiliki
[batas dukungan](/id/docs/stdlib/collections#map-support) tersendiri.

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

## Mutasi {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); mengubah urutan

map.insert(key, value) -> Maybe<V>  // mengembalikan nilai lama
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // true jika baru disisipkan
set.remove(value) -> Bool           // true jika sebelumnya ada
```

## API entry {#the-entry-api}

**API entry** adalah bentuk yang dideklarasikan pustaka standar untuk
"sisipkan atau perbarui":

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

Satu kali pencarian alih-alih rangkaian `.contains_key + .get + .insert`.

:::warning

**Batasan yang diketahui:** API entry milik interpreter belum lengkap.
Ia dapat gagal baik pada map yang sudah terisi maupun map kosong. Interpreter
membawa representasi entri `Map` terpisah yang metode sumbernya seperti
`entry`, `get_key_value`, dan `remove_entry` tidak dapat baca dengan andal.
Cuplikan entry di sini mendeskripsikan API yang dideklarasikan; itu bukanlah resep
yang didukung. Lihat [dukungan Map](/id/docs/stdlib/collections#map-support) untuk
batasan backend saat ini.

Operasi pencarian dan pembaruan dasar ditangani oleh jalur runtime
interpreter; pencarian yang berhasil tidak memvalidasi API entry.

Gunakan pencarian eksplisit yang diikuti dengan penyisipan:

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

Ini membutuhkan pencarian kedua dan menghindari API entry yang belum lengkap.

:::

```verum
// Or-insert, or-insert-with, or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Pencocokan pola pada entry:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Iterasi {#iteration}

Setiap koleksi dapat diiterasi:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - T dimiliki (mengonsumsi xs)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // (K, V) dimiliki (mengonsumsi map)
```

Untuk Map, `iter_mut` dan `values_mut` menghasilkan nilai pinjaman, sedangkan
`drain` menghapus entri dan menghasilkan pasangan `(K, V)` yang dimiliki. Akhiri iterator
dan peminjaman yang masih aktif sebelum mengubah struktur tabel. Lihat
[dukungan Map](/id/docs/stdlib/collections#map-support) untuk batas iterator.

### Tumpukan kombinator {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Pengelompokan adalah metode pada `List`, bukan adaptor iterator: tidak
// ada `into_group_map`. `group_by` langsung mengembalikan `Map<K, List<T>>`,
// sehingga hitungannya adalah `len()` atas setiap grup.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Penghitungan {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Kode ini menggunakan API entry, sehingga membawa batasan interpreter yang sama seperti
[API entry](#the-entry-api) di atas; gunakan `get_or` + `insert` di dalam
fold sebagai gantinya.

Atau dengan komprehensi:

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(Lihat [language/comprehensions](/id/docs/language/comprehensions).)

## Pengelompokan {#grouping}

```verum
// `List.group_by(&self, key_fn)` — berada pada daftar itu sendiri, dan sudah
// mengembalikan map. `into_group_map_by` tidak ada.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections` memiliki dua fungsi bebas `group_by` selain metode
tersebut, dan keduanya berbeda dalam apa yang dikembalikan: yang di `map.vr` menerima
iterator dan mengembalikan `Map<K, List<T>>`, sedangkan yang di `list.vr`
menerima `&List` dan mengembalikan `List<(K, List<T>)>` — sebuah daftar asosiasi,
bukan map. Pilih sesuai tipe kembalian yang Anda inginkan.

Atau secara manual:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

Batasan yang sama seperti [API entry](#the-entry-api). Baca grup dengan `get_or`, push, lalu `insert` kembali.

## Pengurutan {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // stabil, di tempat
xs.sort_unstable();                   // lebih cepat, tidak stabil
xs.sort_by(|a, b| a.cmp(b));          // pembanding kustom
xs.sort_by_key(|x| key(x));           // T → K

// Menghasilkan daftar terurut baru:
let ys = xs.sorted();                 // klon + urutkan

// BTreeMap/BTreeSet sudah terurut — iterasi dalam urutan kunci.
for (k, v) in &btree_map { ... }
```

### K-Teratas {#top-k}

Untuk K item terbesar, `BinaryHeap` adalah O(n log k), bukan O(n log n):

```verum
// `BinaryHeap` sudah menyediakan `top_k` dan `bottom_k`; ini adalah bentuk
// yang dimilikinya, dipertahankan karena menulisnya menunjukkan pembungkus `Reverse`.
// Gunakan `heap.top_k(k)` dalam kode nyata.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` mengubah max-heap menjadi min-heap. `BinaryHeap` (max secara
bawaan) + `Reverse` adalah pola idiomatik untuk K-teratas.

## Deduplikasi {#deduplication}

```verum
// Mempertahankan urutan kemunculan pertama:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Elemen unik tak terurut (hash Set tidak mempertahankan urutan):
let unique: Set<Int> = xs.iter().cloned().collect();

// Urutan terurut:
xs.sort();
xs.dedup();                           // hapus duplikat berurutan

// Berdasarkan kunci:
xs.dedup_by_key(|x| x.id);
```

## Jendela geser dan potongan {#sliding-windows-and-chunks}

Pada `List<T>`, `windows` dan `chunks` mengembalikan `List<List<T>>` yang eager
(mensyaratkan `T: Clone`). Pada irisan (`&[T]`), keduanya mengembalikan iterator lazy
`Windows<T>` dan `Chunks<T>` yang menghasilkan `&[T]`:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Operasi himpunan {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Keempatnya langsung mengembalikan `Set<T>` — dibangun secara eager, bukan tampilan lazy.
// Tidak ada iterator di sini untuk `.cloned().collect()`.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — depan dan belakang {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // putar
d.rotate_right(3);
```

## BTreeMap — map terurut {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Irisan terbatas melalui iterasi terurut (BTreeMap.range mengharapkan RangeBounds<K>,
// yang belum diimplementasikan oleh tipe Range bawaan):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 dan 2
}
```

Gunakan `BTreeMap` ketika Anda membutuhkan **iterasi terurut** atau penelusuran
kunci terurut (`first_key_value`, `last_key_value`, `keys`, `values`).
`Map` (berbasis hash) lebih cepat untuk pencarian kunci biasa namun tidak
mempertahankan urutan.

## Kapasitas dan realokasi {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // pastikan ruang untuk 500 lagi muat
xs.shrink_to_fit();                   // ciutkan yang tidak terpakai
xs.shrink_to(100);                    // ciutkan setidaknya hingga 100

let cap = xs.capacity();
let n = xs.len();
```

Pra-alokasi menghindari beban rehashing/pertumbuhan ulang saat Anda mengetahui
ukuran akhirnya.

## Catatan tata letak memori {#memory-layout-notes}

Sesuai [kejujuran semantik](/id/docs/foundations/semantic-honesty):

- `List<T>` mungkin berupa penyangga bersebelahan, penyangga cincin, atau rope —
  dipilih oleh optimasi terpandu-profil. Jangan bergantung pada tata letak
  tertentu.
- `Map<K, V>` mungkin berupa Swiss-table, B-tree, atau perfect hash.
- `Set<T>` adalah `Map<T, ()>` di balik layar.
- `Deque<T>` dan `BinaryHeap<T>` mengikat diri pada implementasinya melalui
  namanya.

Klausa `with [...]` adalah atenuasi **kapabilitas** — ia mempersempit untuk apa
suatu nilai boleh digunakan (`Read`, `Write`, `Network`, `FileSystem`, atau
kapabilitas yang Anda namai sendiri), bukan bagaimana nilai itu ditata di memori:

```verum
type ReadOnlyLog is List<Text> with [Read];
```

Untuk tata letak yang **spesifik**, tidak ada kenop pada tipe semantik. Gunakan
[konstruksi penyangga byte terkemas](../language/types.md#byte-buffers-and-ffi)
untuk FFI berorientasi byte: tipe seperti `[Byte; 64]` saja tidak menetapkan
tata letak penyimpanan dari sembarang nilai yang dikembalikan. `@repr(C)` menyematkan
urutan bidang rekaman untuk FFI.
[Konversi pengembalian larik-ke-daftar](../language/types.md#returning-an-array-as-a-list)
yang didukung mengalokasikan penyimpanan daftar dan menyalin elemen; hasilnya bukanlah jaminan
byte mentah yang bersebelahan.

## Jebakan {#pitfalls}

### `xs.remove(i)` bernilai O(n) {#xs-remove-i-is-o-n}

Menggeser setiap elemen berikutnya. Untuk penghapusan O(1) yang tidak mempertahankan
urutan, gunakan `.swap_remove(i)`.

### `map[key]` memicu panic jika tidak ada {#map-key-panics-on-missing}

Gunakan `.get(key)` dan `match`/`?` alih-alih `map[key]` pada kode
produksi.

### Pembatalan iterator {#iterator-invalidation}

Memutasi `List`/`Map` membatalkan peminjaman ke dalamnya:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // GALAT KOMPILASI: &xs aktif
```

Pindahkan peminjaman ke luar cakupan, atau atur ulang strukturnya.

### Jangan `clone()` koleksi hanya untuk membaca {#don-t-clone-a-collection-to-read}

```verum
// Salah — mengkloning semuanya:
for x in xs.clone() { ... }

// Benar:
for x in &xs { ... }
```

## Lihat juga {#see-also}

- **[`stdlib/collections`](/id/docs/stdlib/collections)** — referensi API
  normatif.
- **[`stdlib/base`](/id/docs/stdlib/base)** — `Iterator`, adaptor.
- **[language/types](/id/docs/language/types)** — tipe koleksi dalam
  tata bahasa tipe.
- **[Komprehensi](/id/docs/language/comprehensions)** — komprehensi
  list/map/set.
- **[Generik](/id/docs/language/generics)** — pemarameteran atas
  tipe elemen koleksi.
