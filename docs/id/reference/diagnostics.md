---
title: Kode diagnostik
description: Kode diagnostik yang paling sering Anda temui, artinya, dan penyebab umumnya.
locale: "id"
canonicalId: "reference/diagnostics"
canonicalSha256: "824d8c73cf220b0c"
slug: "/id/docs/reference/diagnostics"
---

# Kode diagnostik {#diagnostic-codes}

Setiap diagnostik kompiler membawa kode yang stabil:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
  --> src/main.vr:5:18
   │
 5 │     let y: Int = xs;
   │                  ^^
```

Halaman ini membahas kode yang paling mungkin Anda temui, bukan semuanya —
registri kompiler sendiri menyimpan jauh lebih banyak, dan `verum explain
<code>` mencetak deskripsi untuk kode apa pun, tercantum di sini atau tidak.

Kode dikelompokkan menurut kategori, dan rentang nomor memberi tahu Anda fase
mana yang menolak program. Informasi tersebut sering kali sudah cukup untuk mengetahui tempat mencari: `E1xx`
berarti kompiler tidak dapat menemukan suatu nama, jadi masalahnya adalah `mount` atau
ejaan; `E4xx` berarti semuanya ditemukan dan tipe-tipenya tidak cocok.

| Rentang | Kategori | Fase |
|---------|----------|------|
| `E0xx` | Penguraian (Parse) | Leksing dan penguraian |
| `E1xx` | Resolusi nama | Pengikatan nama ke deklarasi |
| `E2xx` | Modul | Resolusi `mount` dan visibilitas |
| `E3xx` | Memori | CBGR: pemindahan, peminjaman, masa hidup |
| `E4xx` | Tipe | Inferensi, unifikasi, protokol |
| `E5xx` | Verifikasi | Kontrak, penyempurnaan, SMT |
| `E6xx` | Konteks | Sistem ketergantungan `using [...]` |
| `E7xx` | Asinkron | Future, tugas, pembatalan |
| `E8xx` | FFI | Batas asing dan ABI |
| `E9xx` | Internal | Bug kompiler — harap laporkan |

## Kode empat digit adalah skema yang berbeda {#four-digit-codes-are-a-different-scheme}

Kode dengan EMPAT digit setelah `E` tidak mengikuti tabel di atas, dan
membacanya seolah-olah mengikuti akan mengarahkan Anda ke fase yang salah: `E0101` adalah
galat **memori**, bukan galat penguraian.

    error<E0101>: use-after-free detected          ← memori, bukan penguraian E0xx
    error<E0900>: denied lint: unstable intrinsic  ← lint, kategori yang tidak
                                                     memiliki rentang sama sekali
                                                     pada tabel tiga digit

| Rentang | Kategori | Kode | Contoh |
|---------|----------|------|--------|
| `E00xx` | Penguraian / Internal | 11 | `E0001` mengharapkan badan fungsi atau titik koma |
| `E01xx` | Memori | 3 | `E0101` use-after-free terdeteksi |
| `E02xx` | Tipe | 5 | `E0203` tipe galat operan `?` tidak dapat dikonversi |
| `E03xx` | Tipe / Konteks / Verifikasi | 19 | `E0307` batasan protokol lanjutan tidak terpenuhi |
| `E04xx` | Modul / Nama / Penguraian / Tipe | 9 | `E0401` bootstrap stdlib tidak dapat menyelesaikan permukaan modul |
| `E05xx` | Lint / Verifikasi | 2 | `E0500` lint ditolak (umum) |
| `E06xx` | Tipe | 2 | `E0601` pola tidak menyeluruh |
| `E07xx` | Konteks / Internal | 3 | `E0700` pembuatan kode VBC menerima bentuk masukan yang salah |
| `E08xx` | Konteks / Internal | 4 | `E0800` monomorfisasi VBC menerima bentuk masukan yang salah |
| `E09xx` | Lint | 7 | `E0900` lint ditolak: intrinsik tidak stabil |
| `E10xx` | Lint | 6 | `E1000` lint ditolak: tahap tidak digunakan |

## Keluarga penguraian menggunakan heksadesimal {#the-parse-family-is-hexadecimal}

Empat puluh delapan kode membawa HURUF di tempat Anda mengharapkan digit — `E0A0` hingga
`E0E2`. Itu bukan salah ketik. Keluarga penguraian dinomori dalam HEKSADESIMAL, dan
memang demikian sejak awal: `E010` adalah galat penguraian 16, bukan 10, dan `E0E2` adalah
galat penguraian 226. Di bawah `E0A0` setiap kode ditulis dengan digit saja, jadi tidak ada
di halaman ini yang menampakkan basisnya — itulah sebabnya keluarga tersebut terbaca sebagai desimal
sampai ternyata tidak.

Setiap dari 48 kode tersebut adalah galat penguraian, sehingga baris `E0xx` dari tabel pertama
tetap merupakan tempat yang tepat untuk dilihat.

    error<E0E2>: Parse error: 'assert!' is Rust macro syntax, not valid in Verum
      help: did you mean `assert(...) (without !)`?

| Rentang | Jumlah | Pertama | Terakhir |
|---------|--------|---------|----------|
| `E0Axx` | 13 | `E0A0` throw tanpa ekspresi | `E0AC` yield tidak valid |
| `E0Bxx` | 16 | `E0B0` argumen tipe generik sudut tidak tertutup | `E0BF` operator uner tidak valid |
| `E0Cxx` | 10 | `E0C0` literal bertag kehilangan string | `E0C9` pola let tidak valid |
| `E0Dxx` | 6 | `E0D0` pemisah di akhir | `E0D5` parameter bentuk kosong |
| `E0Exx` | 3 | `E0E0` kata kunci rust digunakan | `E0E2` sintaks makro rust |

Rentang `E0Exx` adalah rentang migrasi Rust, dan lebarnya tepat tiga
kode — kata kunci Rust (`E0E0`), nama tipe Rust (`E0E1`), pemanggilan makro
`name!(...)` (`E0E2`). Ketiganya adalah satu-satunya kode di seluruh registri yang
deskripsinya menyebut Rust sama sekali.

Registri berisi 361 kode secara keseluruhan — 202
tiga digit, 111 empat digit, 48 heksadesimal. Bagian di bawah ini membahas
keluarga tiga digit, yang merupakan kode yang ditemui program biasa; untuk kode apa pun
dalam salah satu dari tiga skema, `verum explain <code>` mencetak entrinya, dan untuk
`E0E2` ia mencetak seluruh tabel pemetaan Rust-ke-Verum.

## Penguraian — `E0xx` {#parse-e0xx}

| Kode | Arti | Dikeluarkan? |
|------|------|--------------|
| `E001` | literal karakter tidak diakhiri | ya |
| `E002` | urutan escape tidak valid | ya |
| `E003` | literal angka tidak valid | ya |
| `E004` | literal karakter kosong | ya |
| `E005` | sintaks interpolasi tidak valid | ya |
| `E006` | token/karakter tidak dikenal | ya |
| `E007` | literal float tidak valid | **tidak** |

`E007` adalah entri registri tanpa titik pemancaran: float yang cacat
dilaporkan oleh kode literal bilangan bulat atau oleh `E001` pada token yang
mengikutinya. Dicantumkan di sini karena kode tersebut ada dan pembaca yang mencarinya
sebaiknya mengetahui hal itu, bukan bertanya-tanya mengapa ia tidak pernah muncul.

Satu galat penguraian yang layak disebut secara terpisah, karena terbaca aneh pada
kali pertama: meletakkan literal rekaman secara langsung dalam scrutinee `match` membuat
parser menganggap `{` milik literal sebagai badan match.

```verum
match Shape.Rect { w: 3, h: 4 } { ... }   // E087 / E018
let s = Shape.Rect { w: 3, h: 4 };        // bind first
match s { ... }
```

## Resolusi nama — `E1xx` {#name-resolution-e1xx}

| Kode | Arti | Dikeluarkan? |
|------|------|--------------|
| `E100` | variabel tidak terdefinisi | ya |
| `E101` | tipe tidak ditemukan — tidak ada deklarasi dengan nama itu dalam cakupan | ya |
| `E102` | jumlah argumen salah untuk fungsi atau metode | ya |
| `E103` | field tidak ditemukan pada tipe | ya |
| `E104` | definisi duplikat | **tidak** |
| `E105` | nama ambigu — dapat merujuk pada beberapa protokol, atau diimpor dari lebih dari satu modul | ya |
| `E106` | penampung tipe belum terselesaikan | ya |

`E104` tidak memiliki titik pemancaran — deklarasi ulang dilaporkan oleh kode tipe.
`E106` sebelumnya tidak ada dalam tabel ini dan memang dipancarkan: ini adalah kode yang Anda dapatkan
ketika suatu tipe *direferensikan tetapi tidak pernah didefinisikan*, berbeda dari `E101`
(tipe tidak terdefinisi pada titik penggunaan).

`E102` juga mencakup pemanggilan fungsi dengan terlalu sedikit argumen — pesannya
menyebutkan aritasnya:

```
error<E102>: Function requires at least 5 arguments, got 4 (calling `verify_pss_prehashed`)
```

`E103` adalah kode yang perlu dibaca dengan cermat ketika nama field *terlihat* benar. Itu
berarti tipe tersebut tidak memiliki field semacam itu — biasanya perubahan nama yang tidak diikuti
oleh titik pemanggilan (`pre_release` vs `prerelease`, `peer_addr` vs `peer`).

## Modul — `E2xx` {#module-e2xx}

| Kode | Arti | Dikeluarkan? |
|------|------|--------------|
| `E200` | impor tidak ditemukan | **tidak** — lihat di bawah |
| `E201` | impor melingkar | ya |
| `E202` | galat visibilitas — item yang disebutkan tidak terlihat dari modul ini | ya |
| `E203` | modul tidak ditemukan | **tidak** — lihat di bawah |
| `E204` | ketergantungan konstanta melingkar | ya |

:::note{title="Impor dan modul yang hilang dilaporkan di bawah E401 dan E402"}
`E201` (impor melingkar), `E202` (galat visibilitas — menegakkan privasi modul dan
field), dan `E204` (ketergantungan konstanta melingkar) secara aktif
dipancarkan oleh pemeriksa tipe.

`E200` dan `E203` adalah entri registri tanpa titik pemancaran. Modul yang hilang
dan simbol yang diimpor yang hilang dilaporkan di bawah kode tipe `E4xx`
sebagai gantinya:

```verum
mount core.zzz.nothing;                      // error<E402>: module `core.zzz` not found
mount core.collections.list.{NoSuchSymbol};  // error<E401>: cannot find `NoSuchSymbol` in module …
```

Jika Anda melihat `E402` untuk modul yang hilang atau `E401` untuk simbol yang hilang dalam
pernyataan `mount`, periksa tabel `E4xx` di bawah — kode tersebut membawa
beberapa arti selain kegagalan pencarian modul.
:::

Untuk `E202` pada [field rekaman](/id/docs/language/types#field-visibility), gunakan
pabrik atau aksesor publik milik tipe tersebut. Jika kompiler melaporkan hilangnya
[metadata visibilitas](/id/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility),
bangun ulang cog yang mendeklarasikannya dari kode sumber.

## Memori — `E3xx` {#memory-e3xx}

| Kode | Arti |
|------|------|
| `E310` | konflik peminjaman; juga penggunaan setelah pemindahan, indeks tidak valid, dan referensi `&checked` yang mungkin lolos |
| `E311` | field sudah dipinjam — tidak dapat meminjam saat salah satu field-nya sedang dipinjam |
| `E312` | galat masa hidup |
| `E313` | tidak dapat memindahkan nilai saat sedang dipinjam |
| `E314` | konflik peminjaman |
| `E302` | nilai afine digunakan dalam perulangan |
| `E303` | nilai linear tidak dikonsumsi tepat satu kali |
| `E304` | nilai afine digunakan lebih dari satu kali |
| `E305` | penggunaan nilai yang belum diinisialisasi atau diinisialisasi sebagian |
| `E306` | pelanggaran kapabilitas |
| `E320` | alokasi tumpukan melebihi batas aman |
| `E321` | rekursi tidak terbatas terdeteksi |
| `E370` | pelanggaran positivitas dalam tipe rekursif |

Lihat [CBGR](../language/cbgr.md) untuk model referensi tiga tingkat yang ditegakkan oleh
diagnostik ini.

## Tipe — `E4xx` {#type-e4xx}

Empat dari kode ini membawa lebih dari satu arti. Tabel memberikan rumusan
registri sendiri, karena arti kedua biasanya adalah arti yang akan Anda temui:

| Kode | Arti |
|------|------|
| `E400` | ketidakcocokan tipe |
| `E401` | nama tidak ditemukan dalam modul yang disebutkan; juga penugasan atau cast tidak valid |
| `E402` | **modul tidak ditemukan**; juga `Send` tidak diimplementasikan, dan aritmetika `Int`/`Float` campuran |
| `E403` | tipe tak hingga (merujuk diri sendiri); juga `Sync` tidak diimplementasikan, dan fungsi tidak terdefinisi |
| `E404` | tipe yang disimpulkan belum ditentukan sepenuhnya — beri anotasi; juga implementasi protokol yang hilang, dan field atau metode tidak dikenal |
| `E405` | metode protokol tidak diimplementasikan |
| `E406` | kegagalan inferensi tipe |
| `E407` | tipe rekursif tanpa indireksi |
| `E408` | ketidakcocokan aritas nilai-argumen dependen |
| `E412` | nilai bukan sebuah fungsi |
| `E413` | ketidakcocokan parameter generik const |
| `E414` | tipe ambigu: tidak dapat disimpulkan tanpa konteks lebih lanjut |
| `E415` | nama bukan sebuah tipe |
| `E416` | `?` digunakan di luar fungsi |
| `E417` | siklus di antara definisi tipe |
| `E418` | tipe eksistensial lolos dari cakupannya |
| `E419` | batasan eksistensial tidak terpenuhi |
| `E420` | ketidakcocokan kind |
| `E421` | ketidakcocokan aritas konstruktor tipe |
| `E422` | tipe asosiasi tidak dapat diselesaikan |
| `E423` | tipe asosiasi ambigu |
| `E424` | batasan negatif dilanggar |
| `E425` | tumpang tindih spesialisasi |
| `E426` | batasan higher-kinded tidak terpenuhi |
| `E429` | pola refutable pada posisi yang harus selalu cocok |

`E400` mencakup ketidakcocokan tipe nilai, izin referensi, dan properti yang dapat dipanggil, serta galat metode yang hilang dan penerima yang belum terselesaikan selama pemeriksaan tipe metode.

### `E429` — pola harus cocok {#e429-the-pattern-has-to-match}

Tiga posisi mengikat tepat satu kali terhadap tepat satu nilai, sehingga pola
yang digunakan di sana harus selalu cocok setiap saat: parameter fungsi (dicocokkan dengan
apa pun yang diteruskan pemanggil), `let` biasa, dan klausa `let` pada
komprehensi (diikat satu kali per baris).

```verum
let n = 5;
let 7 = n;                       // E429: a literal matches one value of many
let 1..=9 = n;                   // E429: a range, same objection
let 1 | 2 = n;                   // E429: an or-pattern, an alternative can fail

set{ y for x in xs let 7 = x }   // E429: the clause binds once per row
```

Kasus refutable memiliki bentuknya sendiri — `let … else { … }` — dan sebuah
komprehensi menyaring dengan klausa `if` SEBELUM mengikat:

```verum
let Maybe.Some(x) = v else { return; };            // fine

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)    // filter first
     let pair = email.split_once(&"@").unwrap() }  // then bind
