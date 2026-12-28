---
sidebar_position: 10
title: Katalog Taktik
description: Setiap taktik bawaan — tanda tangan, semantik, dan kapan menggunakan masing-masing.
locale: "id"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/id/docs/reference/tactics"
---

# Katalog Taktik {#tactic-catalogue}

Taktik adalah kata kerja dalam DSL bukti Verum. Sebuah taktik mentransformasi keadaan
bukti — nol atau lebih target terbuka, masing-masing dengan konteks hipotesis —
menjadi keadaan bukti yang baru. Sebuah `proof by T` berhasil ketika `T` membawa
keadaan bukti hingga nol target.

Halaman ini merupakan referensi bagi setiap taktik **bawaan**. Untuk sintaks
DSL, lihat [DSL Bukti](/id/docs/language/proof-dsl).

Tata bahasa:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Mulai cepat {#quick-start}

Selesaikan identitas aritmetika secara otomatis menggunakan `proof by auto` di dalam
deklarasi `theorem` bersama `fn main()` yang dapat dijalankan:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Taktik trivial {#trivial-tactics}

### `trivial` {#trivial}

Menyelesaikan target yang benar secara definisional: `true`, `0 <= 0`,
`forall x: Unit. x == ()`, dan kesamaan refleksif sederhana.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Menutup target jika target tersebut **persis sama** dengan salah satu hipotesis saat ini.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Menutup target apa pun jika hipotesis memuat kontradiksi logis
(mis. `h: False`, atau `a > b` bersama dengan `a <= b`).

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Taktik introduksi {#introduction-tactics}

### `intro` {#intro}

Memperkenalkan satu variabel atau hipotesis dari target:

- `forall x: T. P(x)` → `P(x)` dengan `x: T` dalam konteks.
- `P -> Q` → target menjadi `Q` dengan `h: P` dalam konteks.

```text
// Target: forall n: Int. n == n
proof {
    intro n;
    // Sekarang: n: Int, target: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Mengulangi `intro` hingga target tidak lagi berupa `forall` atau
implikasi. Langkah pembuka yang umum digunakan.

### `exact(term)` {#exact-term}

Menyediakan suku bukti yang persis — digunakan ketika pemanggil sudah memiliki saksi.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Menerapkan lemma atau hipotesis. Mencocokkan target terhadap kesimpulan
lemma; premis yang tersisa menjadi subtarget baru. Backend taktik
mensubstitusikan argumen terinferensi yang sama ke dalam kesimpulan dan setiap premis.
Hanya parameter lemma yang dideklarasikan yang dapat diinferensikan; nama fungsi dan predikat
tetap konstan. Argumen eksplisit mempertahankan struktur ekspresinya dan harus
sesuai dengan aritas yang dideklarasikan. Argumen tersebut tidak dapat digantikan oleh nilai
terinferensi lain demi mencocokkan target. Pengikat eksistensial bukan parameter lemma
yang dapat diinstansiasi secara universal.

```text
// Target: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Taktik penyederhanaan {#simplification-tactics}

### `simp` {#simp}

Penyederhana berbasis penulisan ulang (rewrite). Menerapkan himpunan lemma
penyederhanaan bawaan dan kesamaan dalam lingkup hingga mencapai titik tetap.

```text
proof by simp
```

`simp` adalah hal pertama yang dicoba untuk identitas aljabar, kontainer
trivial, dan lemma pustaka standar.

Verum tidak memiliki sintaks pemanggilan argumen bernama; untuk memasok lemma
tambahan ke penyederhanaan, gunakan `simp_with([lemma1, lemma2])`. Backend
taktik menolak `simp at hypothesis` hingga dapat memeriksa transformasi
hipotesis tersebut secara khusus; backend tidak menggantikan operasi yang
diminta dengan pembentangan (unfolding) atau penyederhanaan target.

### `unfold(name)` {#unfold-name}

Membentangkan definisi satu langkah. Berguna ketika `simp` menolak karena
opasitas:

```text
proof {
    unfold is_sorted;          // membentangkan predikat
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Menulis ulang target dari kiri ke kanan menggunakan kesamaan yang diberikan
(`rewrite` atau alias pendeknya `rw`). Untuk penulisan ulang dari kanan ke kiri
(terbalik), letakkan `<` sebelum suku kesamaan (`rewrite < eq`). Klausa
opsional `at hyp` menargetkan suatu hipotesis apabila didukung oleh backend
pembuktian:

```text
proof {
    rewrite add_comm(a, b);    // mengganti `a + b` dengan `b + a`
    rewrite < add_zero(a);     // arah terbalik
    simp
}
```

## Taktik aritmetika {#arithmetic-tactics}

### `omega` {#omega}

Prosedur keputusan untuk **aritmetika Presburger** — aritmetika integer
linear dengan +, −, perkalian-dengan-konstanta, <, ≤, =, ≠, dan kuantor.

Menyelesaikan:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

**Tidak** menyelesaikan target non-linear (`a * b == b * a` dapat gagal,
`a * a >= 0` gagal). Gunakan `ring` untuk kasus tersebut.

### `ring` {#ring}

Memutuskan kesamaan dalam gelanggang (ring) komutatif — identitas polinomial pada
`Int`, `Float`, `Rational`, dan gelanggang buatan pengguna.

```verum
proof by ring          // untuk (a + b)² = a² + 2ab + b²
```

### `field` {#field}

Seperti `ring` tetapi pada medan (field) — mengizinkan pembagian dengan nilai tak nol. Memerlukan
hipotesis bahwa penyebut tidak bernilai nol.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Taktik struktural {#structural-tactics}

### `induction(target)` {#induction-target}

Backend taktik warisan mendukung induksi integer bertanda. Taktik ini membuat
kewajiban pada nol, pada `k + 1` untuk `k` tak negatif, dan pada `k - 1` untuk
`k` tak positif. Prakondisi teorema disubstitusikan pada setiap target;
prakondisi tidak diberikan pada pendahulu yang tidak terkait.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Setiap kewajiban yang dihasilkan memerlukan sebuah cabang. Bukti cabang yang tertulis diperiksa
baik target aslinya dapat diputuskan secara otomatis maupun tidak. Sebuah `have` harus
dibuktikan dari konteks aktual yang dihasilkan; ia tidak dapat mengarang hipotesis
induksi. Pola konstruktor bernama, induksi struktural umum, induksi kuat,
dan induksi berdasar-baik (well-founded) memerlukan eliminator bertipe terperiksa yang
belum disediakan oleh backend ini, sehingga ditolak secara eksplisit.

### `cases(target)` {#cases-target}

Taktik bernama dapat memecah parameter Boolean atau hipotesis disjungtif.
Kasus terstruktur menggunakan pola literal bebas-pengikatan atau predikat eksplisit.
Kasus tersebut harus membuktikan cakupan guard dan menegakkan kesimpulan asli pada
setiap cabang. Pola pengikat dan konstruktor memerlukan bukti korespondensi
bertipe secara terpisah.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Pencarian struktural berat — mencoba `intro`, `cases`, `simp`,
`assumption`, dan himpunan terbatas penerapan lemma. Terbaik ketika
`auto` tidak cukup kuat tetapi target masih bersifat proposisional atau
berkuantor sederhana.

## Otomasi {#automation}

### `auto` {#auto}

Andalan utama. Mengomposisikan `intros`, `simp`, `assumption`, `omega`, dan
pencarian terbatas atas lemma dalam cakupan. Menjadi bawaan ketika tidak ada taktik yang
ditentukan oleh fungsi `@verify(formal)`.

`auto` tidak menerima **parameter apa pun** — `tactic auto() { auto }`. Tidak ada
pengaturan `depth`, `lemmas`, atau `timeout` untuk diteruskan, dan tidak ada bentuk pemanggilan
argumen bernama sama sekali dalam bahasa ini: `arg_list` pada `grammar/verum.ebnf` adalah
daftar ekspresi, sehingga `auto(depth = 8)` mem-parse `depth = 8` sebagai
penugasan dan gagal dengan `unbound variable: depth`.

Cara pustaka memvariasikan taktik adalah melalui **taktik terpisah**, bukan
kumpulan opsi — `simp()` di samping `simp_with(lemmas)`, `intro()` di samping
`intro_as(name)`, `destruct(var)` di samping `destruct_as(...)`. Untuk membawa
lemma tambahan ke dalam pencarian, sebutkan secara langsung:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Menyerahkan target ke lapisan SMT — satu adaptor tunggal atau portofolio,
yang dipilih oleh router. Lihat
[verification/smt-routing](/id/docs/verification/smt-routing).

```text
proof by smt
```

`smt` juga tidak menerima parameter — `tactic smt() { smt }`. Backend,
logika, dan batas waktu adalah keputusan router, bukan argumen pemanggilan; lihat
[verification/smt-routing](/id/docs/verification/smt-routing) untuk melihat apa yang
mengarahkannya.

## Teori tipe kubikal {#cubical-type-theory}

### `cubical` {#cubical}

Menyelesaikan kesamaan melalui penalaran kubikal: `transport`, `hcomp`, dan
hukum koherensi dalam teori tipe kubikal. Diperlukan untuk bukti yang melibatkan
lintasan `HottPath<T>(a, b)`.

Lihat [verification/cubical-hott](/id/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Teori kategori {#category-theory}

### `category_simp` {#categorysimp}

Menyederhanakan diagram komutatif dan identitas kategorikal. Mengenali
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, hukum funktor, hukum monad,
dan hukum adjungsi.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

Dideklarasikan di `core.math.tactics` sebagai `tactic category_law<C: Category>()`
(tanpa parameter nilai). Melakukan dispatch secara otomatis pada target
kategorikal — menerapkan hukum identitas, asosiatif, serta funktor/monad
tanpa menerima argumen nama hukum.

### `descent_check` {#descentcheck}

Memverifikasi bahwa suatu konstruksi di atas kategori peliput berkoherensi — digunakan
dalam konteks verifikasi teoretis-berkas (sheaf) dan teoretis-skema.

## Kombinator {#combinators}

### `;`  (pengurutan) {#sequencing}

Menjalankan taktik secara berurutan. Idiom umum:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

Jika `t` gagal (membiarkan target tidak berubah atau error), jalankan `t2` sebagai gantinya.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

Singkatan dari `try { t } else { trivial }` — tidak pernah gagal, bahkan jika `t`
tidak melakukan apa pun.

### `repeat { t }` dan `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` menerapkan `t` hingga berhenti membuat kemajuan
(`TacticExpr::Repeat(Heap<TacticExpr>)`). Bentuk berbatas `repeat(n) { t }`
dicadangkan dalam `grammar/verum.ebnf` dan belum diterima oleh
`verum_fast_parser` maupun evaluator taktik.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Mencoba setiap `t_i` secara berurutan; yang pertama berhasil akan menang. Jika semua
gagal, `first` gagal.

```text
proof by first {
    omega ;         // murah, sering berhasil
    ring ;
    smt             // pilihan terakhir yang berat
}
```

### `all_goals { t }` {#allgoals-t}

Menerapkan `t` ke setiap subtarget yang dihasilkan oleh taktik sebelumnya:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

Bentuk tak berindeks yang diimplementasikan menerapkan `t` ke target aktif. Pemilihan
berindeks di seluruh tumpukan target eksplisit tidak didukung oleh permukaan taktik ini;
jangan mengandalkan `focus(i)` untuk memilih cabang. Gunakan badan kasus terperiksa
eksplisit ketika cabang memerlukan bukti yang berbeda.

## Taktik buatan pengguna {#user-defined-tactics}

:::caution{title="Badan tactic di-parse tetapi tidak diperiksa"}

Resolusi nama dan pemeriksaan tipe tidak memasuki badan
`tactic`. Dua baris yang sama ditolak di dalam `fn` dan diterima
di dalam `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // diterima, rc=0
    let best: Int = "not an int";                 // diterima, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Hanya kerusakan sintaks yang ditangkap — parser memang memasuki badan taktik. Jadi
`verum check` yang bersih atas berkas yang berisi taktik tidak membuktikan apa pun tentang
apa yang dirujuk oleh badan taktik tersebut atau apakah tipenya selaras. Baca
badan taktik pada halaman ini sebagai ilustrasi bentuknya, dan jangan berharap
bantuan kompiler saat menulis taktik Anda sendiri.

:::

`tactic name<generics>(params) { body }` mendeklarasikan taktik yang
mengomposisikan taktik bawaan dan taktik buatan pengguna. Taktik bersifat polimorfik,
bertipe, dan terstruktur — dapat menerima parameter bertipe dengan nilai bawaan,
variabel tipe terbuka, dan membangun pencarian buktinya dengan `let`, `match`,
`if`, dan `fail` selain kombinator biasa.

### Bentuk minimal {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Taktik generik {#generic-tactics}

Taktik dapat diparameterisasi dengan tipe — sangat penting untuk menulis sekali
lalu menerapkannya pada setiap model dari suatu teori:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Argumen tipe diteruskan dengan tanda kurung sudut di titik pemanggilan:
`category_law<C>()`, `functor_law<F.Source>()`.

### Parameter bertipe {#typed-parameters}

Parameter menerima bentuk *kind* klasik (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`) maupun tipe konkret apa pun. Nilai bawaan
opsional diberikan dengan `= expr`:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle bukan fungsi meta yang terdaftar"}

`@llm_oracle` tidak terdaftar dalam `verum_ast::meta_fn::REGISTRY`. Pada posisi
ekspresi biasa, memanggil `@name(...)` yang tidak dikenal ditolak dengan
`error<E0410>: unknown meta-function`. Di dalam badan `tactic` (seperti
`core/math/tactics.vr`, yang menggunakan `TacticProp`), badan tersebut diurai
tanpa pemeriksaan tipe. Baca blok di atas sebagai bentuk yang dimaksudkan dari
taktik oracle; tabel jenis parameter di bawah ini tidak terpengaruh.
:::

| Jenis parameter | Makna                                                       |
|-----------------|-------------------------------------------------------------|
| `Expr`          | Ekspresi apa pun — diikat apa adanya, disubstitusikan ke dalam badan |
| `Type`          | Ekspresi tipe                                               |
| `Tactic`        | Taktik tingkat tinggi (taktik yang menerima taktik)         |
| `Hypothesis`    | Pengidentifikasi sederhana yang merujuk ke hipotesis dalam cakupan |
| `Int`           | Literal integer                                             |
| `Prop`          | Proposisi kelas satu                                        |
| *tipe apa pun*  | Parameter bertipe sembarang — `Float`, `List<T>`, `Maybe<U>`, …|

### Badan taktik terstruktur {#structured-tactic-bodies}

Badan taktik tidak hanya berupa urutan kombinator — mereka dapat mengalirkan
keadaan lokal dan bercabang berdasarkan nilai:

- `let name: T = expr;` — pengikatan lokal, analog dengan `let x ← …` monadik
  pada Lean. Nilai yang terikat tersedia untuk sisa urutan taktik.
- `match scrutinee { P => tactic, … }` — percabangan berbasis pola;
  setiap lengan adalah ekspresi taktik penuh.
- `if cond { t1 } else { t2 }` — eksekusi taktik kondisional.
- `fail("reason")` — membatalkan cabang bukti ini dengan diagnostik; diteruskan
  ke kombinator `try`/`first` penutup untuk pemulihan.

### Tata bahasa {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Lembar contekan: kapan menggunakan yang mana {#cheat-sheet-when-to-reach-for-which}

| Jenis target                                | Coba pertama    | Cadangan           |
|---------------------------------------------|-----------------|--------------------|
| Kesamaan trivial                            | `trivial`       | —                  |
| `H ⊢ H`                                     | `assumption`    | —                  |
| Aritmetika integer linear                   | `omega`         | `smt`              |
| Identitas polinomial                        | `ring`          | `field`, `smt`     |
| Induksi integer bertanda                    | `induction`     | `auto` pada setiap kewajiban yang dihasilkan |
| Pemecahan kasus sekali jalan                | `cases`         | `blast`            |
| Tulis ulang dengan lemma yang diketahui     | `rewrite`       | `simp_with([...])` |
| Bentangkan definisi bernama                 | `unfold`        | `simp`             |
| Tidak diketahui — teori SMT umum            | `smt`           | `auto`             |
| Lintasan kubikal / HoTT                     | `cubical`       | —                  |
| Hukum kategori / funktor / monad            | `category_simp` | `category_law`     |
| "Saya punya saksi"                          | `exact`         | `apply`            |
| "Eliminasi universal dan implikasi"         | `intros`        | `auto`             |
| Tidak tahu — biarkan mesin mencoba          | `auto`          | `smt`, `blast`     |

## Lihat juga {#see-also}

- **[DSL Bukti](/id/docs/language/proof-dsl)** — deklarasi teorema/lemma/aksioma,
  `calc`, bukti terstruktur.
- **[verification/smt-routing](/id/docs/verification/smt-routing)** — bagaimana
  `smt` memilih antara adaptor tunggal dan portofolio.
- **[verification/cubical-hott](/id/docs/verification/cubical-hott)** —
  taktik `cubical` secara mendalam.
- **[cookbook/calc-proofs](/id/docs/cookbook/calc-proofs)** — contoh
  rantai calc.
