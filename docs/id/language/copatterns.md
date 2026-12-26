---
sidebar_position: 29
title: "Kopattern & Koinduksi"
description: "Struktur data tak hingga melalui observasi — `cofix`, badan kopattern, dan produktivitas."
locale: "id"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/id/docs/language/copatterns"
---

# Kopattern & Koinduksi {#copatterns-coinduction}

Sebagian besar data dalam Verum bersifat **induktif**: dibangun oleh konstruktor, dikonsumsi oleh
pencocokan pola. List adalah `Nil | Cons(head, tail)`; Anda membangunnya
dari bawah ke atas, dan mendestrukturisasinya dari atas ke bawah.

Data koinduktif adalah kebalikannya: **dibangun oleh observasi, dikonsumsi
selangkah demi selangkah, berpotensi tak hingga**. `Stream<Int>` bukanlah
list bilangan bulat berhingga — ia adalah janji untuk menjawab, bagi setiap bilangan
asli *n*, "apakah elemen ke-n?".

Sintaks Verum untuk hal ini adalah pengubah fungsi `cofix` dengan
**badan kopattern**.

## Bentuk dasar {#the-basic-shape}

Definisi induktif, sebagai pembanding:

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

Koinduktif — `Stream<T>` yang didefinisikan oleh observasinya `.head` dan
`.tail`:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

Setiap cabang menjawab satu observasi. Keseluruhan nilai adalah *fungsi
observasi*: tanyakan `.head`, dapatkan `n`; tanyakan `.tail`, dapatkan kelanjutannya.

Stream yang dihasilkan bersifat malas — tidak ada kerja yang terjadi sampai sebuah observasi
dijalankan. `nats_from(0).tail().tail().head()` mengevaluasi menjadi `2` tanpa
membangun list tak hingga.

## Tata bahasa {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

Badan ini *hanya* valid pada fungsi bertanda `cofix`. Setiap cabang memasangkan
sebuah **observasi** — `.name` yang merujuk pada metode protokol — dengan
ekspresi yang akan dikembalikan ketika observasi tersebut dijalankan.

## Produktivitas {#productivity}

Agar `cofix fn` terdefinisi dengan baik, setiap observasi harus **membuat
kemajuan** — ia harus menghasilkan *sesuatu* sebelum melakukan rekursi. Pemeriksaan
produktivitas bersifat struktural:

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // kemajuan: menghasilkan 1
    .tail => ones(),            // tail-call ke diri sendiri, tetapi .head telah dilayani
}
```

Definisi yang melakukan rekursi di `.head` tanpa konstruktor penjaga
dimaksudkan untuk ditolak:

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // tidak ada kemajuan
    .tail => bad(),
}
```

Ini adalah dual dari pemeriksaan terminasi induksi: induksi menuntut
masukan menyusut; koinduksi menuntut keluaran bertumbuh.

:::warning{title="Keterbatasan inferensi tipe kopattern"}
Parser menerima fungsi `cofix` dengan badan kopattern dan kompilator
menghubungkan pemeriksaan produktivitas struktural (`check_cofix_productivity`), tetapi inferensi
tipe untuk ekspresi `copattern body` belum lengkap dan melaporkan
`Type inference for expression kind 'copattern body' requires additional context`
baik untuk definisi yang produktif maupun yang tidak produktif sebelum pemeriksaan produktivitas
berjalan.
:::

## Protokol dan tipe koinduktif {#coinductive-protocols}

Protokol yang dijawab oleh fungsi `cofix` dapat dideklarasikan sebagai protokol
biasa:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

Tata bahasa juga menyediakan definisi tipe `coinductive` dan `codata` khusus
(`coinductive_def`) untuk mendeklarasikan tipe secara langsung berdasarkan
observasinya (baik sebagai destruktor metode maupun sebagai bidang rekaman):

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// Penulisan bentuk rekaman (`codata` adalah pengidentifikasi kontekstual):
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

Protokol atau tipe koinduktif apa pun yang observasinya mengembalikan tipe
yang sama (atau tipe koinduktif lainnya) dapat diterima sebagai target `cofix`.

