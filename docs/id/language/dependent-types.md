---
sidebar_position: 5
title: Tipe Dependen
description: "Dokumentasi Verum: Tipe Dependen."
locale: "id"
canonicalId: "language/dependent-types"
canonicalSha256: "da359e09c2b000bf"
slug: "/id/docs/language/dependent-types"
---

# Tipe Dependen {#dependent-types}

Verum mendukung tipe dependen penuh — tipe yang bergantung pada nilai.
Penerapan praktisnya meliputi array terindeks-panjang, API pembawa-bukti,
dan tipe induktif tingkat tinggi kubikal.

:::note{title="Penamaan pustaka standar untuk tipe jalur"}
Pustaka standar mengekspor tipe jalur kubikal dari `core.math.hott` dengan nama **`HottPath`** (bersama `refl`, `sym`, `trans`, dan `transport`). Pemeriksa tipe memberlakukan tipe jalur secara ketat — menetapkan nilai `HottPath<Int>(7, 7)` ke pengikatan `Int` akan gagal dengan `error<E400>: Type mismatch`:

```verum
mount core.math.hott.{HottPath, refl};

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p: HottPath<Int>(7, 7) = same_value(7);
}
```
:::

## Tipe Sigma (pasangan dependen) {#sigma-types-dependent-pairs}

```verum
// Vektor yang panjangnya dibawa sebagai komponen pertama dari pasangan Sigma.
type Vec is n: Int, data: [Int; n];

// Array berukuran tetap `[Int; n]` tidak memiliki metode `.push` di tempat;
// operasi yang mengubah panjang mengembalikan pasangan Sigma baru yang didukung array baru
// atau menggunakan `List<Int>` dinamis dengan penyempurnaan panjang (`List<Int> { self.len() == n }`).
type RefinedVec is n: Int, data: List<Int> { self.len() == n };

fn push(mut v: RefinedVec, x: Int) -> RefinedVec {
    v.data.push(x);
    (v.n + 1, v.data)
}
```

Sintaks `name: Type` dalam posisi `type ... is` memperkenalkan
pengikatan dependen. Komponen kedua dan seterusnya dapat merujuk ke nama-nama sebelumnya.

## Tipe Pi (fungsi dependen) {#pi-types-dependent-functions}

```verum
// Fungsi yang tipe kembaliannya bergantung pada parameter panjang waktu-kompilasi.
fn replicate<T, N: meta USize>(x: T) -> [T; N] {
    [x; N]
}

// Konsumen
fn main() {
    let xs: [Int; 10] = replicate(0);
    assert_eq(xs[0], 0);
}
```

Tipe larik berukuran tetap `[T; N]` mensyaratkan parameter panjang waktu-kompilasi `meta N: USize` agar tata letak dan batasnya diketahui secara statis; untuk panjang yang dipilih saat waktu proses, nyatakan invarian pada koleksi berukuran dinamis seperti `List<T>{self.len() == n}`.

### Dua bentuk permukaan untuk Π {#the-two-surface-forms-of-π}

Verum memungkinkan Anda menulis fungsi dependen dalam dua cara yang setara.
Keduanya dielaborasi ke tipe fungsi-dependen (`Π`) inti yang sama di dalam
kernel.

