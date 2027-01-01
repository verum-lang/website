---
sidebar_position: 4
title: kontrol
description: Kontinuasi terbatas — aljabar suku shift / reset.
status: partial
status_detail: "Pengujian kesesuaian interpreter dalam core-tests/control/continuation mencakup konstruksi CcTerm, analisis variabel bebas, substitusi penghindar penangkapan, reduksi langkah-kecil, normalisasi beranggaran, dan kesetaraan-alfa. Pengangkatan shift konteks evaluasi umum dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/id/docs/stdlib/control"
---

# `core.control` — Kontinuasi Terbatas {#core-control-delimited-continuations}

Aljabar suku dan pereduksi langkah-kecil (*small-step reducer*) untuk
**kontinuasi terbatas** melalui `shift` dan `reset`.

Modul ini memaparkan kalkulus kontinuasi sebagai struktur data bersama
analisis variabel bebas, substitusi penghindar penangkapan, reduksi
langkah-kecil, normalisasi beranggaran (*budgeted normalisation*), dan
kesetaraan-α. Primitif konkurensi milik Verum sendiri — `async fn`, fungsi
generator (`fn*`), dan tangga galat `Result` — tidak menggunakan kontinuasi
kelas satu; semuanya dikompilasi secara langsung. Yang diberikan modul ini
kepada Anda adalah cara untuk **memodelkan**, **membuktikan properti**, atau
**menerjemahkan** kode dari bahasa yang memang menggunakan `shift`/`reset`:
penangan efek OCaml, `call/cc` terbatas milik Scheme, *prompt* terbatas
milik Racket, ekspresi komputasi F\#, dan sistem efek aljabar.

Gunakan modul ini ketika Anda ingin:

- Mempelajari kalkulus kontinuasi terbatas secara operasional.
- Menerjemahkan program penangan efek ke dalam kode Verum tanpa
  `shift`/`reset` runtime.
- Memverifikasi properti dari program alur kendali tingkat tinggi.

## Memilih mekanisme alur kendali {#choosing-a-control-flow-mechanism}

| Kebutuhan | Gunakan | Alasan |
|---|---|---|
| Galat yang dapat dipulihkan dan pengembalian dini | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Dikompilasi langsung tanpa alokasi kontinuasi |
| Konkurensi kooperatif dan pembatalan terstruktur | `async fn` + `Nursery` ([`core.async`](./async.md)) | Penurunan mesin keadaan yang terintegrasi dengan eksekutor |
| Aliran tarik malas dan korutin | Fungsi generator (`fn*`) + `Iterator` | Penurunan mesin keadaan langsung tanpa penangkapan heap |
| Memodelkan, membuktikan, atau menerjemahkan kalkulus `shift` / `reset` | `core.control.continuation` | AST `CcTerm` Verum murni, substitusi penghindar penangkapan, dan pereduksi langkah-kecil beranggaran |

## Bentuk modul {#module-shape}