## Contoh terapan: bilangan Hamming {#worked-example-hamming-numbers}

Barisan Hamming (bilangan berbentuk 2^i · 3^j · 5^k) merupakan
definisi koinduktif klasik.

:::caution{title="Definisi koinduktif ilustratif"}
`merge3` dan `map_stream` adalah kombinator stream yang didefinisikan pengguna, bukan
ekspor `core/` (`map_stream` dan `take` ditunjukkan di bagian berikutnya;
`core.async.stream` menyediakan `Stream` asinkron yang tidak terkait). Badan kopattern
juga tunduk pada keterbatasan inferensi tipe yang dicatat di atas, jadi perlakukan
definisi ini sebagai ilustrasi bentuk kopattern, bukan potongan kode yang
dapat langsung dijalankan.
:::

```verum
// Bentuk kopattern ilustratif (bergantung pada `merge3` dan `map_stream`
// yang didefinisikan pengguna, serta tunduk pada keterbatasan inferensi kopattern di atas).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## Kombinator: `take`, `zip`, `map_stream` {#combinators-take-zip-mapstream}

Pustaka koinduktif tampak akrab:

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` adalah fungsi biasa (induktif): ia mengupas awalan berhingga dari
stream. Anda mengonsumsi nilai koinduktif dengan rekursi induktif dan
menghasilkannya dengan rekursi koinduktif — keduanya tidak pernah bercampur di sisi
definisi yang sama.

## Pembuktian bisimulasi {#bisimulation-proofs}

Membuktikan dua stream sama memerlukan bisimulasi: kesepakatan pada `.head`, dan
relasi bisimulasi pada kedua observasi `.tail`. Meskipun subsistem
verifikasi menyertakan pemeriksaan bisimulasi koinduktif internal
(`CoinductiveChecker`), `bisimulation` bukanlah taktik permukaan di
`grammar/verum.ebnf` — menulis `proof by bisimulation` dalam sumber Verum
ditolak oleh parser langkah pembuktian.

Lihat [verification/cubical-hott](/id/docs/verification/cubical-hott) untuk
kesamaan jalur dan taktik `cubical`.

## `cofix` dan `async` {#cofix-and-async}

`cofix` berkomposisi dengan `async`. Fungsi asinkron-koinduktif menghasilkan
`Stream` yang observasinya melakukan I/O:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

Setiap observasi melakukan pembacaan bus; stream bersifat tak hingga hingga
bus yang mendasarinya gagal.

## Hubungan dengan generator (`fn*`) {#relationship-with-generators-fn}

Generator (`fn*`) adalah pasangan imperatifnya. Generator menggunakan
`yield` untuk menghasilkan nilai langkah demi langkah, tetapi bentuknya adalah
**fungsi** yang kendalinya kembali ke pemanggil pada setiap titik yield.
Definisi `cofix` adalah **data**: objek yang menjawab observasi sesuai
permintaan.

| Fitur                             | `fn* generator`        | `cofix` stream        |
|-----------------------------------|------------------------|-----------------------|
| Bentuk                            | imperatif dengan `yield`| observasional        |
| Protokol yang diperlukan          | `Iterator`             | ditentukan pengguna   |
| Hasil alami                       | `Iterator<T>`          | tipe koinduktif       |
| Pembuktian bisimulasi             | tidak langsung         | langsung via `cofix`  |
| Berkomposisi dengan `async`       | ya                     | ya                    |

Gunakan generator untuk penghasil yang sarat alur kendali; gunakan `cofix` untuk
nilai tak hingga yang sarat aliran data.

## Lihat juga {#see-also}

- **[Pola](/id/docs/language/patterns)** — untuk destrukturisasi **induktif**.
- **[Fungsi → generator](/id/docs/language/functions#generator-functions)**.
- **[Proof DSL](/id/docs/language/proof-dsl)** — bukti terstruktur dan taktik permukaan.
- **[verification/cubical-hott](/id/docs/verification/cubical-hott)**.