```

:::caution{title="Pola varian belum tertangkap"}
`let Maybe.Some(x) = v;` tanpa `else` masih diterima, dan mengikat
muatan yang belum diperiksa — membaca field dari `x` lalu mendereferensikan null.
Menentukan refutabilitas untuk sebuah varian memerlukan tipe yang terselesaikan, dan
pemeriksaan yang memunculkan E429 bekerja pada sintaks pola: newtype varian tunggal
yang didestrukturisasi berdasarkan nama (`let UserId(n) = id;`) selalu cocok dan
harus tetap sah. Hingga separuh bagian tersebut selesai, tulis `let … else` kapan pun
tipe memiliki lebih dari satu varian.
:::

Kode dengan tiga arti tidak dapat dicari dengan cara halaman ini
dimaksudkan untuk digunakan — Anda membaca pesannya, bukan angkanya. Kelebihan beban
inilah alasan `E200`/`E203` di atas mati: kondisinya digabungkan ke dalam
`E401`/`E402` dan ruang nama modul dibiarkan tetap ada.

Untuk `E400`, baca pesan untuk mengidentifikasi informasi tipe mana yang tersedia.

**Kompiler tidak dapat menyimpulkan tipe penerima.** Pada `item.consume()`,
penerimanya adalah `item`. Periksa definisinya untuk galat yang lebih awal. Jika sebuah pemanggilan dalam
penginisial gagal, perbaiki pemanggilan itu terlebih dahulu dan periksa lagi. Jika penerima
adalah parameter penutup (closure) yang tidak dibatasi, berikan tipenya. Jika pesan
menyebutkan tipe konkret dan metode yang hilang, periksa ejaan metode dan
protokol dalam cakupan.

**Ketidakcocokan tipe** menyebutkan tipe yang diharapkan dan tipe yang dihasilkan
ekspresi. Kasus umum meliputi hal berikut.

**Wadah bukanlah elemennya.**

```verum
let mut xs: List<Int> = List.new();
let y: Int = xs;
// error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
```

Pengindeksan menghasilkan elemen — `let y: Int = xs[0];` — dan `xs.len()` menghasilkan
jumlah. Koleksi tidak pernah menggantikan bilangan bulat. Lihat
[Penanda koersi](../language/coercion-markers.md) untuk tipe mana yang boleh
menggantikan tipe mana, dan mengapa wadah dikecualikan.

**Tipe jumlah bukanlah muatannya.**

```verum
let m: Maybe<Int> = xs.first();
let z: Int = m;
// error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
```

Buka bungkusnya secara sengaja — `match`, `unwrap_or`, `?` — agar kasus yang absen
memiliki jawaban.

**`Maybe` yang dibungkus dua kali.**

```verum
fn head(xs: &List<Int>) -> Maybe<Int> {
    Maybe.Some(xs.first())   // xs.first() is ALREADY Maybe<Int>
}
// error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