**1. Tanda tangan `fn` bergantung-nilai** — bentuk sehari-hari:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. Klausa kontrak `requires` / `ensures`** — lebih disukai ketika relasinya
kompleks atau ketika Anda ingin mengaitkan masukan dan keluaran secara
eksplisit:

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
```

:::caution{title="Tidak ada sintaks permukaan eksplisit untuk Pi"}
`Π` adalah nama milik kernel untuk tipe fungsi-dependen, bukan
sesuatu yang Anda tulis. `type ReplicateOf<T> is Pi (n: Int) . [T; n];`
adalah kesalahan penguraian — parser berhenti di tanda `.`. Tulislah fungsi
dependen itu sendiri, dalam salah satu dari dua bentuk di atas, dan biarkan ia dielaborasi.

Hal yang sama berlaku untuk penulisan pengikat implisit yang dijelaskan di bawah ini:
`Pi { k: K } (m: Map<K, V>) . Maybe<V>` juga tidak dapat diurai.
Parameter implisit ditulis pada daftar generik fungsi itu sendiri. Dalam tanda tangan
teorema yang dielaborasi di bawah `verum-source-pi-id/1`, hipotesis hukum dependen tingkat tinggi
juga dapat ditulis sebagai tipe fungsi rank-2 khusus meta
`fn<i: meta X>() -> E(...)` dan diinstansiasi melalui penerapan suku eksplisit
`law(j)`, yang cocok dengan `forall i: X. ...` di bawah pemutaran ulang asli (native replay).
:::

### Parameter implisit {#implicit-parameters}

Pengikat Π yang ditulis dengan kurung kurawal bersifat **implisit** — diisi oleh
inferensi di titik pemanggilan, sebagaimana cara Agda dan Lean menanganinya:

Dalam Verum, pengikat tersebut adalah daftar parameter generik milik fungsi itu sendiri —
tidak ada penulisan `Pi` terpisah untuk menuliskannya:

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

Pemanggil menulis `lookup(my_map)` dan kompilator mensintesis `K`
dan `V` dari argumen tersebut. Gunakan parameter implisit untuk
indeks relevan-bukti yang sebaiknya tidak memenuhi titik pemanggilan.

### Semesta (universe) dari Π {#universe-of-a-π}

Tipe Π berada di `max(u_domain, u_codomain)` secara baku, di mana semestanya
adalah semesta dari pengikat dan badannya. Jika badannya mendarat di
`Prop`, maka Π mendarat di `Prop` — inilah aturan `imax` yang membuat
proposisi bersifat impredikatif. Lihat [Semesta](./universes.md) untuk
penjelasan lengkapnya.

### Hubungan dengan tipe penyempurnaan {#relationship-to-refinement-types}

Tipe penyempurnaan `T { P(self) }` adalah tepat sebuah Σ (pasangan dependen)
`Σ (x: T) . P(x)` dengan `P(x) : Prop`. Dualnya, penyempurnaan pada *keluaran*
fungsi, adalah tepat sebuah Π: `Π (x: A) . { y: B | Q(x, y) }`.
Keduanya ditulis di sini dalam notasi matematika, bukan sintaks Verum.
Tipe penyempurnaan dan tipe dependen adalah **dua sintaks untuk satu mekanisme**.

## Komputasi tingkat tipe {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // bentuk (shape) diperiksa pada tingkat tipe
    ...
}
```

Memanggil `mul` dengan bentuk yang tidak kompatibel adalah kesalahan kompilasi, bukan
panic waktu jalan.

## Tipe jalur (kubikal) {#path-types-cubical}

`Path<A>(a, b)` adalah bukti bahwa `a` dan `b` sama sebagai elemen dari
`A`. Tipe jalur bermakna secara komputasional dalam Verum — bukti kesamaan
adalah _data_ yang dapat Anda gunakan untuk melakukan transport.

```verum
// Refleksivitas: setiap nilai sama secara jalur dengan dirinya sendiri.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// Simetri: membalik jalur.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// Transport sepanjang jalur: memindahkan nilai dari satu tipe yang sama ke tipe lain.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Pustaka standar menyediakannya di `core.math.hott` dengan nama
`HottPath` — ditulis `Path` pada tanda tangan konseptual di atas demi keterbacaan.
Intrinsik `@builtin_refl`, `@builtin_sym`, dan `@builtin_transport` diturunkan
ke keluarga opcode VBC `CubicalExtended` dan diperiksa tipenya terhadap
tanda tangan kesamaan jalurnya, sehingga mengembalikan atau mengikat `HottPath`
di tempat yang mengharapkan tipe yang tidak terkait seperti `Int` akan ditolak
dengan `error<E400>`.

## Tipe interval {#interval-type}

Interval kubikal bawaan dideklarasikan di `core.math.hott` sebagai
`public type I is @builtin_interval;` (ranah jalur, dengan titik ujung
`i0` dan `i1` serta struktur aljabar De Morgan kontinu). Operasi
intervalnya berada di `core.math.cubical`:

```verum
mount core.math.hott.I;
type PathLike<A> is fn(i: I) -> A;
// dengan p(i0) = a dan p(i1) = b
```

Operasi primitif (`core.math.hott` / `core.math.cubical`):
- `i0, i1` — titik-titik ujung (`core.math.hott` / `core.math.cubical`).
- `meet(i, j)` — minimum (`core.math.cubical`, membungkus `@builtin_interval_meet`).
- `join(i, j)` — maksimum (`core.math.cubical`, membungkus `@builtin_interval_join`).
- `rev(i)` — pembalikan `1 - i` (`core.math.cubical`, membungkus `@builtin_interval_rev`).

## Tipe induktif tingkat tinggi {#higher-inductive-types}

HIT memungkinkan Anda mendeklarasikan **konstruktor jalur** — bukan sekadar nilai, melainkan
kesamaan di antara mereka.

`grammar/verum.ebnf` menentukan bentuk rentang titik-ujung yang ringkas (`= a..b`),
yang digunakan di `core/math/hott.vr` untuk `S1` dan `Susp`:

```verum
type S1 is
    | base
    | loop_path() = base..base;          // jalur dari base ke base

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;
```

Parser aktif (`verum_fast_parser`) juga menerima **bentuk anotasi tipe**
yang mencerminkan `HottPath<C>(a, b)` (digunakan untuk `Pushout` di `core/math/hott.vr`):

```verum
type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Kedua bentuk diturunkan ke metadata `PathConstructor` yang sama pada
varian, dan keduanya mendukung muatan unit, tuple, dan rekaman pada
konstruktor. Nama varian dapat diambil dari ruang kata kunci Verum
(`loop`, `merid`, dll.) — konstruktor varian hidup dalam ruang namanya
sendiri dan tidak pernah bertabrakan dengan pengenal tercadang.

