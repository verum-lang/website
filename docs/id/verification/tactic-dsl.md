---
sidebar_position: 6
title: DSL Taktik
description: "Dokumentasi Verum: DSL Taktik."
locale: "id"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/id/docs/verification/tactic-dsl"
---

# DSL Taktik {#tactic-dsl}

> Taktik adalah program kecil yang menerima tujuan pembuktian dan
> menghasilkan term kernel — atau nol maupun lebih tujuan yang lebih
> kecil. DSL taktik Verum bersifat kelas-satu dan reflektif: taktik
> ditulis di dalam Verum itu sendiri (sebagai `@tactic meta fn`), ia
> melihat tujuan sebagai data yang dapat diintrospeksi, dan ia
> memancarkan nilai `CoreTerm` yang divalidasi oleh kernel.

Taktik bawaan yang dijelaskan dalam [Pembuktian](./proofs.md) hanyalah
inti dari DSL; apa pun yang dapat ditulis oleh pengguna, dapat ditulis
pula oleh stdlib. Halaman ini ditujukan bagi pembuat taktik kustom —
pengembang pustaka, integrator kerangka kerja, dan siapa saja yang
memerlukan pola pembuktian yang tidak ada dalam himpunan standar.

:::note
DSL taktik dapat dikomposisikan pada berbagai granularitas: ekspresi
taktik permukaan (`auto; simp`), deklarasi `@tactic` untuk taktik
bernama yang dapat digunakan ulang, serta `@tactic meta fn` untuk
taktik meta-terprogram yang memeriksa dan memanipulasi bentuk tujuan.
Perjalanan bolak-balik quote/unquote ditegakkan secara struktural
untuk term proposisional dan orde-pertama; kuotasi yang lebih kaya
untuk term dependen (Π/Σ/Path) adalah perluasan alaminya.
:::

---

## 1. Model eksekusi {#1-the-execution-model}

Sebuah taktik berjalan pada **tahap 1** — tahap pemrograman meta. Ia
dieksekusi selama fase pencarian bukti `verum verify`, setelah pemeriksa
tipe mengelaborasi pernyataan teorema dan sebelum kernel memvalidasi
term bukti.

```mermaid
flowchart LR
    A[Pernyataan teorema<br/>AST terelaborasi] --> B[Orkestrator pencarian bukti]
    B --> C[Runtime DSL taktik]
    C --> D{Keluaran taktik}
    D -->|satu subtujuan| B
    D -->|banyak subtujuan| B
    D -->|tertutup| E[Nilai CoreTerm]
    E --> F[Validasi kernel]
    F --> G[Teorema diterima]
```

Runtime taktik membekali setiap taktik dengan:

- **Goal (Tujuan).** Kewajiban pembuktian saat ini: sebuah
  `Proposition` ditambah daftar asumsi `Hypothesis`.
- **Context (Konteks).** Informasi cakupan — parameter tipe dalam
  cakupan, predikat terefleksi yang tersedia, aksioma kerangka kerja
  yang dapat dienumerasi.
- **Cache.** Tabel memo untuk subtujuan yang telah dibuktikan
  sebelumnya (bercakupan pada pencarian bukti ini).

Taktik mengembalikan salah satu dari empat hasil:

| Hasil         | Semantik                                                       |
|---------------|----------------------------------------------------------------|
| `Closed(ct)`  | Taktik menemukan bukti. `ct` adalah `CoreTerm` yang divalidasi kernel. |
| `Subgoals(g)` | Taktik menguraikan tujuan menjadi nol atau lebih subtujuan.    |
| `Unknown`     | Taktik tidak berlaku untuk tujuan ini. Coba yang berikutnya.   |
| `Failed(r)`   | Taktik berlaku tetapi tidak dapat melanjutkan. `r` adalah diagnostik. |

---