Perbaikannya adalah langsung mengembalikan `xs.first()`.

**Pemanggilan tidak langsung memerlukan tanda tangan yang terselesaikan.**

Ketika kompiler tidak dapat menentukan tipe dari fungsi yang disimpan,
diagnostik mengidentifikasi parameter berdasarkan posisi berbasis satu atau menunjuk ke
tipe kembalian. Periksa argumen tipe yang diberikan saat membangun atau
memanggil fungsi. Untuk tipe asosiasi yang belum terselesaikan, periksa implementasi
protokol mana yang menyediakannya. Batas kedalaman atau ukuran tipe berarti
kompiler tidak dapat menyelesaikan pemeriksaan tanda tangan.

**Akses larik asli memerlukan tata letak penyimpanan yang diketahui.**

Larik tetap dapat menggunakan penyimpanan padat atau representasi daftar. Untuk membaca
panjangnya atau mengakses elemen, kompiler asli harus mengetahui tata letak mana
yang mencapai operasi tersebut. Periksa nilai kembalian pada setiap cabang
dan argumen yang diteruskan ke fungsi yang disebutkan dalam diagnostik.

Untuk galat di dalam sebuah fungsi, nomor instruksi VBC adalah posisi berbasis nol
dalam bytecode fungsi tersebut. Pesan yang menyebutkan pemeriksaan parameter
justru menunjuk ke tata letak argumen yang masuk. Sertakan nama fungsi
dan diagnostik lengkap saat melaporkan kegagalan.

