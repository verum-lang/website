---
sidebar_position: 5
title: Tur Bahasa
description: Tur sepuluh menit tentang Verum — tipe, protokol, tipe penyempurnaan, referensi, konteks, konkurensi, verifikasi, dan pemrograman meta.
locale: "id"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/id/docs/getting-started/tour"
---

# Tur Bahasa {#language-tour}

Sepuluh menit. Sebelas fitur inti. Tanpa basa-basi. Sebuah tinjauan sintaks
yang cepat — setiap cuplikan adalah kode Verum asli, bukan pseudokode, meski
beberapa bagian selanjutnya sengaja diringkas agar satu fitur tetap menjadi
fokus utama.

## Coba dalam 30 detik {#try-it-in-30-seconds}

Salin program mandiri ini ke dalam `tour.vr` dan jalankan `verum run --interp tour.vr`:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Perlakukan sebelas bagian di bawah ini sebagai peta; ikuti bab yang ditautkan
di akhir halaman untuk versi lengkap dan utuh dari setiap fitur.

## 1. Tipe dan fungsi {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` mendeklarasikan tipe rekaman.
- Badan fungsi berupa ekspresi; ekspresi terakhir dikembalikan.
- Tidak ada titik koma penutup pada ekspresi kembalian.

## 2. Tipe jumlah {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` mendeklarasikan tipe jumlah.
- `Heap<T>` adalah alokasi heap yang dimiliki. `Tree<T>` bersifat merujuk
  diri sendiri sehingga bersifat tidak langsung.
- `match` pada tipe jumlah dengan pengikatan bidang wildcard `..`.

## 3. Generik dan protokol {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` adalah sebuah antarmuka.
- `implement<T: Bound> P for X { ... }` menyediakan implementasinya.
- `&Self` adalah tipe penerima; tanpa embel-embel `self:`.

## 4. Tipe penyempurnaan {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT menyelesaikan penyempurnaan pada hasil
}
```

Predikat penyempurnaan adalah bagian dari tipe. Predikat ini diperiksa pada
batas tempat nilai mengalir dari tak terkendala menjadi tersaring, dan
dihapus saat waktu jalan ketika pembuktian berhasil. Perute kapabilitas SMT
(`verum_smt::SmtBackendSwitcher`) memilih backend — satu adaptor tunggal atau
portofolio — berdasarkan campuran teori dari predikat tersebut.

## 5. Referensi tiga tingkat {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* target pemeriksaan CBGR < 15 ns */ }
fn proven (x: &checked T) { /* 0 ns — terverifikasi kompilator */ }
fn escape (x: &unsafe T)  { /* 0 ns — memerlukan bukti keamanan manual */ }
```

Mulailah dengan `&T`. Lakukan profiling. Ketika analisis pelolosan (escape
analysis) membuktikan suatu referensi tidak mungkin menggantung, promosikan
menjadi `&checked T`. Gunakan `&unsafe T` hanya ketika Anda memiliki
kewajiban yang tidak dapat diverifikasi oleh kompilator dan Anda bersedia
menyelesaikannya melalui inspeksi. Pemeriksaan CBGR (referensi generasional
berbasis kapabilitas) berada di `verum_cbgr` dengan anggaran desain
`< 15 ns`.

## 6. Konteks eksplisit {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Tanpa variabel global. Tanpa `@Autowired`. Konteks dideklarasikan di dalam
tanda tangan, disebarkan melalui graf pemanggilan, dan dihapus ketika
terselesaikan secara statis.

## 7. Asinkron + konkurensi terstruktur {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` dan `.await`.
- `nursery { ... }` adalah cakupan konkurensi terstruktur: semua tugas yang
  diluncurkan digabungkan atau dibatalkan sebelum `nursery` kembali.
- Konteks otomatis mengalir melintasi `spawn`.

## 8. Verifikasi {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` adalah pascakondisi (postcondition).
- `invariant` dan `decreases` membuat perulangan terselesaikan secara
  otomatis.
- `@verify(formal)` meminta verifikasi tingkat SMT. Verum menyediakan
  **13 strategi verifikasi** di sepanjang tangga monoton — `runtime`,
  `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
  `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent`, dan `synthesize` — ditambah jalan keluar `assume` yang
  dilacak audit (periksa inventaris bukti dan aksioma dengan
  `verum audit --proof-honesty` serta postulat eksternal dengan
  `verum audit --framework-axioms`). Lihat
  [Verifikasi bertahap](/id/docs/verification/gradual-verification).

## 9. Tipe dependen dan teorema {#9-dependent-types-and-theorems}

Tipe dependen memungkinkan tipe bergantung pada nilai, dan deklarasi
`theorem` memungkinkan Anda menyatakan serta memeriksa properti aljabar
berdampingan dengan kode biasa:

```verum
/// Pasangan dependen (tipe-Σ): vektor berindeks panjang.
type SizedVec is n: Int, data: [Int; n];

