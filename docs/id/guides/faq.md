---
sidebar_position: 1
title: FAQ
description: Jawaban atas pertanyaan yang Anda ajukan sebelum memasang.
locale: "id"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/id/docs/guides/faq"
---

# Pertanyaan yang Sering Diajukan {#frequently-asked-questions}

## Mulai cepat {#quick-start}

Gabungkan tipe penyempurnaan (`MetricValue`), koleksi semantik (`List<T>`),
dan referensi pinjaman Tingkat 0 bawaan (`&List<MetricValue>`) dalam contoh
minimal yang dapat dijalankan:

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## Bahasa {#language}

### Bagaimana stabilitas saat ini? {#what-is-the-current-stability}

Set fitur inti yang terdokumentasi sudah diimplementasikan dan diuji oleh
rangkaian kesesuaian: tipe penyempurnaan, tipe dependen, HoTT kubikal,
verifikasi SMT, penerjemah VBC (bytecode Verum), dan LLVM AOT — semuanya
hadir dalam satu biner `verum` tunggal. Bagian kasar masih ada di sekitar
fitur yang lebih baru (normalisasi kubikal, MLIR GPU). Harapkan gesekan
pengguna awal.

### Seberapa cepat bahasanya? {#how-fast-is-it}

Build LLVM-AOT memegang **tolok ukur paritas C asli (1×)** — beban kerja
yang berjalan di bawah paritas diperlakukan sebagai cacat yang harus ditutup,
bukan rentang yang diterima begitu saja.
[Model referensi CBGR](/id/docs/language/cbgr) membawa target desain
**< 15 ns** untuk dereferensi Tingkat 0 yang tidak dipromosikan — tak
terlihat di sebagian besar kode dan dihilangkan sepenuhnya (`0 ns`) ketika
analisis pelolosan mempromosikan referensi ke `&checked T`.

### Bisakah saya menggunakannya untuk pekerjaan embedded / bare-metal? {#can-i-use-it-for-embedded-bare-metal-work}