**Batasan yang dapat dipanggil terpisah dari properti yang teramati.**

Ketika batasan properti yang dapat dipanggil tidak cocok, diagnostik menampilkan
batasan yang diperlukan dan informasi badan yang tersedia. Misalnya, `bound: excludes {Async}` menjanjikan eksekusi
sinkron, sedangkan `bound: unrestricted` tidak memberikan janji seperti itu.
`observed: unknown` berarti tidak ada himpunan properti badan berhingga yang ditetapkan;
itu tidak berarti bahwa fungsi tersebut diketahui bersifat asinkron atau sinkron.
Batas atas seperti `bound: at most {Async}` mengizinkan properti tersebut tanpa
mengklaim bahwa properti itu teramati. `observed: {Async}` yang diketahui ditampilkan dengan
awalan `async fn`, dan `observed: Pure` yang diketahui tidak memiliki properti asinkron.

Anotasi dalam tanda kurung ini adalah bukti diagnostik, bukan sintaks kode sumber. Callback
dengan properti tidak diketahui tetap tidak dapat memenuhi batasan yang mengecualikan
`Async`. Lihat [Fungsi](../language/functions.md) untuk anotasi yang dapat dipanggil.

`E407` berarti suatu tipe berisi dirinya sendiri tanpa indireksi — nilainya
akan memerlukan ukuran tak hingga. Sisipkan `Heap<T>`, yang menempatkan kemunculan
rekursif di balik alokasi:

