---
sidebar_position: 8
title: Satu layanan, setiap fitur
description: "Registri paket yang dibangun dengan fitur-fitur yang dimiliki Verum dan tidak dimiliki sebagian besar bahasa — masing-masing mendapatkan tempatnya berdasarkan aturan nyata."
locale: "id"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/id/docs/guides/one-service-every-feature"
---

# Satu layanan, setiap fitur {#one-service-every-feature}

Registri paket adalah tempat yang baik untuk melihat kegunaan Verum. Layanan ini
memiliki aturan yang penting dan mudah dinyatakan: versi yang diterbitkan tidak
pernah mundur, token unggah hanya dipakai sekali, tanda tangan harus dicatat,
waktu adalah masukan alih-alih fakta ambien. Setiap aturan di bawah ini dinyatakan
dalam sistem tipe atau dibuktikan oleh kompilator, dan setiap bagian menjelaskan
biaya dari alternatifnya.

Tidak ada yang bersifat aspirasional di sini — cuplikan di bawah ini adalah
petikan terfokus dari layanan registri paket yang dikompilasi dan dapat
dijalankan, dengan menghilangkan kode pelengkap penyimpanan dan pembantu yang
tidak berkaitan dengan fitur yang ditampilkan.

## Invarian berada di dalam tipe {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

Sebuah *tipe penyempurnaan* membawa predikatnya sendiri. `Component` bukanlah
"sebuah `Int` yang kita validasi di konstruktor" — ia adalah bilangan bulat yang
tidak negatif, dan kompilator mengetahui hal itu di mana pun tipe tersebut muncul.

Alternatifnya adalah smart constructor ditambah komentar, dan invarian tersebut
harus ditegakkan kembali di setiap titik penggunaan karena tipenya telah melupakannya.

## Aturan utama dibuktikan, bukan diuji {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures` dipenuhi oleh mesin verifikasi formal untuk **semua** masukan.
Rangkaian pengujian hanya mengambil sampel; ini tidak.

Kedua fungsi membawa fakta tingkat rekaman melintasi batas pembuktian:

- `rank` menerima rekaman yang *field-field*-nya membawa penyempurnaan
  (`v.major >= 0`, `v.minor >= 0`, `v.patch >= 0`). Pemverifikasi menyebarkan
  setiap penyempurnaan field ke dalam konteks pembuktian sehingga kombinasi
  liniernya terbukti non-negatif tanpa mengulang batasan di dalam `requires`.
- `bump_patch` mengembalikan literal rekaman dan menyatakan pascakondisinya
  pada suatu field dari `result`. Penginisialisasi `field: value` eksplisit dalam
  literal rekaman yang dikembalikan mengikat setiap field `result` secara langsung,
  sehingga `result.patch > v.patch` juga terpenuhi secara statis.

Ketika pascakondisi tidak terpenuhi, kompilator tidak sekadar menolak — ia
mengembalikan nilai-nilai yang melanggarnya:

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

Itulah perbedaan antara "bukti Anda gagal" dan "ini contoh tandingan Anda".

## Memakai token adalah properti waktu-kompilasi {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

Memutar ulang token publikasi adalah serangan rantai pasok. `affine` menjadikan
penggunaan kedua sebagai **galat kompilasi**, tertangkap tepat di tempat kesalahan
ditulis — alih-alih batasan keunikan yang baru ditemukan di seberang panggilan
jaringan, setelah permintaan kedua sudah terlanjur diterima.

## Kehilangan catatan audit juga merupakan galat kompilasi {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum memisahkan dua kewajiban yang digabungkan oleh sebagian besar bahasa:

| Pengubah | Kewajiban | Mengabaikannya |
|---|---|---|
| `affine` | paling banyak sekali | diizinkan — klien menyerah |
| `linear` | tepat sekali | **ditolak** — catatan akan hilang |

```
error<E303>: linear value `r` must be consumed exactly once
```

Semantik pemindahan Rust memberi Anda baris pertama. Baris kedua — nilai yang
tidak boleh dijatuhkan secara diam-diam — adalah apa yang dibutuhkan log transparansi,
dan itu adalah jaminan yang berbeda.

## Kompilator menentukan apa yang murni {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

