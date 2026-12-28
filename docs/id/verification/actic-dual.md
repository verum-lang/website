---
sidebar_position: 19
title: "Pustaka Standar Ganda OC / DC (Actic)"
description: "Dokumentasi Verum: Pustaka Standar Ganda OC / DC (Actic)."
locale: "id"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/id/docs/verification/actic-dual"
---

# Berorientasi Objek vs Berorientasi Dependensi — Pustaka Standar Ganda {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Menurut Diakrisis 108.T (dualitas Morita AC/OC), setiap artikulasi
> α memiliki *enactment* kanonik ε(α). Verum menyediakan dual tersebut
> sebagai lapisan pustaka standar kelas satu: `core.math.*` (OC, artikulasi)
> dan `core.action.*` (DC, *enactment*). Adjungsi α ⊣ ε
> direalisasikan oleh pasangan `epsilon` / `alpha_of`, dengan identitas unit
> yang ditegakkan oleh kernel dan identitas kounit yang
> disaksikan hingga kanonikalisasi *gauge*.

---

## 1. Dualitas secara singkat {#1-the-duality-briefly}

Sebuah **teori matematika** dapat disajikan dalam dua cara yang saling
melengkapi:

- **Berorientasi objek (Object-centric, OC)** — apa yang *ada*: objek, morfisme,
  aksioma, semesta pembicaraan.
- **Berorientasi dependensi (Dependency-centric, DC)** — apa yang *dilakukan*: praktik,
  langkah-langkah yang diambil agen, catatan operasional dari sebuah derivasi.

Asisten pembuktian klasik (Coq, Lean, Agda, F\*, …) menyediakan sisi OC:
teorema, tipe, taktik. Sisi DC — jejak primitif-ε mana
(math, compute, observe, prove, decide, translate, construct) yang
diaktifkan untuk artikulasi mana — diserahkan kepada
pengguna / IDE / perkakas. Diakrisis 108.T (teorema dualitas Morita
AC/OC) menunjukkan bahwa kedua sisi tersebut ekuivalen secara kategoris:
setiap artikulasi menginduksi secara otomatis *enactment* kanonik, dan setiap
*enactment* membawa artikulasi yang unik.

Verum adalah asisten pembuktian pertama yang menyediakan **kedua** belah
pihak dualitas sebagai pustaka standar. Sisi DC memungkinkan:

- Audit koordinat-ε per fungsi (`verum audit --epsilon`).
- Proyeksi koordinat MSFS per teorema `(Framework, ν, τ)`.
- Penalaran komposisional tentang primitif-ε *mana* yang diaktifkan
  pada langkah mana dari suatu rantai — granularitas yang tidak tersedia dalam
  sistem OC murni.

---

## 2. Delapan primitif-ε {#2-the-eight-ε-primitives}

`core.action.primitives` menyediakan tujuh tindakan primitif Diakrisis
kanonik ditambah ekstensi katalog `ε_classify` untuk klasifikasi ontologi
dan pemeriksaan subsumsi. Kedelapannya merupakan daun dari
dual Actic:

| Primitif | Nama permukaan | Maksud Diakrisis |
|---|---|---|
| `EpsilonMath` | `ε_math` | Penalaran matematika murni (intuisionistik, proposisi-sebagai-tipe). |
| `EpsilonCompute` | `ε_compute` | Evaluasi fungsi terhitung total. |
| `EpsilonObserve` | `ε_observe` | Pengamatan baca-saja terhadap keadaan eksternal. |
| `EpsilonProve` | `ε_prove` | Produksi saksi bukti melalui taktik / pemeriksaan ulang kernel. |
| `EpsilonDecide` | `ε_decide` | Percabangan pada predikat yang dapat diputuskan. |
| `EpsilonTranslate` | `ε_translate` | Penerjemahan artikulasi lintas kerangka kerja (ekstensi Kan). |
| `EpsilonConstruct` | `ε_construct` | Bukti eksistensi konstruktif yang menghasilkan saksi. |
| `EpsilonClassify` | `ε_classify` | Klasifikasi ontologi / subsumsi / pemeriksaan instans (ekstensi permukaan verifikasi). |

