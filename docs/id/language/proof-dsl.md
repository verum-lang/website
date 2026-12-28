---
sidebar_position: 27
title: DSL Pembuktian
description: "Teorema, lema, taktik, dan pembuktian kalkulatif dalam Verum."
locale: "id"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/id/docs/language/proof-dsl"
---

# DSL Pembuktian {#the-proof-dsl}

DSL pembuktian Verum adalah antarmuka tingkat bahasa untuk verifikasi
formal di luar tipe penyempurnaan dan klausa `ensures`. Fitur ini
memungkinkan Anda menyatakan dan membuktikan teorema secara langsung di
kode sumber, menulis taktik kustom, serta mengekstrak sertifikat yang
dapat diperiksa oleh mesin.

Halaman ini mendokumentasikan sintaks dan semantik dari `theorem`,
`lemma`, `axiom`, `corollary`, `tactic`, `calc`, serta pembuktian
terstruktur (`have`/`show`). Untuk katalog taktik, lihat
**[reference/tactics](/id/docs/reference/tactics)**. Untuk cara mesin
memilih backend, lihat
**[verification/smt-routing](/id/docs/verification/smt-routing)**.

:::caution{title="Badan tactic diurai tetapi tidak diperiksa"}

Resolusi nama dan pemeriksaan tipe tidak memasuki badan `tactic`. Dua
baris yang sama ditolak di dalam `fn` dan diterima di dalam `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Hanya kerusakan sintaks yang ditangkap — pengurai memang memasuki
badannya. Oleh karena itu, `verum check` yang bersih atas berkas yang
berisi taktik tidak menjamin apa pun tentang apa yang dirujuk oleh badan
taktik tersebut atau apakah tipe-tipenya selaras. Bacalah badan taktik di
halaman ini sebagai ilustrasi bentuknya, dan jangan mengharapkan
bantuan kompiler saat menulis taktik Anda sendiri.

:::

## Mulai cepat {#quick-start}

Nyatakan sebuah `theorem` dan `lemma` yang dibuktikan secara otomatis dengan `proof by auto`,
bersama `fn main()` yang dapat dijalankan untuk memeriksa identitas pada bilangan bulat konkret:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## Lima bentuk deklarasi {#five-declaration-forms}

### `theorem` — bentuk kanonis {#theorem-the-canonical-form}

Teorema adalah proposisi bernama yang disertai pembuktian.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- Daftar parameter menyediakan variabel-variabel yang dikuantifikasi secara universal.
- `requires` / `ensures` menyatakan prakondisi dan pascakondisi.
- Jika `: P` mengikuti satu atau beberapa klausa `ensures`, pembuktian harus menegakkan setiap pascakondisi dan `P` di bawah asumsi yang sama.
- Badan `proof` adalah term pembuktian — berupa ekspresi taktik, term
  eksplisit, atau blok terstruktur.

### `lemma` — hasil bantu {#lemma-auxiliary-results}

Secara sintaksis identik dengan `theorem`; ditujukan untuk pembantu yang
hanya digunakan di dalam pembuktian lain. Lema berpartisipasi dalam
pencarian taktik (`auto`, `blast`, `smt`) ketika namanya berada dalam cakupan.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — asumsi yang belum dibuktikan {#axiom-unproven-assumptions}

Sebuah `axiom` menyatakan proposisi tanpa pembuktian. Kompiler
menerimanya; strategi verifikasi **certified** menolak untuk berhenti
pada pembuktian yang secara transitif bergantung pada aksioma (sehingga
penggunaan aksioma terlihat dan diaudit).

Badan suatu aksioma adalah proposisi yang ditegaskannya — dikuantifikasi
secara universal atas parameter-parameternya. `ensures` adalah cara
kanonis untuk menuliskannya:

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  AND  0 + a == a  AND  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

Semantik:

| Klausa yang ada                 | Proposisi yang ditegaskan            |
|---------------------------------|--------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                        |
| `requires R` + `ensures E`      | `R → E`                              |
| `requires R₁, …, Rₖ` (lawas)    | `R₁ ∧ … ∧ Rₖ` (diperlakukan sebagai ensures) |
| Tidak ada keduanya              | `true`                               |

Gunakan secara hemat — setiap aksioma adalah celah dalam model kepercayaan.

#### Aksioma tingkat protokol {#protocol-level-axioms}

Aksioma dapat berada di dalam badan protokol. Aksioma tersebut menjadi
bagian dari **teori** protokol — setiap blok `implement` untuk protokol
tersebut membawa kewajiban pembuktian bagi setiap aksioma, menegakkan
pembacaan teoretis-model atas protokol:

> Sebuah blok `implement P for T` **adalah** model dari teori `P` jika
> dan hanya jika setiap aksioma dari `P` berlaku pada operasi konkret `T`.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

Selama verifikasi, setiap blok `implement P for T` menginstansiasi
masing-masing aksioma `P` terhadap operasi konkret `T` dan memeriksanya
secara fail-closed:

- Klausa eksplisit `proof <name> by <tactic>;` di dalam blok `implement`
  harus cocok dengan aksioma `P` yang dideklarasikan (nama yang tidak
  dikenal ditolak) dan menutup setiap subtujuan tanpa `admit`/`sorry`
  yang tidak diizinkan.
- Aksioma protokol tanpa klausa `proof` eksplisit diselesaikan secara
  otomatis oleh backend verifikasi (`auto`), membantah implementasi yang
  melanggar hukum dengan contoh penyangkal alih-alih menerimanya secara
  diam-diam.

### `corollary` — konsekuensi {#corollary-consequences}

Sebuah korolari menyatakan konsekuensi sebagai proposisi atau
pascakondisi eksplisit. Pembuktiannya menggunakan mekanisme terperiksa
yang sama dengan teorema atau lema; namanya sendiri tidak memperkenalkan
asumsi atau kebergantungan pada deklarasi lain.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — strategi pembuktian kustom {#tactic-custom-proof-strategies}

Taktik yang didefinisikan pengguna menggabungkan taktik-taktik yang ada
menjadi taktik baru:

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

Taktik bernama kemudian dapat muncul pada posisi `by` di mana saja:

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

Taktik bersifat **generik**, **bertipe**, dan **terstruktur**. Satu
deklarasi taktik dapat:

- membuka variabel tipe — `tactic category_law<C>() { … }`,
  dipanggil dengan `category_law<F.Source>()`;
- menerima parameter bertipe dengan nilai bawaan — `oracle(goal: Prop, confidence: Float = 0.9)`;
- menggunakan `let`, `match`, `if`/`else`, dan `fail` di dalam badan
  untuk komposisi monadik dan pencarian pembuktian berarah pola.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle bukan meta-fungsi kompiler terdaftar"}

Setiap `@name(...)` pada posisi ekspresi diperiksa terhadap otoritas tunggal
`verum_ast::meta_fn::REGISTRY` sebelum inferensi tipe. Karena
`@llm_oracle` bukan meta-fungsi kompiler terdaftar maupun deklarasi `meta`
dalam cakupan, memanggilnya dalam kode terperiksa langsung ditolak dengan

    error<E0410>: unknown meta-function `@llm_oracle`

alih-alih diberi tipe `Unit` atau diturunkan menjadi `nil` (pemanggilan ke
deklarasi `meta` lokal yang belum diekspansi juga ditolak dengan `error<E0441>`).
Di dalam badan `tactic`, pemeriksaan tipe tidak memasuki badan (sebagaimana dicatat
di atas), sehingga hanya peringatan `E0410` dari parser yang berlaku di sana. Di
`core/math/tactics.vr`, `tactic oracle` membawa `@verify(formal)` (bukan
gerbang fitur `@cfg`) sebagai taktik templat. Bacalah blok di atas sebagai
bentuk yang dimaksudkan dari sebuah taktik oracle, bukan kode yang dapat
dijalankan.
:::

Lihat **[reference/tactics — Taktik yang didefinisikan pengguna](/id/docs/reference/tactics#user-defined-tactics)**
untuk tata bahasa lengkap, tabel jenis parameter, dan referensi kombinator.

## Tiga bentuk badan bukti {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

Bentuk ringkas. Ekspresi taktik dapat berupa satu taktik, urutan
(`t1; t2`), atau kombinator apa pun.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

Metode terstruktur `proof by induction`, `proof by cases`, atau
`proof by contradiction` memiliki pembuktian cabangnya sendiri. Mengikuti
metode semacam itu dengan taktik tambahan akan ditolak: tidak ada
taktik susulan yang boleh dibuang. Letakkan bukti cabang di dalam
metode tersebut. Taktik eliminasi bernama tanpa blok kasus, seperti
`induction path; exact(base)`, tetap merupakan urutan taktik biasa;
dukungan bergantung pada backend pembuktian yang dipilih.

Sintaks pembuktian diperiksa tanpa membuang bukti yang diberikan.
Induksi kuat dan induksi berdasar-baik (*well-founded induction*)
mempertahankan identitas metodenya masing-masing; induksi berdasar-baik
mensyaratkan relasi `ordered_by`-nya. Backend taktik lawas menolak kedua
metode tersebut tanpa bukti eliminator terperiksa dan bukti keberdasaran-baik;
backend tersebut tidak menggantinya dengan induksi biasa. Nama metode yang
tidak dikenal ditolak. Badan metode atau term bersarang yang digunakan
sebagai langkah pembuktian terstruktur individual, pengubah `using`, serta
blok konfigurasi taktik yang tidak didukung juga ditolak. Gunakan
parameter teorema bertipe biasa untuk hipotesis bernama dan nyatakan
kesimpulan korolari secara eksplisit; `verum_fast_parser` menolak klausa
`given` dan `from` lawas (yang hanya tersisa di produksi `grammar/verum.ebnf`
yang lebih lama) dan menerima `proof by cases on <expr> { case ... }`.

Anotasi tipe pada pengikatan `let` pembuktian terstruktur dipertahankan
dalam pohon sintaks. Penyimpanan ini terpisah dari verifikasi: backend
taktik lawas menolak definisi lokal, ekstraksi saksi eksistensial, dan
operasi pengikatan pola karena tidak memeriksa cakupan, pengetipan, dan
keterdefinisiannya. Backend ini tidak boleh mengubah nilai terhitung
menjadi proposisi yang diasumsikan atau memperkenalkan persamaan tentang
nama bebas yang sudah ada.
[Profil bukti sumber](../tooling/proof-repl.md) menetapkan bentuk-bentuk
yang menghasilkan sertifikat terperiksa.

### `proof = term` {#proof-term}

Sebuah term pembuktian — ekspresi eksplisit dari tipe proposisi tersebut.
Digunakan ketika Anda sudah memiliki saksi konstruktif.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

Term pembuktian berinteroperasi dengan tipe dependen — badannya adalah
ekspresi biasa pada tingkat tipe.

### Pembuktian terstruktur — `proof { ... }` {#structured-proofs-proof}

Pembuktian langkah demi langkah yang mudah dibaca manusia dan menamai
fakta-fakta antara.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` memeriksa proposisi antara sebelum menambahkannya
  ke konteks. Justifikasi yang dihilangkan tidak memberikan hipotesis induksi.
