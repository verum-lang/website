---
sidebar_position: 3
title: Praktik terbaik
description: Pola yang menjadi konvergensi stdlib dan kode Verum produksi.
locale: "id"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/id/docs/guides/best-practices"
---

# Praktik terbaik {#best-practices}

Idiom dan prinsip pengorganisasian yang menjadi konvergensi bagi pengguna
berpengalaman. Singkat, berpendirian tegas, disertai alasan.

## Mulai cepat {#quick-start}

Modelkan invarian batas dengan penyempurnaan ringkas (`PositiveLimit`),
kembalikan tipe jumlah galat domain bertipe (`ParseFailure`), dan tangani galat
secara eksplisit tanpa melakukan panic:

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## Masalah ke idiom Verum {#problem-to-idiom}

| Masalah | Konstruksi Verum idiomatik | Pelajari lebih lanjut |
|---|---|---|
| Menegakkan invarian domain di batas | Tipe penyempurnaan (`Int { self > 0 }`) + newtype | [Resep → Penyempurnaan](/id/docs/cookbook/refinements) |
| Meneruskan galat bertipe dengan rapi | `Result<T, E>` + `?` + `throws(...)` | [Bahasa → Penanganan galat](/id/docs/language/error-handling) |
| Menyuntikkan DB / Logger / Clock yang dapat di-mock | `context` + `using [...]` + `provide` | [Bahasa → Sistem konteks](/id/docs/language/context-system) |
| Menjalankan tugas konkuren dengan pembersihan terjamin | `nursery { spawn ... }` + `join_all` | [Stdlib → `core.async`](/id/docs/stdlib/async) |
| Menjaga keamanan status bersama tanpa lifetime | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [Resep → Referensi](/id/docs/cookbook/references) |
| Menguji hukum & kasus tepi secara sistematis | `@test`, `@test_case`, `@property` di bawah `tests/` | [Perkakas → Pengujian](/id/docs/tooling/testing) |
| Membuktikan invarian kritis secara menyeluruh | `requires` / `ensures` / `invariant` + `verum verify` | [Verifikasi → Kontrak](/id/docs/verification/contracts) |

## Modelkan domain Anda, lalu data Anda {#model-your-domain-then-your-data}

Verum memberi Anda tipe penyempurnaan, tipe jumlah, rekaman, dan newtype.
Gunakan semuanya dalam urutan tersebut saat membentuk domain baru.

1. **Tipe penyempurnaan** menangkap invarian:
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **Tipe jumlah** menangkap alternatif yang harus ditangani secara menyeluruh:
   `type Outcome is Success(Data) | Failure(Reason);`.
3. **Rekaman** membundel field bernama:
   `type User is { id: UserId, name: Text, email: Text };`.
4. **Newtype** membedakan tipe primitif yang identik secara struktural:
   `type UserId is (Int) { self > 0 };`.

Jangan langsung menggunakan `Int` / `Text` polos jika newtype dapat digunakan.

## Jadikan keadaan tidak valid tidak dapat direpresentasikan {#make-invalid-states-unrepresentable}

Kompilator hanya dapat mencegah kesalahan yang telah Anda nyatakan dalam tipe.
Tukarkan pemeriksaan runtime defensif dengan pengkodean tingkat tipe:

```verum
// Lemah — setiap pemanggil harus ingat untuk memeriksa
fn process(user: User, is_authenticated: Bool) { ... }

// Kuat — tipe menyatakan bahwa pemeriksaan telah terjadi
fn process(user: AuthenticatedUser) { ... }
```

## Jaga agar penyempurnaan tetap ringkas {#keep-refinements-small}

Predikat yang singkat dan dapat diputuskan hanya memakan waktu milidetik bagi
pemecah SMT; predikat yang kompleks dengan kuantor, manipulasi string, dan
referensi lintas-parameter dapat memakan waktu detik. Jika sebuah penyempurnaan
membesar, ekstraklah menjadi predikat pembantu murni yang bernama — ini menggunakan
kembali fragmen bukti dan mempercepat pemecah.

## Mulai dengan `@verify(static)`, tingkatkan jika sepadan {#start-with-verify-static-upgrade-where-it-pays}

Profil `application` dan `systems` secara bawaan menggunakan `@verify(runtime)`
(dan `[verify].default_strategy` secara bawaan adalah `"formal"` saat Anda
memanggil `verum verify`), jadi pilih masuk ke `@verify(static)` pada bagian
yang Anda inginkan pemeriksaan aliran data/CBGR waktu kompilasi yang cepat
tanpa SMT. Gunakan `@verify(formal)` pada fungsi-fungsi yang kontraknya
benar-benar menalar tentang nilai, dan gunakan `@verify(thorough)` untuk kode
kritis-keselamatan: kriptografi, invarian protokol, dan kernel.

## Utamakan konkurensi terstruktur {#prefer-structured-concurrency}

Setiap `spawn` yang harus selesai sebelum pemanggil kembali seharusnya berada
di dalam `nursery`. Tugas lepas-lalu-lupakan (penerbit metrik, perulangan yang
berjalan lama) berada di bawah `Supervisor`. `spawn` polos hanya untuk pekerjaan
sangat singkat bertipe "jalankan ini sekarang, kami tidak peduli hasilnya".

## Jadikan konteks bagian dari tanda tangan tipe {#make-contexts-part-of-the-type-signature}

Jika fungsi Anda menggunakan `Database`, nyatakanlah: `using [Database]`. Jangan
menyembunyikannya di balik "konfigurasi global". Kompilator menyebarkan deklarasi
tersebut melintasi `spawn` dan `.await`; pengujian dapat melakukan `provide`
untuk mock tanpa kerangka mocking apa pun.

