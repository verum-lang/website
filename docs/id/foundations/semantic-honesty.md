---
sidebar_position: 2
title: "Kejujuran Semantik"
description: "Tipe menamai apa arti nilai, bukan bagaimana nilai tersebut disimpan."
locale: "id"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/id/docs/foundations/semantic-honesty"
---

# Kejujuran Semantik {#semantic-honesty}

> Nama tipe adalah janji tentang **apa arti sebuah nilai**, bukan **bagaimana nilai
> tersebut disimpan**.

Aturan tunggal ini, ketika diterapkan secara konsisten, adalah alasan mengapa Verum terbaca sebagaimana
adanya — dan ini merupakan prinsip kedua dari
[prinsip rekayasa](/id/docs/foundations/principles) bahasa ini. Halaman ini menjelaskan
apa artinya, apa biayanya, dan apa yang dilarangnya.

## Mulai cepat {#quick-start}

Rasakan kosakata semantik Verum (`Text`, `List`, `Map`, `Maybe`) secara langsung dalam cuplikan yang dapat dijalankan:

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## Masalah dengan nama operasional {#the-problem-with-operational-names}

Di sebagian besar bahasa sistem, koleksi bawaannya disebut `Vec<T>`
(Rust), `vector<T>` (C++), atau `ArrayList<T>` (Java). Nama tersebut
mendeskripsikan tata letaknya: larik penyimpanan bersebelahan yang dapat membesar.

Namun konsumen API jarang peduli pada tata letaknya. Mereka peduli
bahwa:

- ia terurut;
- mereka dapat menambah ke ujung akhir dalam O(1) teramortisasi;
- mereka dapat mengindeks dalam O(1).

Mereka tidak peduli apakah penyimpanannya bersebelahan, apakah ia menggunakan
pertumbuhan geometris, atau apakah ia mengalokasikan di heap. Itu adalah
pilihan implementasi.

Ketika nama *adalah* implementasinya, tiga biaya menumpuk:

1. **Ubah-nama-sebagai-pemfaktoran-ulang.** Mengubah `Vec` menjadi `VecDeque` karena
   Anda kini juga menambah ke bagian depan berarti mengubah setiap titik pemanggilan —
   bahkan yang hanya peduli bahwa tipe tersebut terurut.
2. **API publik yang bocor.** Tanda tangan fungsi `fn process(xs:
   &Vec<Int>)` melarang pemanggil mengirimkan penopang alternatif bahkan ketika
   badannya tidak pernah bergantung pada geometri atau kapasitas buffer.
3. **Pergeseran dokumentasi.** Nama tipe menjadi petunjuk optimasi
   mikro, bukan jaminan perilaku. Pembaca tidak lagi dapat memastikan
   apakah `HashMap` dipilih karena rata-rata O(1)-nya atau
   karena pemrogram hanya mengenal satu tipe peta.

Ketika nama *adalah* maknanya, implementasi dapat berevolusi — dan
memang demikian.

## Bagaimana Verum menamai sesuatu {#how-verum-names-things}

| Konsep                            | Tipe            | Nama operasional yang dihindari |
|-----------------------------------|-----------------|---------------------------------|
| Koleksi terurut                   | `List<T>`       | `Vec`, `ArrayList` |
| Pemetaan kunci-nilai              | `Map<K, V>`     | `HashMap`, `Dict` |
| Koleksi tak terurut               | `Set<T>`        | `HashSet`         |
| Pemetaan terurut                  | `BTreeMap<K, V>` | `TreeMap`         |
| Antrean berujung ganda            | `Deque<T>`      | `VecDeque`        |
| Antrean prioritas                 | `BinaryHeap<T>` | `PriorityQueue`   |
| Teks UTF-8                        | `Text`          | `String`, `str`   |
| Alokasi dimiliki                  | `Heap<T>`       | `Box`             |
| Alokasi berhitung-referensi atomik | `Shared<T>`    | `Arc`, `Rc`, `shared_ptr` |
| Nilai opsional                    | `Maybe<T>`      | `Option`, `Optional` |
| Hasil yang dapat gagal            | `Result<T, E>`  | —                 |
| Sel mutabilitas interior          | `Cell<T>`, `RefCell<T>` | —          |
| Referensi terlingkup terkelola    | `&T`            | `*const T`, `*mut T` |
| Elemen buffer byte mentah         | `Byte`, `Bytes` | `u8`, `Vec<u8>`   |

### Kasus-kasus sulit {#the-tough-cases}

Beberapa nama dalam tabel di atas *masih* bernuansa implementasi:

- `BTreeMap<K, V>` — "B-tree" adalah struktur data konkret.
- `BinaryHeap<T>` — "binary heap" adalah struktur data konkret.
- `Shared<T>` — pegangan tunggal berhitung-referensi atomik (`core.base.memory`);
  kata "Shared" menamai kepemilikan bersama lintas thread tanpa mengekspos
  kosakata pemisahan `Arc` / `Rc`, sedangkan `Weak<T>` menamai pegangan tak-memiliki.