- `show prop by ...` memeriksa proposisi yang dinyatakan; pembuktian yang
  melingkupinya juga harus menutup kesimpulannya sendiri.
- Taktik polos diperiksa terhadap tujuan aktif yang sebenarnya. Kegagalan
  adalah galat, meskipun taktik lain dapat membuktikan teorema tersebut.
- `obtain` diurai oleh parser, dan backend lawas menolaknya karena
  pengenalan saksi bercakupan tidak diperiksa.

### Cakupan kasus dan kewajiban induksi {#case-coverage-and-induction-obligations}

Kasus berpenjaga terlebih dahulu membuktikan bahwa penjaganya mencakup
konteks asli, lalu memeriksa kesimpulan asli di bawah setiap penjaga.
Penjaga pola dan penjaga `where` dikonjungsikan. Penjaga yang tumpang
tindih diizinkan; cakupan yang hilang tidak diizinkan.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

Untuk backend taktik lawas, induksi bilangan bulat menggunakan tiga
kewajiban: nol, langkah penerus nonnegatif, dan langkah pendahulu
nonpositif. Untuk teorema `H(n) → P(n)`, hipotesis langkahnya adalah
`H(n) → P(n)`; prakondisi diperiksa pada target aktual langkah tersebut.
Ini mencakup seluruh domain bilangan bulat matematis, termasuk nilai
negatif. Hal ini tidak menegakkan kesepadanan aritmetika mesin berlebar
tetap.

