---
sidebar_position: 25
title: "core.action — enaktmen Diakrisis sisi-DC"
description: "Paruh Berpusat-Dependensi (DC) dari dualitas AC/OC: primitif-ε, artikulasi, enaktmen, kanonikalisasi gauge, monad Kleisli, ludik terbatas, dan pemantauan koherensi."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus di seluruh submodul core.action (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy, dan rangkaian monad: candidates, exception, nondeterm, probability, pure, quantum, reader, state, writer); gauge dan verify juga membawa bukti LLVM natif. Kombinator bind atas penunjuk fungsi tetap tunduk pada pembatasan batas efek."
slug: "/id/docs/stdlib/action"
locale: "id"
canonicalId: "stdlib/action"
canonicalSha256: "ad9b515632908ff9"
---

# `core.action` — enaktmen Diakrisis sisi-DC {#core-action-the-dc-side-diakrisis-enactments}

`core.action` adalah paruh **Berpusat-Dependensi (DC)** dari dualitas AC/OC
Verum. Jika [`core.math`](./math.md) mendefinisikan *objek* — artikulasi,
teorema, dan struktur matematika — `core.action` mendefinisikan *aksi*:
catatan operasional tentang primitif-ε mana yang diaktifkan, bagaimana enaktmen
dikomposisikan dan dikanonikalisasi hingga gauge, bagaimana keluarga monad
Kleisli mengklasifikasikan koherensi konkuren, dan bagaimana interaksi ludik
terbatas memutuskan ortogonalitas.

- **Lapisan ring:** Ring 3 (`runtime`) di `core/rings.toml`.
- **Jalur mount:** `core.action` (submodul `primitives`, `articulation`,
  `enactments`, `gauge`, `verify`, `effects`, `ludics`, `ludics_lazy`,
  dan `monads`).
- **Kapan memilih `core.action` vs alternatifnya:** gunakan `core.action`
  untuk catatan enaktmen operasional, kesetaraan gauge, audit primitif-ε, model
  hukum monad Kleisli, dan eliminasi-potong (cut-elimination) ludik. Untuk
  injeksi dependensi aplikasi gunakan [`core.context`](./context.md); untuk
  kontainer sehari-hari dan penanganan galat gunakan `List`, `Maybe`, dan
  `Result` di [`core.base`](./base.md).

Kedua paruh dualitas AC/OC dihubungkan oleh Teorema Diakrisis 108.T (dualitas
Morita AC/OC): setiap `Articulation` α memiliki swa-enaktmen sintaktis kanonis
`epsilon(α)`, dan setiap `Enactment` membawa `Articulation` unik yang
dipulihkan oleh `alpha_of(e)`. Identitas unit `α ⊣ ε` berlaku secara langsung,
dan identitas counit disaksikan hingga kanonikalisasi gauge melalui
`core.action.gauge`.

Untuk latar belakang konseptual lihat
[Verifikasi → actic-dual](../verification/actic-dual.md).

## Memilih submodul `core.action` {#choosing-an-action-submodule}