| Berkas | Isi di dalamnya |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, konstruktor cerdas, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation` adalah cerminan tingkat sumber dari inti analisis
`verum_types::continuation_calculus` milik kompilator, yang menyertakan
aljabar suku sekaligus pereduksi langkah-kecil yang dapat dieksekusi dalam
Verum murni.

## Mulai cepat {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Reduksi β-redex di dalam reset: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Penangkapan shift satu kali: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Suku {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // nilai atomik
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — muatan nilai atomik. Bidang `Text` adalah label berformat bebas;
  kalkulus ini bersifat polimorfik terhadap domain nilai.
- `Var`, `Lam`, `App` — inti kalkulus lambda biasa.
- `Reset` — sebuah **pembatas** (*delimiter*). Mengevaluasi `reset M` akan
  mengevaluasi `M` sepenuhnya, dan `shift` apa pun di dalam `M` menangkap
  hingga batas ini.
- `Shift` — **penangkapan kontinuasi**. Di dalam `reset`, `shift k. M`
  menangkap komputasi di sekitarnya sebagai `k` (suatu nilai kontinuasi)
  dan mengevaluasi `M` dengan `k` terikat.

`CcTerm` mengimplementasikan `PartialEq`, `Eq`, `Display`, dan `Debug`.
`PartialEq` / `Eq` memeriksa kesamaan sintaktis (`λx. x` dan `λy. y` dianggap
tidak sama); gunakan `cc_alpha_eq` untuk kesetaraan-α.

### Bentuk bidang {#field-shape}

Anak-anak dari `Lam`, `App`, `Reset`, dan `Shift` disimpan di dalam
`Heap<T>` karena `CcTerm` bersifat rekursif. Penunjukan tak langsung heap
tersebut menyediakan representasi berukuran tetap untuk pohon sintaksis yang
tidak terbatas.

## Konstruktor cerdas {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // konstanta atomik
public fn cc_var(name: Text) -> CcTerm;                      // variabel bebas
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-abstraksi
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // aplikasi
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Gunakan konstruktor cerdas alih-alih literal varian mentah: seluruh bidang
varian `CcTerm` bersifat privat-modul di `core.control.continuation`, dan
konstruktor cerdas menangani pembungkusan `Heap<T>`.

## Predikat {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Suatu suku adalah sebuah **nilai** jika tidak dapat tereduksi lebih jauh lagi
dengan sendirinya. Dalam kalkulus ini, hanya `Const` dan `Lam` yang merupakan
nilai. Variabel, aplikasi, `reset`, dan `shift` bukan merupakan nilai.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

Mengembalikan `true` jika `name` muncul bebas di dalam `t` — yaitu, tidak
diikat oleh `Lam` atau `Shift` yang melingkupinya dengan nama yang sama.
Digunakan secara internal oleh substitusi penghindar penangkapan untuk
memutuskan kapan penamaan ulang-α diperlukan.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Substitusi penghindar penangkapan {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Mensubstitusi `to` untuk setiap kemunculan **bebas** dari variabel bernama
`from` di dalam `t`. Menghormati cakupan pengikat — melewati subsuku yang
terbayangi di bawah `Lam` atau `Shift` yang mengikat ulang `from`, dan
melakukan penamaan ulang-α pada pengikat mana pun yang jika tidak dilakukan
akan menangkap variabel bebas dari `to`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Aturan reduksi {#reduction-rules}

Semantik operasional tiga aturan dari `shift`/`reset`:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (bila V adalah nilai)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (penangkapan-shift)
```

**Reduksi-β** adalah aplikasi fungsi biasa.

**reset-value** menyatakan: begitu subkomputasi yang dibatasi mencapai
sebuah nilai, pembatasnya dihapus.

**shift-capture** adalah aturan pembedanya. `E` adalah konteks evaluasi —
segala sesuatu yang secara ketat berada di luar `shift` namun di dalam
`reset`. Kontinuasi yang ditangkap adalah `λx. reset E[x]`: sebuah fungsi
yang, ketika dipanggil dengan `x`, memasang kembali `x` ke dalam lubang di
`E` dan mereset komputasi yang dihasilkan sehingga `shift` berikutnya di
dalam `E[x]` terikat pada `reset` *ini*, bukan pada `reset` yang lebih luar.
Di dalam `cc_step`, aturan prompt langsung terpicu sebagai
`reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### Apa yang membuat `shift`/`reset` kuat {#what-makes-shift-reset-powerful}

Kontinuasi yang tertangkap adalah **nilai kelas satu**:

- Kontinuasi dapat **dipanggil nol kali** (membatalkan kontinuasi).
- Kontinuasi dapat **dipanggil satu kali** (kasus umum — perilaku bergaya `yield`).
- Kontinuasi dapat **dipanggil berkali-kali** (pencarian nondeterministik,
  perunutan balik/*backtracking*, korutin).

Hampir semua konstruksi kendali tingkat tinggi tereduksi ke salah satu pola
ini.

## Mengenkode operator kontrol {#encoding-control-operators}

Ketiga pola di bawah ini mengilustrasikan pengkodean shift/reset standar dalam
aljabar suku. Perhatikan bahwa pereduksi langkah-kecil `cc_step` saat ini
hanya memicu penangkapan-shift secara langsung di bawah `Reset`
(`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) dengan reduksi-β
*call-by-name* pada `App(Lam, arg)`, alih-alih mengangkat `shift` melintasi
konteks evaluasi di sekitarnya yang sembarang `E[...]`.

### `yield` (penangkapan satu kali) {#yield-one-shot-capture}

Suku yang menggunakan `shift` secara langsung di bawah `reset` memanggil `k`
satu kali untuk melanjutkan dengan nilai yang dihasilkan:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