Kelompokkan himpunan yang umum ke dalam `using Name = [...]`:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## Utamakan `&T` dibanding `&checked T` dibanding `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **Gunakan `&T` secara bawaan.** Analisis pelolosan (escape analysis) mempromosikan sebagian besar darinya.
- **Minta `&checked T` secara eksplisit** ketika pemeriksaan CBGR `< 15 ns` pun
  berarti dan Anda ingin kompilator membuktikan bahwa pemeriksaan dapat dilewati.
- **Gunakan `&unsafe T` hanya** saat Anda memerlukan FFI atau primitif; pasangkan
  dengan komentar `// SAFETY: ...`.

## Kembalikan `Result<T, E>`, teruskan dengan `?` {#return-result-propagate-with}

Jangan melakukan panic pada galat yang dapat dipulihkan. Pustaka yang mengalami
panic pada masukan tidak valid lebih sulit disusun daripada pustaka yang
mengembalikan `Result`.

## Gunakan tipe jumlah galat bertipe untuk batas pustaka {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Pemanggil dapat melakukan `match` secara presisi; perubahan di hilir tidak merusak
penanganan di sisi pemanggil.

## Gunakan `Maybe` alih-alih nilai sentinel {#embrace-maybe-over-sentinel-values}

`Maybe.None` lebih jelas daripada `-1`, `""`, atau `List.new()` sebagai nilai
penampung sementara. Kompilator memaksa penanganan; nilai sentinel mudah membusuk.

## Jaga agar fungsi tetap pendek; ekstrak tanpa ragu {#keep-functions-short-extract-ruthlessly}

Tanda tangan tipe Verum yang eksplisit membuat fungsi panjang terasa menyulitkan.
Itu adalah fitur — ia mendorong Anda menuju unit kecil yang dapat disusun.
Usahakan fungsi dengan kontrak yang jelas; biarkan sistem tipe mendokumentasikannya.

## Utamakan iterator daripada perulangan berbasis indeks {#prefer-iterators-to-index-based-loops}

```verum
// Jangan
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Lakukan
for x in xs.iter() {
    process(x);
}
```

Iterator dapat disusun, aman dari batas indeks, dan memungkinkan varian paralel /
malas tanpa pemfaktoran ulang.

## Tata rangkaian `@test` secara terorganisasi di bawah `tests/` {#write-test-near-the-code-under-test}

`verum test` menemukan fungsi `@test`, `@test_case`, dan `@property` tingkat
atas di dalam berkas `.vr` secara rekursif di bawah `tests/` (modul `@cfg(test)`
sebaris di dalam `src/` tidak ditemukan oleh `verum test`). Cerminkan struktur
modul `src/` Anda di dalam `tests/` — misalnya `src/date.vr` dipasangkan dengan
`tests/date_test.vr` — agar uji unit tetap mudah ditemukan tanpa mencampur
pembantu khusus pengujian ke dalam sumber produksi.

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## Uji properti untuk segala hal yang bersifat aljabar {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

Runner pengujian Verum memiliki pengujian berbasis properti bawaan. Gunakan
untuk invarian struktur data, uji bolak-balik (round-trip) pengurai, dan hal
lain yang spesifikasinya berupa identitas matematis.

## Jaga agar harness `@bench` tetap terfokus {#keep-bench-harnesses-focused}

`verum bench` menemukan fungsi `@bench` tanpa argumen di bawah `benches/`,
`tests/`, dan `src/` (menyimpannya di `benches/` memisahkan penyiapan tolok
ukur dari kode pustaka):

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

Jalankan dengan `verum bench`. Jaga agar tolok ukur bermakna: jangan membandingkan
kode yang berat di konstruktor kecuali memang itu yang sedang Anda ukur.

## Dokumentasi adalah hasil kerja kelas satu {#documentation-is-a-first-class-deliverable}

`///` pada setiap item `public`. Sertakan contoh singkat jika tanda tangan tidak
cukup menjelaskan dirinya sendiri. Generator dokumentasi (`verum doc`)
mengekstrak ini menjadi situs yang dapat dinavigasi.

## Mengorganisasikan sebuah cog {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # ekspor ulang API publik
│   ├── types.vr           # tipe inti
│   ├── parser.vr          # satu konsep per berkas
│   ├── serde.vr
│   └── internal/          # pembantu non-publik
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Permukaan penamaan — secara berurutan {#naming-surface-in-order}

1. **Kata benda** — `User`, `Request`, `Connection`.
2. **Kata sifat** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Kata kerja** — `process`, `validate`, `connect`.
4. **Kata keterangan** (jarang) — `eagerly_collect`, `lazily_map`. Hanya ketika
   ada varian murah dan mahal yang keduanya layak dipertahankan.

## Jangan melakukan parameterisasi berlebihan {#don-t-over-parameterise}

Fungsi yang menerima `Collection<Display + Hash + Ord>` kemungkinan melakukan
terlalu banyak hal. Condonglah ke tipe konkret hingga polimorfisme benar-benar
sepadan. Tambahkan generik ketika Anda memiliki dua pemanggil konkret.

## Optimalkan setelah pemrofilan {#optimise-after-profiling}

`verum profile` dan `verum bench` adalah sumber kebenaran Anda. Jangan
mengoptimalkan secara manual sebelum mengukur — analisis pelolosan (escape analysis)
CBGR (referensi generasional berbasis kapabilitas) sangat baik, dan LLVM bahkan
lebih baik lagi. Kombinasi keduanya sering kali mengalahkan kode "cepat" tulisan tangan.

## Lihat juga {#see-also}

- **[Panduan gaya](/id/docs/guides/style-guide)** — aturan tingkat
  yang lebih rendah.
- **[Pola penyempurnaan](/id/docs/cookbook/refinements)**.
- **[Nursery](/id/docs/cookbook/nursery)**.