/// Fungsi dependen (tipe-Π): tipe kembalian bergantung pada nilai argumen.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Tipe-Σ (`n: Int, data: [Int; n]`) dan tipe-Π (`[Int; n]`) hidup
  berdampingan dengan tipe penyempurnaan dan generik biasa.
- `requires` / `ensures` menempelkan kontrak terperiksa langsung ke fungsi
  dan teorema.
- `proof by ...` memanggil taktik bawaan — termasuk `trivial`,
  `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`,
  `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`,
  `cases`, `blast`, `auto`, `smt`, serta taktik domain tingkat lanjut
  (`cubical`, `category_simp`, `category_law`, `descent_check`). Lihat
  [Katalog Taktik](/id/docs/reference/tactics).

## 10. Pemrograman meta {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` menghasilkan implementasi protokol yang deterministik untuk
  `Clone`, `PartialEq`, `Eq`, `Hash`, serta (untuk rekaman tak kosong) `Ord`
  dan `Default`. Lihat [Implementasi turunan](/id/docs/language/meta/derives).
- `meta fn` berjalan pada waktu kompilasi dengan sintaks dan sistem tipe
  Verum yang sama; `quote { ... }` membangun fragmen AST secara higienis.
- Meta-fungsi bawaan waktu kompilasi (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) semuanya menggunakan awalan
  `@` — tidak pernah menggunakan `!` bergaya Rust.

## 11. Kernel tepercaya {#11-the-trusted-kernel}

Seluruh pekerjaan pembuktian — taktik, penyelesaian SMT, reduksi kubik, dan
aksioma `@framework(id, "citation")` yang dikutip secara eksplisit —
menghasilkan term pembuktian yang diperiksa oleh `verum_kernel`, kernel
bergaya LCF yang merupakan **satu-satunya** pemeriksa tepercaya dalam tumpukan
Verum. Kernel ini dijaga dengan anggaran audit peninjau tunggal / sesi tunggal
dan disertai rangkaian pengujian lib yang luas yang mengunci setiap aturan
pengetikan.

```bash
$ verum audit --framework-axioms    # mencacah setiap aksioma eksternal yang dipostulatkan
$ cargo test -p verum_kernel        # menjalankan ulang rangkaian uji kernel tepercaya
```

Kutu di mana pun di luar kernel bermanifestasi sebagai "menolak program yang
valid" atau "pemutaran ulang sertifikat gagal", bukan pernah sebagai "teorema
palsu diterima". Lihat **[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel)**.

## Melangkah lebih jauh: pembuktian formal & HoTT kubik {#going-deeper-formal-proofs-cubical-hott}

Setelah Anda terbiasa dengan Verum sehari-hari (rekaman, protokol,
penyempurnaan, konteks, serta kontrak `requires` / `ensures`), Anda dapat
memilih lapisan verifikasi formal yang lebih dalam kapan pun suatu domain
memerlukannya:

- **[Pembuktian Formal](/id/docs/verification/proofs)** — induksi terstruktur,
  rantai kalkulasional (`calc`), langkah `have` / `show`, dan taktik kustom.
- **[Kubik & HoTT](/id/docs/verification/cubical-hott)** — tipe jalur
  (`HottPath<T>(a, b)`), `transport`, `hcomp`, dan univalensi komputasional
  untuk penalaran ekuasional tingkat tinggi.
- **[Aksioma Kerangka Kerja](/id/docs/verification/framework-axioms)** —
  postulat matematika eksternal bertanda sitasi yang diaudit dengan
  `verum audit --framework-axioms`.

## Langkah selanjutnya {#where-to-next}

Setiap fitur di atas memiliki bab khusus:

- **Model Mental & Batu Rosetta**: [/docs/getting-started/mental-model](/id/docs/getting-started/mental-model)
- **Tipe**: [/docs/language/types](/id/docs/language/types)
- **Tipe penyempurnaan**: [/docs/language/refinement-types](/id/docs/language/refinement-types)
- **Tipe dependen**: [/docs/language/dependent-types](/id/docs/language/dependent-types)
- **Referensi & memori**: [/docs/language/memory-model](/id/docs/language/memory-model)
- **Sistem konteks**: [/docs/language/context-system](/id/docs/language/context-system)
- **Asinkron**: [/docs/language/async-concurrency](/id/docs/language/async-concurrency)
- **Verifikasi bertahap** (13 strategi + `assume`, pengiriman 2 lapis): [/docs/verification/gradual-verification](/id/docs/verification/gradual-verification)
- **Pembuktian formal**: [/docs/verification/proofs](/id/docs/verification/proofs)
- **Kubik & HoTT**: [/docs/verification/cubical-hott](/id/docs/verification/cubical-hott)
- **Aksioma kerangka kerja** (batas tepercaya): [/docs/verification/framework-axioms](/id/docs/verification/framework-axioms)
- **Kernel tepercaya** (TCB bergaya LCF): [/docs/architecture/trusted-kernel](/id/docs/architecture/trusted-kernel)
- **Pemrograman meta**: [/docs/language/meta/overview](/id/docs/language/meta/overview)
