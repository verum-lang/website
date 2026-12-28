---
sidebar_position: 22
title: "Tipe Kuantitatif (Atkey QTT)"
description: "Dokumentasi Verum: Tipe Kuantitatif (Atkey QTT)."
locale: "id"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/id/docs/verification/quantitative-types"
---

# Tipe Kuantitatif — Atkey QTT di Verum {#quantitative-types-atkey-qtt-in-verum}

> Setiap pengikat (*binder*) di Verum dapat mendeklarasikan **kuantitas** `q ∈ {0, 1, ω}`
> yang mengendalikan berapa kali tubuhnya boleh menggunakan variabel terikat tersebut.
> Ketiga tingkat tersebut — *terhapus* (*erased*, 0), *linear* (1), *tak terbatas* (*unrestricted*, ω) —
> menghasilkan satu sistem tipe yang mencakup indeks fantom, pelacakan
> kapabilitas, linearitas handle berkas, dan status bayangan (*ghost state*) tanpa biaya.


---

## Mulai cepat {#quick-start}

Modelkan kepemilikan sumber daya konsumsi-tunggal dengan memindahkan suatu nilai ke dalam fungsi pengonsumsi yang mengembalikan tanda terima baru:

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. Ketiga kuantitas {#1-the-three-quantities}

Quantitative Type Theory (Atkey 2018 / McBride 2016) mempartisi
pengikat ke dalam tiga **kelas sumber daya**:

| Kuantitas | Permukaan | Jumlah penggunaan | Kehadiran saat runtime | Kasus penggunaan |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | tepat 0 | terhapus | indeks fantom, status bayangan, parameter khusus spesifikasi |
| `One` | `@quantity(1)` | tepat 1 | hadir saat runtime | handle berkas, mutex, kapabilitas, transaksi |
| `Many` | `@quantity(omega)` | bebas (≥0) | hadir saat runtime | bawaan pemrograman fungsional standar |

Nilai bawaan kernel Verum adalah `Many` — tanpa anotasi kuantitas
eksplisit, sebuah pengikat bersifat tak terbatas, sehingga semua kode yang ada
tetap berfungsi. Kuantitas bersifat *opt-in*; pengguna yang tidak membutuhkan
linearitas tidak membayar beban ergonomis apa pun.

---

## 2. Bentuk permukaan {#2-surface-forms}

### 2.1 Atribut bertipe `@quantity(...)` {#2-1-quantity-typed-attribute}

Bentuk kanonisnya adalah atribut `@quantity(...)`, yang disematkan
sebelum sebuah parameter:

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

Tiga bentuk permukaan yang diterima oleh parser atribut `@quantity`:

| Bentuk | Contoh | Penurunan (*Lowering*) |
|---|---|---|
| Literal bilangan bulat | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Pengenal jalur (*Path identifier*) | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | diurai melalui `Quantity.parse` |
| Literal string | `@quantity("omega")` | diurai melalui `Quantity.parse` |

Alias yang dikenali oleh `Quantity.parse`:

| Ejaan | Berujung ke |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Ejaan yang tidak dikenal (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) **ditolak** oleh `QuantityAttr::from_attribute`
(mengembalikan `Maybe.None`) alih-alih secara diam-diam dipaksa menjadi kuantitas lain.

### 2.2 Jalur penolakan {#2-2-reject-paths}

| Masukan | Hasil |
|---|---|
| `@quantity(2)` | ditolak — `2` tidak berada di dalam `{0, 1, omega}` |
| `@quantity(affine)` | ditolak — `affine` adalah pengubah *tingkat-tipe* (lihat §6), bukan kuantitas pengikat di Atkey QTT |
| `@quantity` (tanpa argumen) | ditolak — argumen wajib tidak ada |
| `@quantity(0, 1)` | ditolak — diperlukan tepat satu argumen |
| `@inline(0)` | inert — `from_attribute` mengembalikan `Maybe.None` karena nama atribut bukan `quantity` |

Setiap jalur penolakan di atas tercakup oleh fikstur uji parser dalam
rangkaian pengujian penanganan atribut kompiler, sehingga penambahan alias baru
(atau penerimaan bentuk baru) memerlukan perubahan kode sekaligus
pengujian pendamping.

---

## 3. Contoh terapan {#3-worked-examples}

### 3.1 Linearitas handle berkas (q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f digunakan tepat satu kali — VALID
    bytes
}

// Ditandai oleh pemeriksa penggunaan QTT (`ViolationKind::OverUse`):
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f digunakan dua kali
    (a, b)
}

