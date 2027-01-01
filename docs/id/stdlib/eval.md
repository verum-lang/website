---
sidebar_position: 3
title: eval
description: Aljabar term call-by-push-value — fondasi untuk properti komputasional dan strategi evaluasi.
status: partial
status_detail: "Pengujian kesesuaian interpreter dalam core-tests/eval/cbpv mencakup aljabar CbpvTerm, klasifikasi jenis (kind), predikat nilai kanonik, substitusi penghindar-tangkapan, reduksi langkah-kecil, normalisasi beranggaran, dan ekuivalensi-alfa. Paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/id/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Aljabar term dan pereduksi langkah-kecil untuk **Call-by-Push-Value** (CBPV) — kerangka pemersatu Levy yang berada di antara call-by-value dan call-by-name. Modul ini merupakan cermin yang menghadap pengguna dari inti analisis CBPV pada [`verum_types::cbpv`](/id/docs/architecture/crate-map), menyediakan aljabar sintaktik, klasifikasi kategori sintaktik, substitusi penghindar-tangkapan, reduksi langkah-kecil, normalisasi beranggaran, dan ekuivalensi-α dalam Verum murni.

Gunakan modul ini untuk:

- Mempelajari CBPV sebagai kalkulus.
- Menerjemahkan antara program CBV dan CBN.
- Membangun IR yang memerlukan penanganan berprinsip atas komputasi yang di-thunk / di-force.
- Memverifikasi properti dari terjemahan strategi evaluasi.

## Mengapa CBPV? {#why-cbpv}

CBPV memisahkan sintaksis menjadi **nilai** dan **komputasi**:

- Sebuah **nilai** bersifat murni, dapat disalin, dan dapat dihapus — variabel, lambda, dan thunk.
- Sebuah **komputasi** adalah tindakan yang berpotensi memiliki efek. Ia **harus** diurutkan untuk menghasilkan sebuah nilai; ia tidak dapat diduplikasi secara sembarangan.

Pembagian ini memberi strategi evaluasi tempat yang bersih. Call-by-value dan call-by-name keduanya dapat dikodekan dalam CBPV:

- CBV = mengevaluasi argumen terlebih dahulu melalui `SeqTo`, lalu meneruskan nilai.
- CBN = menangguhkan argumen sebagai nilai `thunk (return V)` dan melakukan `force` di setiap lokasi penggunaan.

CBPV adalah representasi perantara pilihan saat menalar tentang kemalasan dan keketatan secara bersamaan, yang menjadi alasan kompiler Verum menggunakannya untuk menganalisis fungsi `pure`, menurunkan kode meta bertahap, serta memeriksa pemisahan `Async` / `IO`.

## Memilih model evaluasi {#choosing-an-evaluation-model}

| Model | Representasi di `core.eval.cbpv` | Penggunaan lazim |
|---|---|---|
| **Call-by-value (CBV)** | Mengurutkan argumen melalui `SeqTo`, lalu meneruskan term `CbpvKind.Value` | Semantik evaluasi bersemangat (eager) dan penurunan IR ketat |
| **Call-by-name (CBN)** | Menangguhkan argumen dengan `Thunk(Return(V))` dan menerapkan `Force` di setiap lokasi penggunaan | Semantik evaluasi malas dan bukti penerjemahan non-ketat |
| **Call-by-push-value (CBPV)** | Pemisahan eksplisit antara `CbpvKind.Value` dan `CbpvKind.Computation` | Analisis terpadu untuk pencampuran ketat/malas, kemurnian, dan eksekusi bertahap |
| **Kelanjutan terbatas** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Memodelkan handler efek dan kalkulus alur kontrol tingkat tinggi |

## Bentuk modul {#module-shape}