Properti komputasional — termasuk `Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `Divergent`, dan `FFI` — **disimpulkan dari badan fungsi**.
`pure` bukanlah janji yang dipercaya begitu saja oleh kompilator; itu adalah
klaim yang diperiksanya:

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

Perhatikan apa yang *tidak* ditolak: `pure fn` boleh menetapkan nilai ke variabel
lokalnya sendiri. Perulangan yang berakumulasi ke `let mut acc` sama murninya
dengan operasi `fold` yang diuraikannya, karena tidak ada pemanggil yang dapat
mengamatinya. Properti komputasional melacak efek samping yang dapat diamati,
bukan mutabilitas sintaktis.

Di Haskell pelapisan ini dilakukan secara manual dengan monad transformer. Di sini
hal itu disimpulkan secara otomatis, dan anotasinya diperiksa terhadap hasil inferensi.

## Waktu adalah masukan, bukan fakta ambien {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

Klausa `using [Clock]` adalah bagian dari tanda tangan: pembaca melihat
kapabilitas ambien mana yang dibutuhkan suatu fungsi, dan pengujian menyediakan
jam tetap tanpa menyentuh kode yang diuji.

Ini adalah injeksi dependensi sebagai konstruksi bahasa, bukan kerangka kerja.
Tanpa kontainer, tanpa variabel global, tanpa refleksi — dan persyaratannya
terlihat langsung di dalam tipe.

## Ukuran adalah bagian dari tipe {#a-size-is-part-of-the-type}

Registri menyimpan digest. Digest penuh berukuran 32 byte dan pratinjau tampilan
berukuran 8 byte, dan mencampurnya adalah kelas kutu yang berakhir dengan dua
paket berbagi satu alamat yang sama.

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

Mengoper ukuran yang pendek di tempat yang membutuhkan ukuran panjang adalah
galat kompilasi, dan kompilator menyebutkan lebarnya:

```
error<E400>: Type mismatch: expected '32', found '8'
```

Bukan assert waktu-jalan, bukan komentar di atas konstanta, bukan konvensi tinjauan
kode. C++ mencapainya dengan template dan membayarnya dalam diagnostik; sebagian
besar bahasa bahkan tidak mencapainya sama sekali.

## Klaim tentang desain adalah sebuah deklarasi {#a-claim-about-the-design-is-a-declaration}

`requires` dan `ensures` mendeskripsikan apa yang dijanjikan satu fungsi. Mereka
tidak dapat mendeskripsikan apa yang dijamin desain secara keseluruhan — "publikasi
ulang tidak akan pernah memundurkan paket" adalah klaim tentang *hubungan*
antara dua operasi, dan tidak ada satu fungsi tunggal untuk menggantungkannya.

Di sebagian besar bahasa, klaim semacam itu hidup di dalam dokumen desain dan
perlahan melenceng. Di sini klaim tersebut adalah deklarasi yang dipenuhi kompilator:

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

Yang kedua itu adalah aturan yang sering salah diterapkan registri saat
mengemas versi ke dalam integer dengan ruang terlalu sempit: `1.2.1000` tidak
boleh menyalip `1.3.0`. Sebagai sebuah teorema, lebar field menjadi properti
pengkodean yang *terbukti*, alih-alih komentar di sebelah konstanta — ubah angka
`1000` pada `rank` dan proses build akan berhenti.

Sebuah bukti yang tidak bisa gagal tidak membuktikan apa-apa, jadi inilah kontrolnya.
Memperlebar batas menjadi `patch < 2000` membolehkan `patch = 1500`, klaim berhenti
berlaku, dan teorema ditolak:

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

Teorema dipenuhi pada waktu kompilasi. Tidak ada yang menjalankannya; yang
berjalan adalah kode biasa yang mengandalkan apa yang telah mereka tetapkan.

## Tiga tingkat referensi, dipilih per penggunaan {#three-tiers-of-reference-chosen-per-use}

Cermin registri membagikan byte paket. Menyalinnya setiap permintaan adalah
pemborosan; membagikan pointer mentah adalah cara cermin mendapat CVE. Sebagian
besar bahasa menjawab hal itu sekali, untuk seluruh program:

- garbage collector — aman, dan Anda membayar pada setiap alokasi selamanya;
- C — gratis, dan argumen keamanannya hidup dalam konvensi tinjauan;
- Rust — gratis dan aman, tetapi masa hidupnya harus dapat dibuktikan di setiap
  langkah, sehingga bentuk yang tidak dapat dibuktikan tidak dapat diekspresikan.

Verum menjadikannya keputusan per referensi, dengan bawaan yang aman:

```verum
type Blob is { name: Text, size: Int };

// tingkat 0 — tidak ada yang ditulis, dan referensi diperiksa generasinya
pure fn describe(b: &Blob) -> Text { b.name }

// tingkat 1 — akses yang sama dengan pemeriksaan dihapus BERDASARKAN BUKTI
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| Tingkat | Sintaks | Biaya | Siapa yang memikul argumennya |
|---|---|---|---|
| 0 | `&T` | anggaran `< 15 ns` | runtime — perbandingan generasi saat deref |
| 1 | `&checked T` | 0 | kompilator — analisis pelolosan (escape analysis) membuktikannya |
| 2 | `&unsafe T` | 0 | Anda, dan itu dituliskan secara eksplisit |

`&checked` adalah klaim yang lebih kuat daripada `&T`, bukan lebih lemah:
referensi yang tidak dapat dibuktikan kompilator **tidak dapat dieja seperti itu**.

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

Himpunan tingkatannya juga tertutup — `&totallyfake T` adalah galat penguraian,
bukan pengubah tak dikenal yang diabaikan secara diam-diam.

Yang penting adalah arah bebannya. Tingkat 0 adalah apa yang Anda dapatkan
dengan tidak menulis apa-apa, sehingga kasus yang tidak dipertimbangkan adalah
kasus yang aman, dan turun ke tingkat yang lebih murah bersifat disengaja,
lokal, dan terlihat oleh pembaca.

## Kesimpulan dari semua ini {#what-this-adds-up-to}

Setiap fitur di atas menggantikan sesuatu: komentar validasi, pengujian yang
mengambil sampel, batasan basis data, konvensi tinjauan kode, kerangka mocking,
variabel global. Itulah intinya — bukan karena bahasa ini memiliki banyak fitur,
melainkan karena masing-masing mengambil alih pekerjaan yang dilakukan alternatifnya
dengan buruk.