| Tujuan | Mulai dengan | Tipe & titik masuk utama |
|---|---|---|
| Mencatat primitif-ε, mengomposisikan enaktmen, dan memverifikasi koherensi gauge | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Mengklasifikasikan komutatifitas efek dan hukum monad Kleisli | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, model konkret `Pure`/`Reader`/`Writer`/`State`/`Io` |
| Memeriksa ortogonalitas & eliminasi-potong ludik bergaya Girard terbatas | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| DI aplikasi atau penanganan galat sehari-hari (bukan catatan Diakrisis) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Ringkasan modul {#module-overview}

| Submodul | Peran |
| --- | --- |
| `core.action.primitives` | Delapan primitif-ε (`Primitive`), tag teks kanonis, dan enam predikat klasifikasi |
| `core.action.articulation` | Rekaman `Articulation`, konstruktor Actic mentah, kesetaraan struktural, dan pemformatan |
| `core.action.enactments` | Komposisi `Enactment` (`compose`, `enact_then`, `enact_par`), modalitas aktivasi, autopoiesis, dan operator adjungsi `α ⊣ ε` |
| `core.action.gauge` | Kanonikalisasi gauge (`canonicalise`), pengujian kesetaraan (`gauge_equivalent`), dan predikat idempotensi |
| `core.action.verify` | Putusan audit (`AuditVerdict`), `gauge_consistency` batch, dan `CoherenceMonitor` streaming |
| `core.action.effects` | Protokol monad Kleisli (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon`, dan teorema komutatifitas |
| `core.action.ludics` | Protokol ludik bergaya Girard (`Locus`, `Design`, `Dessein`), gerbang eliminasi-potong terbatas, dan teorema ortogonalitas |
| `core.action.ludics_lazy` | `LazyDesign` koinduktif, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim`, dan `OrthogonalityVerdict` bernilai tiga |
| `core.action.monads` | Monad kuat konkret (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) dengan model hukum orde-pertama |

## Mulai cepat {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. Saksikan round-trip adjungsi α ⊣ ε
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Komposisikan enaktmen primitif dan kanonikalisasikan pengamatan berurutan
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Lacak koherensi gauge di seluruh aliran enaktmen
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Primitif dan artikulasi {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

Sisi DC mengenali delapan primitif-ε — tujuh primitif Actic Diakrisis
kanonis ditambah `EpsilonClassify` untuk tugas klasifikasi ontologi
(subsumsi, pemeriksaan instans, dan penelusuran taksonomi). Setiap varian
membawa awalan `Epsilon` dan harus ditangani dalam `match` yang menyeluruh:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` mengimplementasikan `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(merender tag-ε kanonis dari `primitive_as_text`), dan `Debug` (merender nama
varian).

| Varian | `primitive_as_text` | Predikat klasifikasi yang mengembalikan `true` | Peran |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Mengartikulasikan klaim matematika |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Melakukan komputasi |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Mencatat pengamatan |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Mengonstruksi bukti |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Melakukan keputusan algoritmik |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Memetakan antar representasi |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Membangun saksi eksplisit |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Mengklasifikasi di dalam ontologi atau taksonomi |

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Tag-ε Unicode kanonis (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` hanya untuk `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` untuk `EpsilonConstruct`, `EpsilonMath`, dan `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` hanya untuk `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` hanya untuk `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` hanya untuk `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` hanya untuk `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Kesetaraan melalui perbandingan tag-ε kanonis |

Gerbang audit CLI `verum audit --epsilon` mengenumerasi setiap penanda
`@enact(epsilon = ...)` yang dikelompokkan berdasarkan primitif — padanan
sisi-DC dari `--framework-axioms`.

### `core.action.articulation` {#core-action-articulation}

`Articulation` adalah proyeksi sintaktis runtime dari suatu aksioma kerangka
kerja atau primitif Actic, yang memasangkan nama kerangka kerja, sitasi, dan
garis keturunan (*lineage*). Tipe ini mengimplementasikan `Clone`, `PartialEq`,
`Eq`, `Hash`, `Display` (merender `"<framework>:<lineage>"`), dan `Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Mengonstruksi artikulasi secara langsung |
| `raw_actic_articulation` | `fn() -> Articulation` | Artikulasi Actic netral (`framework: "actic.raw"`, `lineage: "actic.raw"`) yang digunakan untuk enaktmen polos |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Artikulasi Actic mentah yang `lineage`-nya adalah `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Kesetaraan struktural bidang-per-bidang di seluruh `framework`, `citation`, dan `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Merender `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` jika dan hanya jika `a.framework == "actic.raw"` |

## 2. Enaktmen dan adjungsi α ⊣ ε {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` mendefinisikan `Enactment`, operator komposisi dan
aktivasinya, penutupan autopoietik, dan saksi adjungsi `α ⊣ ε`. `Enactment`
mengimplementasikan `Clone`, `PartialEq`, `Eq`, `Display`, dan `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Metode pada `Enactment` {#methods-on-enactment}

| Metode | Tanda tangan | Perilaku |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Jumlah primitif yang tercatat di dalam `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Pengakses primitif berindeks nol; mengembalikan `Maybe.None` jika di luar batas |
| `activation_rank` | `fn(&self) -> Int` | Peringkat aktivasi saat ini |

### Konstruktor, komposisi, aktivasi, dan adjungsi {#constructors-composition-activation-and-adjunction}

| Item | Tanda tangan | Semantik |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Enaktmen satu langkah pada peringkat `0` yang membawa `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Enaktmen kosong (`name: "id_ε"`, peringkat `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Komposisi sekuensial (`"a ∘ b"`): menggabungkan `steps`, mengambil `max` dari `activation_rank`, dan menyelesaikan `articulation` melalui aturan absorpsi di bawah |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Alias ejaan Diakrisis untuk `compose` |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Komposisi paralel (`"a ∥ b"`): saat ini mendelegasikan langkah, peringkat, dan artikulasi ke `compose` sambil mempertahankan maksud semantik paralel di `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Menambah `activation_rank` sebesar `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Alias untuk `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Menambahkan `k` ke `activation_rank`; mengembalikan `e.clone()` tanpa perubahan bila `k <= 0` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Alias untuk `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | `activation_rank` minimum yang disyaratkan untuk penutupan autopoietik |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` jika dan hanya jika `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Mengembalikan bentuk normal gauge dari `e` bila `is_autopoietic(e)` berlaku; jika tidak, mengembalikan `e` tanpa perubahan |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Swa-enaktmen sintaktis `ε(α)` dengan `steps` kosong, peringkat `0`, dan `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Adjoin kiri yang mengembalikan `e.articulation` |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Saksi unit/counit: `true` jika dan hanya jika `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Memeriksa `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Memeriksa bahwa `e` cocok dengan `epsilon(alpha_of(e))` pada `activation_rank` dan `articulation` |

**Absorpsi artikulasi di `compose` dan `enact_par`:** jika salah satu operan
membawa artikulasi Actic mentah (`is_raw_actic`), operan yang terartikulasi
menang. Jika kedua operan membawa artikulasi non-mentah yang sama, artikulasi
tersebut dipertahankan. Jika keduanya membawa artikulasi non-mentah yang
berbeda, enaktmen terkomposisi disetel ulang ke `raw_actic_articulation()` untuk
menandai ketidakcocokan lintas-artikulasi.

## 3. Katalog monad Kleisli (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Monad Kleisli vs properti komputasional"}
Verum **tidak** memiliki efek aljabar; kompilator melacak efek samping
waktu-kompilasi melalui **properti komputasional** (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`). `core.action.effects` adalah katalog monad-Kleisli
kategoris dari Teorema Diakrisis 17.T1 dan Akibat 17.C2, yang mengklasifikasikan
keluarga monad menurut komutatifitas tensor dan koordinat-ε untuk penalaran
`@verify(coherent)`.
:::

### Protokol monad {#monad-protocols}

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

### Tipe dan fungsi pengklasifikasi runtime {#runtime-classifier-types-and-functions}

`EffectKind` mengenumerasi delapan keluarga monad standar serta
mengimplementasikan `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`, dan `Debug`.
`EffectEpsilon` mengklasifikasikan wadah koordinat-ε Diakrisis strukturalnya
(`EpsZero`, `EpsOmega`, atau `EpsOmegaPlusOne`).

| Varian `EffectKind` | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` untuk kelima keluarga komutatif; `false` untuk `StateEffect`, `ExceptionEffect`, dan `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Wadah koordinat-ε struktural |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Perenderan string Unicode (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Nama berhuruf besar awal kanonis untuk keluaran audit dan JSON-RPC |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` jika dan hanya jika baik `k1` maupun `k2` bersifat komutatif |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` jika dan hanya jika setiap elemen memenuhi `is_commutative_effect` (daftar kosong mengembalikan `true`) |

### Teorema klasifikasi yang terbukti {#proved-classification-theorems}

Semua klaim klasifikasi per-keluarga dan akibat koherensi konkuren berpasangan
dibuktikan secara struktural (`proof by auto`) terhadap `is_commutative_effect`
dan `effect_epsilon`, ditandai dengan `@framework(diakrisis, ...)`:

- `effect_pure_is_commutative` (`PureEffect`: komutatif, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: komutatif, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: komutatif, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: komutatif, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: komutatif, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: non-komutatif, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: non-komutatif, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: non-komutatif, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (`parallel_pair_coherent` simetris untuk sembarang pasangan komutatif)

## 4. Monad kuat konkret (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` menyediakan tipe data konkret, kombinator Kleisli mandiri,
dan model hukum orde-pertama yang dapat diputuskan beserta teorema hukum-monad
yang terbukti (`proof by auto`) untuk setiap keluarga monad dalam katalog,
ditambah `Quantum<A>`.

### Referensi monad konkret {#concrete-monad-reference}

| Submodul | Tipe & representasi | Komutatif / ν | Kombinator mandiri | Model hukum orde-pertama & teorema terbukti |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Ya / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Ya / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | Bila `W` komutatif / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | Tidak / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Ya / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Aljabar basis-poin bilangan bulat (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Pra-pengukuran saja / `ω` atau `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | Tidak / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Ya (multiset) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Model kardinalitas (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | Tidak / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Contoh: mengalirkan status dengan `State<S, A>` {#example-threading-state-with-state}

`state_run` mengembalikan nilai terhitung diikuti oleh status akhir. Dalam
contoh ini, `state_modify` menambah masukan dan `state_bind` meneruskan status
yang diperbarui ke `state_get`. Pemanggilan `value_and_state(18)` mengembalikan
`(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Semantik peminjaman, pengklonaan, dan pengurutan {#borrowing-cloning-and-ordering-semantics}

- `state_get` menggandakan nilai yang masuk melalui implementasi `Clone`-nya.
  Salinan (clone) dapat membawa referensi bersama yang sudah tersimpan di
  dalam nilai tersebut. Mengembalikan referensi ke bidang sebaris dari status
  akan hidup lebih lama daripada pemanggilannya dan ditolak. Jika komputasi
  lokal yang sama diteruskan ke `state_run` dua kali, pemanggilan kedua dapat
  melaporkan kemungkinan penulisan; untuk komputasi yang dapat disalin, ikat
  salinan keduanya sebelum pemanggilan pertama.
- `nondeterm_map(m, f)` memanggil `f` satu kali per kandidat dan mempertahankan
  urutannya. `nondeterm_bind(m, f)` menggabungkan alternatif yang dikembalikan
  oleh setiap pemanggilan dalam urutan yang sama, dan alternatif kosong tidak
  menyumbangkan nilai apa pun. Keduanya menyimpulkan tipe yang dapat dipanggil
  dari fungsi bernama atau closure. Referensi yang dikembalikan dari masukan
  atau tangkapan harus hidup lebih lama daripada hasil yang menyimpannya.
- `nondeterm_strength` dan `prob_strength` meminjam masukan bersamanya (`&A`)
  dan memanggil implementasi `Clone`-nya untuk setiap alternatif, mempertahankan
  urutan kandidat dan bobot probabilitas. Jika sebuah clone meminjam dari
  sumbernya, jaga agar sumber tetap hidup selama menggunakan hasilnya.
- `prob_bind` mengalikan setiap bobot luar dengan bobot hasil dalam yang
  bersesuaian tanpa menggabungkan nilai duplikat. `prob_bernoulli(p)` membatasi
  `p` ke `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` meneruskan keluaran sebelumnya sebagai argumen
  pertama ke `combine` dan keluaran callback sebagai argumen kedua.

## 5. Ludik dan eliminasi-potong malas terbatas {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` menyediakan lapisan **ludik** dua bagian (semantik bukti
berbasis interaksi milik Girard) yang dikonsumsi oleh strategi verifikasi
`coherent`
([gradual-verification](../verification/gradual-verification.md)).

### Permukaan protokol (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Item | Tanda tangan / Jenis | Semantik |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Memeriksa anggaran positif dan polaritas lokus pada suatu desain |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Konjungsi gerbang eliminasi-potong kedua desain |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Menerapkan `cut_elim_admits_normal_form_at` pada kedua desain |
| `cut_elim_normal_form_exists` | `theorem` terbukti | Anggaran positif dengan `steps_used <= depth_budget` mengizinkan reduksi |
| `cut_elim_commutes_with_composition` | `theorem` terbukti | Anggaran positif berkomposisi secara aditif sambil tetap dapat diterima |
| `orthogonal_iff_cut_succeeds` | `theorem` terbukti | Anggaran kiri dan kanan positif menyiratkan `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | `theorem` terbukti | Dualitas polaritas bersifat involutif |
| `ludics_lazy_evaluation_required` | `theorem` terbukti | Mode cofix malas mengecualikan evaluasi eager |

### Eliminasi-potong malas terbatas (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Karena desain ludik dapat bercabang tak terhingga, `core.action.ludics_lazy`
merepresentasikan strategi secara malas melalui jejak pengamatan dan saksi
produktivitas dari `core.base.coinductive`.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` mengimplementasikan `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`), dan
`Debug`. `OrthogonalityVerdict` mengimplementasikan `Clone`, `Copy`,
`PartialEq`, `Eq`, `Display` (`"orthogonal"`, `"non-orthogonal"`,
`"depth-bound-reached"`), dan `Debug`.

| Item | Tanda tangan | Semantik |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Mengonstruksi desain ludik malas |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Memeriksa penjagaan `corec_calls` melalui `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Kedalaman reduksi terbatas bawaan |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Eliminasi-potong berpenjaga produktivitas: langsung mengembalikan `DepthExceeded` jika salah satu desain tidak produktif; jika tidak, menjalankan `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Memetakan `Normalised` ke `Orthogonal`, `NotBisimilar` ke `NonOrthogonal`, dan `DepthExceeded` ke `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` untuk `Orthogonal` dan `NonOrthogonal`; `false` untuk `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` hanya untuk `DepthBoundReached` |

Teorema terbukti (`proof by auto`) di `core.action.ludics_lazy`:
`bounded_cut_elim_sound`, `depth_bound_reached_distinct_from_non_orthogonal`,
dan `productivity_gate_necessary`.

## 6. Kanonikalisasi gauge (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

Kanonikalisasi mengganti setiap rangkaian langkah `EpsilonObserve` yang
berurutan dengan satu pengamatan tunggal dan mempertahankan urutan seluruh
primitif lainnya. Enaktmen kosong menjadi identitas peringkat-nol (`name: "id_ε"`)
untuk artikulasi aslinya; enaktmen tak kosong mempertahankan peringkat aktivasi
dan artikulasinya dengan `name: "ε_canonical"`.

`gauge_equivalent` membandingkan peringkat aktivasi dan urutan primitif
terurut dari dua bentuk kanonis. Baca peringkat dengan `activation_rank()`,
panjang dengan `step_count()`, dan primitif individual dengan `step(index)`
(berbasis nol; di luar rentang mengembalikan `Maybe.None`).

| Fungsi | Tanda tangan | Semantik |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Mereduksi `e` ke bentuk normal gauge-nya |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` jika dan hanya jika `canonicalise(a)` dan `canonicalise(b)` berbagi peringkat dan urutan primitif |
| `canonical_size` | `fn(e: Enactment) -> Int` | Jumlah langkah `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` jika dan hanya jika `e` sudah menyamai bentuk kanonisnya dalam peringkat dan urutan langkah |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Pemeriksaan runtime bahwa `canonicalise(canonicalise(e))` cocok dengan `canonicalise(e)` |

Gerbang audit `verum audit --round-trip` menelusuri setiap round-trip
`α ⊣ ε` milik teorema dan melaporkan keanggotaan kelas-kesetaraan
kanonis-gauge.

## 7. Putusan audit dan pemantauan koherensi (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` menyediakan pemeriksaan-ε enaktmen tunggal, laporan
konsistensi gauge batch, dan `CoherenceMonitor` streaming.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| Fungsi | Tanda tangan | Semantik |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Merender `"consistent"`, `"too-weak"`, `"too-strong"`, atau `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Mengkanonikalisasi `observed` dan memvalidasi terhadap `declared` (lihat aturan di bawah) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | Membandingkan setiap entri di `observed` terhadap entri pertama yang dikanonikalisasi melalui `gauge_equivalent` |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Mendelegasikan ke `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Membuat monitor kosong dengan `representative: Maybe.None` dan hitungan nol |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | Pengamatan pertama mengisi `representative` dan mengembalikan `true`; pengamatan berikutnya menambah `consistent` (`true`) atau `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Mengambil snapshot monitor menjadi `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` jika dan hanya jika `m.divergent == 0` (`true` secara kosong bila kosong) |

**Aturan yang ditegakkan oleh `verify_epsilon`:**

- `Primitive.EpsilonObserve`: mengembalikan `AuditVerdict.TooWeak` jika ada
  langkah dalam enaktmen yang dikanonikalisasi yang bersifat non-observasional;
  jika tidak, `Consistent`.
- `Primitive.EpsilonProve`: mengembalikan `AuditVerdict.TooStrong` jika tidak
  ada langkah yang memenuhi `is_proof_producing`; jika tidak, `Consistent`.
- `Primitive.EpsilonConstruct`: mengembalikan `AuditVerdict.TooStrong` jika
  enaktmen yang dikanonikalisasi tidak kosong dan tidak memuat langkah yang
  memenuhi `is_constructive`; jika tidak, `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate`, dan
  `EpsilonClassify`: mengembalikan `AuditVerdict.Consistent`.

Baik `ConsistencyReport` maupun `CoherenceMonitor` tidak mengagregasi di
seluruh beberapa primitif: masing-masing dibatasi pada satu `epsilon`,
menghitung enaktmen yang konsisten dan divergen sebagai bidang `Int`, dan hanya
mempertahankan enaktmen terkanonikalisasi pertama sebagai `representative`.

:::tip{title="Menghindari tabrakan nama yang sama dengan verdict_as_text"}
`core.theory_interop.coord` juga mendefinisikan fungsi publik bernama
`verdict_as_text` untuk `TranslationVerdict`. Saat mengimpor kedua modul dalam
berkas yang sama, kualifikasikan pemanggilan (`core.action.verify.verdict_as_text`)
atau impor hanya varian yang Anda perlukan.
:::

## Keterbatasan saat ini {#current-limitations}

- **Komposisi paralel struktural:** `enact_par` saat ini menggabungkan langkah
  dan peringkat aktivasi secara identik dengan `compose`; penyisipan
  (*interleaving*) atau kanonikalisasi gauge kalkulus-proses yang berbeda belum
  diimplementasikan.
- **Pembawa monad konkret:** `Quantum<A>` saat ini membungkus `state_tag: Text`
  buram dan pembawa nilai `A` alih-alih vektor amplitudo ruang-Hilbert kompleks,
  gerbang, atau primitif pengukuran fisik. `Probability<A>` hanya memodelkan
  dukungan diskret terhingga (tidak ada distribusi kontinu; lihat `core.math.giry`
  untuk kepadatan ukuran-referensi).
- **Model hukum-monad orde-pertama:** teorema hukum-monad yang terbukti di
  `core.action.monads.*` dilepaskan di atas model pembawa orde-pertama yang
  dapat diputuskan (`PureInt`, `ReaderAffine`, `WriterInt`, `StateRes`, massa
  basis-poin, `QuantumState`, `ExcModel`, hitungan kandidat, `IoTraceModel`)
  alih-alih kesetaraan fungsi ekstensional orde lebih tinggi.
- **Ludik terbatas:** eliminasi-potong dan ortogonalitas di
  `core.action.ludics_lazy` beroperasi pada jejak pengamatan kedalaman-terbatas
  yang dibatasi oleh `depth_bound`. `DepthExceeded` / `DepthBoundReached`
  dimunculkan ketika salah satu desain gagal melewati gerbang produktivitas
  (`!lazy_design_is_productive(...)`); jejak produktif yang selaras hingga
  `depth_bound` mengembalikan `Normalised { steps_taken: depth_bound }`
  (`Orthogonal`).

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum`, dan `writer` lulus di bawah interpreter; `io` dan `reader_state` tetap belum terverifikasi) |

## Lihat juga {#see-also}

- [Verifikasi → actic-dual](../verification/actic-dual.md) — teorema dualitas AC/OC.
- [Verifikasi → gradual-verification](../verification/gradual-verification.md) — strategi verifikasi `coherent_static`, `coherent_runtime`, dan `coherent`.
- [Verifikasi → coherence](../verification/coherence.md) — jaminan koherensi operasional.
- [Perkakas → CLI](../tooling/cli.md#audit-subcommands) — gerbang audit `--epsilon`, `--round-trip`, dan `--coherent`.
- [Stdlib → math](./math.md) — pendamping sisi-OC yang objeknya dituju oleh enaktmen.
- [Stdlib → theory interop](./theory-interop.md) — jembatan round-trip `oc_dc_bridge` dan koordinat MSFS.