Pencocokan pola pada HIT harus menangani baik konstruktor titik maupun konstruktor jalur
(diperiksa koherensinya oleh kompilator).

## Univalensi (komputasional) {#univalence-computational}

Normaliser kubikal Verum mengimplementasikan **univalensi komputasional** —
ekivalensi antar tipe menjadi jalur di antara keduanya, dan
transport sepanjang jalur tersebut berperilaku secara operasional.

`ua` dipostulatkan sebagai aksioma Verum (postulat univalensi
kanonis) dan berada di `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

Karena ia adalah aksioma, bukan meta-intrinsik, setiap penggunaan `ua`
terlihat oleh perkakas batas-tepercaya hilir. Dengan ekivalensi
konkret Anda kemudian dapat melakukan transport:

```verum
// Sekarang kita dapat melakukan transport nilai sepanjang ekivalensi tersebut:
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// Dan normaliser kubikal menghitung apa yang dilakukan transport —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — sehingga tidak ada proksi waktu jalan; ekivalensi tersebut dieliminasi secara
// komputasional oleh aturan reduksi kubikal di
// verum_types::cubical dan verum_smt::cubical_tactic.
```

## Penghapusan bukti (proof erasure) {#proof-erasure}

Mekanisme tipe dependen **dihapus** selama fase codegen VBC (bytecode Verum).
Nilai jalur, penerapan univalensi, dan transport menjadi no-op atau
operasi identitas di dalam bytecode. Model biayanya:

- Komputasi tingkat tipe: hanya pada waktu kompilasi.
- Suku bukti: dikompilasi menjadi fungsi identitas yang dieliminasi
  oleh pengoptimal.
- Pencocokan pola dependen: kode yang sama dengan pencocokan biasa.

## Kapan menggunakan tipe dependen {#when-to-reach-for-dependent-types}

- **Operasi array di mana bentuknya penting**: perkalian matriks,
  reshape tensor, broadcasting statis.
- **Invarian protokol**: "mesin keadaan ini kembali ke `Idle`
  sebelum dapat menerima permintaan lain".
- **Validasi tanpa biaya**: `Vec` dengan panjang di dalam tipe berarti
  pemeriksaan batas tidak pernah diperlukan.
- **Penalaran bergaya HoTT**: tipe kuosien, lokalisasi, dan struktur aljabar
  yang dinyatakan hingga ke tingkat ekivalensi.

## Kapan tidak menggunakannya {#when-not-to}

- Kode CRUD biasa. Tipe penyempurnaan biasanya sudah cukup.
- Baru pertama kali membaca Verum. Mulailah dengan tipe penyempurnaan, naik tingkat saat
  Anda memiliki alasan.

## Tensor — bentuk statis dan waktu jalan {#tensors-shape-in-the-type}

Verum memisahkan pelacakan bentuk waktu-kompilasi dari komputasi tensor
berdimensi-N berbentuk waktu-jalan di tiga permukaan:

1. **Literal tensor CPU tingkat-bahasa** (`tensor<D1, D2> Float32 { ... }`) —
   ekstensi konkret dilacak langsung oleh kompilator, menandai
   ketidakcocokan *broadcasting* sebelum eksekusi (lihat
   **[Tipe tensor](/id/docs/language/tensor-types)**).
2. **Larik dan matriks berbentuk waktu-kompilasi** (`[T; N]`, ditambah
   `StaticVector<T, N>` dan `StaticMatrix<T, M, N>` di `core.math.linalg`) —
   dimensi merupakan parameter `meta` (`N: meta USize`), dan kode pengguna
   dapat membangun pembungkus berbentuk statis yang diparameterisasi oleh `Shape: meta [USize]`.
3. **Tensor berdimensi-N berbentuk waktu-jalan** (`core.math.tensor`) —
   `public type Tensor<T> is DynTensor<T>;` menerima satu parameter
   tipe-elemen dan memaparkan operasi bebas (`matmul`, `transpose`, `permute`,
   `softmax`, `reshape`) yang memvalidasi bentuk secara dinamis.

Kernel *scaled dot-product attention* di atas `core.math.tensor.Tensor<T>`
menggunakan fungsi-fungsi bebas berbentuk waktu-jalan tersebut:

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // bentuk [B, H, L, D]
    k: &Tensor<Float>,   // bentuk [B, H, L, D]
    v: &Tensor<Float>,   // bentuk [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // softmax pada sumbu terakhir
    matmul(&probs, v)                            // [B, H, L, D]
}
```

