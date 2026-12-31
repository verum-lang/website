---
sidebar_position: 46
title: "core.types — primitif sistem tipe tingkat lanjut"
description: "Kind polimorfik, teori tipe kuantitatif (QTT), dan teori tipe dua tingkat (2LTT) — kosakata tingkat riset yang menjadi landasan lapisan verifikasi dan pustaka ber-kind lebih tinggi."
status: partial
status_detail: "core-tests/types/poly_kinds berstatus complete di bawah interpreter; core-tests/types/qtt dan core-tests/types/two_level memiliki cakupan interpreter parsial atas permukaan data QTT dan 2LTT; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/id/docs/stdlib/types"
---

# `core.types` — primitif sistem tipe tingkat lanjut {#core-types-advanced-type-system-primitives}

Modul ini merupakan antarmuka yang berhadapan dengan pengguna bagi
perangkat sistem tipe tingkat lanjut milik kompiler. Modul ini memaparkan
tiga kosakata ortogonal:

| Submodul | Teori | Rujukan utama |
|----------|-------|---------------|
| `core.types.poly_kinds` | Kind polimorfik + unifikasi kind | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Teori tipe kuantitatif (sadar sumber daya) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Teori tipe dua tingkat (pemisahan fase) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` juga mengekspor ulang tipe dan fungsi utama pilihan dari
ketiga submodul di tingkat atas (sehingga `mount core.types.{Kind,
Quantity, Layer};` berfungsi secara langsung), bersama alias primitif
bentuk pendek yang disuntikkan kompiler (`U8`, `I32`, `F64`, …).

Sebagian besar kode aplikasi tidak pernah menyentuh modul-modul ini —
semuanya merupakan kosakata yang digunakan oleh ekstensi verifikasi
formal, pustaka sadar sumber daya, dan penulis makro evaluasi bertahap.
Semua pengguna lain cukup berada satu tingkat di atasnya pada
`core.base.*` di mana `Maybe`, `Result`, `List`, `Iterator`, `Heap`,
dan `Shared` sudah menyediakan antarmuka yang ergonomis.

## Memilih submodul teori tipe {#choosing-a-type-theory-submodule}

| Kebutuhan | Gunakan | Permukaan utama |
| --- | --- | --- |
| Inferensi protokol ber-kind lebih tinggi dan unifikasi kind (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Multiplisitas sumber daya waktu kompilasi, kebocoran linear, dan pemeriksaan aliasing | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Pemisahan fase antara tipe fibrant kubikal/HoTT dan tahap UIP ketat / `@meta` | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Struktur data aplikasi sehari-hari dan kepemilikan | [`core.base`](/id/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Sertifikat bukti terverifikasi kernel dan konstruksi HoTT kubikal | [`core.proof`](/id/docs/stdlib/proof), [`core.math`](/id/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Mulai cepat {#quick-start}

Periksa aturan multiplisitas sumber daya secara langsung menggunakan `core.types.qtt`:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Hubungan dengan kompiler {#relationship-to-the-compiler}

Setiap submodul dalam `core.types.*` adalah **cermin tingkat sumber** dari
modul kompiler yang bersesuaian di `verum_types`, dijaga agar API-nya
sejajar sehingga perkakas ruang-pengguna (pustaka makro, DSL bertipe,
perancah pembuktian) dapat bernalar dengan aljabar yang persis sama
seperti yang ditegakkan kompiler:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (ADT Kind, pemersatu)   │─────▶│  ::poly_kinds            │
│                          │      │  (inferensi kind saat    │
│                          │      │   pemeriksaan tipe)      │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, aturan alir) │      │  (pemisahan penahapan)   │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — kind polimorfik {#core-types-polykinds-polymorphic-kinds}

Hindley-Milner tingkat kind: variabel kind, tiga konstruktor kind
(`Type`, `Constraint`, `→`), serta unifikasi kind orde-pertama Robinson
dengan pemeriksaan-kemunculan (occurs-check). Mencerminkan
`verum_types::poly_kinds`, yang melakukan inferensi kind untuk tipe
generik, protokol, dan parameter ber-kind lebih tinggi yang dideklarasikan
pengguna.

### Antarmuka {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // kind batasan protokol
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, dapat dikuantifikasi

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` mengimplementasikan `Clone`, `PartialEq`, `Eq`, `Display`, dan
`Debug`. `KindError` mengimplementasikan `PartialEq`, `Eq`, `Display`,
dan `Debug`.

### Unifikasi {#unification}

