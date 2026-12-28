---
sidebar_position: 30
title: Gerbang kesahihan dalam validasi bukti
description: "Dokumentasi Verum: Gerbang kesahihan dalam validasi bukti."
locale: "id"
canonicalId: "verification/soundness-gates"
canonicalSha256: "bfb88f99ed2ab752"
slug: "/id/docs/verification/soundness-gates"
---

# Gerbang kesahihan dalam validasi bukti {#soundness-gates-in-proof-validation}

Validator bukti
(`verum_verification::proof_validator`) berada di antara term bukti
yang diberikan pengguna dan kernel. Tugasnya adalah mengubah setiap
jalur "percayai pengguna" menjadi gerbang verifikasi eksplisit yang
menerima bukti karena alasan yang nyata atau menolaknya disertai
diagnostik. Halaman ini menguraikan gerbang kesahihan yang menjaga
setiap aturan pembuktian, apa yang terjadi ketika gerbang tersebut
terpicu, dan cara memperluas himpunan gerbang saat menambahkan aturan
baru.

:::note{title="Dua lapisan gerbang yang berbeda"}
Gerbang yang didokumentasikan di sini adalah **gerbang `proof_validator`** —
pemeriksa pohon pembuktian tingkat tinggi yang mengelaborasi taktik
dan bukti terstruktur menjadi term yang dapat diperiksa oleh kernel.

Terdapat lapisan gerbang kesahihan **kedua** di dalam kernel tepercaya
itu sendiri (`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`): kelengkapan-η,
pemeriksaan luapan alam semesta yang ketat, `whnf` berbatas bahan bakar,
memverifikasi bahwa setiap tipe yang diklaim sendiri bertipe baik sebagai
suatu alam semesta, pemeriksaan `Neutral::NStuck` yang menolak penerapan
bukan-fungsi, dan kontrak kesepakatan bulat yang ditegakkan oleh
[diferensial tiga kernel](../architecture/three-kernel-differential.md).
Bug di salah satu lapisan akan tertangkap secara independen — kedua
lapisan bersama-sama mengimplementasikan alur kesahihan secara penuh.
:::

Aturan arsitektural di seluruh setiap gerbang adalah sama: **validator
tidak pernah memajukan status dari suatu term bukti kecuali term
tersebut secara struktural bersesuaian dengan tujuan yang diklaim
untuk diselesaikannya**. Kemiripan sintaktik bukanlah bukti dari sifat
matematis; kesamaan bentuk di bawah operator yang salah bukanlah
kesetaraan.

## Mulai cepat {#quick-start}

Jalankan pengklasifikasi varian yang diperiksa kontraknya dan memenuhi gerbang kesahihan serta non-kehampaan Verum:

```verum
/// Exhaustive variant check paired with a non-vacuous contract accepted by every soundness gate.
type GateOutcome is Pass(Int) | Reject(Text);

fn evaluate_score(score: Int) -> GateOutcome
    requires score >= 0 && score <= 100
{
    if score >= 80 {
        GateOutcome.Pass(score)
    } else {
        GateOutcome.Reject("below threshold")
    }
}

fn main() {
    let res = evaluate_score(92);
    assert(res is GateOutcome.Pass(92));
    print("soundness-gates passed with score 92");
}
```

## Katalog gerbang {#catalogue-of-gates}

### `apply` — aturan inferensi yang didefinisikan pengguna {#apply-user-defined-inference-rules}

Jalur: `validate_apply` → `apply_inference_rule` → cabang tangkap-semua (catch-all).