| Berkas | Isinya |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, konstruktor pintar, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Mulai cepat {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) tereduksi dalam satu langkah menjadi return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Pengikatan urutan (sequence-bind): (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Jenis {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Setiap term CBPV memiliki kategori sintaktik yang unik (`CbpvKind.Value` atau `CbpvKind.Computation`). `CbpvKind` mengimplementasikan `PartialEq`, `Eq`, `Display`, dan `Debug`.

## Term {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

Dalam pengodean terpadu `core.eval.cbpv`, kedua kategori sintaktik berbagi satu ADT yang diklasifikasikan oleh `cbpv_kind_of`:

- `Var` — referensi variabel (**nilai**).
- `Lam` — **nilai** lambda yang tubuhnya merupakan sebuah komputasi.
- `Thunk` — komputasi tertangguhkan, dikemas sebagai sebuah **nilai**.
- `Return` — mengangkat sebuah nilai menjadi **komputasi** trivial.
- `SeqTo` — **komputasi** pengurutan: jalankan produsen, ikat nilai kembaliannya ke `binder`, lalu lanjutkan dengan `body`.
- `Force` — **komputasi** yang menjalankan komputasi yang di-thunk.
- `App` — **komputasi** yang menerapkan sebuah term fungsi ke sebuah argumen nilai.

`CbpvTerm` mengimplementasikan `PartialEq`, `Eq`, `Display`, dan `Debug`. `PartialEq` / `Eq` memeriksa kesamaan sintaktik; gunakan `cbpv_alpha_eq` untuk ekuivalensi-α.

## Konstruktor pintar {#smart-constructors}

Utamakan ini dibandingkan konstruktor varian mentah — mereka membungkus turunan di dalam `Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Predikat {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Mengembalikan kategori sintaktik dari `t`. Tidak pernah gagal — setiap term yang terbentuk dengan baik memiliki jenis yang unik (`Var`, `Lam`, `Thunk` → `CbpvKind.Value`; `Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Mengembalikan `true` jika `t` adalah **nilai kanonik** — khususnya `Lam` atau `Thunk` (bukan `Var` yang belum diinstansiasi dan bukan simpul komputasi seperti `Return`, `SeqTo`, `Force`, atau `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Aturan reduksi {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Ketiga aturan ini lengkap untuk CBPV murni. `cbpv_step` menerapkannya pada tingkat teratas dan di bawah kongruensi (di bawah `Force`, di bawah produsen `SeqTo`, di bawah operan `App`, dan di bawah `Return`).

## Permukaan substitusi + reduksi {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

`CbpvStep` mengimplementasikan `PartialEq`, `Eq`, `Display`, dan `Debug`.

- `cbpv_occurs_free` memeriksa apakah `name` muncul bebas dalam `t` (tidak terikat oleh `Lam.param` atau `SeqTo.binder` yang melingkupinya).
- `cbpv_substitute` bersifat **menghindari tangkapan**: ketika turun di bawah pengikat yang akan menangkap variabel bebas dari penggantinya, pengikat tersebut diganti namanya secara-α ke nama yang baru.
- `cbpv_step` mengembalikan term kembali di kedua cabang (`Stepped` / `Normal`) sehingga iterasi tidak memerlukan kloning — ADT membawa turunan `Heap<CbpvTerm>` dan kepemilikan dialirkan melalui loop.
- `cbpv_normalise(t, gas)` menggerakkan pereduksi langkah-kecil ke titik tetap dengan anggaran langkah yang ketat. Mengembalikan `(final_term, steps_used)`; `steps_used < gas` berarti bentuk normal tercapai, `steps_used == gas` berarti anggaran habis pada reduksi yang tidak berhenti (misalnya `ω = thunk (force x)`).
- `cbpv_alpha_eq` membandingkan dua term hingga penamaan ulang yang konsisten atas variabel terikat menggunakan tumpukan cakupan paralel.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Contoh terapan — pengodean CBV vs. CBN {#worked-example-cbv-vs-cbn-encoding}

Pertimbangkan penerapan sebuah fungsi `f` pada sebuah argumen komputasi `arg`.

### Pengodean CBV (evaluasi `arg` terlebih dahulu melalui `SeqTo`) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

Produsen argumen berjalan **terlebih dahulu**, mengikat nilai kembaliannya ke `y`, lalu meneruskan `y` ke dalam `fn_val`.

### Pengodean CBN (tangguhkan `arg` sebagai `Thunk`) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

Di bawah CBN, argumen ditangguhkan sebagai thunk; setiap `cbpv_force` atas `x` di dalam tubuh fungsi menjalankan kembali komputasi yang ditangguhkan tersebut.

CBPV menjadikan kedua bentuk eksplisit secara sintaktik sehingga analisis dapat memeriksa dan mentransformasikan evaluasi ketat dan malas secara seragam.

## Penggunaan oleh kompiler Verum {#use-by-the-verum-compiler}

Kompiler memetakan konstruksi tingkat pengguna ke dalam CBPV di `verum_types::cbpv` untuk analisis urutan evaluasi:

- Tubuh `pure fn` → komputasi CBPV murni.
- Tubuh `async fn` → komputasi CBPV dengan properti `IO`/`Async`.
- Ekspresi `@const` → komputasi CBPV yang dievaluasi pada waktu kompilasi.
- Hasil generator `fn*` → `SeqTo` CBPV dengan pengikat yang dapat dilanjutkan kembali.

Penurunan internal kompiler tidak diekspos sebagai API pengguna — modul ini menyediakan aljabar term dan pereduksi ruang-pengguna yang sesuai.

## Keterbatasan {#limitations}

Modul ini sengaja difokuskan:

- Tidak ada pemeriksa penilaian jenis/tipe statis — `cbpv_kind_of` mengklasifikasikan simpul individual, sementara verifikasi jenis dan tipe lengkap berada di `verum_types::cbpv`.
- Tidak ada lapisan efek-aljabar — Verum melacak efek samping dengan **properti komputasional** yang disimpulkan dari kode, bukan dengan operator efek CBPV dan bukan dengan sistem efek-aljabar.

## Hubungan dengan `core.control` {#relationship-to-core-control}

Kedua modul mengekspos aljabar term dan pereduksi langkah-kecil untuk studi alur kontrol dan evaluasi:

| Modul | Kalkulus |
|---|---|
| `core.control` | Kelanjutan terbatas (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

Keduanya bersifat **ortogonal** — masing-masing cocok untuk jenis studi semantik yang berbeda. CBPV adalah tempat kanonik untuk semantik monadik dan analisis urutan evaluasi; shift/reset adalah tempat kanonik untuk kontrol terbatas yang ekspresif (korutin, backtracking, handler).

## Status {#status}

| Berkas | Status | Rangkaian kesesuaian |
|---|---|---|
| `mod.vr` | **partial** | — (ekspor ulang payung) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## Lihat juga {#see-also}

- **[`stdlib/control`](/id/docs/stdlib/control)** — kelanjutan terbatas.
- **[Fungsi → pengubah](/id/docs/language/functions#function-modifiers)** — `pure` menggunakan fragmen murni CBPV.
- **[Arsitektur → jalur kompilasi](/id/docs/architecture/compilation-pipeline)** — di mana CBPV masuk dalam penurunan.
- Makalah: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