Predikat pengklasifikasi (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`) mengangkat setiap primitif ke tipe `Bool` sehingga kode pengguna
dapat melakukan pencocokan pola pada *jenis* ε tanpa menjabarkan kedelapan kasus.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Tipe Articulation {#3-the-articulation-type}

`core.action.articulation` menyediakan proyeksi sintaktis dari sebuah
Articulation — tipe rekaman datar yang membawa nama kerangka kerja,
sitasi, dan silsilah:

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

Elemen netral `raw_actic_articulation()` digunakan oleh
*enactment* yang diangkat langsung dari primitif-ε mentah — ia menangkap
"ini adalah Diakrisis Actic §1 (primitif kanonik), belum ada fondasi
spesifik yang dipilih". `primitive_articulation(p)` menghasilkan
artikulasi Actic per primitif; `articulation_eq(a, b)` adalah
kesetaraan struktural.

Ini adalah proyeksi *sintaktis* dari gagasan 2-kategoris Diakrisis:
Articulation sejati adalah objek dari `⟨⟨·⟩⟩` (2-tumpukan pengklasifikasi
`𝔐` dari fondasi Rich, MSFS). Rekaman datar ini sudah cukup untuk
aritmetika tingkat pustaka standar; struktur 2-kategoris lengkapnya
berada di [`core.theory_interop`](msfs-coord.md).

---

## 4. Enactment {#4-enactments}

`core.action.enactments` menyediakan tipe Enactment — urutan
primitif-ε ditambah peringkat aktivasi modalitas-A, yang melekat pada
Articulation yang dijalankannya:

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Konstruktor dan operasi dasar {#4-1-constructors-and-elementary-operations}

| Operasi | Alias kanonik Diakrisis | Semantik |
|---|---|---|
| `primitive_enact(p)` | — | Mengangkat satu primitif-ε menjadi Enactment dengan `articulation = primitive_articulation(p)`. |
| `identity_enact()` | — | *Enactment* kosong; peringkat aktivasi 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Komposisi sekuensial `a then b`. Daftar langkah disambung; peringkat aktivasi = maks; artikulasi menyerap (mentah menyerap ke non-mentah; ketidakcocokan non-mentah kembali ke mentah untuk menandai benturan *gauge*). |
| `enact_par(a, b)` | — | Komposisi paralel `a ‖ b`. Pada lapisan pustaka standar secara observasional identik dengan `compose`; dipertahankan sebagai permukaan publik terpisah agar paralelisme bergaya CCS di masa depan dapat melakukan spesialisasi tanpa merusak titik pemanggilan. |
| `activation(e)` | `activate(e)` | Modalitas-A diterapkan sekali; menaikkan `activation_rank` sebesar 1. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | Iterasi terbatas modalitas-A sebanyak n berhingga. |
| `is_autopoietic(e)` | — | Predikat: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Operasi penutupan: `canonicalise(e)` jika autopoietik, jika tidak `e` tidak berubah. |

Baik nama kanonik Diakrisis (`enact_then`, `enact_par`,
`activate`, `activate_n`, `autopoiesis`) maupun nama historis Verum
(`compose`, `activation`, `activation_iterate`, `is_autopoietic`)
bersifat publik dan stabil; kode pengguna dapat memilih salah satunya.

### 4.2 Adjungsi α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

Adjungsi `α ⊣ ε` direalisasikan pada tingkat *data inti*:

- **Identitas unit** `η_α : α ≡ alpha_of(epsilon(α))` bersifat **definisional**
  — kernel mengeluarkan kesamaan setelah kanonikalisasi. Aturan pengetikan
  `K-Adj-Unit` memberikan status ini:

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **Identitas kounit** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  adalah **2-sel lax sejati** untuk `e` umum — `epsilon(alpha_of(e))`
  adalah *enactment*-diri sintaktis dari artikulasi `e`, yang tidak memiliki
  langkah; `e` generik memiliki langkahnya sendiri. Keduanya
  *ekuivalen-gauge* jikka `e` ekuivalen-*gauge* terhadap dirinya yang
  sintaktis (diputuskan oleh `gauge_equivalent`). Ketika keduanya cocok:

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T menyatakan dualitas tersebut sebagai ekuivalensi
(∞, ∞)-kategoris ketat; realisasi pustaka standar Verum setia pada arah
unit (kesamaan ketat) dan *lax* pada arah kounit (ekuivalensi
*gauge*). Kounit *lax* adalah persis apa yang dapat disaksikan oleh lapisan data
pustaka standar tanpa meninggalkan tipe tingkat pertama — memperkuatnya ke
bentuk ketat akan memerlukan perangkat 2-fungtor tingkat kernel, yang
secara sengaja dihindari oleh lapisan ini.

### 4.3 Kanonikalisasi gauge {#4-3-gauge-canonicalisation}

`core.action.gauge` menyediakan kanonikalisasi yang memutuskan *enactment*
mana yang "sama hingga *gauge*":

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` meringkas rangkaian pengamatan yang berdekatan (idempotensi dari
`ε_observe ∘ ε_observe = ε_observe`), mempertahankan `activation_rank` ketika
`steps` tidak kosong (mengatur ulang `activation_rank = 0` ketika `steps`
kosong), dan mempertahankan artikulasi. `gauge_equivalent` memutuskan
ekuivalensi dengan mereduksi kedua sisi ke bentuk kanonik.

### 4.4 Audit-ε {#4-4-ε-audit}

`core.action.verify` menyediakan audit-ε operasional:

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` memeriksa apakah koordinat-ε yang *dideklarasikan*
(apa yang ditandai pengguna dengan `@enact(epsilon = "ε_prove")`)
konsisten dengan *enactment* yang *diamati* (rantai aktual primitif
yang dieksekusi). Misalnya, mendeklarasikan `ε_prove` tetapi tidak pernah
menghasilkan saksi bukti menghasilkan `TooStrong`; mendeklarasikan
`ε_observe` saat menjalankan primitif konstruktif menghasilkan
`TooWeak`. Audit terhubung ke CLI melalui `verum audit --epsilon`.

---

## 5. Anotasi `@enact` {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon: "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Tiga bentuk permukaan yang ekuivalen:

| Bentuk | Penurunan (*lowering*) |
|---|---|
| `@enact(epsilon: "...")` | titik dua argumen bernamai ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon: "...")` | sama dengan argumen bernamai ⇒ bentuk Binary Assign yang sama |
| `@enact("...")` | posisional ⇒ literal string polos |

Pengurai `EnactAttr::from_attribute` menerima ketiganya.
Kanonikalisasi menerima baik delapan nama primitif (memetakan fallback ASCII
seperti `epsilon_prove` dan `epsilon_decide` ke `ε_prove`,
`ε_decide`, …) maupun koordinat ordinal bentuk normal Cantor (`"0"`,
`"ω"`, `"ω+k"`, `"ω·n+k"`, `"ω²"`, `"Ω"`, serta ejaan ASCII seperti
`"omega"` dan `"omega^2"`).

`verum audit --epsilon` (secara opsional dengan `--format json`) menelusuri
proyek yang berakar pada `verum.toml` dan mencetak distribusi-ε: berapa banyak
deklarasi yang berada di setiap ember-ε. Penanda yang cacat format (primitif
atau ordinal tidak dikenal, argumen hilang) ditandai dengan daftar primitif
kanonik sebagai saran perbaikan.

---

## 6. Pemeriksaan silang terhadap spesifikasi Diakrisis {#6-cross-checking-against-the-diakrisis-specification}

Spesifikasi Diakrisis lapisan DC disusun menjadi enam bab:
primitif ganda dasar (Bab 02), tujuh operasi kanonik (Bab 03–05),
teorema sisi Actic (Bab 06), argumen kesahihan (Bab 07–08), dan pemetaan
pustaka standar Verum (Bab 09). Implementasi Verum cocok dengan pemetaan
Bab 09 secara persis untuk tujuh primitif dan nama operasi kanonik; ia
berbeda di tiga tempat:

| Aspek | Sketsa Diakrisis | Implementasi Verum |
|---|---|---|
| `activate_n(e, n: Ordinal)` | n adalah Ordinal transfinit | n adalah `Int` berhingga |
| Semantik `enact_par` | "komposisi paralel sejati" (gaya CCS) | secara observasional identik dengan `compose` (sekuensial) — jejak teramati yang sama, tanpa lapisan penjadwalan CCS |
| Identitas kounit α ⊣ ε | ekuivalensi (∞, ∞)-kategoris ketat menurut 108.T | 2-sel *lax* hingga kanonikalisasi *gauge* |

Perbedaan ini adalah stratifikasi yang disengaja: lapisan pustaka standar
menyampaikan sebanyak mungkin dualitas yang dapat disaksikan dalam tipe
tingkat pertama dan aritmetika berhingga, dan lapisan kernel membawa
perangkat untuk bentuk ketat / transfinit.

---

## 7. Contoh kerja — *enactment* `prove_yoneda` {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Bangun enactment penghasil bukti di atas artikulasi Lurie HTT.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // amati diagram
        compose(
            primitive_enact(EpsilonMath),   // langkah penalaran matematika
            primitive_enact(EpsilonProve),  // hasilkan saksi
        ),
    );

    // alpha_of mengembalikan "actic.raw" karena rantai dibangun dari
    // primitif mentah — untuk melampirkan artikulasi Lurie HTT, komposisikan dengan
    // epsilon(alpha):
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Unit adjungsi: alpha_of melakukan perjalanan pulang-pergi pada artikulasi.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // Audit-ε: ε_prove yang dideklarasikan harus cocok dengan rantai yang diamati.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