```verum
type Tree is Leaf(Int) | Node { left: Heap<Tree>, right: Heap<Tree> };

let left: Tree = Tree.Leaf(1);
let right: Tree = Tree.Leaf(2);
let t = Tree.Node { left: Heap.new(left), right: Heap.new(right) };
match t {
    Leaf(v)             => print(v),
    Node { left, right } => print(0),
}
```

Perhatikan bahwa *penelusuran* rekursif atas pohon semacam itu memerlukan pembukaan `Heap`
sebelum anak diteruskan — meneruskan `left` di tempat `&Tree` diharapkan
adalah `E400`, bukan `E407`.

## Verifikasi — `E5xx` {#verification-e5xx}

| Kode | Arti |
|------|------|
| `E500` | kontrak dilanggar |
| `E501` | predikat penyempurnaan tidak valid; juga: fungsi meta yang dideklarasikan murni memiliki efek samping |
| `E502` | fungsi meta menggunakan konteks runtime, yang tidak tersedia pada waktu kompilasi |
| `E503` | fungsi murni memiliki efek samping |
| `E504` | `.await` digunakan di luar konteks asinkron |
| `E505` | fungsi korekursif tidak produktif |
| `E506` | argumen meta melanggar penyempurnaannya |

`E501` **adalah** penolakan terhadap program Anda, dan paragraf ini dulu mengatakan
sebaliknya — bahwa solver kehabisan anggaran. Itu adalah rumusan
registri, bukan kompiler. Kode tersebut
memiliki tepat dua titik pemancaran dan tidak satu pun menyebut batas waktu:

