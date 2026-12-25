---
sidebar_position: 5
title: Tipe Dependen
description: "Dokumentasi Verum: Tipe Dependen."
locale: "id"
canonicalId: "language/dependent-types"
canonicalSha256: "d140ff99a80e2c05"
slug: "/id/docs/language/dependent-types"
---

# Tipe Dependen {#dependent-types}

Verum mendukung tipe dependen penuh — tipe yang bergantung pada nilai.
Penerapan praktisnya meliputi array terindeks-panjang, API pembawa-bukti,
dan tipe induktif tingkat tinggi kubikal.

:::caution{title="Bagian tipe jalur adalah permukaan yang direncanakan, bukan yang sudah berfungsi"}

Tipe Σ, tipe Π, dan contoh terindeks-panjang
di halaman ini berfungsi. Blok **jalur / HoTT** di bagian bawah memiliki dua
masalah yang langsung ditemui pembaca.

**Mengimpor pustaka bawaan berhenti di pemeriksa tipe.**
`core/math/hott.vr` menyebut tipe tersebut `HottPath`, bukan `Path`:

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**Menulis deklarasinya sendiri berhasil dikompilasi dan dijalankan — dan tidak memeriksa
apa pun.** Pemanggilan `@builtin_*` memang mencapai bytecode `CubicalExtended`
yang sebenarnya, sehingga program yang dibangun dengan cara ini menghasilkan nilai. Namun, tipe yang
dihasilkannya menyatu (unifies) dengan apa pun:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

Berkas tersebut lolos pemeriksaan dengan bersih, berjalan, dan mencetak `x=nil` — sebuah tipe jalur yang diterima
di tempat yang menuntut `Int`, dan tidak menghasilkan apa-apa. Bukan berarti
pemeriksa tidak dapat melihat bentuk ini; tipe biasa pada posisi yang sama
ditolak:

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — blok ini adalah contoh penyangkal; penolakan itu SENDIRI adalah intinya.
```

Penolakan tersebut hilang secara spesifik untuk tipe yang dideklarasikan melalui
`@builtin_path`, dan penyebabnya ada di pemeriksa tipe, bukan di
codegen. `@builtin_*` adalah ruang nama terbuka yang maknanya berada di titik
deklarasi pustaka standar, sehingga inferensi memberi setiap nama di bawahnya sebuah *variabel
tipe baru* — yang menyatu dengan `Int`, dengan `Wrapped`, dengan apa pun
yang kebetulan dideklarasikan oleh tanda tangan di sekitarnya.

`warning<E0410>: unknown meta-function` yang dulu menyertai pemanggilan ini
sudah hilang, dan itu memang tidak pernah menjadi diagnostik yang tepat:
parser tidak memiliki aturan awalan yang sama-sama dimiliki oleh pemeriksa tipe dan validator
atribut, sehingga ia melaporkan nama-nama yang sengaja diterima oleh
kompilator. Apa yang menggantikannya hanya berbicara ketika tidak ada yang mengimplementasikan suatu nama, dan
ia berbicara dari codegen, tempat hal itu dapat diketahui.

Jadi NILAI-nilainya sekarang nyata — `@builtin_refl(x)` mencapai cabang
`CubicalExtended`-nya alih-alih dikompilasi menjadi `nil`. TIPE-nya masih
berupa variabel baru di atas, yang merupakan alasan contoh di bawah ini lolos pemeriksaan tipe
padahal seharusnya tidak. Bacalah jaminan, bukan penerimaannya, sebagai maksud
desainnya.
:::

## Tipe Sigma (pasangan dependen) {#sigma-types-dependent-pairs}

```verum
// Vektor yang panjangnya merupakan bagian dari tipenya.
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

Sintaks `name: Type` dalam posisi `type ... is` memperkenalkan
pengikatan dependen. Komponen kedua dan seterusnya dapat merujuk ke nama-nama sebelumnya.

## Tipe Pi (fungsi dependen) {#pi-types-dependent-functions}

```verum
// Fungsi yang tipe kembaliannya bergantung pada argumennya.
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// Konsumen
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Tipe Π muncul secara alami dari tipe penyempurnaan: tipe kembalian `[T; n]`
bergantung pada _nilai_ `n`, bukan pada numeral tingkat tipe.

### Dua bentuk permukaan untuk Π {#the-two-surface-forms-of-π}

Verum memungkinkan Anda menulis fungsi dependen dalam dua cara yang setara.
Keduanya dielaborasi ke tipe fungsi-dependen (`Π`) inti yang sama di dalam
kernel. Keduanya telah dikompilasi sebelum ditulis di sini.

**1. Tanda tangan `fn` bergantung-nilai** — bentuk sehari-hari:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. Klausa `where` / `ensures`** — lebih disukai ketika relasinya
kompleks atau ketika Anda menginginkan nama terpisah untuk buktinya:

```verum
fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

:::caution{title="Tidak ada sintaks permukaan eksplisit untuk `Pi`"}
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

type Matrix<const R: Int, const C: Int, T> is
    { data: [[T; C]; R] };

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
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

Seperti `@builtin_refl` di atas, `@builtin_sym` dan `@builtin_transport` mencapai cabang
bytecode `CubicalExtended`-nya tanpa `warning<E0410>`, sementara inferensi tipe
saat ini memberi pemanggilan `@builtin_*` sebuah variabel tipe baru—jadi perlakukan blok ini
sebagai permukaan yang direncanakan, bukan kesamaan jalur yang ditegakkan oleh tipe.

