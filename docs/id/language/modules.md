---
sidebar_position: 13
title: Modul
description: "Dokumentasi Verum: Modul."
locale: "id"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/id/docs/language/modules"
---

# Modul {#modules}

Secara bawaan, jalur modul Verum mengikuti struktur direktori: setiap berkas `.vr` adalah sebuah modul;
setiap direktori yang berisi `mod.vr` adalah sebuah modul; impor bersifat eksplisit
menggunakan `mount`.

## Berkas = modul {#file-module}

```
src/
├── main.vr           // modul `my_cog.main` (titik masuk aplikasi)
├── lib.vr            // modul `my_cog.lib`
├── util.vr           // modul `my_cog.util`
├── http/
│   ├── mod.vr        // modul `my_cog.http`
│   ├── client.vr     // modul `my_cog.http.client`
│   └── server.vr     // modul `my_cog.http.server`
```

Nama cog dalam manifes menyediakan awalan ruang nama. Tanda hubung menjadi
garis bawah. Sebuah berkas menyumbangkan nama dasarnya kecuali jika bernama `mod.vr`, yang dalam hal ini
direktori di sekitarnya menyediakan jalur modul. Fungsi masuk
diperiksa di modul berkasnya sendiri, dengan aturan visibilitas yang sama
seperti modul saudaranya. [Pelajari contoh dua berkas](/id/docs/getting-started/project-structure#mounting-modules).

Definisikan `my_cog.http` di salah satu berkas, `src/http.vr` atau `src/http/mod.vr`. Jika kedua berkas mendefinisikan modul ini, `verum check` dan `verum run` melaporkan kesalahan `E_MODULE_PATH_COLLISION` lalu berhenti. Pertahankan satu definisi saja atau pindahkan definisi lainnya ke jalur modul yang berbeda.

Deklarasi `module` eksplisit yang sepenuhnya memenuhi syarat menyediakan ruang nama
deklarasi berkas tersebut. Berkas masuk menggunakan identitas ini secara konsisten untuk impor dan
koherensi protokol. Ia tidak dapat menggantikan sumber lain yang dimuat di bawah
identitas modul deklarasi yang sama.

Pemeriksaan tipe sumber menggunakan aturan yang sama untuk kode pustaka standar dan
kode proyek. Menempatkan berkas di bawah `core/`, termasuk direktori dengan `mod.vr`,
tidak menekan galat tipe ataupun menerima metode dan bidang yang belum terselesaikan.
Dependensi harus terselesaikan ke deklarasinya sebelum penggunaannya dapat
diperiksa. Pemeriksaan yang berhasil pada satu berkas sumber tidak memastikan bahwa seluruh
arsip pustaka telah dibangun dan divalidasi.

## `mount` — impor {#mount-import}

Mount bernama memilih deklarasi dari sebuah modul. Dalam cog bernama
`my-project`, `mount my_project.model.{read};` membuat fungsi `read` milik model
tersedia bagi pemanggil. Melakukan mount pada suatu fungsi juga mempertahankan
tipe-tipe dalam tanda tangannya. Tipe-tipe tersebut terselesaikan di berkas yang mendeklarasikan
fungsi tersebut, termasuk melalui mount milik berkas itu sendiri. Tipe bernama sama di
pemanggil tidak dapat menggantikan tipe kembaliannya.

Modul pengguna menerima `mount core.prelude.*;` implisit yang bersifat privat. Ini menyediakan
nama-nama seperti `Result` baik di berkas masuk maupun di modul proyek yang diimpor
tanpa mengekspor ulangnya. Untuk menonaktifkan mount implisit pada sebuah berkas, tempatkan
`@no_implicit_prelude` tepat di atas header modulnya:

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

Mount eksplisit tetap berlaku di modul tersebut. Untuk item pustaka lainnya, lakukan mount
pada deklarasi dari modul pemiliknya. Glob seperti `mount core.*;`
meminta ekspor dari seluruh akar dan dapat meningkatkan pekerjaan
kompilasi secara substansial.

Pemeriksa paket juga dapat menyelesaikan beberapa konstanta arsip publik di luar
prelude. Misalnya, `fn main() { print(WAL_MAGIC_LE); }` lolos pemeriksaan tanpa
mount. Gunakan mount bernama ketika suatu dependensi harus eksplisit. Melihat daftar
mount berkas saja dapat melewatkan nama-nama ambien ini.

## Visibilitas {#visibility}

Konstanta terkait yang didefinisikan di sumber mempertahankan tipe deklarasi dan visibilitasnya
melalui impor dan pengikatan yang diganti namanya. Mengimpor sebuah tipe tidak memaparkan
konstanta privatnya. Nilai lokal yang berbagi nama dengan tipe mengambil prioritas;
akses anggota kemudian menggunakan nilai tersebut alih-alih konstruktor tipe.

Setiap [bidang rekaman](/id/docs/language/types#field-visibility) memiliki visibilitasnya sendiri. Sebuah
alias tipe atau modul serta nilai yang dikembalikan oleh factory mempertahankan izin bidang
aslinya. Kompilator menyelesaikan jalur relatif dalam `pub(in path)` dari
modul yang mendeklarasikan.

Pengubah visibilitas berlaku pada masing-masing deklarasi. `public` dan `pub`
adalah ejaan yang setara; deklarasi tanpa penanda bersifat privat. Tata bahasa juga
menerima bentuk publik terbatas, `internal`, `protected`, dan `private` eksplisit.

Pemeriksa akses modul saat ini menerapkan aturan berikut ketika item yang diekspor
mencapainya:

| Pengubah | Aturan pada pemeriksa akses modul |
|----------|-----------------------------------|
| (tanpa) atau `private` | Hanya modul pendefinisi. |
| `pub(super)` | Hanya modul induk langsung; tidak memberikan akses ke modul saudara atau leluhur yang lebih jauh. |
| `pub(in path)` | Modul bernama tersebut dan subpohonnya. |
| `pub(cog)` | Modul-modul dalam cog yang sama. |
| `public` atau `pub` | Modul mana pun. |
| `internal` | Hanya modul pendefinisi pada implementasi saat ini. |
| `protected` | Hanya modul pendefinisi pada implementasi saat ini. |

**Keterbatasan implementasi:** `internal` diurai sebagai pengubah tersendiri,
bukan sebagai alias dari `pub(cog)`. Meskipun menyatakan visibilitas yang dimaksudkan di dalam
cog, pemeriksa modul tidak memberinya akses yang sama seperti `pub(cog)`.
Demikian pula,
`protected` tidak memberikan akses ke submodul atau tipe yang mengimplementasikan melalui
pemeriksaan ini. Lihat
[pengurai visibilitas](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
[model deklarasi](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs),
dan [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs).

:::caution{title="Visibilitas impor tidak seragam di seluruh jalur kompilator"}

Ekstraksi ekspor sumber biasa mempertahankan deklarasi terbatas beserta
kebijakan aksesnya. Impor bernama dan impor wildcard langsung menerapkan kebijakan tersebut
ke modul pengimpor: helper `public(cog)` tersedia di dalam cog-nya dan
tetap tidak dapat diakses dari cog lain. Mengimpor satu fungsi publik tidak
membawa fungsi-fungsi privat modulnya ke cakupan nama polos pemanggil.

Pustaka terkompilasi juga mempertahankan cakupan terdeklarasi dari tipe nominal dan alias
tipe. Modul saudara di bawah `core` dapat menyebut tipe `public(in core)` melalui
jalur terkualifikasinya atau me-mount-nya di bawah alias lokal. Modul di luar `core`
menerima galat visibilitas atau impor untuk kedua ejaan tersebut.

Kompilator menggunakan ekstraksi yang mempertahankan deklarasi ini untuk dependensi
cog sumber dan pendaftaran modul lintas berkas. Jalur pemuatan berkas proyek yang terpisah menempatkan
deklarasi yang seharusnya non-publik ke dalam tabel ekspornya sebagai publik. Akibatnya,
diterimanya suatu impor melalui satu jalur tidak memastikan bahwa helper privat
tetap tersembunyi melalui setiap jalur kompilasi. Ini merupakan keterbatasan
implementasi saat ini.

Batasan yang relevan adalah
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
[pemuatan dependensi dan berkas proyek](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs),
dan [pendaftaran lintas berkas](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs).

Terdapat pula cadangan resolusi nama terpisah di dalam
[generator kode](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs):
pencarian terkualifikasi yang gagal dapat mengikat nama polos sebagai gantinya. Peringatan `[mount-fallback]`
mengidentifikasi rute tersebut. Pemanggilan yang berhasil melaluinya bukanlah bukti
bahwa jalur modul yang ditulis atau visibilitasnya telah dihormati.

:::

## Koherensi protokol {#protocol-coherence}

Untuk setiap `implement P for T`, setidaknya salah satu dari `P` atau `T` harus didefinisikan
dalam cog yang menyediakan implementasi tersebut. Ini adalah **aturan yatim (orphan rule)**.
Tanpanya, dua cog dapat sama-sama menyediakan `implement Display for ThirdPartyType`,
dan pengguna hilir akan mengalami ambiguitas mengenai instans mana
yang harus dipanggil.

`CoherenceChecker` milik Verum memeriksa empat jaminan pada waktu kompilasi di bawah
`[protocols].coherence` (`strict` secara bawaan, dengan `lenient` dan
`unchecked` tersedia):

1. **Orphan** — aturan ko-lokasi `P`/`T` di atas. Saat ini, implementasi yatim
   yang tidak tumpang tindih melaporkan peringatan `[coherence]`
   alih-alih menggagalkan kompilasi.
2. **Deteksi tumpang tindih** — dua blok implement yang dapat berlaku pada tipe konkret
   yang sama tanpa `@specialize` ditolak dengan `error<E405>`
   pada mode bawaan `strict` (dan diturunkan menjadi peringatan pada
   `lenient`).
3. **Pemeriksaan spesialisasi** — `implement<T: A> P for List<T>`
   dan `implement<T: A + B> P for List<T>` yang lebih spesifik membentuk
   hierarki yang berdasar baik; bentuk berlian (diamond) ditandai.
4. **Deteksi konflik lintas cog** — ketika dua cog dependensi sama-sama
   menyediakan impl, linker menandai konflik tersebut alih-alih memilih
   salah satunya secara diam-diam.

Jika Anda perlu memperluas tipe asing dengan protokol asing, bungkus
tipe tersebut ke dalam newtype:

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## Ekspor ulang {#re-exports}

```verum
public mount .self.internal.Tool;    // menjadikan `Tool` bagian dari API modul ini
public mount .self.util.*;            // mengekspor ulang semua yang publik dari `util`
```

Ekspor ulang memungkinkan Anda membangun API publik yang datar dari struktur internal
yang lebih dalam.

Ekspor ulang mempertahankan identitas tipe nominal aslinya, termasuk parameter
generiknya. Dalam kompilasi sumber VBC, mount ruang nama atau alias ruang nama
dapat mengkualifikasi tipe yang diekspos melalui API publik tersebut. Mengganti nama impor
tidak mengubah tipe maupun menjadikan deklarasi privat sebagai publik. Tipe yang hilang atau
ambigu saat diekspor tetap ditolak meskipun modul lain mendeklarasikan nama singkat
yang sama. Metadata pustaka mempertahankan modul pendeklarasi kanonis melalui
impor bernama, impor wildcard, dan rantai ekspor ulang. Memuat ulang suatu deklarasi
menggunakan pengikatan tersebut alih-alih menyelesaikan nama tipenya di pemanggil. Ekspor ulang
eksplisit yang belum terselesaikan tidak dapat digantikan oleh tipe bernama sama dari
impor wildcard kedua. Keterbatasan visibilitas spesifik-pemuat di atas tetap
berlaku.

Sebuah glob — baik di-mount maupun diekspor ulang — membawa tipe publik,
protokol, konstanta, dan fungsi bebas milik targetnya:

* `mount core.prelude.*` lalu `range(0, 5)` — berhasil;
* `mount core.base.iterator.*` lalu `range(0, 5)` — berhasil;
* `mount core.text.format.*` lalu `println_empty()` — berhasil.

Keterbatasan visibilitas spesifik-pemuat yang didokumentasikan di atas tetap berlaku.

## Menggunakan nama tanpa melakukan mount {#using-a-name-without-mounting-it}

Jalur yang sepenuhnya memenuhi syarat adalah sebuah ekspresi, sehingga suatu nama dapat digunakan sekali
tanpa memasukkannya ke dalam cakupan sama sekali:

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

Ini adalah resolusi yang sama seperti yang dilakukan `mount`, dijalankan untuk satu
kemunculan tersebut: modul dimuat dan item diselesaikan persis seperti
mount, tetapi nama singkatnya **tidak** dibiarkan terikat setelahnya. Menulis
`core.a.b.NAME` sekali tidak membuat `NAME` terlihat pada baris berikutnya — untuk
itu, lakukan mount.

Pilih `mount` apabila suatu nama digunakan lebih dari sekali; bentuk terkualifikasi
tepat digunakan ketika satu referensi saja akan memaksa impor
yang terbaca seolah-olah berkas memiliki dependensi yang sebenarnya tidak dimilikinya.

Kedua ejaan memuat modul yang sama dan dikompilasi dalam waktu yang sama, sehingga
pilihannya semata-mata tentang keterbacaan.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // fungsi bebas, berada dalam cakupan dari glob
    let e: Range<Int> = r;    // sebuah tipe, demikian pula
}
```

Metode inheren (`List.push`) bukanlah nama tingkat modul dan tidak pernah
diperkenalkan oleh mount — metode tersebut diakses melalui penerimanya.

## Item tingkat modul {#module-level-items}

Item-item berikut valid pada cakupan modul:

- `type T is ...` — definisi tipe.
- `fn ...` — fungsi.
- `const X: T = v;` — konstanta.
- `static X: T = v;` — statik (memerlukan `unsafe` untuk `mut`).
- `implement ...` — implementasi protokol.
- `module M { ... }` — submodul sebaris.
- `extern "C" { ... }` — deklarasi FFI.
- `context ...` — definisi konteks.
- `mount ...` — impor.
- `public mount ...` — ekspor ulang.

## Modul siklik {#cyclic-modules}

`mount` siklik diperbolehkan — kompilator menyelesaikan siklus melalui
penalaran urutan deklarasi dan elaborasi tertunda. Batasan praktisnya
adalah definisi **tipe** siklik memerlukan indireksi
(`Heap<T>` atau `Shared<T>`) untuk memutus siklus ukuran tak terhingga:

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

Ketika suatu siklus tidak dapat diselesaikan, diagnostik menyertakan daftar berperingkat
**strategi pemutusan** yang diambil dari graf dependensi aktual:

| Strategi            | Apa yang disarankan kompilator untuk Anda lakukan |
|---------------------|---------------------------------------------------|
| `ExtractInterface`  | Angkat protokol bersama ke modul baru yang menjadi dependensi kedua sisi. |
| `InvertDependency`  | Teruskan callback atau penyedia sebagai parameter alih-alih mengimpor langsung. |
| `LazyInit`          | Tunda inisialisasi ke helper penggunaan pertama. |
| `MergeModules`      | Gabungkan dua modul yang terikat erat menjadi satu. |
| `MoveItems`         | Relokasikan item yang bermasalah untuk memutus sisi graf. |
| `RuntimeDependency` | Terima siklus dengan pengiriman waktu jalan (dyn / `@injectable`). |

Strategi diberi peringkat 1–4 berdasarkan kompleksitas refaktor (`MoveItems` bernilai 1;
`LazyInit` dan `MergeModules` bernilai 2; `ExtractInterface` dan
`InvertDependency` bernilai 3; `RuntimeDependency` bernilai 4) sehingga Anda dapat memilih
opsi termurah yang sesuai.

## Modul kondisional {#conditional-modules}

Modul dapat dijaga dengan atribut `@cfg`; pemuat melewatkan modul
yang terjaga apabila predikatnya bernilai false dan tidak mengurainya sama
sekali, menjaga graf dependensi tetap minimal.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

Gunakan ini untuk backend opsional, kode spesifik platform, dan
implementasi spesifik tingkat waktu jalan tanpa kebisingan bergaya IFDEF.

## Profil bahasa {#language-profiles}

Setiap cog memilih **profil** yang membatasi fitur bahasa dan
bawaan verifikasi mana yang berlaku. Profil dideklarasikan di bawah `[language]`
dalam `Verum.toml` (juga menerima huruf kecil warisan `verum.toml`) dan
merambat ke setiap modul dari cog tersebut.

| Profil        | `unsafe` | Bawaan verifikasi | Target umum |
|---------------|----------|-------------------|-------------|
| `application` | dilarang secara bawaan | pemeriksaan waktu jalan + penyempurnaan | layanan, alat CLI, aplikasi |
| `systems`     | diizinkan | pemeriksaan waktu jalan + penyempurnaan | alokator, driver, mesin |
| `research`    | dilarang secara bawaan | verifikasi formal diaktifkan | tipe dependen, kode sarat pembuktian (`cubical`, `hott`) |

Target bare-metal dan tanpa waktu jalan dikonfigurasi secara terpisah melalui
pengaturan target/waktu jalan dan atribut kompilasi kondisional seperti
`@cfg(runtime = "embedded")`, bukan sebagai nilai profil `[language]`
keempat.

## Pemuatan inkremental dan paralel {#incremental-and-parallel-loading}

Pemuat modul menyimpan tembolok sumber yang telah diurai; analisis kompilator secara terpisah melacak
dependensi modul dan hash item. Kompilasi pustaka standar dapat memeriksa
modul sumber independen dengan kumpulan pekerja terbatas, yang dipilih melalui
`verum stdlib precompile --threads N`. Setiap sumber yang dipilih harus lolos sebelum
emisi arsip, dan diagnostik akhir mempertahankan urutan sumber.

Ini adalah tahapan yang berbeda: pemuatan paralel tidak menyiratkan eksekusi paralel
untuk setiap pass kompilator atau percepatan tetap. Lihat
[kompilasi inkremental](/id/docs/architecture/incremental-compilation) untuk batas
tembolok, kontrol pekerja, dan pemrofilan.

## Privasi berdasarkan item, bukan berdasarkan berkas {#privacy-is-by-item-not-by-file}

`public` menandai API ekspor yang dimaksudkan dari suatu deklarasi. Modul juga harus
terselesaikan dan item harus mencapai tabel ekspornya. Lihat
[keterbatasan visibilitas](#visibility) untuk perbedaan saat ini antara
impor sumber dan pemuatan berkas proyek; pengubah saja tidak menjamin
bahwa setiap jalur akses terkualifikasi menegakkan batas yang sama.

## `cog` — paket {#cog-the-package}

Cog adalah unit distribusi. Cog dijelaskan dalam `Verum.toml`
(juga menerima huruf kecil warisan `verum.toml`); lihat
**[Paket Cog](/id/docs/tooling/cog-packages)** dan
**[referensi verum.toml](/id/docs/reference/verum-toml)**.

Dalam jalur terkualifikasi, `cog` dimulai dari akar paket saat ini.
Misalnya, `cog.api` menamai item `api`-nya. `cog` polos dalam ekspresi nilai
membaca pengikatan lokal dengan nama tersebut, sehingga `&cog` meminjamnya.
Pembedaan yang sama berlaku untuk `super` polos dan jalur yang dimulai dari
modul induk, seperti `super.api`.

## Nama modul cadangan {#reserved-module-names}

- `core` — pustaka standar bawaan.
- `std` — alias untuk `core` pada waktu kompilasi.
- `meta` — pustaka standar waktu kompilasi.
- `intrinsics` — intrinsik kompilator.

Nama-nama ini tidak dapat dibayangi.

## Peringatan pembayangan dan pengusangan {#shadowing-and-deprecation-warnings}

| Kode | Makna |
|------|-------|
| W001 | `PreludeShadowing` — deklarasi lokal membayangi item prelude dengan nama yang sama |
| W002 | `UnusedImport` — impor tidak membawa apa pun ke dalam penggunaan |
| W003 | `GlobImportShadowing` — nama yang sama datang dari dua mount glob |
| W004 | `DeprecatedItem` — item yang diimpor bertanda `@deprecated` |
| W005 | `SelfShadowing` — suatu definisi membayangi definisi dengan nama yang sama di cakupan luar |
| W006 | `ModuleNameCollision` — satu nama modul dideklarasikan baik oleh berkas maupun sebaris |

Setiap kode dapat ditekan secara individual dengan `@allow(W0NN)` pada
modul atau item yang bersangkutan.

## Lihat juga {#see-also}

- **[Perkakas → paket cog](/id/docs/tooling/cog-packages)** — bagaimana
  modul dipetakan ke unit distribusi.
- **[Referensi → verum.toml](/id/docs/reference/verum-toml)** — deklarasi
  profil, gerbang fitur, sintaks dependensi.
- **[Arsitektur → kompilasi inkremental](/id/docs/architecture/incremental-compilation)**
  — mesin tembolok dan pemuatan paralel.
- **[Buku Resep → menambahkan verifikasi](/id/docs/cookbook/adding-verification)**
  — kontrak penyempurnaan lintas modul.