Ya. Pustaka standar memisahkan target mandiri (*freestanding*) dan minimal
dengan `@cfg(runtime = "embedded")` (hanya tumpukan, tanpa heap) dan
`@cfg(runtime = "none")` (tanpa runtime, `core/sys/no_runtime.vr`); di dalam
`verum.toml`, `[runtime]` mengonfigurasi perilaku runtime (`cbgr_mode`,
`async_scheduler`, `heap_policy`, dll.) alih-alih menerima kunci string
`runtime = "..."` — lihat
[Tingkat dan profil runtime](/id/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
untuk matriks profil yang tepat dan keterbatasan pemilih CLI saat ini.
Program AOT yang dihasilkan memerlukan syscall langsung di Linux/FreeBSD,
libSystem di macOS, kernel32/ntdll di Windows, dan fasilitas bare-metal
untuk target embedded. Celah implementasi asli masih ada; lihat
[status AOT tanpa-libc](/id/docs/architecture/no-libc-architecture)
sebelum mengandalkan artefak untuk penerapan mandiri (*freestanding*). CLI
host dan penerjemah memiliki persyaratan kompatibilitas OS bersih yang
terpisah dan dapat menggunakan libc.

### Apakah memiliki garbage collection? {#does-it-have-garbage-collection}

Tidak. CBGR (referensi generasional berbasis kapabilitas) adalah model memorinya:
kepemilikan unik (`Heap<T>`), berbagi dengan penghitungan referensi atomik
(`Shared<T>`), dan referensi pinjaman (`&T`) yang membawa penghitung generasi
yang diperiksa saat dereferensi (target desain `< 15 ns`, atau `0 ns` bila
dipromosikan oleh analisis pelolosan). Tidak ada jeda GC.

### Bagaimana dengan async? {#what-about-async}

Kelas satu: `async fn`, `.await`, eksekutor pencuri-kerja (*work-stealing*),
kanal, *broadcast*, dan semafor asinkron, konkurensi terstruktur melalui
`nursery`, serta `select` sebagai ekspresi kata kunci (di samping `Mutex`
dan `RwLock` sinkron di `core.sync`). Lihat
[async](/id/docs/stdlib/async).

### Apakah berjalan di Windows / macOS / Linux? {#does-it-work-on-windows-macos-linux}

Ketiganya, ditambah WASM, embedded, dan no-runtime. Target iOS dan Android
belum didukung.

---

## Verifikasi {#verification}

### Apakah ini pembukti teorema? {#is-this-a-theorem-prover}

Bahasa ini *mampu* melakukan pembuktian setingkat pembukti teorema (lihat
[bukti](/id/docs/verification/proofs)), tetapi Anda tidak harus menggunakannya.
Sebagian besar kode menggunakan [tipe penyempurnaan](/id/docs/language/refinement-types) +
`@verify(formal)`, yang terasa seperti "pemeriksaan tipe yang sangat kuat", bukan
"pembuktian teorema".

### Apakah saya harus membuktikan semuanya? {#do-i-have-to-prove-everything}

Tidak. Verifikasi adalah sebuah [spektrum](/id/docs/foundations/gradual-verification).
Profil `application` dan `systems` secara bawaan menggunakan `runtime` (sedangkan
profil `research` secara bawaan menggunakan `formal` di `dev`/`test` dan `certified`
di `release`, serta `[verify].default_strategy` secara bawaan adalah `"formal"`). Anda
memilih masuk ke `@verify(static)`, `@verify(formal)`, atau lebih kuat hanya di bagian
yang penting.

### Pemecah SMT mana yang digunakannya? {#which-smt-solver-does-it-use}

Lapisan bahasa bersifat agnostik terhadap backend. Rantai perkakas membundel
adaptor pemecah di balik perute kapabilitas — teori yang berbeda
(LIA / bitvector / array vs string, aritmetika nonlinier, SyGuS,
pencarian model hingga) dirutekan ke adaptor yang berbeda; `@verify(thorough)`
memvalidasi silang di antara mereka.
Lihat [perutean SMT](/id/docs/verification/smt-routing).

### Apa yang terjadi ketika pemecah melampaui batas waktu? {#what-happens-when-the-solver-times-out}

Bawaannya 10 dtk per kewajiban (`solver_timeout_ms = 10000`). Saat batas waktu terlampaui, cadangan mencoba ulang
dengan pemecah yang berbeda. Dapat dikonfigurasi di `verum.toml [verify]` melalui
`solver_timeout_ms` dan profil bernama `[verify.profiles.<name>]`
(dipilih dengan `--verify-profile <name>`; perhatikan bahwa `[verify.modules.*]`
diurai sebagai rancangan ke depan dan belum terhubung ke dispatch).

### Bisakah saya memeriksa bukti pustaka eksternal tanpa memverifikasi ulang? {#can-i-check-proofs-of-an-external-library-without-re-verifying}

Ya — kode pembawa bukti (proof-carrying code). Arsip VBC menyematkan
`ProofCertificate` untuk kewajibannya; konsumen memverifikasi bundel tersebut
secara luring tanpa menjalankan kompilator penuh. Lihat
[proof → PCC](/id/docs/stdlib/proof#proof-carrying-code-pcc-vr).

---

## Tipe {#types}

### Apakah tipe penyempurnaan benar-benar memiliki biaya runtime nol? {#do-refinement-types-really-have-zero-runtime-cost}

Ya. Setiap penyempurnaan dihapus setelah pemeriksaan tipe. Nilainya hanyalah
sebuah `Int` (atau apa pun tipe dasarnya) saat runtime.

### Bisakah saya menggunakannya untuk pemodelan domain? {#can-i-use-them-for-domain-modelling}

Itulah kegunaan utamanya:

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

Untuk format ekspresi reguler penuh seperti alamat email, validasi pada batas
masuk dengan `core.text.regex.Regex.new` dan bungkus hasilnya dalam sebuah
newtype. Lihat [pola penyempurnaan](/id/docs/cookbook/refinements).

### Apa perbedaan antara `List<T>` dan `Vec<T>`? {#what-s-the-difference-between-list-and-vec}

Tidak ada `Vec`. [Kejujuran semantik](/id/docs/foundations/semantic-honesty):
tipe mendeskripsikan makna, bukan tata letak memori. `List<T>` adalah makna
koleksi terurut. Implementasi bawaannya adalah penyangga bersebelahan yang dapat
tumbuh; implementasi di masa depan bisa saja berbeda — tanpa perubahan sumber.

### Bisakah saya tetap melakukan hal tingkat rendah yang tidak aman? {#can-i-still-do-unsafe-low-level-stuff}

Ya: `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn`,
blok `extern "C"`. Digunakan untuk FFI, I/O terpetakan-memori, implementasi
alokator, dan primitif di dalam `core.mem`.

---

## Perkakas {#tooling}

### Dukungan IDE? {#ide-support}

LSP 3.17 penuh. Ekstensi VS Code ([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)), konfigurasi Neovim,
konfigurasi `lsp-mode` Emacs di [Instalasi](/id/docs/getting-started/installation).
Fitur: diagnostik waktu nyata dengan contoh tandingan, pelengkapan otomatis,
petunjuk tipe sisipan (inlay), petunjuk tingkat referensi CBGR, petunjuk
penyempurnaan, perbaikan cepat.

### Debugger? {#debugger}

`verum dap` mengimplementasikan Debug Adapter Protocol. Bekerja dengan front-end
apa pun yang kompatibel dengan DAP (VS Code, nvim-dap, IntelliJ).

### Registri paket? {#package-registry}

`verum package publish`, `search`, dan `install` menggunakan URL `[registry].index`
proyek. Layanan registri dan alur kerja publikasi-ke-build yang lengkap sedang
dalam pengembangan. Publikasi sumber menerima dependensi registri berversi;
dependensi lokal dan Git harus diganti secara eksplisit sebelum dipublikasikan.
Manifes CLI menolak bidang dependensi IPFS. Lihat
[Paket Cog](/id/docs/tooling/cog-packages) untuk perintah yang didukung dan keterbatasannya.

### Bisakah saya menulis satu biner yang memanggil C? {#can-i-write-one-binary-that-calls-out-to-c}

Ya. Blok `extern "C"` dengan kontrak batas (prakondisi, efek memori, keamanan
utas, transfer kepemilikan, protokol galat). Lihat [FFI](/id/docs/language/ffi).

### Di mana `cargo add`? {#where-s-cargo-add}

`verum deps add <dep>`. Perintah rantai perkakas lengkap: lihat
[referensi CLI](/id/docs/reference/cli-commands).

---

## Pembelajaran {#learning}

### Dari mana saya harus mulai? {#where-do-i-start}

1. [Instalasi](/id/docs/getting-started/installation) (`curl ... | sh`).
2. [Halo, Dunia](/id/docs/getting-started/hello-world) (5 menit).
3. [Tur bahasa](/id/docs/getting-started/tour) (10 menit).
4. Pilih [resep buku panduan](/id/docs/cookbook) yang mirip dengan tugas Anda.
5. Baca [filosofi](/id/docs/foundations/principles) jika Anda ingin
   memahami *mengapa*.

### Saya mengenal Rust / TypeScript / Go. Di mana tabel referensi cepatnya? {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Dari Rust](/id/docs/migrating/from-rust)
- [Dari TypeScript](/id/docs/migrating/from-typescript)
- [Dari Go](/id/docs/migrating/from-go)

### Apa urutan belajar yang direkomendasikan untuk fitur lanjutan? {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **Tipe penyempurnaan** — digunakan di mana-mana; mulailah dari sana.
2. **Sistem konteks** — `using [...]` menggantikan variabel global.
3. **Konkurensi terstruktur** — `nursery`, `select`.
4. **Referensi tiga tingkat** — CBGR tidak terlihat pada awalnya; ketika
   kinerja menjadi penting, promosikan ke `&checked T`.
5. **`@verify(formal)`** — beri anotasi pada satu fungsi kritis; lihat apa
   yang dikatakan pemecah kepada Anda.
6. **Tipe dependen / kubikal** — gunakan ini ketika Anda memiliki alasan
   yang konkret.

---

## Desain {#design}

### Mengapa tidak ada `null`? {#why-no-null}

Karena nullable secara bawaan menyebabkan kesalahan bernilai miliaran dolar.
`Maybe<T>` menjadikan ketiadaan sebagai kasus eksplisit yang dipaksa oleh
kompilator untuk Anda tangani.

### Mengapa tiga tingkat referensi? {#why-three-reference-tiers}

Karena satu tingkat saja akan membayar biaya pemeriksaan selalu (target desain `< 15 ns` —
kecil, tetapi tidak gratis di perulangan panas) atau nol selalu (terlalu tidak aman sebagai bawaan).
Analisis pelolosan (escape analysis) secara otomatis mempromosikan `&T` ke `&checked T`
bila terbukti aman; Anda mempertahankan ergonomi, kompilator melakukan pekerjaannya.

### Mengapa `@` bukan `!` untuk makro? {#why-not-for-macros}

Karena `!` dicadangkan untuk NOT logika dan tipe never, Verum menggunakan
awalan `@` secara seragam untuk konstruksi waktu-kompilasi (`@derive`, `@cfg`,
`@verify`, serta makro yang didefinisikan pengguna seperti `@sql_query`),
sementara operasi bawaan seperti `print(...)` dan `assert(...)` adalah fungsi
biasa dan `f"..."` adalah literal format.

### Mengapa menamai manajer paket `cog`? {#why-name-the-package-manager-cog}

Karena "package" sudah terlalu sering dipakai, "crate" sudah diambil, dan
**cog** (roda gigi) adalah sesuatu yang saling bertautan dengan yang lain untuk
menggerakkan mesin yang lebih besar. Metafora ini terbukti tepat.

### Mengapa bahasa Latin? {#why-latin}

*Verum* berarti "kebenaran". Bahasa ini dibangun untuk membuat kebenaran program
dapat diperiksa secara mekanis. Dan itu adalah nama khas terpendek yang dapat
kami temukan.

---

## Lihat juga {#see-also}

- **[Pemecahan masalah](/id/docs/guides/troubleshooting)** — ketika terjadi
  masalah.
- **[Praktik terbaik](/id/docs/guides/best-practices)** — bagaimana pengguna
  berpengalaman menyusun kode.
- **[Filosofi](/id/docs/foundations/principles)** — dasar pemikiran desain.