Contoh ini mengilustrasikan tiga lapisan operasional:

1. **Komposisi primitif** — perantaian sekuensial `then` dari
   primitif-ε.
2. **Pelampiran artikulasi** — `compose(epsilon(α), e)` mengangkat
   rantai mentah menjadi rantai yang dilampirkan pada fondasi Rich tertentu.
3. **Audit** — `verify_epsilon` memutuskan apakah maksud yang dideklarasikan
   (`ε_prove`) konsisten dengan rantai yang diamati.

---

## 8. Tempat melihat di pustaka standar {#8-where-to-look-in-the-standard-library}

| Permukaan | Sumber |
|---------|--------|
| Kerangka `core.action.*` — tipe, konstruktor, penelusuran | `core/action/` |
| Articulation + pasangan α ⊣ ε (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| Atribut `@enact` dan `verum audit --epsilon` | modul `audit` |
| `core.theory_interop` Yoneda / Kan / descent — lihat juga [koordinat MSFS](msfs-coord.md) | `core/theory_interop/` |
| Alias kanonik Diakrisis (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. Bacaan lanjutan {#9-further-reading}

- [Koherensi operasional](coherence.md) — `core/verify/coherence.vr`:
  protokol pembawa `CoherenceCert` yang mengoperasionalkan dualitas
  AC/OC pada lapisan strategi `@verify(coherent)`. Menyediakan
  saksi dua arah α-cert ⟺ ε-cert yang dikonsumsi oleh
  `verum audit --coherent`.
- [Audit konsistensi koordinat + kesahihan kerangka kerja](coord-consistency-audit.md)
  — penelusur audit yang memeriksa silang sitasi Articulation pada
  waktu audit korpus.
- [Koordinat MSFS](msfs-coord.md) — `core.theory_interop` dan
  proyeksi kisi `(Framework, ν, τ)` yang mengonsumsi Articulation.
- [Higienitas Artikulasi](articulation-hygiene.md) — pemeriksaan
  higienitas permukaan yang berpasangan dengan pustaka standar OC/DC pada tingkat tipe.
- [Aksioma kerangka kerja](framework-axioms.md) — bagaimana aksioma `@framework(name,
  citation)` memasang Articulation ke dalam kernel.

## Permukaan implementasi — modul kernel {#implementation-surface-kernel-modules}

Sistem dua arah α/ε berada di tiga modul kernel
(lihat [peta modul kernel](./kernel-module-map.md) untuk tata letak
kepercayaan lengkap):

| Modul | Peran |
|--------|------|
| `verum_kernel::eps_mu` | Perangkat koherensi bergaya ε-μ; menyediakan predikat `check_eps_mu_coherence` (gagal-tertutup secara ketat), `check_eps_mu_coherence_with_witness`, dan `check_eps_mu_coherence_v3_final` (pencatat audit) yang dipanggil oleh strategi `@verify(coherent_*)`. |
| `verum_kernel::diakrisis_bridge` | Batas tepercaya untuk kanonikalisasi universal K-Round-Trip. Setiap pengakuan (*admit*) `BridgeId` menamai hasil pracetak Diakrisis tertentu (paragraf + nomor teorema) — misalnya `BridgeId::ConfluenceOfModalRewrite` mengutip Teorema Diakrisis 16.10. Ketika pracetak terselesaikan dan hasilnya hadir sebagai algoritma struktural, pengakuan yang sesuai dihapus dan titik pemanggilan diperiksa ulang terhadap lema yang kini dapat diturunkan. |
| `verum_kernel::adjoint_functor` | Pasangan adjoin L ⊣ R — infrastruktur kategoris yang diinstansiasi oleh pasangan α ⊣ ε. |

Gerbang `verum audit --bridge-admits` menjabarkan setiap pengakuan
`BridgeId` yang aktif (`verum_kernel::round_trip::enumerate_bridge_admits`),
menampilkan manifes IOU per rilis sehingga pengguna dapat melacak hasil
pracetak Diakrisis mana yang masih diakui vs sudah dilunasi. Secara terpisah,
`verum audit --bridge-discharge` menelusuri titik pemanggilan
`apply kernel_*_strict(args)` dan memutar ulang pemanggilan berargumen literal
melalui `verum_kernel::dispatch_intrinsic`. Lihat
[Protokol audit](../architecture-types/audit-protocol.md).

- Diakrisis Bab 12-actic — spesifikasi hulu yang diimplementasikan
  lapisan ini. Bab utama: Bab 02 (primitif AC dan daftar
  primitif-ε), Bab 04 (teorema dualitas 108.T), Bab 09
  (ketentuan pemetaan pustaka standar Verum yang diikuti modul ini
  secara persis).