```
grep -rn 'invalid refinement predicate' crates/verum_types/src/lib.rs
grep -rn 'must be pure but has side effects' crates/verum_types/src/lib.rs
```

Melakukan grep untuk kode itu sendiri adalah perintah yang jelas sekaligus salah:
`.code("E501")` dan pesan yang dibawanya berada pada baris yang berbeda, sehingga
pencarian berorientasi baris menampilkan kode tanpa teks atau teks
tanpa kode. Kedua pesan di atas adalah apa yang dibangun oleh titik pemancaran.

Jadi bacalah sebagai "predikat itu sendiri bukanlah penyempurnaan yang valid", atau sebagai
pelanggaran kemurnian dalam fungsi meta. Lihat
[Tipe penyempurnaan](../language/refinement-types.md).

`E504` dikoreksi pada lintasan yang sama dan untuk alasan yang sama. Registri
menyebutnya "pascakondisi tidak ditetapkan"; penghasil tunggalnya
di pemeriksa tipe melaporkan

> `` `.await` can only be used inside an async context (async fn, async
> block, or async closure) ``

yang merupakan pesan yang sebenarnya akan dilihat pembaca. Yang satu ini tidak terlihat oleh
gerbang kode galat situs tersebut, karena pesan dirakit sebagai
`format!("E504: {}", message)` dengan teks dipasok dari tempat lain —
perlu diketahui jika Anda mengandalkan gerbang tersebut untuk menangkap kelas ini.

## Konteks — `E6xx` {#context-e6xx}

| Kode | Arti | Dikeluarkan? |
|------|------|--------------|
| `E600` | konteks tidak disediakan | ya |
| `E601` | konflik konteks | **tidak** |
| `E602` | siklus konteks | **tidak** |
| `E603` | ketidakcocokan konteks | ya |
| `E604` | konteks tidak diizinkan di sini | ya |
| `E605` | konteks tidak terdefinisi | ya |
| `E606` | konteks tidak memiliki metode tersebut | ya |
| `E607` | sub-konteks tidak valid | ya |
| `E608` | konteks yang dikecualikan digunakan | ya |
| `E609` | pelanggaran konteks negatif transitif | ya |
| `E610` | protokol non-konteks dalam klausa `using` | ya |
| `E611` | pelanggaran konteks negatif langsung | ya |
| `E612` | konflik alias konteks | ya |
| `E613` | konteks digunakan tetapi tidak dideklarasikan dalam tanda tangan fungsi | ya |

