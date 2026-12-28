---
sidebar_position: 6
title: "DSL Taktik"
description: "Dokumentasi Verum: DSL Taktik."
locale: "id"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/id/docs/verification/tactic-dsl"
---

# DSL Taktik {#tactic-dsl}

> Taktik adalah strategi pembuktian terstruktur yang mengubah atau menutup
> suatu tujuan pembuktian (*proof goal*). DSL taktik Verum dibangun langsung ke
> dalam tata bahasa melalui kata kunci `tactic`, dikomposisikan melalui
> lapisan kombinator aljabar, dan menyediakan pustaka standar berisi 56 taktik
> di delapan modul bertopik khusus di bawah `core.proof.tactics`.

Taktik bawaan yang dijelaskan dalam [Bukti](./proofs.md) membentuk
primitif dari DSL ini; pustaka pengguna dan pustaka standar membangun
strategi tingkat lanjut di atas permukaan yang persis sama. Halaman ini membahas
deklarasi `tactic` kustom, tipe keadaan-bukti (*proof-state*), aljabar kombinator,
primitif pemrograman meta, serta tata letak pustaka standar.

:::note{title="Bentuk permukaan dan batas kepercayaan"}
Taktik kustom dideklarasikan dengan kata kunci `tactic` (`tactic
name(...) { ... }`), bukan sebagai atribut. Semua taktik — bawaan,
pustaka standar, maupun buatan pengguna — berada di luar basis komputasi
tepercaya (*trusted computing base*) Verum: setiap term bukti yang dibangun
oleh taktik akan diperiksa ulang oleh `verum_kernel`, dan taktik yang didukung
SMT tetap tunduk pada batas kepercayaan solver (`replay_smt_cert` mengembalikan
`Err(KernelError.UnsupportedSmtCertificate)` alih-alih menerima jejak solver
yang buram sebagai derivasi kernel).
:::

---

## Mulai cepat — taktik kustom dan teorema terverifikasi {#quick-start}

Deklarasikan kombinator taktik yang dapat digunakan ulang dengan kata kunci
`tactic` bersama teorema `@verify(formal)` yang dituntaskan oleh taktik
bawaan (`auto`, `omega`, `cases`, `refl`, `apply`):

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Jalankan `verum verify` untuk memeriksa tipe deklarasi taktik dan menuntaskan
teorema melalui solver serta kernel pembuktian:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Batasan ekspansi taktik saat ini"}
Deklarasi `tactic` buatan pengguna dapat diurai, diperiksa tipenya, dan
dikompilasi melalui `compile_tactic` / `tactic_laws::normalize()`. Pengiriman
pencarian bukti langsung atas taktik bernama kustom dari `proof by custom_tactic()`
masih sedang disambungkan ke dalam `verum verify`; gunakan taktik bawaan
(`auto`, `omega`, `cases`, `refl`, `apply`) untuk menuntaskan kewajiban secara
menyeluruh saat ini.
:::

---

### Contoh taktik yang dapat dijalankan {#runnable-tactic-example}