Pemersatu orde-pertama bergaya Robinson lengkap tersedia di modul ini,
mengembalikan `Result<KindSubst, KindError>` — `Result.Ok(subst)` yang
membawa substitusi paling umum agar `a ≡ b`, atau `KindError` terstruktur
(`Mismatch` atau `OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

Pemeriksaan-kemunculan menyingkirkan siklus seperti `α ~ * → α` yang jika
dibiarkan akan mengembang menjadi kind tak hingga. `kind_apply` menelusuri
sebuah kind sambil menyubstitusi setiap `KVar` yang ada di `s` (idempoten
setelah substitusi berada dalam bentuk normal), dan `kind_compose(s1, s2)`
menghitung `s2 ∘ s1` (terapkan `s1`, lalu `s2`).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Pembantu praktis {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — setiap daun adalah `KType` / `KConstraint`; tanpa
  `KVar` di mana pun. Bentuk produksi setelah inferensi selesai.
- `kind_arity` — jumlah tingkat `KArrow` pada tulang punggung kanan.
  `Type` memiliki aritas 0; `Type → Type → Type` memiliki aritas 2.
- `apply_args` — menyatukan secara berantai daftar kind argumen melalui
  tulang punggung panah, mengembalikan `Result.Ok(KindApplication { result, bindings })`
  atau `Result.Err(KindError.OverApplication { .. })` / galat unifikasi.
- `free_vars` — mengumpulkan `Set<Text>` yang dideduplikasi dari setiap
  nama `KVar` bebas di `k`.

### Konsumen tipikal {#typical-consumers}

- **Protokol ber-kind lebih tinggi**: `type Functor is protocol { type F<_>; … };`
  — parameter tipe `F<_>` diinferensikan pada kind `* → *`.
- **Hierarki protokol** atas konstruktor tipe: misalnya, `Monad<M<_>>`
  yang memperluas `Applicative<M<_>>` mensyaratkan kedua `M` berada pada
  kind `* → *`.
- **Kontainer heterogen**: `HList` / `HMap` menyandikan daftar kind
  elemennya pada tingkat kind dan menyatukan kind per elemen terhadap
  `* → *` saat kontainer memetakan elemennya.

## `core.types.qtt` — teori tipe kuantitatif {#core-types-qtt-quantitative-type-theory}

Setiap ikatan (binding) membawa sebuah *kuantitas* — elemen dari semiring
sumber daya `{0, 1, ω}` yang diperluas dengan hitungan afine terbatas
`AtMost { n }` (terhapus / linear / tak terbatas / paling banyak `n`).
Sistem tipe menegakkan hitungan ini pada waktu kompilasi, mencegah
*kebocoran sumber daya* (ikatan linear digunakan nol kali) dan
*pelanggaran aliasing* (ikatan linear digunakan dua kali).

### Antarmuka {#surface-1}

```verum
public type Quantity is
    | Zero                            // terhapus (hanya waktu kompilasi)
    | One                             // tepat satu kali saat runtime
    | Many                            // penggunaan ulang tak terbatas
    | AtMost { public n: Int{>= 0} }; // afine (paling banyak n kali pakai)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Komposisi sekuensial (jumlah pemakaian lintas urutan `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Komposisi multiplikatif (penskalaan di bawah pengikat-λ).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Pengurutan subkuantitas: Zero ≤ One ≤ AtMost(n) ≤ Many (untuk n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

Aljabarnya:

| Operasi | Identitas | Penyerap | Catatan |
|---------|-----------|----------|---------|
| `add_quantity` | `Zero` | `Many` | aliran `let` sekuensial (jenuh pada `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | penskalaan di bawah λ (`Many × Zero == Zero`) |
| `is_sub` | refleksif, antisimetris, transitif | — | menggerakkan koersi kuantitas |

`normalize_quantity` meruntuhkan `AtMost { n: 0 }` menjadi `Zero` dan
`AtMost { n: m }` untuk `m > QTT_SATURATION` menjadi `Many`, sementara tetap
mempertahankan `AtMost { n: 1 }` berbeda dari `One` (karena `AtMost { n: 1 }`
mengizinkan nol pemakaian dan `One` mensyaratkan tepat satu pemakaian).

`add_quantity` adalah komposisi sekuensial: ketika sebuah ikatan mengalir
melalui dua langkah berurutan, pemakaian yang diamati dijumlahkan.
`mul_quantity` melakukan penskalaan di bawah pengikat: jika suatu parameter
digunakan `outer` kali dalam sebuah badan dan nilai yang diikat membawa
kuantitas `inner`, pemakaian efektifnya per titik pemanggilan adalah
`outer × inner`. Kedua operasi menjadi jenuh ke `Many` pada
`QTT_SATURATION` (`1 << 30`) sehingga penyempurnaan `Int{>= 0}` pada
`AtMost.n` tidak pernah meluap.

### Pelacakan pemakaian {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding`, dan `QttViolation`
mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Display`, dan `Debug`
(`UsageCount` juga mengimplementasikan `Copy`). `UsageMap` secara sengaja
tidak menyertakan `Eq` dan `Display` karena iterasi entri peta tidak
memiliki urutan kanonis — periksa hitungan melalui `usage_of`.

- `merge_sequential` menjumlahkan hitungan pemakaian secara titik demi
  titik di seluruh pernyataan berurutan (`stmt1; stmt2`).
- `merge_branches_max` mengambil nilai maksimum titik demi titik di
  seluruh cabang alur kendali alternatif (`if`/`else`, lengan `match`).
- `check_binding` memeriksa satu ikatan terhadap hitungan yang diamati;
  `check_usage` memeriksa seluruh `List<TrackedBinding>` suatu cakupan
  terhadap `UsageMap`, mengembalikan setiap pelanggaran sesuai urutan
  deklarasi.

`check_binding` menormalkan kuantitas yang dideklarasikan terlebih dahulu,
lalu menerapkan:

| dideklarasikan | diamati | putusan |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — ikatan yang terhapus mencapai waktu jalan |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | apa pun | `None` |

`One` dengan `observed != 1` menghasilkan dua pelanggaran yang berbeda:
nol pemakaian menghasilkan `UnderUse`, dan dua atau lebih menghasilkan
`OverUse` (yang membawa hitungan yang diamati).

### Konsumen tipikal {#typical-consumers-1}

- **Pegangan berkas, soket, kanal** — ikatan linear mencegah
  pemakaian-setelah-penutupan, penutupan-ganda, dan kebocoran-tanpa-penutupan.
- **Kanal satu-tembakan** (`oneshot.Sender`) — operasi `send` mengonsumsi
  pengirim pada kuantitas `One`.
- **Token kapabilitas** — rahasia, otorisasi bercakupan sesi, nonce
  kriptografis; kuantitas `Zero` membuat token khusus-bukti dapat dihapus
  setelah verifikasi.

Lihat [`language/linearity`](/id/docs/language/linearity) untuk sintaksis
permukaan yang dibangun di atas QTT (pengubah tipe `affine` dan `linear`).

## `core.types.two_level` — pemisahan fase 2LTT {#core-types-twolevel-2ltt-phase-separation}

Voevodsky dan kelompok Annenkov–Capriotti–Kraus–Sattler menyusun
strata semesta (universe) menjadi dua lapisan:

- **Fibrant** — mendukung teori tipe HoTT / kubikal; UIP *tidak* berlaku;
  lintasan (path) adalah objek kelas satu.
- **Strict** — memenuhi prinsip keunikan bukti identitas (UIP);
  kesetaraan dapat diputuskan; tanpa komputasi lintasan.

Antarmuka pustaka standar mencerminkan `verum_types::two_level` sehingga
perkakas dapat memodelkan lapisan semesta dan menegakkan aturan koersi
satu arah.

### Antarmuka {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / kubikal — UIP gagal
    | Strict;                         // UIP berlaku — kesetaraan dapat diputuskan

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // penularan keketatan
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // lipat dengan identitas Fibrant

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse`, dan `LayerVerdict` mengimplementasikan
`PartialEq`, `Eq`, `Clone`, `Display`, dan `Debug`. `Layer` juga
mengimplementasikan `Copy` dan `Ord` (`Layer.Fibrant < Layer.Strict`,
cocok dengan `layer_flows_to`).

### Dua invarian {#the-two-invariants}

1. **Aliran lapisan** — `Fibrant ≼ Strict`. Semesta fibrant berkoersi
   *ke dalam* semesta strict pada tingkat yang sama, tetapi tidak
   sebaliknya. `universe_coerces_to` menegakkan hal ini dengan syarat
   tingkat yang setara (tidak ada perubahan tingkat lintas batas lapisan).
2. **Penularan keketatan** — jika salah satu komponen dari jumlah/produk/Σ
   membawa lapisan `Strict`, keseluruhannya membawa `Strict`. `layer_mix`
   bersifat komutatif dan menghitung gabungan (join) dalam kisi
   `Strict > Fibrant`; `layer_mix_all` melipat daftar lapisan dengan
   identitas `Layer.Fibrant`.

### Gerbang kesahihan {#soundness-gate}

`check_layer_flow(actual, expected)` mengembalikan `LayerVerdict.LayerOk`
hanya ketika semesta aktual secara sah dapat muncul di tempat `expected`
disyaratkan. Kedua mode kegagalan dimunculkan secara terpisah sehingga
diagnostik membedakan "tingkat semesta salah" (`LevelMismatch`) dari
"mencoba memakai tipe strict di tempat tipe fibrant disyaratkan"
(`StrictInFibrant`).

### Konsumen tipikal {#typical-consumers-2}

- **Tipe penyempurnaan** — predikat penyempurnaan dievaluasi di lapisan
  `Strict` (aritmetika indeks berhenti dan menghormati UIP). Nilai fibrant
  dapat dikoersikan ke konteks `Strict` pada tingkat yang sama melalui
  `universe_coerces_to`, sedangkan `check_layer_flow` menjaga agar
  kesetaraan khusus-strict tidak bocor kembali ke komputasi lintasan
  fibrant.
- **Pustaka standar HoTT kubikal** (`core.math.hott`, `core.math.cubical`)
  — tipe lintasan, `transport`, `hcomp`, dan `Glue` berada di `Fibrant`;
  pencampuran tipe `Strict` ke dalam definisi fibrant tertangkap sebagai
  `StrictInFibrant`.
- **Fase pemrograman-meta** — reduksi `@meta` bertahap beroperasi di
  `Strict` (kesetaraan waktu kompilasi yang dapat diputuskan), terpisah
  secara bersih dari kode runtime fibrant atau kode polimorfik-lintasan.

## Bagaimana ketiganya berinteraksi {#how-these-three-interact}

Ketiga kosakata tersebut sengaja dibuat ortogonal:

| | Kind | Kuantitas | Lapisan |
|-|------|-----------|---------|
| Apa yang diparameterisasi | Konstruktor tipe | Ikatan | Semesta |
| Contoh | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Diperiksa saat | Inferensi tipe | Penelusuran pemakaian | Pemeriksaan aliran semesta |

Satu ikatan dapat secara bersamaan membawa ketiga anotasi tersebut.
Sebagai contoh, pegangan berkas linear yang digunakan dalam fungsi bertipe
penyempurnaan di dalam semesta fibrant memiliki:

- Kind `*` (tipenya adalah tipe tingkat-nilai biasa).
- Kuantitas `One` (pegangan dipakai tepat satu kali — tulis lalu tutup).
- Lapisan `Fibrant` (semesta fungsi pelingkupnya berpartisipasi dalam
  struktur homotopi modul).

Ketiga pemeriksaan bersifat independen dan saling komutatif — kompiler
menjalankan inferensi kind terlebih dahulu (menentukan apakah tipe
terbentuk dengan baik), lalu analisis pemakaian QTT, lalu aliran lapisan.
Galat pada fase mana pun dilaporkan sebagai diagnostik terpisah.

## Kapan perlu menjangkau modul ini {#when-to-reach-here}

Hampir tidak pernah dari kode aplikasi. Pustaka yang membutuhkan:

- **Pengiriman protokol ber-kind lebih tinggi atas kind selain `Type`** —
  misalnya, `Traversable` generik yang diabstraksikan atas kind kontainer.
- **Pelacakan sumber daya linear melampaui tipe `affine`** — misalnya,
  protokol bertipe sesi di mana tepat satu pesan per state harus dikirim.
- **Komputasi bertahap** di mana nilai waktu kompilasi memiliki lapisan
  semesta yang berbeda dari tipe fibrant — misalnya, regex terkompilasi
  yang representasi waktu kompilasinya berada di `Strict` dan antarmuka
  runtime-nya dipisahkan oleh aliran lapisan.

…mengimpor modul-modul ini. Semua pengguna lain tetap satu tingkat di
atasnya pada `core.base.*`.

## Lihat juga {#see-also}

- [`language/dependent-types`](/id/docs/language/dependent-types) — bagaimana
  Σ, Π, dan tipe lintasan tersusun bersama primitif ini.
- [`language/linearity`](/id/docs/language/linearity) — sintaksis permukaan
  yang mengonsumsi `core.types.qtt`.
- [`verification/cubical-hott`](/id/docs/verification/cubical-hott) — DSL
  pembuktian lapisan fibrant.
- [`language/meta/overview`](/id/docs/language/meta/overview) — pemrograman-meta
  bertahap / dua tingkat.