Pustaka standar menyertakannya di `core/math/hott.vr` dengan nama
`HottPath` — ditulis `Path` di sini demi keterbacaan, jadi salin nama-namanya
dari pustaka, bukan dari blok ini. Intrinsik `@builtin_*`
di sisi kanan memang benar-benar terikat ke keluarga opcode VBC (bytecode Verum)
`CubicalExtended` oleh kompilator, masing-masing satu cabang di
`verum_vbc::codegen::expressions::try_compile_builtin`.

Yang *belum* tersedia adalah TIPE-nya — dan alasannya lebih
spesifik daripada "belum ada cabang". Inferensi memiliki cabang khusus untuk seluruh
awalan `builtin_`, dan apa yang dikembalikan oleh cabang tersebut adalah *variabel tipe baru*:
tipe asli nama tersebut berada di tempat deklarasi pustaka standar, bukan di dalam tabel
di dalam kompilator, sehingga pemeriksaan dua arah dimaksudkan untuk menyatukan
variabel tersebut dengan tipe yang dideklarasikan oleh tanda tangan di sekitarnya. Variabel
baru menyatu dengan apa saja, yang persis menjadi alasan mengapa tanda tangan tersebut
diterima tanpa badannya pernah membantahnya — lihat kotak di bagian atas
halaman ini untuk konsekuensi dari hal tersebut.

## Tipe interval {#interval-type}

Interval `I` adalah ranah jalur: `I` memiliki dua titik ujung
`i0, i1` dan struktur kontinu.

```verum
type PathLike<A> is fn(i: I) -> A;
// dengan p(i0) = a dan p(i1) = b
```

Operasi primitif:
- `i0, i1` — titik-titik ujung.
- `meet(i, j)` — minimum.
- `join(i, j)` — maksimum.
- `rev(i)` — pembalikan (`1 - i`).

## Tipe induktif tingkat tinggi {#higher-inductive-types}

HIT memungkinkan Anda mendeklarasikan **konstruktor jalur** — bukan sekadar nilai, melainkan
kesamaan di antara mereka.

Verum menerima dua penulisan yang setara untuk metadata titik ujung pada
konstruktor jalur. Bentuk rentang bersifat ringkas:

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // jalur dari Base ke Base

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

**Bentuk anotasi tipe** mencerminkan penyajian matematis `Path<C>(a, b)`
dan merupakan penulisan yang digunakan di seluruh `core/math/hott.vr`:

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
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
public axiom ua<A, B>(e: Equiv<A, B>) -> Path<Type>(A, B);
```

Karena ia adalah aksioma, bukan meta-intrinsik, setiap penggunaan `ua`
terlihat oleh perkakas batas-tepercaya hilir. Dengan ekivalensi
konkret Anda kemudian dapat melakukan transport:

```verum
// Sekarang kita dapat melakukan transport nilai sepanjang ekivalensi tersebut:
let p: Path<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// Dan normaliser kubikal menghitung apa yang dilakukan transport —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — sehingga tidak ada proksi waktu jalan; ekivalensi tersebut dieliminasi secara
// komputasional oleh aturan reduksi kubikal di
// verum_smt.cubical_tactic.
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
- **Penalaran bergaya HoTT**: tipe kuosien, lokalisasi, handler efek
  yang dinyatakan sebagai ekivalensi.

## Kapan tidak menggunakannya {#when-not-to}

- Kode CRUD biasa. Tipe penyempurnaan biasanya sudah cukup.
- Baru pertama kali membaca Verum. Mulailah dengan tipe penyempurnaan, naik tingkat saat
  Anda memiliki alasan.

## Tensor — bentuk (shape) di dalam tipe {#tensors-shape-in-the-type}

`Tensor<T: Numeric, meta Shape: [USize]>` dari pustaka standar adalah
penggunaan produksi dari tipe dependen. Bentuknya adalah daftar ukuran
waktu kompilasi; kompilator memeriksa setiap operasi terhadapnya.

```verum
mount core.math.tensor.{Tensor, matmul, softmax, reshape};

fn attention<
    T: Numeric,
    const B: USize,          // batch
    const H: USize,          // head
    const L: USize,          // panjang urutan
    const D: USize,          // dimensi per-head
>(
    q: &Tensor<T, [B, H, L, D]>,
    k: &Tensor<T, [B, H, L, D]>,
    v: &Tensor<T, [B, H, L, D]>,
) -> Tensor<T, [B, H, L, D]> {
    let kt = k.transpose<[0, 1, 3, 2]>();              // [B, H, D, L]
    let scores: Tensor<T, [B, H, L, L]> = matmul(q, &kt);
    let probs = softmax<_, _, 3>(&scores);             // softmax pada dimensi terakhir
    matmul(&probs, v)
}
```

Semua yang krusial *diperiksa oleh tipe*:

- `matmul(a: [M, K], b: [K, N]) -> [M, N]` — ketidakcocokan dimensi
  akan menjadi kesalahan kompilasi, bukan `DimensionError` waktu jalan.
- `transpose<Perm>` membawa `where meta Perm.is_permutation_of(0..ndim)`.
- `softmax<_, _, Dim>` membawa `where meta Dim < ndim`.
- `reshape<NewShape>` membawa `where meta Shape.product() == NewShape.product()`.

Tipe `Tensor` yang sama adalah jalur kode untuk SIMD CPU, GPU (MLIR),
dan autodiff (`@differentiable`). Turun ke bentuk waktu jalan bersifat
eksplisit — `DynTensor<T>` dengan konversi `try_static<Shape>() ->
Maybe<Tensor<T, Shape>>` di batas-batasnya.

## Contoh terapan — API matriks yang aman terhadap bentuk {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<const R: Int, const C: Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<const R: Int, const C: Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<const N: Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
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
untuk `Tensor<Dims, T>` pustaka standar yang menggeneralisasi pola ini.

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