Cabang tangkap-semua diarahkan melalui `lookup_registered_rule`, yang
membaca `self.inference_rules` yang diisi melalui
`register_inference_rule(name, premises, conclusion)`. **Tidak ada
fallback** ke "percayai pengguna" ketika nama aturan tidak dikenal:
gerbang mengembalikan
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`
dengan petunjuk yang mengarah ke `register_inference_rule` sebagai
perbaikannya.

Pemeriksaan aritas terjadi pada gerbang yang sama: pengguna harus
menyediakan tepat jumlah premis yang dideklarasikan skema aturan,
jika tidak
`"rule '<name>' expects N premises, got M"`.

### `forall_elim` / `exists_intro` — aturan kuantor {#forallelim-existsintro-quantifier-rules}

Jalur: `apply_inference_rule` → cabang `"forall_elim" | "univ_elim"` dan
`"exists_intro" | "exist_intro"`.

Gerbang `forall_elim` mensyaratkan `premises[0]` secara sintaktik
berbentuk `ExprKind::Forall { .. }`. Gerbang `exists_intro` mensyaratkan
kesimpulan yang diharapkan secara sintaktik berbentuk
`ExprKind::Exists { .. }`. Tanpa gerbang-gerbang ini, kedua aturan
tersebut menerima premis apa pun + kesimpulan yang diharapkan apa pun,
mencerminkan kebocoran kesahihan tangkap-semua.

Pencocokan orde tinggi penuh (memverifikasi expected = body[x := t]
untuk suatu t) dilacak secara terpisah; gerbang bentuk saat ini
menangkap penyalahgunaan umum berupa penerapan aturan-aturan ini pada
term non-kuantor.

### `Hypothesis { id, formula }` — merujuk suatu hipotesis {#hypothesis-id-formula-referencing-a-hypothesis}

Jalur: `validate_hypothesis`.

Tiga gerbang aktif:

1. **Kewarasan**: `formula == expected` (formula pengguna sesuai dengan
   klaim).
2. **Referensi**: `h{id}` berada dalam cakupan.
3. **Konten**: hipotesis pada `h{id}` benar-benar memuat `formula`
   sebagai proposisinya. Tanpa gerbang ini, hipotesis `h0 : P` dapat
   dilabeli ulang oleh pengguna seolah membuktikan `Q` kapan pun
   `Q == expected` secara sintaktik.

Ketidakcocokan pada (3) mengembalikan
`ValidationError::PropositionMismatch { expected, actual }`.

### `Rewrite { hypothesis, ... }` — substitusi melalui kesamaan {#rewrite-hypothesis-substitution-via-equality}

Jalur: `try_rewrite` di `proof_search` (menerima `target: Option<&Text>`
untuk menangani penulisan ulang tujuan maupun hipotesis).

Hipotesis yang dinamai diselesaikan melalui `find_hypothesis_index`.
Hipotesis yang diselesaikan harus secara struktural berupa
`Binary { op: Eq, .. }`; jika tidak, gerbang mengembalikan
`"rewrite: hypothesis '<name>' is not an equality"`. Tidak ada fallback
untuk memindai kesamaan pertama tanpa memandang nama — pilihan
hipotesis pengguna dihormati, termasuk diagnostik ketika pilihan itu
salah.

Penjelajah rekursif `try_rewrite_once` mencakup bentuk `ExprKind`
secara lengkap — Call, MethodCall, Field, TupleIndex, Index, Tuple,
Array, Cast, Pipeline, NullCoalesce, Try — sehingga pencocokan subterm
menjangkau hingga ke dalam pemanggilan fungsi dan literal terstruktur,
bukan hanya pohon aritmetika / Boolean.

### `Exact { term }` — menyelesaikan dengan menunjukkan bukti langsung {#exact-term-discharging-by-exhibition}

Jalur: `apply_exact` (tactic_evaluation).

Menyelesaikan tujuan hanya jika term memenuhi salah satu dari:

1. Sebuah `Path` yang namanya merujuk ke suatu hipotesis dengan
   proposisi yang secara struktural sama dengan tujuan — bentuk kanonik
   `exact h`.
2. Ekspresi tujuan itu sendiri, berdasarkan kesamaan struktural
   (mencakup literal `true ⊢ true`, kesamaan refleksif, dan pernyataan
   ulang kata demi kata dari tujuan).

Selain itu akan mengembalikan `TacticError::Failed` yang menyebutkan
bentuk term bukti dan tujuan yang gagal diselesaikannya.

### `Commutativity { left, right }` — persamaan aljabar {#commutativity-left-right-algebraic-equation}

Jalur: `validate_commutativity` → `is_commutative_pair`.

Operator harus berada dalam daftar putih operator yang komutatif secara
matematis: `Add`, `Mul`, `And`, `Or`, `Eq`, `Ne`, `BitAnd`, `BitOr`,
`BitXor`. Selain itu (terutama `Sub`, `Div`, `Imply`, `Lt`, `Le`, `Gt`,
`Ge`, `Concat`, `Shl`, `Shr`, `In`) mengembalikan false dari pencocok
struktural meskipun operan ditukar secara sintaktik. Tanpa gerbang ini,
bukti "komutativitas" untuk `5 - 3 = 3 - 5` pernah diterima.

Cabang Call dari `is_commutative_pair` mengembalikan false tanpa syarat —
fungsi arbitrer yang didefinisikan pengguna tidak diasumsikan komutatif
oleh validator. Mendaftarkan fungsi komutatif tertentu adalah
perluasan di masa mendatang.

### `QuickExplain { unsat_core, explanation }` — kesimpulan inti tak-terpenuhi {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

Jalur: `validate_quick_explain`.

Semantik QuickExplain: konjungsi dari `unsat_core` tidak dapat
terpenuhi, sehingga aturan menyimpulkan `false`. Kesimpulannya harus
berupa literal `false` terlepas dari ukuran inti. Gerbang ini memeriksa
`expr_eq(make_false(), expected)` secara seragam baik untuk inti kosong
maupun tak-kosong, menolak setiap upaya mengklaim proposisi arbitrer dari
daftar `unsat_core` yang tak kosong. Ketidakcocokan mengembalikan
diagnostik yang menyebutkan ukuran inti dan apa yang diklaim pengguna.

Kesahihan inti tak-terpenuhi secara penuh — memeriksa ulang konjungsi
dengan SMT untuk memastikan bahwa konjungsi itu benar-benar tidak dapat
terpenuhi — dilacak secara terpisah.

### `ApplyDef { def_proof, original, name }` — pembukaan definisi {#applydef-defproof-original-name-definition-unfolding}

Jalur: `validate_apply_def`.

Semantik aturan ini adalah "buka definisi `name` di dalam `original`
untuk mendapatkan `expected`." Gerbang ini mensyaratkan
`def_proof.conclusion()` berbentuk `Binary { op: Eq, .. }` — bentuk dari
kesamaan definisional `name == body` — yang menolak bukti yang kesimpulannya
bukan merupakan kesamaan definisional terlepas dari apakah cocok dengan
`expected`.

Kesahihan apply-def secara penuh — memverifikasi
`expected = original[name := body]` — memerlukan mekanisme substitusi
dan dilacak secara terpisah. Gerbang bentuk ini menangkap
penyalahgunaan di mana `def_proof` sama sekali tidak menyimpulkan suatu
kesamaan.

### `SkHack { formula, skolemized }` — bentuk premis Skolemisasi {#skhack-formula-skolemized-skolemization-premise-shape}

Jalur: `validate_sk_hack`.

Skolemisasi adalah transformasi `∃x. P(x) → P(f(free_vars))`.
Gerbang ini mensyaratkan `formula.kind` berbentuk `ExprKind::Exists { .. }` —
yang menolak Skolemisasi formula non-eksistensial seperti literal `true` atau
ekspresi aritmetika bahkan ketika `skolemized == expected` cocok secara
sintaktik.

Kesahihan Skolemisasi secara penuh — memverifikasi
`skolemized = body[x := f(free_vars)]` untuk suatu `f` baru — memerlukan
substitusi orde tinggi dan dilacak secara terpisah. Gerbang bentuk ini
memastikan formula masukan benar-benar bersifat eksistensial.

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — penulisan ulang kuantor {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

Jalur: `validate_pull_quantifier`, `validate_push_quantifier`,
`validate_elim_unused_vars`.

Setiap aturan memvalidasi prasyarat struktural pada formula masukannya selain
`result == expected`:

- **Pull**: `(∀x.P) ∧ Q → ∀x.(P ∧ Q)` mensyaratkan masukan berupa
  `Binary { left, right, .. }` dengan setidaknya satu operan merupakan
  kuantor. Jika tidak, tidak ada yang dapat ditarik keluar.
- **Push**: `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` mensyaratkan kuantor yang
  tubuhnya berupa `Binary { .. }`. Jika tidak, tidak ada struktur dalam
  untuk mendorong kuantor ke dalamnya.
- **ElimUnusedVars**: `∀x.P → P` (ketika x ∉ FV(P)) mensyaratkan
  masukan berupa kuantor. Formula non-kuantor tidak memiliki apa pun
  untuk dieliminasi.

Setiap aturan menolak masukan yang bentuknya tidak cocok (seperti literal `true`
atau term non-kuantor) dengan diagnostik yang menyebutkan formula yang gagal
dalam pemeriksaan bentuk. Pemeriksaan variabel bebas dan kesegaran secara penuh
dilacak secara terpisah.

### `IffOEq { iff_proof, left, right }` — bikondisional ke kesamaan berarah {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

Jalur: `validate_iff_oeq`.

Setelah memvalidasi `iff_proof` secara internal dan memeriksa bentuk
klaim `(left = right) == expected`, gerbang memverifikasi bahwa
`iff_proof.conclusion()` secara struktural berupa
`Binary { op: Iff | Eq, left: l, right: r }` dengan `l == left` dan
`r == right`. Hal ini menolak pemasangan bukti bikondisional valid dari
`P <=> Q` dengan klaim kesamaan `A = B` yang tidak terkait.

Simetri TIDAK disimpulkan secara diam-diam: `B <=> A` tidak memenuhi
klaim `A = B` meskipun kesamaan bersifat komutatif, karena gerbang
memeriksa bentuk struktural, bukan kesetaraan semantik — simetri
eksplisit harus berasal dari langkah pembuktian terpisah.

### `Distributivity { formula }` — persamaan aljabar {#distributivity-formula-algebraic-equation}

Jalur: `validate_distributivity` → `is_distributivity_shape`.

Formula harus secara struktural cocok dengan salah satu bentuk
distributivitas kanonik untuk salah satu pasangan operator (luar, dalam)
yang dikenali:

| Luar     | Dalam    | Domain        |
|----------|----------|---------------|
| `Mul`    | `Add`    | aritmetika    |
| `And`    | `Or`     | logika        |
| `Or`     | `And`    | logika, dual  |
| `BitAnd` | `BitOr`  | bitwise       |
| `BitOr`  | `BitAnd` | bitwise, dual |

Kedua arah diperiksa: distributivitas kiri
`a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)` dan distributivitas
kanan `(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`.
Perbandingan subekspresi menggunakan `expr_eq`, sehingga subekspresi
arbitrer dapat bekerja — aturannya bersifat struktural, bukan literal.
Formula seperti `BoolLit(true)` tidak cocok dengan bentuk mana pun dan
ditolak.

### Kondisi aturan penulisan ulang — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

Jalur: `validate_rewrite_rule_application` → untuk setiap
`rule.conditions[i]`: `discharge_rewrite_condition`.

Penulisan ulang bersyarat (mis. `safe_div(a, b) → a / b` yang
mensyaratkan `b ≠ 0`) hanya sahih apabila setiap kondisi yang
diinstansiasi berlaku. Gerbang menerima tepat empat bentuk:

1. Literal `true`.
2. Kesamaan refleksif `x == x`.
3. Kondisi cocok dengan aksioma yang terdaftar.
4. Kondisi cocok dengan hipotesis yang saat ini berada dalam cakupan.

Selain itu akan mengembalikan
`ValidationError::RewriteError { "unverified condition" }` yang
menyebutkan kondisinya. Tidak ada penerimaan diam-diam — tanpa salah
satu kecocokan struktural ini, penulisan ulang ditolak dengan petunjuk
perbaikan yang mengarah ke `register_axiom` / `add_hypothesis`.

### `recheck_with_smt` — menerjemahkan hipotesis {#recheckwithsmt-translating-hypotheses}

Jalur: `recheck_with_smt`.

Setiap hipotesis dalam cakupan diterjemahkan ke ekspresi SMT melalui
penerjemah bersama dan ditegaskan pada solver, mempertahankan proposisi aktual
yang dibawa oleh hipotesis tersebut alih-alih menegaskan Boolean placeholder
yang opak. Hipotesis yang tidak dapat diterjemahkan dengan bersih dilewati
secara konservatif (bekerja tanpa asumsi tersebut alih-alih menegaskan kebenaran
hampa).

### `recheck_with_smt` — pelacakan sort untuk variabel bebas {#recheckwithsmt-sort-tracking-for-free-variables}

Jalur: `interpolation::quantifier_eliminate`.

Menelusuri AST formula melalui `collect_typed_variables_from_bool`
untuk mengumpulkan sort aktual setiap variabel (`Int`, `Bool`, `Real`, …).
Konstruksi variabel terikat menggunakan
`Dynamic::fresh_const(name, &sort)` sehingga kuantor eksistensial
mengikat konstanta SMT persis (cocok baik nama maupun sort-nya) yang
muncul bebas di dalam tubuh, sehingga mencegah kuantifikasi hampa lintas
sort yang tidak cocok.

## Konteks hipotesis {#hypothesis-context}

`HypothesisContext::iter_propositions` menelusuri setiap hipotesis di
setiap cakupan, memberikan kode pemeriksa kesahihan cara O(n) untuk
mengenali bahwa suatu proposisi target saat ini diasumsikan terlepas
dari nama yang mengikatnya. Digunakan oleh `discharge_rewrite_condition`
dan oleh gerbang ad-hoc yang perlu mengenali kondisi terinstansiasi
sebagai sudah-berada-dalam-konteks.

## Hipotesis bertipe Bool {#bool-typed-hypotheses}

Mesin pencarian bukti membawa registri
`bool_typed_hypotheses: HashSet<Text>` yang diisi secara eksternal.
Pemanggil mendaftarkan hipotesis sebagai Bool melalui
`register_bool_hypothesis(name)`. Ketika alur `cases_on h` menemui
hipotesis berbentuk Path yang namanya ada dalam himpunan ini, alur
tersebut memecah menjadi dua subtujuan: satu membawa `hyp == true` dan
satu lagi membawa `hyp == false` sebagai hipotesis turunan (bukan
literal boolean polos — kesamaan tersebut menghubungkan kembali cabang
yang dipilih ke variabel yang sedang dianalisis).

Mesin dikirimkan dengan registri kosong: tidak ada heuristik berkode
keras "nama ini terlihat seperti Bool". Ke-Bool-an berasal dari konteks
pengetikan pemanggil.

## Metadata tipe varian {#variant-type-metadata}

Satu registri tunggal, `variant_map: HashMap<TypeName, Vec<CtorName>>`
yang diisi melalui `register_variant_type(type_name, ctors)`,
menggerakkan beberapa gerbang:

- **Analisis kasus konstruktor** (`try_cases_on`): sebuah `Call` yang
  kepalanya berada di suatu varian terdaftar menghasilkan satu subtujuan
  per konstruktor terdaftar dari varian tersebut.
- **Inferensi tipe variabel** (`infer_variable_type`): menelusuri
  tujuan/hipotesis untuk bentuk `var == Ctor(...)`, mencari Ctor di
  `variant_map`, mengembalikan tipe induknya. Tidak ada heuristik nama,
  tidak ada bawaan ke "Nat".
- **Pencarian konstruktor untuk induksi** (`get_type_constructors`):
  membaca nama ctor dari registri; metadata argumen rekursif berasal
  dari registri paralel `variant_recursive_args` yang diisi melalui
  `register_variant_recursion`.

Mesin pembuktian tidak membawa pengetahuan berkode keras tentang nama
tipe stdlib. Setiap keputusan yang sadar tipe varian mengalir melalui
registri-registri tersebut.

## Membaca diagnostik kesahihan {#reading-a-soundness-diagnostic}

Ketika suatu gerbang terpicu, diagnostik membawa informasi yang cukup
untuk menemukan langkah pembuktian yang bermasalah beserta
perbaikannya. Bentuk yang umum:

- `unknown inference rule '<name>'. Register it via
  ProofValidator::register_inference_rule before referencing it
  in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' —
  register it as an axiom or introduce it as a hypothesis before
  rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical
  distributivity shape`
- `induction: type '<name>' is not registered. Call
  ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the
  variant type via register_variant_type, or attach the type to a
  hypothesis like '<var> == SomeCtor(...)'.`

Setiap diagnostik menyebutkan apa yang gagal, mengapa gagal, dan
pemanggilan API yang memperbaikinya. Validator tidak pernah mengeluarkan
pesan generik "proof failed" — jika taktik pengguna salah, mereka tahu
gerbang mana yang terpicu.

## Menambahkan aturan baru {#adding-a-new-rule}

Saat mengimplementasikan `validate_<new_rule>`:

1. Identifikasi **premis struktural** yang menjadi dasar aturan (mis.
   "formula harus berupa kesamaan dengan dua sisi", "premis harus
   dikuantifikasi").
2. Implementasikan premis tersebut sebagai predikat `is_<shape>`
   terpisah sehingga dapat diuji secara independen dalam pengujian.
3. Fungsi validator memanggil `is_<shape>(args)` terlebih dahulu; saat
   tidak cocok, mengembalikan `ValidationError::ValidationFailed` dengan
   diagnostik yang menyebutkan bentuk aktual dan bentuk yang diharapkan.
4. **Jangan pernah** mengembalikan `Ok(expected.clone())` setelah lolos
   tanpa operasi. Cabang tangkap-semua dari `apply_inference_rule`
   merupakan sumber dari beberapa kebocoran kesahihan (lihat rangkaian
   regresi `inference_rule_soundness.rs` dan
   `commutativity_soundness.rs`) justru karena mengambil jalan pintas
   tersebut.

## Korpus pengujian regresi {#regression-test-corpus}

Setiap gerbang dikunci oleh pengujian regresi negatif yang menyusun term bukti
cacat atau tidak cocok dan memastikan bahwa validator menolaknya. Korpus ini
berada di bawah `crates/verum_verification/tests/`:

- `inference_rule_soundness.rs` — aturan tak dikenal + aritas + gerbang
  bentuk kuantor.
- `hypothesis_content_check.rs` — gerbang konten hipotesis.
- `rewrite_condition_soundness.rs` — gerbang penulisan ulang bersyarat.
- `recheck_smt_hypothesis_translation.rs` — konteks pemeriksaan ulang SMT.
- `expr_eq_alpha_equivalence.rs` — kesetaraan-α dalam `expr_eq_with_binding`.
- `commutativity_soundness.rs` — daftar putih operator komutatif.
- `exact_tactic_soundness.rs` — verifikasi struktural `exact`.
- `vcgen_errdefer_normal_path.rs` — errdefer tanpa-operasi pada jalur normal.
- `iff_oeq_soundness.rs` — tautan `iff_proof`-ke-pasangan-yang-diklaim dalam
  `IffOEq`.
- `apply_def_soundness.rs` — gerbang `def_proof`-harus-menyimpulkan-kesamaan
  dalam `ApplyDef`.

Di seluruh korpus, setiap jalur "untuk saat ini, percayai saja pengguna"
yang didokumentasikan dalam sumber memiliki setidaknya satu pengujian
negatif yang menguji gerbang kesahihan tersebut.