Di bawah `cc_normalise(producer, 100)`, `k` terikat pada `λx. reset x` dan suku
tersebut tereduksi dengan bersih ke `cc_const("yield-value")`.

### Penanganan pengecualian (penangkapan nol kali) {#exception-handling-zero-shot-capture}

Sebuah `shift` yang membatalkan mengabaikan kontinuasi `k` yang ditangkap:

```verum
// reset (shift k. "error!")   (tubuh mengabaikan k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Karena `k` tidak digunakan, kontinuasi yang ditangkap dibuang dan
`cc_normalise(with_exception, 100)` tereduksi langsung ke `cc_const("error!")`.

### Pilihan nondeterministik (penangkapan banyak kali) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

Kontinuasi `k` dipanggil dua kali di dalam tubuh `shift`, mereduksi kedua
cabang (`k "left"` dan `k "right"`) menjadi argumen bagi `pair`.

## Mengapa Verum menyertakan ini sebagai pustaka, bukan fitur bahasa {#why-verum-ships-this-as-a-library-not-a-language-feature}

Desain Verum memilih himpunan mekanisme kendali yang **kecil dan terspesialisasi**:

- `async fn` untuk penangguhan (diturunkan menjadi mesin keadaan, tanpa
  kontinuasi).
- `fn*` / `async fn*` untuk generator (protokol iterator, tanpa kontinuasi).
- `Result<T, E>` + `?` untuk galat yang dapat dipulihkan (tipe jumlah, tanpa
  *unwinding*).
- `panic` + `recover` untuk *unwinding* (per-tugas; tanpa penangkapan
  kontinuasi).

Tumpukan ini **tanpa biaya**, **dapat berinteroperasi dengan C**, dan **dapat
diverifikasi**. Kontinuasi terbatas kelas satu akan menambah biaya runtime
— penyalinan tumpukan panggilan saat penangkapan — serta beban verifikasi.
Dengan memaparkan kalkulus sebagai aljabar suku murni dan pereduksi, Verum
memungkinkan Anda menalar tentang program berbasis kontinuasi sambil menjaga
runtime bahasa tetap dapat diprediksi.

## Mesin reduksi {#reduction-engine}

Ketiga aturan reduksi disertakan sebagai pereduksi langkah-kecil bersama
analisis variabel bebas, substitusi, dan kesetaraan-α:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` juga mengimplementasikan `PartialEq`, `Eq`, `Display`, dan `Debug`.

- `cc_step` memicu β di bagian atas `App`, aturan nilai dan aturan `Shift`
  langsung di dalam `Reset`, serta mereduksi di bawah kongruensi (di bawah
  kepala dan argumen `App`, serta di bawah tubuh `Reset`). Sebuah `Shift` di
  luar `Reset` mana pun akan macet (*stuck*) — sesuai dengan semantik
  operasional kendali terbatas.
- Kontinuasi yang ditangkap dalam aturan shift langsung direifikasi sebagai
  `λx. reset x` dengan `x` baru (dipilih agar tidak membayangi variabel bebas
  di dalam `body`).
- `cc_normalise(t, gas)` menjalankan reduksi hingga titik tetap dengan
  anggaran langkah yang ketat, mengembalikan `(final, steps_used)`.
  `steps_used < gas` menjamin bentuk normal telah tercapai (mencapai
  bentuk normal tepat pada langkah ke-`gas` mengembalikan
  `steps_used == gas`).
- `cc_alpha_eq` membandingkan suku hingga penamaan ulang yang konsisten dari
  pengikat `Lam` / `Shift`, melalui penelusuran paralel pelacak cakupan
  seperti [`cbpv_alpha_eq`](/id/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Status {#status}

| Berkas | Status | Rangkaian kesesuaian |
|---|---|---|
| `mod.vr` | **partial** | — (ekspor ulang payung) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## Lihat juga {#see-also}

- **[Asinkron & Konkurensi](/id/docs/language/async-concurrency)** —
  pendekatan penangguhan yang dipilih oleh Verum.
- **[`stdlib/eval`](/id/docs/stdlib/eval)** — aljabar suku Call-by-Push-Value
  dan pereduksi langkah-kecil.
- **[`stdlib/logic`](/id/docs/stdlib/logic)** — logika tingkat tipe,
  ortogonal terhadap aljabar kontrol ini.
- Makalah: *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