Kewajiban induksi yang dihasilkan menerima cabang wildcard secara berurutan.
Pola konstruktor bernama memerlukan bukti kesepadanan bertipe dan ditolak
oleh backend ini. Lihat [referensi taktik](/id/docs/reference/tactics#induction-target)
untuk contoh lengkap. Backend lawas melaporkan penyelesaian taktik/SMT,
bukan sertifikat kernel asli yang diputar ulang. Profil bukti sumber
mempertahankan fragmen yang didukung masing-masing serta persyaratan
pemutaran ulang independennya.

## Pembuktian kalkulatif — `calc` {#calculational-proofs-calc}

Rantai relasi, masing-masing berjustifikasi, berguna untuk manipulasi aljabar:

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

Relasinya dapat berupa salah satu dari `==`, `!=`, `<`, `<=`, `>`, `>=`.
Justifikasi setiap langkah mengumpankan taktik atau lema yang dinamai.

## Kombinator taktik {#tactic-combinators}

Tata bahasa taktik mendukung lima kombinator yang memungkinkan Anda
membangun strategi yang lebih besar:

| Kombinator                           | Arti                                                       |
|--------------------------------------|------------------------------------------------------------|
| `t1 ; t2`                            | Terapkan `t1`, lalu `t2` pada tujuan yang tersisa.         |
| `try { t } else { t2 }`              | Jalankan `t`; jika gagal, beralih ke `t2`.                 |
| `try { t }`                          | Jalankan `t`; jika gagal, jangan lakukan apa pun.          |
| `repeat { t }`                       | Terapkan `t` hingga gagal, atau `repeat(n) { t }` untuk terbatas. |
| `first { t1 ; t2 ; t3 }`             | Terapkan `t*` pertama yang berhasil.                       |
| `all_goals { t }`                    | Terapkan `t` pada setiap tujuan terbuka.                   |
| `focus(i) { t }`                     | Terapkan `t` hanya pada tujuan terbuka ke-*i*.             |

Contoh:

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## Katalog taktik bawaan {#built-in-tactic-catalogue}

Ringkasan singkat — lihat [reference/tactics](/id/docs/reference/tactics)
untuk tanda tangan dan contoh penyangkal.

| Kelompok       | Taktik                                                                  |
|----------------|-------------------------------------------------------------------------|
| Trivial        | `trivial`, `assumption`, `contradiction`                                |
| Pengenalan     | `intro`, `intros`, `exact`, `apply`                                     |
| Penyederhanaan | `simp`, `unfold`, `rewrite`                                             |
| Aritmetika     | `omega` (Presburger), `ring` (gelanggang komutatif), `field`            |
| Struktural     | `induction`, `cases`, `blast`                                           |
| Otomasi        | `auto`, `smt`                                                           |
| Kubikal        | `cubical`                                                               |
| Kategori       | `category_simp`, `category_law`, `descent_check`                        |

`auto` adalah pekerja utama — ia menggabungkan `simp`, `assumption`, dan
pencarian terbatas atas hipotesis serta lema yang ada dalam cakupan.

`smt` mengirim ke mesin SMT dengan backend mana pun yang memenangkan
**router kapabilitas** — lihat
[verification/smt-routing](/id/docs/verification/smt-routing).

## Interaksi dengan `@verify` {#interaction-with-verify}

Sebuah fungsi dengan `@verify(formal)` dan klausa `ensures` setara dengan
menghasilkan teorema anonim pada batas fungsi tersebut:

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

bagi verifikator, hal tersebut sama dengan:

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

Ketika `@verify(formal)` gagal, Anda dapat beralih ke bentuk `theorem`
eksplisit, menulis pembuktian terstruktur, dan mendiagnosis mengapa `auto`
tidak dapat menutup tujuan tersebut.

### Penempatan `@verify` pada teorema {#verify-placement-on-theorems}

Selain penempatan atribut-deklarasi sebelum `theorem`, sebuah atribut
juga dapat diletakkan **di antara daftar parameter dan klausa kontrak**
— ini adalah gaya penulisan yang digunakan oleh stdlib HoTT / ∞-topos:

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

Contoh ini berasal dari dalam modul konvolusi Day. Kontraknya memeriksa
bahwa pertukaran *presheaf* mempertahankan pegangan kategori-dasar yang
tersimpan.

Pengurai melampirkan atribut `@attr(args)` di tengah deklarasi ke daftar
atribut deklarasi bersama atribut awal, sehingga penerimaan verifikasi
menghormati rezim yang diminta secara identik pada kedua penempatan
(`formal | certified | runtime`).

## Kuantor {#quantifiers}

Ekspresi kuantor dapat muncul di mana saja ekspresi diharapkan — dalam
spesifikasi, penyempurnaan, dan argumen taktik.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

Ini adalah pernyataan yang diselesaikan oleh solver. Premis eksistensial
hanya menyediakan batasan yang dinyatakannya: keberadaan saksi nonnegatif
tidak menyiratkan keberadaan saksi di bawah batas atas sembarang. Kuantor
bertipe atau berpenjaga juga tidak dapat dihapus ketika backend
menginstansiasi sebuah lema.

Lihat [Kuantor](/id/docs/language/quantifiers) untuk tata bahasa lengkapnya.

## Batas kepercayaan dan sertifikat {#trust-boundaries-and-certificates}

Anotasi verifikasi meminta sebuah mode; anotasi tersebut bukanlah bukti
bahwa suatu pembuktian telah diperiksa. Penyelesaian solver, pemeriksaan
bukti asli, penerjemahan asing, dan kesepadanan dengan kode yang dapat
dieksekusi memiliki batas kepercayaan yang berbeda.

[Profil sumber asli](/id/docs/tooling/native-proof-replay) memeriksa
penilaian sumber yang didukung menggunakan kedua algoritma pemeriksa asli.
Profil logika mempertahankan tipe dependen dan bukti identitas; profil
fungsi-hingga menghubungkan badan fungsi yang didukung, pemanggilan pembantu,
dan kontrak. Setiap profil memiliki batas penerimaan eksplisit. Sintaks
yang tidak didukung dan sumber daya yang habis tidak dihitung sebagai
pernyataan yang terbukti. Pemutaran ulang Lean independen memberikan
pemeriksaan terpisah atas sertifikat yang didukung, bukan pembuktian atas
keseluruhan kompiler Rust.

Pengekspor proyek menolak target bukti asing karena tidak mempertahankan
pernyataan sumber bertipe yang lengkap. Tidak ada jalan pintas sertifikat
`verum check --export-proofs` yang didukung. Komponen perender yang
dipertahankan menjaga argumen eksplisit yang didukung dan menolak badan
bukti yang proposisi, pengikatan, atau instansiasi generiknya tidak dapat
diterjemahkan. Mekanisme cadangan atau kerangka yang belum selesai
bukanlah sertifikat. Lihat [Ekspor Bukti](/id/docs/verification/proof-export)
untuk arti artefak dan kondisi yang diperlukan bagi target bukti asing.

## Lihat juga {#see-also}

- **[reference/tactics](/id/docs/reference/tactics)** — katalog taktik.
- **[verification/gradual-verification](/id/docs/verification/gradual-verification)** — tangga verifikasi lengkap.
- **[verification/smt-routing](/id/docs/verification/smt-routing)** — cara adaptor solver dipilih.
- **[verification/proofs](/id/docs/verification/proofs)** — tutorial terapan.
- **[verification/cubical-hott](/id/docs/verification/cubical-hott)** — taktik
  kubikal dan tipe lintasan.
- **[language/quantifiers](/id/docs/language/quantifiers)** — `forall`, `exists`.