## 2. Menulis taktik {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // introspeksi; pancarkan Subgoals atau Closed
}
```

`meta fn` menandai fungsi tersebut sebagai meta-program tahap-1.
`@tactic` mendaftarkannya ke orkestrator pencarian bukti sehingga dapat
dialamatkan dengan namanya di dalam `proof by my_tactic`.

### 2.1 Introspeksi tujuan {#2-1-goal-introspection}

Sebuah `Goal` memiliki tiga pengakses:

```verum
// Sumber: `core/math/tactics.vr`.
public type Goal is {
    /// Proposisi yang akan dibuktikan.
    proposition: TacticProp,
    /// Hipotesis lokal dalam cakupan, dikunci berdasarkan nama.
    hypotheses:  List<Hypothesis>,
    /// Petunjuk tampilan opsional yang digunakan oleh mode interaktif.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="Blok ini tidak cocok dengan pustaka, di setiap bidang"}
Sebelumnya tertulis `prop: Proposition`, `hyps: List<Hypothesis>`, dan
`scope: ScopeInfo`. Nama yang dideklarasikan adalah `proposition`,
`hypotheses`, dan `label`; tipe yang dideklarasikan adalah `TacticProp`
(sebuah newtype di atas `Int`, bukan tipe jumlah `Proposition` yang kaya
seperti dijelaskan di bawah); dan **`ScopeInfo` tidak dideklarasikan di
mana pun** — baik di `core/` maupun di halaman ini — sehingga pembaca
yang menyalin blok tersebut memiliki bidang yang merujuk ke tipe yang
tidak ada. `Hypothesis` juga memiliki dua bidang (`name`, `hyp`), bukan
tiga, dan tidak ada `HypSource`.

Tipe jumlah `Proposition` yang ditampilkan di blok berikutnya adalah
SKETSA DESAIN dari tampilan proposisi yang lebih kaya, bukan tipe yang
saat ini dibawa oleh `Goal`. Bacalah sebagai bentuk yang menjadi arah
tujuan DSL; `TacticProp` adalah apa yang diterima taktik saat ini.
:::

`Proposition` adalah tampilan terdiskriminasi di atas `CoreTerm`:

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // kesamaan proposisional
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // jalur keluar
```

`@quote` mengangkat ekspresi Verum menjadi `CoreTerm`:

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` membangun `CoreTerm` yang merepresentasikan `expr`
dengan interpolasi `?{…}` yang disubstitusikan. `prop_eq` adalah pembantu
stdlib untuk kesamaan struktural pada `Proposition`.

### 2.2 Pemancaran subtujuan {#2-2-subgoal-emission}

Taktik struktural menguraikan tujuan:

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

Daftar subtujuan dikonsumsi oleh orkestrator; setiap subtujuan kemudian
dibuktikan oleh skrip taktik yang tersisa.

### 2.3 Komposisi {#2-3-composition}

Taktik dikomposisikan melalui kombinator:

```verum
// Coba setiap taktik secara bergiliran; keberhasilan pertama menang.
proof by first(refl_if_identical, split_conjunction, smt)

// Terapkan yang pertama, lalu terapkan yang kedua ke setiap subtujuan yang dihasilkan.
proof by split_conjunction; auto

// Terapkan sampai tidak ada kemajuan lebih lanjut.
proof by repeat(split_conjunction)

// Terapkan paling banyak N kali.
proof by repeat(n: 5, simp)
```

Kombinator itu sendiri merupakan taktik. Himpunan bawaan (lihat
[Pembuktian](./proofs.md) §"Combinators") dapat diperluas.

### 2.4 Penulisan ulang {#2-4-rewriting}

Taktik penulisan ulang menerapkan lema sebagai penulisan ulang dari kiri
ke kanan:

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Cari pernyataan lema.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Harapkan ia berupa kesamaan l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Temukan kemunculan lhs di tujuan; ganti dengan rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // tidak ada yang ditulis ulang
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

Bawaan `rewrite` Verum merupakan spesialisasi dari pola ini; varian
yang didefinisikan pengguna (satu arah, kedalaman terbatas, bersyarat)
mengikuti resep yang sama.

---

## 3. Kombinator taktik: aljabar {#3-tactic-combinators-the-algebra}

Orkestrator memperlakukan taktik sebagai nilai bertipe `Tactic` dengan
aljabar kecil:

```text
Tactic ::= atomic        -- sembarang @tactic meta fn
        |  Tactic ; Tactic     -- sekuens
        |  Tactic | Tactic     -- pilihan (keberhasilan pertama menang)
        |  repeat(Tactic)
        |  try(Tactic)         -- tidak pernah gagal; Unknown saat Failed
        |  all(Tactic)         -- terapkan ke setiap subtujuan
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → coba yang kedua
        |  fail(msg: Text)     -- tidak pernah berhasil
```

Dua belas hukum semantik berlaku. Semuanya tercantum satu kali, di
[katalog taktik](/id/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
yang dihasilkan dari `crates/verum_smt/src/tactic_laws.rs` — sumber
kebenaran tunggal yang dibaca oleh penyederhana, CLI
`verum tactic laws`, dan `verum_verification::tactic_combinator`.

Dua poin yang penting saat membaca taktik di sini:

- Elemen identitasnya adalah **`skip`**, bukan `ok`. `skip` adalah
  pengulangan 0-iterasi dari penyederhanaan identitas.
- Komposisi sekuensial dan `orelse` masing-masing membentuk monoid: `;`
  dengan identitas `skip`, `||` dengan identitas `fail`. Itulah yang
  memungkinkan orkestrator mengangkat prefiks umum dan meratakan rantai
  alternasi.

`tactic_laws::normalize()` adalah penulisan ulang titik tetap yang
menerapkan setiap hukum di `SIMPLIFIER_APPLIES`, dan setiap taktik
pengguna dinormalisasi melaluinya pada waktu kompilasi — sehingga yang
berjalan adalah bentuk kanoniknya, bukan apa yang Anda tulis.

---

## 4. Taktik stdlib {#4-stdlib-tactics}

Stdlib menyertakan beberapa keluarga taktik. Semuanya berada di dalam
`core.proof.tactics`:

| Keluarga              | Berkas                       | Tujuan                                       |
|-----------------------|------------------------------|----------------------------------------------|
| `basic`               | `basic.vr`                   | refl, assumption, intro, split, left, right. |
| `decision`            | `decision.vr`                | auto, smt, omega, ring, field, simp, blast.  |
| `structural`          | `structural.vr`              | exists, witness, case, induction.            |
| `cubical`             | `cubical.vr`                 | transport, path, glue, hcomp.                |
| `combinators`         | `combinators.vr`             | first, repeat, try, all, fail, orelse.       |
| `scaffolding`         | `scaffolding.vr`             | have, show, suffices, let, obtain, calc.     |
| `unfolding`           | `unfolding.vr`               | rewrite, unfold, reduce.                     |

Setiap berkas dapat ditinjau secara independen. Taktik yang ditulis
pengguna ditempatkan di cog pengguna; taktik yang layak menjadi "standar"
melalui proses RFC stdlib.

---

## 5. Taktik sadar-aksioma-kerangka-kerja {#5-framework-axiom-aware-tactics}

Suatu taktik dapat mengutip aksioma `@framework` sebagai langkah
penutupannya:

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Memancarkan teorema Baez-Dolan sebagai aksioma yang ditegaskan.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

Atribut `@framework` pada suatu taktik **diwarisi** oleh setiap teorema
yang ditutup oleh taktik tersebut — yaitu, setiap teorema yang diakhiri
dengan `proof by g2_symmetry` membawa dependensi kerangka kerja
`baez_dolan` di dalam sertifikatnya. `verum audit --framework-axioms
--cone <mod>` mendeteksinya secara otomatis.

Lihat [Aksioma kerangka kerja](./framework-axioms.md) untuk model
kepercayaannya.

---

## 6. Diagnostik {#6-diagnostics}

### 6.1 Diagnostik kegagalan taktik {#6-1-tactic-failure-diagnostic}

Ketika `Failed(reason)` merambat ke puncak, kesalahan build menyertakan
taktik yang gagal dan tujuan residualnya:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

"Suggested next tactics" adalah heuristik dari `tactic_heuristics.rs`;
heuristik tersebut tidak dijamin menutup tujuan — mereka hanyalah titik
awal bagi manusia.

### 6.2 Telemetri {#6-2-telemetry}

`verum smt-stats --tactics` merinci penggunaan per taktik:

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

Berguna untuk memutuskan taktik mana yang layak mendapat upaya optimasi
atau untuk melihat kapan penggunaan taktik baru menunjukkan adopsi yang
luas.

---

## 7. Memperluas orkestrator {#7-extending-the-orchestrator}

Untuk kasus langka ketika satu `@tactic meta fn` saja tidak cukup
(mis. pencarian multi-langkah terkoordinasi yang membutuhkan
backtracking), Anda dapat mendaftarkan **penyedia taktik** — fungsi meta
tahap-1 yang mendaftarkan beberapa taktik pada waktu kompilasi:

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

Penyedia berjalan selama fase inisialisasi pencarian bukti dan
pendaftarannya terlihat oleh skrip taktik berikutnya. Lihat
[Pemrograman meta → pentahapan](../language/meta/staging.md) untuk
semantik tahapan.

---

## 8. Menguji taktik {#8-testing-tactics}

Taktik dapat diuji seperti kode Verum lainnya:

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

Pengujian taktik berjalan pada tahap 1 (eksekusi meta) melalui `verum
test --meta`; pengujian ini tidak menghasilkan biner runtime.

---

## 9. Anti-pola {#9-anti-patterns}

Lima pola yang harus dihindari saat menulis taktik.

:::caution{title="Tidak ada linter yang menandai ini hari ini"}
Tidak ada bagian di `verum_smt` maupun `verum_verification` yang
memeriksa pohon taktik untuk bentuk-bentuk ini, dan `W501` tidak ada
dalam registri kode kesalahan mana pun. Setiap kemunculan string
tersebut di kompilator adalah komentar dok di satu berkas, dan ia
menamai peringatan fallback-gagal-lunak — diagnostik yang sama sekali
berbeda:

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — ketiganya adalah ///
```
Bacalah daftar ini sebagai panduan penulisan, bukan sebagai sesuatu
yang akan ditangkap oleh kompilator untuk Anda.
:::

1. **`repeat` tak terbatas tanpa pemeriksaan kemajuan** — `repeat(smt)`
   dapat berulang selamanya pada tujuan yang tidak diketahui. Selalu
   batasi dengan `repeat(n: 10, smt)` atau gunakan `try(repeat(smt))`.
2. **Taktik yang bergantung pada nama hipotesis absolut** — pengguna
   mengganti nama hipotesis; taktik gagal secara diam-diam. Gunakan
   `hyps.find(|h| h.ty == expected_ty)` sebagai gantinya.
3. **Efek samping dari `@tactic meta fn`** — fungsi meta harus murni
   menurut definisi; I/O atau mutasi apa pun merupakan pelanggaran
   pentahapan. Pemeriksa tahap menolak tubuh taktik yang tidak murni.
4. **Taktik tanpa diagnostik pada `Failed`** — selalu sertakan string
   alasan; "failed" saja tidak membantu.
5. **Atribut `@framework` tanpa sitasi** — sitasi kosong berarti batas
   kepercayaan tidak dapat dienumerasi; `verum audit` menandai ini
   sebagai regresi.

---

## 10. Primitif pemrograman meta {#10-meta-programming-primitives}

Tiga varian ekspresi-taktik pemrograman meta membentuk fondasi waktu
kompilasi untuk pembuatan skrip bukti bergaya Ltac2:

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

Tidak ada singkatan backtick: `` `(auto; simp) `` bukanlah token yang
dikenal lexer, dan `quote { … }` adalah bentuk yang didefinisikan oleh
tata bahasa dan digunakan oleh `core/` di 105 berkas.

`Quote(t)` mengembalikan nilai kelas-satu yang merepresentasikan `t`
*tanpa* mengeksekusinya. Handle tersebut dapat diteruskan sebagai
argumen ke taktik yang didefinisikan pengguna, dikomposisikan dengan
handle lain, atau dijalankan nanti melalui `Unquote`. Saat kompilasi,
node Quote dikompilasi menjadi kombinator `skip_strategy()` — efek
samping taktik bagian dalam tidak berjalan hingga Unquote yang cocok
dieksekusi.

Kontrak semantik: `Quote(t)` bersifat lembam terhadap `t`. Solver tidak
mengamati efek `t` hingga Unquote.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` menyambungkan taktik bagian dalam ke dalam konteks
pembuktian saat ini dan mengeksekusinya. Invarian perjalanan bolak-balik
`Unquote(Quote(t)) ≡ t` ditegakkan secara struktural — `compile_tactic`
mencocokkan pola `Unquote(Quote(_))` dan mengupas pembungkus
perantaranya, menghasilkan keluaran lapisan-kombinator yang identik
dengan mengompilasi `t` secara langsung.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` menangkap cuplikan ekspresi tujuan saat ini dan
mengembalikan handle yang dapat didestrukturisasi, diperiksa, atau
diteruskan oleh taktik meta ke taktik meta lain. Taktik berikutnya yang
memodifikasi tujuan tidak memperbarui cuplikan secara retroaktif — ia
adalah nilai, bukan tampilan.

---

## 11. Hukum aljabar dan normalisasi {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` menyediakan hukum aljabar yang dipatuhi setiap
kombinator + penyederhana titik tetap `normalize()` yang disalurkan
melalui `compile_tactic` pada jalur panas. Setiap taktik yang
dikompilasi sudah berada dalam bentuk kanonik saat mencapai eksekutor.

### 11.1 Hukum-hukumnya {#11-1-the-laws}

| Hukum | Pernyataan |
|-----|-----------|
| L1 Identitas kiri AndThen  | `skip ; t ≡ t` |
| L2 Identitas kanan AndThen | `t ; skip ≡ t` |
| L3 Asosiatif AndThen       | `(a;b);c ≡ a;(b;c)` (bentuk kanonik: berasosiasi kanan) |
| L4 Identitas kiri OrElse   | `fail \| t ≡ t` |
| L5 Identitas kanan OrElse  | `t \| fail ≡ t` |
| L7 Buka-nol Repeat         | `Repeat(t, 0) ≡ skip` |
| L8 Buka-satu Repeat        | `Repeat(t, 1) ≡ t` |
| L9 Idempoten OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Tidak** diterapkan: `t ; t ≡ t`. Efek samping jejak solver dapat
berbeda tiap pemanggilan, sehingga idempotensi AndThen tidak aman. L9
hanya berlaku pada daun Single di mana pemanggilan kedua tidak pernah
dapat berjalan dalam praktik (OrElse melakukan hubung-singkat saat
berhasil).

### 11.2 Mengapa normalisasi penting {#11-2-why-normalization-matters}

Taktik yang ditulis pengguna `Seq(GoalIntro, body)` sebelum perbaikan
dikompilasi menjadi `AndThen(skip, body)` dan eksekutor mengirimkan
langkah `skip` tanpa-operasi sebelum `body`. Dengan normalize yang
terhubung, setiap keluaran kompilasi berasosiasi kanan dengan identitas
skip/fail dihapus — bentuk yang dilihat eksekutor adalah bentuk yang
ditulis pengguna.

### 11.3 Elemen identitas {#11-3-identity-elements}

  * `skip()` — Repeat nol-iterasi dari Simplify (berhasil, tanpa efek)
  * `fail()` — `Single(Custom("fail"))` (selalu gagal)

`skip` dan `fail` sengaja memiliki bentuk yang berbeda karena keduanya
merupakan elemen penyerap untuk monoid yang *berbeda* (masing-masing
AndThen vs OrElse).

---

## 12. Tata letak pustaka taktik stdlib {#12-stdlib-tactic-library-layout}

Pustaka taktik standar diorganisasikan ke dalam tujuh berkas khusus
topik di bawah `core.proof.tactics`:

| Berkas | Taktik | Jumlah |
|------|---------|-------|
| `basic.vr`       | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr`  | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr`     | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr`  | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr`     | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr`        | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Total: 51 taktik yang dideklarasikan. `mount core.proof.tactics.*`
menarik seluruh pustaka; `mount core.proof.tactics.arithmetic.*` yang
khusus topik bersifat idiomatik ketika Anda hanya menginginkan suatu
subhimpunan.

---

## 13. Registri paket taktik {#13-tactic-package-registry}

Registri paket-taktik tingkat cog mengikat nama taktik pada lapisan
dependensi alih-alih lapisan intrinsik. Empat kelas konsumen:

  1. **stdlib** (cakupan `Stdlib`) — `core.proof.tactics.*`
  2. **proyek pengguna** (cakupan `Project`) — deklarasi `@tactic`
     lokal
  3. **cog terimpor** (cakupan `ImportedCog`) — paket taktik pihak
     ketiga
  4. **CLI verify** — pencarian nama untuk setiap referensi DSL

### 13.1 Pembayangan (shadowing) {#13-1-shadowing}

Urutan pencarian:

```
Project > ImportedCog (urutan pendaftaran) > Stdlib
```

Kecocokan pertama menang. Taktik lokal proyek selalu membayangi stdlib
atau cog terimpor dengan nama yang sama. Pembayangan bersifat eksplisit,
bukan kebetulan — dua cog terimpor yang sama-sama mendefinisikan `auto`
tidak saling bertabrakan; cog yang terdaftar lebih dulu menang secara
deterministik.

### 13.2 Pendaftaran ganda {#13-2-duplicate-registration}

Mendaftarkan `(package, name)` yang sama dua kali gagal dengan
`E701 duplicate_tactic_registration`. Mendaftarkan suatu paket di
bawah dua cakupan yang berbeda (mis. sekali sebagai `Project`, sekali
sebagai `Stdlib`) gagal dengan `E702 package_scope_conflict` — biasanya
merupakan bug penggabungan manifes.

---

## 14. Titik perluasan {#14-extension-points}

- **Paket taktik melalui manifes cog**: `cog add @math/ring-proofs`
  secara otomatis mengabelkan paket taktik terimpor ke dalam cakupan
  `ImportedCog`.
- **Sintesis taktik berbasis SyGuS**: strategi `synthesize` meluas dari
  sintesis tubuh fungsi hingga mengusulkan komposisi taktik secara utuh.
- **Quote/unquote untuk tipe dependen**: kuotasi saat ini mendukung
  proposisi dan term orde-pertama; kuotasi yang lebih kaya untuk term
  Π / Σ / Path adalah perluasan alaminya.
- **Pemrofilan taktik**: flamegraph per taktik dari eksekusi pembuktian,
  mengidentifikasi taktik mana yang mendominasi waktu pencarian bukti.

---

## 11. Lihat juga {#11-see-also}

- [Pembuktian](./proofs.md) — referensi taktik bawaan.
- [Kernel tepercaya](./trusted-kernel.md) — apa yang pada akhirnya
  dihasilkan oleh setiap taktik.
- [Aksioma kerangka kerja](./framework-axioms.md) — sistem tag
  kepercayaan yang diwarisi taktik.
- [Pemrograman meta](../language/meta/overview.md) — model eksekusi
  tahap-1 yang menjalankan taktik.
- [Referensi → taktik](../reference/tactics.md) — referensi sintaktik
  untuk blok `proof by …`.