Saat Anda ingin invarian bentuk diperiksa secara statis di seluruh pembungkus
rank-N kustom, parameterisasi tipe pembungkus dengan sintaks kanonik
`name: meta Type` dan lampirkan batasan `where meta`:

```verum
meta fn shape_product(dims: &[USize]) -> USize {
    let mut acc: USize = 1;
    for d in dims { acc = acc * *d; }
    acc
}

type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta shape_product(&OldShape) == shape_product(&NewShape)
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## Contoh terapan — API matriks yang aman terhadap bentuk {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // OK
    // let d = mul(&a, &a);                     // kesalahan kompilasi: 4 != 3
}
```

Kesalahan bentuk adalah ketidakcocokan tipe, bukan `DimensionError` waktu jalan.
Lihat **[Cookbook → tensor aman-bentuk](/id/docs/cookbook/shape-safe)**
untuk `StaticMatrix<T, M, N>` di `core.math.linalg` bersama
`DynTensor<T>` / `Tensor<T>` berbentuk waktu-jalan di `core.math.tensor`.

## Hubungan dengan kernel tepercaya {#relation-to-the-trusted-kernel}

Π, Σ, Path, `Transport` refleksif, dan eliminasi induktif masing-masing memiliki
aturan pengetikan khusus di `verum_kernel` (sedangkan `HComp` dan `Glue` bernama
saat ini ditolak dengan `UnsupportedCubical`), dan pemutaran ulang sertifikat `verum-native/1`
yang portabel berada di `verum_proof`. Bukti tipe-dependen mencapai
kernel sebagai nilai `CoreTerm` dengan struktur ranah / kodomain yang tepat
dipertahankan, sehingga aturan App milik kernel menyubstitusikan argumen ke dalam kodomain
secara capture-avoiding dan aturan Path memeriksa tipe titik ujung terhadap pembawanya.

Kernel adalah **satu-satunya** pemeriksa tepercaya — bug pada evaluator
NbE kubikal, elaborator dependen, atau sebuah taktik tidak dapat menerima
teorema yang salah; bug tersebut hanya dapat gagal membangun suku bukti yang valid
atau gagal di gerbang kernel.

Lihat **[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel)**
untuk tabel aturan pengetikan lengkapnya.

## Lihat juga {#see-also}

- **[Kubikal & HoTT](/id/docs/verification/cubical-hott)** — pembahasan
  lebih mendalam mengenai fitur kubikal.
- **[Pembuktian](/id/docs/verification/proofs)** — DSL theorem/lemma/proof.
- **[Aksioma kerangka kerja](/id/docs/verification/framework-axioms)** —
  mempostulatkan hasil dependen dari matematika eksternal
  (hasil ∞-topos HTT Lurie, rekonstruksi Connes, dll.) agar
  korpus bertingkat tetap dapat diaudit.
- **[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel)**
  — loop pemeriksaan bergaya LCF, pemutaran ulang `verum-native/1` portabel, dan batas aturan kernel.
- **[Cookbook → tensor aman-bentuk](/id/docs/cookbook/shape-safe)**
- **[Cookbook → pembuktian calc](/id/docs/cookbook/calc-proofs)** — menulis
  pembuktian ekuasional dengan `Path` dan DSL pembuktian.
- **[Tutorial struktur data terverifikasi](/id/docs/tutorials/verified-data-structure)**
  — tipe dependen bertemu invarian terverifikasi SMT.