- `Cell<T>` dan `RefCell<T>` — `core.base.cell` mempertahankan pembedaan yang akrab
  antara mutabilitas interior penggantian-nilai (`Cell<T>`) dan mutabilitas interior
  yang diperiksa peminjamannya secara dinamis (`RefCell<T>`), bersama `OnceCell<T>`
  dan `LazyCell<T>`.

Aturannya lebih lunak daripada "jangan pernah menyebut struktur data." Aturannya adalah:
*jangan pernah membiarkan nama berkomitmen pada detail implementasi yang secara wajar
dapat berubah.* Untuk `Map<K, V>`, strategi tabel-hash internal dapat
berevolusi tanpa mengubah nama setiap tanda tangan publik; namanya tetap bertahan. Untuk
`BTreeMap<K, V>`, "B-tree" bersifat menopang — pengguna memilih B-tree demi
penelusuran terurut, kueri rentang waktu-logaritmik, dan perilaku cache-nya. Menamainya
sekadar `OrderedMap` akan menyembunyikan kontrak algoritmik yang memotivasi pilihan tersebut.

### `Heap` vs `Box` {#heap-vs-box}

`Heap<T>` adalah alokasi dimiliki di heap. Namanya jujur:
*nilai tersebut hidup di heap*. Ia tidak mengklaim sebagai smart
pointer. Ia tidak mengklaim berpartisipasi dalam borrow checker dengan
cara ajaib apa pun. Dialah yang menjaga suatu nilai tetap hidup di
heap.

`Box<T>` memiliki semantik yang sama tetapi namanya — di bahasa-bahasa yang
menggunakannya — mengiklankan penyimpanan (sebuah *kotak*), bukan penempatan. Verum lebih menyukai
`Heap<T>` karena bagian bahasa lainnya berbicara tentang
lifetime — *di mana* sebuah nilai hidup — sementara `Box` berbicara tentang tata letak.

## Konsekuensi yang Anda rasakan setiap hari {#consequences-you-feel-every-day}

### Pengujian lebih jelas {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

tidak mengatakan apa pun tentang bagaimana Anda menata memori penopang. Mock, pembangkit
properti, dan perlengkapan uji berkomposisi secara bebas di sekitar kontrak semantik
alih-alih strategi alokator atau buffer.

### Dokumentasi lebih ringkas {#documentation-is-shorter}

Dokumentasi API terbaca seperti prosa. "Mengembalikan daftar pengguna" sama-sama akurat
dan tepat. Dokumentasi untuk `List<T>` tidak perlu dimulai dengan
"buffer milik sendiri, dapat membesar, bersebelahan, dan dialokasikan di heap berisi elemen
`T`" — karena `List<T>` Verum *adalah* daftar dari `T`, dan
cukup itu saja.

### Pemfaktoran ulang bersifat lokal {#refactoring-is-local}

Mengubah `List` internal menjadi `Deque` karena Anda kini memerlukan penambahan-depan
O(1) hanya menyentuh definisi dan kode yang bergantung pada
semantik antrean. Kode yang hanya melakukan iterasi tidak berubah.

### Verifikasi lebih mudah {#verification-is-easier}

Predikat penyempurnaan berbicara tentang properti logis —
`self.is_sorted()`, `self.len() > 0` — bukan tentang geometri buffer.
Mesin verifikasi jauh lebih mudah bernalar tentang `List<T>`
daripada tentang `Vec<T, A: Allocator>`. Parameter `Allocator` tidak membawa
informasi logis apa pun; ia ada hanya karena bahasa tersebut berkomitmen untuk
mengeksposnya di setiap tanda tangan koleksi.

### Kebebasan representasi lintas target {#representation-freedom-across-targets}

Karena kode pengguna menamai `List<T>` dan `Map<K, V>` berdasarkan kontrak
semantiknya alih-alih mekanisme penyimpanan tetap, implementasi pustaka standar
dan profil target dapat menyetel representasi internal
dan penopang alokator tanpa merusak tanda tangan pemanggil. Kebebasan itu
ada hanya *karena pengguna tidak menuliskan komitmen tata letak yang tidak
perlu*.

## Pintu darurat {#the-escape-hatches}

Ketika Anda benar-benar peduli pada tata letak — batas FFI, mikro-optimasi
lokalitas cache, perataan spesifik — Verum menyediakan pintu
eksplisit.

### Minta kontrak kapabilitas yang lebih sempit {#request-a-narrower-capability-contract}

```verum
// Atenuasi tipe sumber daya atau konteks ke kapabilitas persis yang dibutuhkan:
type ReadOnlyDb is Database with [Read];
```