Jalankan berkas mandiri yang teoremanya ditutup oleh taktik bawaan `auto` bersama fungsi `main` yang dapat dieksekusi:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. Model eksekusi {#1-the-execution-model}

Sebuah taktik berjalan selama fase pencarian bukti dari `verum verify`,
setelah pemeriksa tipe mengelaborasi pernyataan teorema dan sebelum
validasi term bukti.

```mermaid
flowchart LR
    A["Pernyataan teorema<br/>AST terelaborasi"] --> B["Pengurai taktik<br/>TacticExpr"]
    B --> C["compile_tactic +<br/>tactic_laws::normalize"]
    C --> D["Eksekutor<br/>TacticCombinator"]
    D -->|subtujuan| D
    D -->|term bukti| E["Validasi kernel"]
    E --> F["Teorema diperiksa"]
```

Ekspresi taktik permukaan (`grammar/verum.ebnf` `tactic_expr`) diurai
menjadi `verum_ast::decl::TacticExpr` (berbeda dari representasi internal
`verum_smt::user_tactic::TacticExpr`), dikompilasi menjadi pohon
`TacticCombinator` melalui `compile_tactic`, dan dinormalisasi melalui
`verum_smt::tactic_laws::normalize()` sebelum dieksekusi.

Pada tingkat pustaka standar Verum (`core.math.tactics`), eksekusi taktik
dimodelkan melalui `ProofState` dan `TacticResult`:

| Varian | Semantik |
|---|---|
| `TacticResult.Success { remaining_goals }` | Taktik berhasil; daftar `remaining_goals` yang kosong menutup pembuktian, sedangkan entri tak kosong merepresentasikan subtujuan yang masih terbuka. |
| `TacticResult.Failure { reason }` | Taktik tidak dapat menutup atau memajukan tujuan; `reason` membawa teks diagnostik. |

---

## 2. Menulis taktik {#2-writing-a-tactic}

### 2.1 Tata bahasa deklarasi {#2-1-declaration-grammar}

Taktik kustom dideklarasikan dengan kata kunci `tactic` (`tactic_decl` di
`grammar/verum.ebnf`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // ikatan let, if/else, match, fail(...), dan ekspresi taktik
}
```

Parameter menerima jenis DSL taktik (`Expr`, `Type`, `Tactic`,
`Hypothesis`, `Int`, `Prop`) maupun tipe Verum konkret sembarang (seperti
`Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`), dengan nilai bawaan
opsional.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Taktik polimorfik berparameter dapat membatasi parameter tipe dan
mengomposisikan taktik bernama lainnya:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

Di dalam blok bukti teorema, panggil taktik kustom berdasarkan namanya (dengan
argumen tipe dan tanda kurung opsional):

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 Tipe keadaan bukti dan tujuan (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

Pustaka standar memaparkan model data keadaan bukti di
`core/math/tactics.vr`:

```verum
// Sumber: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

Fungsi pembantu di `core.math.tactics` memanipulasi `ProofState` secara
langsung:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — membangun
  keadaan bukti awal dari proposisi tingkat atas.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — menerapkan fungsi taktik pengubah keadaan.
- `all_solved(state: ProofState) -> Bool` — mengembalikan `true` ketika
  `state.goals` kosong.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — menambahkan hipotesis lokal di depan tujuan yang difokuskan.
- `close_goal(state: ProofState) -> ProofState` — membuang tujuan yang
  difokuskan setelah dituntaskan.

### 2.3 Alur kendali di dalam blok taktik {#2-3-control-flow-inside-tactic-blocks}

Isi blok taktik (`tactic_stmt` di `grammar/verum.ebnf`) mendukung
ikatan `let` lokal, rantai `if`/`else`, penyaluran `match`, dan pintu keluar
eksplisit `fail(expr)`:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle bukan meta-fungsi terdaftar"}
`@llm_oracle` tidak terdaftar di `verum_ast::meta_fn::REGISTRY`. Pada posisi
ekspresi biasa, pemanggilan `@name(...)` yang tidak dikenal ditolak dengan
`error<E0410>: unknown meta-function`. Di dalam badan `tactic`, badan tersebut
diurai tanpa pemeriksaan meta-fungsi posisi-ekspresi; baca blok di atas
sebagai bentuk yang dimaksudkan dari sebuah taktik oracle, bukan sebagai oracle
waktu jalan yang dapat dieksekusi.
:::

### 2.4 Komposisi dan kombinator {#2-4-composition-and-combinators}

Taktik dikomposisikan dengan kombinator blok dan daftar yang didefinisikan oleh
`grammar/verum.ebnf` (`tactic_expr`):

```verum
// Coba alternatif secara berurutan; keberhasilan pertama menang (bentuk blok menggunakan `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// Bentuk daftar menggunakan `,` di dalam tanda kurung siku.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Komposisi sekuensial: terapkan yang pertama, lalu terapkan yang kedua ke subtujuan.
tactic split_and_close() {
    split; auto
}

// Coba dengan cadangan eksplisit.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Ulangi hingga titik tetap (`repeat(n)` dicadangkan di grammar/verum.ebnf
// dan belum diterima oleh verum_fast_parser).
tactic simplify_loop() {
    repeat { simp }
}

// Terapkan ke setiap tujuan terbuka yang tersisa, atau fokuskan tujuan aktif (`focus(n)`
// dicadangkan di grammar/verum.ebnf dan belum diterima oleh verum_fast_parser).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Kombinator taktik: aljabar {#3-tactic-combinators-the-algebra}

Secara internal, `compile_tactic` menurunkan ekspresi taktik permukaan menjadi
pohon `TacticCombinator` (`Single`, `AndThen`, `OrElse`, `Repeat`,
`TryFor`, `WithParams`, `IfThenElse`, `ParOr`).

Dua belas hukum semantik mengatur kombinator-kombinator ini. Daftar lengkapnya
ada di [katalog taktik](/id/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
yang didukung oleh `crates/verum_smt/src/tactic_laws.rs` — sumber kebenaran
tunggal yang dibaca oleh penyederhana (*simplifier*), CLI `verum tactic laws`, dan
`verum_verification::tactic_combinator`.

Dua identitas aljabar sangatlah penting:

- Elemen identitas untuk komposisi sekuensial (`;`) adalah **`skip`**
  (pengulangan nol-iterasi dari `Simplify`: berhasil tanpa efek).
- Elemen identitas untuk alternasi (`|`) adalah **`fail`**
  (`Single(Custom("fail"))`: selalu gagal).

Komposisi sekuensial `(; , skip)` dan alternasi `(| , fail)` masing-masing
membentuk monoid, sehingga memungkinkan normalisasi kanonik tanpa mengubah
semantik pembuktian.

---

## 4. Hukum aljabar dan normalisasi {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` adalah penyederhana titik-tetap yang
dipanggil pada setiap keluaran `Ok` dari `compile_tactic`. Saat taktik yang
dikompilasi mencapai eksekutor, asosiasi kanan dan eliminasi identitas telah
selesai dijalankan.

### 4.1 Hukum penulisan ulang inti {#4-1-core-rewrite-laws}

| Hukum | Pernyataan |
|---|---|
| L1 Identitas kiri AndThen | `skip ; t ≡ t` |
| L2 Identitas kanan AndThen | `t ; skip ≡ t` |
| L3 Asosiatifitas AndThen | `(a ; b) ; c ≡ a ; (b ; c)` (bentuk kanonik berasosiasi kanan) |
| L4 Identitas kiri OrElse | `fail \| t ≡ t` |
| L5 Identitas kanan OrElse | `t \| fail ≡ t` |
| L6 Asosiatifitas OrElse | `(a \| b) \| c ≡ a \| (b \| c)` (bentuk kanonik berasosiasi kanan) |
| L7 Penguraian-nol Repeat | `Repeat(t, 0) ≡ skip` |
| L8 Penguraian-satu Repeat | `Repeat(t, 1) ≡ t` |
| L9 Idempoten-OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Tidak** disederhanakan: `t ; t ≡ t`. Efek samping jejak solver dan
penghitung statistik dapat berbeda antar pemanggilan berulang, sehingga
idempotensi AndThen sengaja dihilangkan. L9 hanya berlaku pada taktik daun
`Single` di mana hubungan singkat (*short-circuiting*) menjamin cabang kedua
tidak pernah dieksekusi jika cabang pertama berhasil.

### 4.2 Mengapa normalisasi penting {#4-2-why-normalization-matters}

Simpul pemrograman meta seperti `Quote` dan `GoalIntro` dikompilasi menjadi
langkah `skip` pada lapisan kombinator. Menjalankan `normalize()` di dalam
`compile_tactic` menghilangkan pembungkus `AndThen(skip, body)` yang berlebih
dan menghasilkan pohon kombinator kanonik yang deterministik sehingga taktik
yang ekuivalen secara struktural terbandingkan sama di seluruh paket.

---

## 5. Primitif pemrograman meta {#5-meta-programming-primitives}

Empat taktik meta pustaka standar berada di `core/proof/tactics/meta.vr`
dan memetakan ke varian `Quote`, `Unquote`, dan `GoalIntro` pada
`verum_smt::user_tactic::TacticExpr`:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` menangkap ekspresi taktik sebagai nilai kelas satu
tanpa mengeksekusinya. (Tidak ada singkatan backtick di lexer;
`quote { ... }` adalah bentuk tata bahasanya.) Saat kompilasi, `Quote(t)`
diturunkan menjadi `skip()` — efek taktik di dalamnya tidak dijalankan hingga
`unquote` yang cocok mengeksekusinya.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` menyisipkan taktik yang dikutip ke dalam konteks bukti
saat ini dan mengeksekusinya. Invarian perjalanan bolak-balik
`Unquote(Quote(t)) ≡ t` ditegakkan secara struktural oleh `compile_tactic`,
yang langsung mengupas pembungkus quote/unquote yang berlebihan.

### 5.3 `goal_intro` dan `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` mengambil cuplikan (*snapshot*) tujuan bukti saat ini ke dalam
handle lokal yang dapat diperiksa atau diteruskan ke taktik pembantu;
`hypotheses_intro` mengambil cuplikan daftar hipotesis lokal. Taktik berikutnya
yang mengubah keadaan bukti tidak secara retroaktif memutasi cuplikan sebelumnya.

---

## 6. Bukti dan taktik sadar-aksioma-kerangka-kerja {#6-framework-axiom-aware-tactics}

Tempatkan atribut `@framework(id, "citation")` pada deklarasi `axiom`,
`theorem`, `lemma`, atau `corollary` (`verum_fast_parser` saat ini
membuang atribut luar pada item `tactic`, dan
`verum audit --framework-axioms` memeriksa deklarasi `Theorem`, `Lemma`,
`Corollary`, dan `Axiom`):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

Pengidentifikasi kerangka kerja dalam `@framework(id, "citation")` adalah
pengidentifikasi tanpa tanda kutip (bukan literal string). Untuk memeriksa setiap
sitasi kerangka kerja di seluruh proyek dan melacak teorema mana yang bergantung
pada aksioma tertentu, jalankan:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Lihat [Aksioma kerangka kerja](./framework-axioms.md) untuk model kepercayaan
dan aturan sitasi.

---

## 7. Diagnostik dan pemrofilan {#7-diagnostics-and-profiling}

### 7.1 Diagnostik kegagalan taktik {#7-1-tactic-failure-diagnostics}

Ketika sebuah taktik gagal menutup tujuan, pemverifikasi melaporkan langkah
taktik yang gagal beserta tujuan residual dan hipotesis dalam cakupan:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Memrofilkan waktu verifikasi {#7-2-profiling-verification-time}

Gunakan `--profile-obligation` untuk memeriksa waktu verifikasi per kewajiban
(termasuk pembuktian teorema dan pemeriksaan kontrak) serta `verum smt-stats`
untuk statistik agregat solver dan per teori:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Pengemasan taktik modular {#8-modular-tactic-packaging}

Untuk berbagi keluarga taktik khusus domain di seluruh modul atau cog,
deklarasikan item `tactic` berparameter di dalam modul khusus dan ekspor
ulang dengan `public mount`:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

Modul hilir melakukan mount atas seluruh keluarga tersebut dengan
`mount my_cog.ring_tactics.*;`, persis seperti `core.proof.tactics`
mengekspor ulang delapan submodulnya.

---

## 9. Menguji taktik {#9-testing-tactics}

Uji fungsi pembantu keadaan bukti dengan fungsi `@test` standar dan uji
deklarasi `tactic` kustom pada deklarasi `theorem` yang representatif:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Jalankan uji unit dengan `verum test` (saring dengan `--filter`) dan
verifikasi teorema yang dituntaskan taktik dengan `verum verify`:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Pedoman penulisan {#10-authoring-guidelines}

Jaga agar taktik kustom tetap terprediksi dan mudah dipelihara dengan mengikuti
lima aturan praktis:

1. **Jaga perulangan `repeat`.** `repeat { smt }` tanpa batas dapat berputar
   tanpa henti pada tujuan yang tak dapat diputuskan; utamakan langkah
   penyederhanaan yang berhenti atau bungkus langkah yang dapat gagal dalam
   `try { ... } else { ... }` (perhatikan bahwa `repeat(n)` berbatas
   dicadangkan di EBNF dan belum diurai).
2. **Hindari nama hipotesis yang rapuh.** Pengguna mengganti nama ikatan lokal;
   utamakan taktik yang mencari berdasarkan bentuk proposisi (`assumption`,
   `contradiction`, `rewrite`) alih-alih menulis nama variabel lokal secara tetap.
3. **Jaga taktik tetap murni.** Taktik berjalan selama elaborasi dan pencarian
   bukti; jangan bergantung pada I/O eksternal atau status mutabel tersembunyi.
4. **Berikan alasan kegagalan yang jelas.** Saat memanggil `fail(...)`, sertakan
   prasyarat yang hilang atau bentuk tujuan yang tidak didukung agar pemanggil
   dapat menindaklanjuti diagnostiknya.
5. **Selalu kutip aksioma kerangka kerja.** Setiap penanda
   `@framework(id, "citation")` harus membawa string sitasi tak kosong; penanda
   yang cacat akan menggagalkan `verum audit --framework-axioms`.

---

## 11. Tata letak pustaka taktik stdlib {#11-stdlib-tactic-library-layout}

Pustaka taktik standar (`core/proof/tactics/`) disusun di **delapan** berkas
bertopik khusus yang mendeklarasikan **56** taktik (semuanya diekspor ulang
secara publik oleh `core/proof/tactics/mod.vr`):

| Berkas | Taktik | Jumlah |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Total: **56 taktik terdeklarasi** di **8 berkas**.
`mount core.proof.tactics.*;` membawa seluruh pustaka ke dalam cakupan;
impor bertopik khusus seperti `mount core.proof.tactics.arithmetic.*;` bersifat
idiomatis ketika hanya satu keluarga yang diperlukan.

Taktik aljabar, kategoris, dan HoTT khusus domain (`ring_law`,
`field_law`, `group_law`, `lattice_law`, `category_law`,
`category_simp`, `functor_law`, `cubical`, `descent_check`,
`topos_simp`, `homotopy`, `oracle`, `norm_num`, `decide`, `assumption`,
`contradiction`) juga tersedia di `core.math.tactics`.

---

## 12. Registri paket-taktik {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` mengikat nama taktik
pada lapisan ketergantungan cog alih-alih sebagai intrinsik kompiler yang
terkode keras. Registri ini melayani empat cakupan konsumen:

1. **Stdlib (cakupan `Stdlib`)** — `core.proof.tactics.*`.
2. **Proyek pengguna (cakupan `Project`)** — deklarasi `tactic` lokal di
   berkas `.vr` proyek saat ini.
3. **Cog yang diimpor (cakupan `ImportedCog`)** — paket taktik pihak ketiga
   yang ditambahkan ke manifes proyek (misalnya melalui
   `verum deps add <package>`).
4. **CLI Pemverifikasi** — resolusi nama untuk referensi taktik dalam skrip
   bukti.

### 12.1 Pembayangan (*Shadowing*) {#12-1-shadowing}

Pencarian menelusuri cakupan dalam urutan prioritas yang deterministik:

```text
Project > ImportedCog (urutan pendaftaran) > Stdlib
```

Kecocokan pertama menang. Taktik lokal proyek membayangi taktik cog yang
diimpor atau taktik stdlib dengan nama yang sama, dan di antara cog yang
diimpor, paket yang terdaftar lebih awal menang secara deterministik.

### 12.2 Pendaftaran ganda dan konflik cakupan {#12-2-duplicate-registration-and-scope-conflicts}

Mendaftarkan pasangan `(package, name)` yang sama dua kali mengembalikan
`E701 duplicate_tactic_registration`. Mendaftarkan sebuah paket di bawah dua
cakupan berbeda (misalnya sekali sebagai `Project` dan sekali sebagai `Stdlib`)
mengembalikan `E702 package_scope_conflict`.

---

## 13. Lihat juga {#13-see-also}

- [Bukti](./proofs.md) — taktik bawaan dan sintaks bukti terstruktur.
- [Perkakas → Katalog taktik](../tooling/tactic-catalogue.md) — 12 hukum
  kombinator aljabar dan subperintah CLI `verum tactic`.
- [Kernel tepercaya](./trusted-kernel.md) — aturan kernel yang memeriksa
  term bukti asli.
- [Aksioma kerangka kerja](./framework-axioms.md) — sitasi kepercayaan eksplisit
  yang diaudit di seluruh korpus.
- [Referensi → taktik](../reference/tactics.md) — referensi sintaktis untuk
  blok `proof by …`.