`E600` berarti fungsi yang dideklarasikan `using [Database]` dipanggil dari cakupan
tanpa `provide` untuknya. Lihat [Sistem konteks](../language/context-system.md).

`E601` dan `E602` dicadangkan alih-alih aktif. Keduanya dulu dipancarkan —
tetapi untuk kondisi yang termasuk kategori lain: `E601` melaporkan
pelanggaran visibilitas dan `E602` nama ambigu, yang keduanya bukan merupakan
galat konteks. Keduanya kini melaporkan di bawah kode yang memang sudah mengartikannya,
[`E202`](#module-e2xx) dan [`E105`](#name-resolution-e1xx), sehingga kontrak
rentang yang membuka halaman ini — `E1xx` nama, `E6xx` sistem konteks —
berlaku pula bagi keduanya. Tidak ada yang memancarkan `E601` atau `E602` saat ini.

## Asinkron — `E7xx`, FFI — `E8xx`, Internal — `E9xx` {#async-e7xx-ffi-e8xx-internal-e9xx}

:::warning{title="Tidak satu pun dari sembilan kode ini memiliki titik pemancaran"}
setiap kode di bawah ini adalah entri registri yang tidak dihasilkan oleh bagian mana pun
dari kompiler. Tiga kategori keseluruhan dicadangkan alih-alih
aktif.

| Kode | Arti | Dikeluarkan? |
|------|------|--------------|
| `E700` | future dibatalkan secara tak terduga | tidak |
| `E701` | pelanggaran batas asinkron | tidak |
| `E702` | galat penggabungan tugas | tidak |
| `E800` | pelanggaran FFI tidak aman | tidak |
| `E801` | ketidakcocokan ABI | tidak |
| `E802` | dereferensi pointer null dalam FFI | tidak |
| `E803` | tipe tidak valid untuk operan const inline-assembly | ya |
| `E804` | operan keluaran inline-assembly bukan lvalue | ya |
| `E808` | `provide` duplikat untuk satu konteks | ya |
| `E900` | galat kompiler internal | tidak |
| `E901` | asersi kompiler gagal | tidak |
| `E902` | keadaan kompiler tak terduga | tidak |

Semuanya tercantum karena registri memilikinya dan `verum --explain`
akan menjawabnya — bukan karena program dapat memicunya. Penyalahgunaan
asinkron atau kesalahan FFI saat ini muncul sebagai galat tipe `E4xx`
biasa, dan kegagalan internal sebagai panik dengan backtrace alih-alih
diagnostik berkode.

`make check-doc-error-codes` menahan angka ini pada empat belas kode yang dikutip namun tidak dipancarkan,
sehingga daftarnya tidak dapat bertambah secara diam-diam.
:::

`E9xx`, jika pernah muncul, adalah bug kompiler dan bukan masalah
pada program Anda. Laporkan dengan masukan terkecil yang mereproduksinya.

## Membaca diagnostik {#reading-a-diagnostic}

Tiga kebiasaan yang sangat membantu:

1. **Mulailah dengan ekspresi paling awal yang gagal.** Untuk ketidakcocokan tipe,
   bandingkan `expected` dengan `found`. Salah satu dari anotasi atau ekspresi
   mungkin perlu diubah. Jika pemanggilan metode berikutnya tidak memiliki tipe penerima yang disimpulkan,
   periksa kembali setelah memperbaiki ekspresi sebelumnya.
2. **Percayai tanda sisipan (caret) daripada barisnya.** Baris konteks ditampilkan untuk
   orientasi; tanda `^^^^` menandai sub-ekspresi yang gagal.
3. **`E1xx` sebelum `E4xx` biasanya menjelaskannya.** Nama yang tidak dapat
   diselesaikan kompiler menurunkan kualitas segala sesuatu di hilirnya. Perbaiki diagnostik
   pertama dan jalankan ulang sebelum membaca sisanya.