Atenuasi kapabilitas mempersempit apa yang diizinkan dilakukan API sambil
mempertahankan subpengetikan kapabilitas: pemanggil yang memegang himpunan kapabilitas
yang lebih luas (seperti `Database with [Read, Write]`) dapat memberikannya di tempat yang
mengharapkan `Database with [Read]`.

### Turun ke larik tetap atau tata letak `@repr(C)` {#drop-to-fixed-arrays-or-repr-c-layouts}

Ketika Anda membutuhkan tata letak bersebelahan terkemas yang tetap atau harus melintasi batas
ABI C, nyatakan keputusan tata letak tersebut secara eksplisit:

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

Atribut `@repr(C)` dan pointer mentah `*mut Byte` membuat komitmen tata letak
eksplisit; tipe tersebut tidak berpura-pura menjadi `List<Byte>` semantik.
Larik tumpukan berukuran tetap (`[T; N]`) dan slice (`&[T]`) juga menyatakan
memori bersebelahan secara langsung ketika tata letak itu sendiri menjadi bagian dari kontrak.

### Gunakan referensi bertingkat untuk kinerja {#use-a-tiered-reference-for-performance}

[Sistem referensi tiga tingkat](/id/docs/language/references) adalah
jalan keluar paling umum dari pemeriksaan referensi saat runtime: tingkatkan `&List<T>` ke
`&checked List<T>` ketika analisis pelolosan dapat membuktikan pemeriksaan CBGR
tidak diperlukan, atau ke `&unsafe List<T>` ketika Anda menanggung bukti
keamanannya.

## Apa yang *bukan* kejujuran semantik {#what-semantic-honesty-is-not}

- Ini bukan "jangan sebutkan implementasi di mana pun." Kami menyebut
  B-tree ketika B-tree adalah intinya.
- Ini bukan "gunakan protokol abstrak di mana-mana." Protokol adalah
  jalan keluar yang lebih lemah — fungsi yang *hanya* generik atas protokol
  koleksi abstrak sering membayar baik dalam waktu kompilasi maupun keterbacaan.
  Tipe jujur-semantik konkret adalah default; protokol generik
  adalah generalisasinya.
- Ini bukan "larang nama operasional dalam kode pengguna." Jika program Anda
  memang membutuhkan SwissTable, sebut saja `SwissTable`. Aturan ini
  berlaku untuk *permukaan publik pustaka standar*.

## Apa yang kita bayar untuknya {#what-we-pay-for}

Kejujuran semantik tidak gratis. Secara khusus:

- **Perangkaian protokol eksplisit dalam pustaka standar.** `List<T>` mengimplementasikan
  `Index<Int>`, `IndexMut<Int>`, `Length`, `IntoIterator`,
  `FromIterator<T>`, dan `Extend<T>` sehingga fungsi generik dapat
  bergantung pada properti perilaku persis yang dibutuhkannya tanpa terikat
  pada strategi penyimpanan konkret.
- **Pemisahan yang jelas antara tipe semantik dan tipe tata letak FFI.**
  Melintasi batas ABI C mensyaratkan rekaman `@repr(C)` eksplisit, larik
  `[Byte; N]` terkemas, atau pointer mentah alih-alih mengasumsikan setiap
  koleksi standar memiliki tata letak kompatibel-C.
- **Biaya pembelajaran.** Pembelajar yang terbiasa dengan `Vec` / `HashMap` /
  `Option` menghabiskan satu atau dua menit memetakan nama. Setelah itu mereka
  membaca program Verum lebih cepat daripada membaca bahasa asal mereka.

Pertukaran ini disengaja: sedikit peningkatan disiplin pustaka standar membeli
pengurangan besar perombakan kode pengguna sepanjang masa hidup
bahasa ini.

## Di mana aturan ini muncul {#where-the-rule-shows-up}

- **Koleksi** — [`stdlib/collections`](/id/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **Memori** — [`stdlib/mem`](/id/docs/stdlib/mem) (referensi CBGR dan alokator) dan [`stdlib/base`](/id/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **Teks** — [`stdlib/text`](/id/docs/stdlib/text) (`Text`, bukan `String`).
- **Galat dan opsionalitas** — [`stdlib/base`](/id/docs/stdlib/base) (`Maybe`, `Result`, tanpa `Option`).
- **Alokasi** — [`cookbook/arenas`](/id/docs/cookbook/arenas).

## Lihat juga {#see-also}

- **[Prinsip Rekayasa](/id/docs/foundations/principles)** — prinsip 2.
- **[Perbandingan](/id/docs/foundations/comparisons)** — bagaimana tampilannya
  di samping Rust, Swift, Haskell.
- **[Ikhtisar Bahasa](/id/docs/language/overview)** — di mana kejujuran semantik
  menempati tumpukan tipe.
- **[`stdlib/collections`](/id/docs/stdlib/collections)** — katalog
  koleksi.
