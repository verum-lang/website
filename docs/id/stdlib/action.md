---
sidebar_position: 25
title: "core.action — enaktmen Diakrisis sisi-DC"
description: "Paruh Berpusat-Dependensi (DC) dari dualitas AC/OC. Artikulasi, enaktmen, primitif-ε, monad, ludik, dan kanonikalisasi gauge."
status: regression-only
slug: "/id/docs/stdlib/action"
locale: "id"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — enaktmen Diakrisis sisi-DC {#core-action-the-dc-side-diakrisis-enactments}

Modul `core.action` adalah paruh **Berpusat-Dependensi (DC)**
dari dualitas AC/OC Verum. Jika `core.math` menyediakan *objek* —
artikulasi, teorema, struktur matematika — `core.action`
menyediakan *aksi*: catatan operasional tentang *primitif-ε mana
yang diaktifkan* untuk setiap artikulasi.

Kedua paruh tersebut dihubungkan oleh Teorema Diakrisis 108.T (dualitas
Morita AC/OC): setiap artikulasi `α` memiliki enaktmen kanonis
`ε(α)`, dan setiap enaktmen membawa satu artikulasi yang
unik. Adjungsi α ⊣ ε diwujudkan dalam Verum melalui pasangan operator
`epsilon` / `alpha_of`, dengan identitas unit yang
ditegakkan oleh kernel dan identitas counit yang disaksikan hingga
kanonikalisasi gauge.

Untuk uraian konseptualnya, lihat
[Verifikasi → actic-dual](../verification/actic-dual.md). Halaman ini
mendokumentasikan permukaan stdlib yang sesungguhnya.

## 1. Delapan primitif-ε {#1-the-eight-ε-primitives}

Sisi-DC mengenali delapan primitif-ε — tujuh primitif Aktik
Diakrisis kanonis ditambah `EpsilonClassify` untuk klasifikasi
ontologi:

```verum
public type Primitive is
    EpsilonMath        // mengartikulasikan klaim matematika
  | EpsilonCompute     // melakukan komputasi
  | EpsilonObserve     // mencatat pengamatan
  | EpsilonProve       // menyusun pembuktian
  | EpsilonDecide      // mengambil keputusan (algoritmis)
  | EpsilonTranslate   // memetakan antar-presentasi
  | EpsilonConstruct   // membangun saksi
  | EpsilonClassify;   // menempatkan sesuatu dalam taksonomi
```

Setiap varian membawa awalan `Epsilon`, dan jumlah seluruhnya ada
delapan — `EpsilonClassify` harus ditangani bersama tujuh primitif
klasik dalam `match` yang menyeluruh.

Setiap aksi dalam sistem terangkat ke *tepat satu* primitif. Gerbang
audit `verum audit --epsilon` mencacah setiap penanda
`@enact(epsilon = ...)` yang dikelompokkan berdasarkan primitif — padanan
sisi-DC dari `--framework-axioms`.

## 2. Empat tipe inti {#2-the-four-core-types}

Selain `Primitive` di atas, `core.action` mendefinisikan tiga tipe data
inti — `Enactment` (`core.action.enactments`), `Articulation`
(`core.action.articulation`), dan `EffectKind` (`core.action.effects`):

```verum
// Enaktmen adalah urutan primitif bernama dengan peringkat aktivasi
// dan artikulasi yang dijalankannya.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // mis. "lurie_htt"
    citation:  Text,                // mis. "HTT 6.2.2.7"
    lineage:   Text,
};

// Delapan efek yang dinamai menurut keluarga monad masing-masing.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` memasangkan sebuah `Articulation` (apa yang diklaim) dengan
`steps: List<Primitive>` terurut miliknya (bagaimana hal itu dijalankan) serta
`activation_rank: Int`. Kanonikalisasi gauge untuk identitas counit
disediakan secara terpisah oleh `core.action.gauge.canonicalise`.

## 3. Protokol monad — infrastruktur kategorikal {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` menyediakan tiga protokol monad yang digunakan oleh katalog
efek Kleisli:

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

Tipe data monad konkret dan operator mandiri berada di
`core/action/monads/`:

| Berkas | Tipe | Fungsinya |
|------|------|--------------|
| `monads/pure.vr` | `Pure<A>` | monad identitas `Identity(A)` (komutatif) |
| `monads/reader.vr` | `Reader<R, A>` | mengalirkan lingkungan baca-saja `R` melalui enaktmen (komutatif) |
| `monads/writer.vr` | `Writer<W, A>` | mengakumulasikan keluaran monoidal `W` di sepanjang rantai enaktmen (komutatif jika `W` komutatif) |
| `monads/state.vr` | `State<S, A>` | meneruskan status bertipe `S` dari satu komputasi ke komputasi berikutnya dan menghasilkan nilai bertipe `A` (non-komutatif) |
| `monads/probability.vr` | `Probability<A>` | distribusi diskret berhingga berbobot (komutatif di bawah tensor independen) |
| `monads/quantum.vr` | `Quantum<A>` | monad efek kuantum berbobot amplitudo |
| `monads/nondeterm.vr` | `Nondeterm<A>` | mencacah alternatif berhingga secara berurutan (komutatif) |
| `monads/exception.vr` | `Exception<E, A>` | monad kegagalan hubung-singkat `Throw(E) \| Done(A)` (non-komutatif) |
| `monads/io.vr` | `Io<A>` | efek I/O runtime tertunda (non-komutatif) |

`state_run` mengembalikan nilai terhitung diikuti oleh status akhir. Dalam contoh ini, `state_modify` menambah masukan dan `state_bind` meneruskan status yang diperbarui ke `state_get`. Pemanggilan `value_and_state(18)` mengembalikan `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` menduplikasi nilai yang masuk melalui implementasi `Clone`-nya. Suatu salinan klon dapat membawa referensi bersama yang sudah tersimpan di dalam nilai tersebut. Mengembalikan referensi ke bidang sebaris dari status akan melampaui masa hidup pemanggilan dan oleh karena itu ditolak. Jika komputasi lokal yang sama diteruskan ke `state_run` dua kali, pemanggilan kedua dapat melaporkan kemungkinan penulisan. Untuk komputasi yang dapat disalin, ikat salinan keduanya sebelum pemanggilan pertama.

`nondeterm_map(m, f)` memanggil `f` sekali per kandidat dan mempertahankan urutannya.
`nondeterm_bind(m, f)` menggabungkan alternatif yang dikembalikan oleh setiap pemanggilan dalam
urutan yang sama. Alternatif kosong tidak menyumbangkan nilai apa pun. Kedua fungsi menyimpulkan
tipe yang dapat dipanggil dari fungsi bernama atau klosur. Referensi yang dikembalikan
dari masukan atau tangkapan harus bertahan lebih lama daripada hasil yang menyimpannya.

`nondeterm_strength` dan `prob_strength` meminjam masukan bersamanya dan memanggil
implementasi `Clone`-nya untuk setiap alternatif. Alternatif mempertahankan
urutannya dan setiap probabilitas mempertahankan bobotnya. Jika salinan klon berisi
referensi ke sumbernya, pertahankan sumber tetap hidup selama menggunakan hasilnya.
`prob_bind` mengalikan setiap bobot luar dengan bobot hasil dalam yang
bersesuaian. `writer_bind` menggabungkan keluaran sebelumnya dengan keluaran
panggilan balik dalam urutan tersebut.

## 4. Ludik — struktur pembuktian interaktif {#4-ludics-interactive-proof-structure}

`core.action` menyediakan lapisan **ludik** (teori pembuktian berbasis
interaksi Girard) yang memunculkan *permainan* sebagai objek kelas satu:

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// Dua lokus dan situs korekursi yang ditelusuri oleh pemeriksaan produktivitas.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Dua putusan kedalaman-terbatas di `core.action.ludics_lazy`:

| Putusan | Varian & makna |
|---------|--------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — hasil dari `bounded_cut_elim` (kedalaman bawaan `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — hasil dari `orthogonal`. |

Lapisan ludik digunakan oleh strategi verifikasi `coherent`
([verifikasi-bertahap](../verification/gradual-verification.md))
untuk mengenali permainan dua arah α/ε.

## 5. Kanonikalisasi gauge — saksi counit {#5-gauge-canonicalisation-the-counit-witness}

Kanonikalisasi mengganti setiap rangkaian langkah `EpsilonObserve` yang berurutan
dengan satu pengamatan dan mempertahankan urutan primitif lainnya.
Enaktmen kosong menjadi identitas peringkat-nol bagi artikulasi aslinya.
Enaktmen tak-kosong mempertahankan peringkat dan artikulasinya.

`gauge_equivalent` membandingkan peringkat aktivasi dan urutan primitif terurut
dari dua bentuk kanonis. Baca peringkat dengan `activation_rank()`,
panjang dengan `step_count()`, dan primitif individual dengan `step(index)`.
Indeks dimulai dari nol. Indeks di luar urutan mengembalikan `Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

Gerbang audit `verum audit --round-trip` menelusuri perjalanan bolak-balik
α ⊣ ε setiap teorema dan melaporkan keanggotaan kelas-ekivalensi
kanonis-gauge.

## 6. AuditVerdict, ConsistencyReport, dan CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` menyediakan lapisan *audit* sisi-DC:

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// Keduanya dilingkupkan pada satu epsilon, dan keduanya menghitung alih-alih mengumpulkan.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // enaktmen konsisten pertama
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

Tak satu pun dari kedua tipe tersebut melakukan agregasi lintas primitif: sebuah laporan hanya membahas satu
ε tunggal yang dinamai pada bidang `epsilon`-nya sendiri, dan hitungannya bertipe `Int` alih-alih
daftar penghitungan per-primitif atau per-kerangka kerja. Tidak ada daftar
`gauge_violations` — divergensi menambah `divergent_count`,
dan enaktmen yang disimpan adalah `representative`, yakni enaktmen konsisten pertama
yang menjadi tolok ukur bagi yang lainnya.

## 7. Referensi silang {#7-cross-references}

- [Verifikasi → actic-dual](../verification/actic-dual.md) —
  teorema dualitas.
- [Verifikasi → gradual-verification](../verification/gradual-verification.md)
  — strategi `coherent_static` / `coherent_runtime` / `coherent`
  yang mengonsumsi `core.action`.
- [Perkakas → CLI](../tooling/cli.md#audit-subcommands) — gerbang
  audit `--epsilon` dan `--coherent`.
- [Verifikasi → coherence](../verification/coherence.md) — lapisan
  koherensi operasional.
- [Stdlib → math](./math.md) — pendamping sisi-AC (*objek*
  yang menjadi sasaran enaktmen).