// Ditandai oleh pemeriksa penggunaan QTT (`ViolationKind::UnderUse`):
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — f tidak pernah dirujuk
}
```

### 3.2 Lebar fantom (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width adalah parameter `meta` waktu kompilasi (otomatis Quantity::Zero) —
    // digunakan dalam tipe, dihapus sepenuhnya dari kode yang dihasilkan.
    sha256_of(buf)
}

// Ditandai oleh pemeriksa penggunaan QTT (`ViolationKind::ErasedUsedAtRuntime`):
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width memiliki q=0
                                   // dan tidak boleh muncul pada posisi tingkat-nilai
                                   // (komputasional).
}
```

### 3.3 Bawaan (q=ω) {#3-3-default-q-ω}

```verum
// Tak terbatas — setara dengan tanpa anotasi sama sekali.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// Bawaan (tanpa anotasi) juga q=ω. Fungsi yang ada tetap sah:
public fn id<T>(x: T) -> T { x }    // x memiliki q=ω secara implisit
```

### 3.4 Kuantitas campuran {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // terhapus
    @quantity(1) capability:      Capability, // linear
    @quantity(omega) message:     Message,    // tak terbatas
) -> NewState {
    consume(capability);                       // linear: digunakan sekali
    log(message);                              // ω: berapa kali pun
    log(message);                              // (masih sah)
    next(message)                              // (dan lagi)
}
```

---

## 4. Penegakan dan perilaku front-end {#4-enforcement-current-behavior-and-design}

:::warning{title="Registrasi front-end dan pemeriksaan penggunaan bersifat saran"}

`@quantity` terdaftar dalam tabel atribut yang dikenal parser
(`crates/verum_fast_parser/src/attr_validation.rs`), sehingga `@quantity(...)`
tidak memicu peringatan atribut tidak dikenal (`W0400`). Batas penegakannya adalah:

- **Penempatan target tidak dibatasi di `attr_validation.rs`.** Menempatkan
  `@quantity(...)` pada item non-parameter tidak ditolak oleh validasi
  atribut.
- **Argumen yang tidak dikenali kembali ke `Quantity::Omega`.**
  `QuantityAttr::from_attribute` (`crates/verum_ast/src/attr/typed.rs`) mengembalikan
  `Maybe::None` untuk ejaan yang tidak dikenal atau aritas yang salah; ketika inferensi tipe memanggil
  `extract_quantity_from_attrs` (`crates/verum_types/src/infer/helpers.rs`),
  parameter tanpa `@quantity(...)` yang terurai secara valid menjadi tak terbatas secara bawaan
  (`Quantity::Omega`) tanpa menghentikan kompilasi.
- **Bentuk numerik telanjang tidak dapat diurai.** `@0` dan `@1` gagal di parser dengan
  `error<E013>: invalid attribute: missing attribute name after @`; gunakan
  bentuk atribut `@quantity(...)`.
- **Pemeriksaan penggunaan badan fungsi memancarkan peringatan saran (*advisory*).** Setelah inferensi tipe
  badan fungsi (`crates/verum_types/src/infer/modules/function_scope.rs`), kompiler mendaftarkan
  parameter generik `meta` sebagai `Quantity::Zero` dan parameter reguler dari
  `@quantity(...)`, menelusuri pernyataan dan ekspresi ekor
  (`walk_stmt_for_qtt_usage` dan `qtt_walker::walk_expr`), serta memvalidasi penggunaan
  dengan `verum_types::qtt_usage::check_usage`. Pelanggaran (`OverUse`, `UnderUse`,
  `BranchDisagreement`, `ErasedUsedAtRuntime`) dipancarkan sebagai peringatan penelusuran saran
  (*advisory tracing warnings*) alih-alih galat kompilasi keras.
:::

Secara internal, `verum_types::ty::Quantity` merepresentasikan `Zero`, `One`, `Omega`,
`AtMost(n)`, dan `Graded(n)` bersama `Type::Quantified { inner, quantity }`.
Pelacak penggunaan mandiri di `crates/verum_types/src/qtt_usage.rs` mengikuti
McBride 2016: komposisi sekuensial menjumlahkan hitungan runtime yang diamati,
komposisi bercabang (`if` / `match`) mengambil nilai maksimum kasus terburuk di seluruh cabang, dan
`assert_branches_agree` memeriksa bahwa pengikat linear (`One`) dikonsumsi dengan
jumlah yang sama pada setiap cabang.

---

## 5. Interaksi dengan fitur sistem tipe lainnya {#5-interaction-with-other-type-system-features}

### 5.1 Subtipe penyempurnaan {#5-1-refinement-subtypes}

Kuantitas tersusun bersama subtipe penyempurnaan secara ortogonal —
kuantitas melacak *jumlah penggunaan* sementara penyempurnaan melacak *predikat
nilai*. Keduanya dapat menghiasi pengikat yang sama:

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

Pemeriksaan penyempurnaan (`K-Refine` di `verum_kernel`) dan penelusuran penggunaan QTT
(`verum_types::qtt_usage`) beroperasi pada simpul AST yang sama tanpa interaksi.

### 5.2 Penyempurnaan kapabilitas linear {#5-2-refinement-of-the-linear-capability}

Kapabilitas `q=1` dengan tipe penyempurnaan mempersempit lokasi penggunaan
lebih jauh lagi:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

Disiplin linear memastikan transaksi dikonsumsi *tepat satu kali*
(tidak ada pembelanjaan ganda); penyempurnaan memastikan statusnya adalah `TxState.Open`
saat masuk dan `TxState.Closed` saat keluar. Kombinasi Verum menghadirkan apa yang
dilakukan F\* / Liquid Haskell secara terpisah.

### 5.3 Keamanan memori CBGR {#5-3-cbgr-memory-safety}

Tipe kuantitatif melengkapi CBGR pada lapisan yang berbeda:
CBGR menegakkan keamanan memori *temporal* (tidak ada *use-after-free*); kuantitas
menegakkan disiplin *sumber daya* (digunakan tepat satu kali). Sebuah fungsi dapat
menerima referensi CBGR sekaligus nilai linear:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 Sistem konteks {#5-4-context-system}

Kuantitas **independen** dari sistem konteks `using [...]`.
Sebuah pengikat linear dapat berasal dari pemanggilan fungsi yang terikat konteks:

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

Grafik konteks runtime sepenuhnya terpisah dari grafik
linearitas pengikat.

---

## 6. Perbedaan dengan pengubah tingkat-tipe `affine` / `linear` {#6-difference-from-affine-linear-type-level-modifiers}

Verum memiliki *dua* permukaan terkait linearitas yang mudah tertukar:

| Permukaan | Lapisan | Granularitas | Apa yang dilacak |
|---|---|---|---|
| `type affine Foo is { ... };` (atau `type linear`) | deklarasi tipe | per-tipe | nilai bertipe `Foo` dapat dikonsumsi paling banyak sekali / tepat sekali |
| `fn f(@quantity(1) x: T)` | per-pengikat | per-parameter | pengikatan spesifik `x` ini bersifat tepat-sekali |

Pengubah tingkat-tipe (`type affine Foo` atau `type linear Foo`)
membatasi *kontrak penghancuran tipe tersebut* — setiap nilai dari sebuah
tipe affine membawa aturan "paling banyak sekali" yang sama sepanjang
masa hidupnya.

Kuantitas tingkat-pengikat (`@quantity(N)` sesuai halaman ini) membatasi
*lokasi penggunaan spesifik ini* — parameter yang berbeda dari fungsi yang sama
dapat memiliki kuantitas yang berbeda meskipun tipenya identik.

Kedua permukaan ini bersifat **ortogonal** — sebuah fungsi dapat menerima argumen bertipe
affine dengan `q=ω` (fungsi menggunakan nilai secara bebas; *pemanggil*
tetap harus memenuhi aturan paling-banyak-sekali secara global) atau tipe
non-affine dengan `q=1` (kemunculan spesifik ini dalam fungsi ini
bersifat linear; lokasi pemanggilan lain dari nilai bertipe tersebut tidak
dibatasi).

---

## 7. Alur kerja CLI {#7-cli-workflow}

```bash
verum check                          # mengurai @quantity(...) dan menjalankan penelusuran penggunaan QTT pasca-inferensi
verum verify                         # menjalankan verifikasi formal pada kontrak dan penyempurnaan dalam proyek
verum verify src/main.vr             # memverifikasi satu berkas .vr
verum audit --epsilon                # @enact (Actic) independen dari kuantitas
```

`verum audit --kernel-rules` menyebutkan 38 aturan inferensi yang diimplementasikan oleh
`verum_kernel`; pemeriksaan penggunaan kuantitas berada di `verum_types::qtt_usage` sebagai
fase pemeriksa tipe, bukan sebagai aturan inferensi kernel terpisah.

---

## 8. Daftar bacaan {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — kalkulus QTT yang diikuti oleh permukaan Verum.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — perlakuan operasional
  `q ∈ {0, 1, ω}` ditambah aturan pengikatan pola yang digunakan oleh
  penegakan linearitas tingkat badan fungsi.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — interaksi dengan tipe dependen.
- Mai, Y. 2017. *On Strict Linearity.* — disiplin linearitas
  (`q=1` secara ketat, tanpa relaksasi ke affine) yang diadopsi Verum secara bawaan.

---

## 9. Bacaan Verum lebih lanjut {#9-further-verum-reading}

- [Kernel tepercaya](trusted-kernel.md) — lapisan invarian tingkat kernel
  yang berintegrasi dengan pemeriksaan kuantitas tingkat badan fungsi.
- [Refleksi penyempurnaan](refinement-reflection.md) — subtipe
  penyempurnaan berpasangan secara ortogonal dengan kuantitas.
- [CBGR](../language/cbgr.md) — keamanan memori runtime; melengkapi
  kuantitas pada lapisan yang berbeda.
