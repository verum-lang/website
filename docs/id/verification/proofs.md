---
sidebar_position: 5
title: Bukti
description: "Dokumentasi Verum: Bukti."
locale: "id"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/id/docs/verification/proofs"
---

# Bukti {#proofs}

Ketika SMT tidak dapat menyelesaikan sebuah kewajiban — karena teorinya
tidak dapat diputuskan (*undecidable*), struktur kuantornya sulit, atau
invarian memerlukan induksi — Anda menulis sebuah **term bukti** (*proof term*).

DSL bukti Verum terinspirasi oleh taktik Coq dan bukti mode-term (*term-mode*)
Lean, tetapi terintegrasi langsung ke dalam bahasa.

## Mulai cepat {#quick-start}

Deklarasikan dan selesaikan sebuah `theorem` dengan `proof by auto` di dalam berkas yang
sama dengan `fn main()` yang dapat dijalankan:

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## Teorema, lema, aksioma {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — bukti bernama yang digunakan dalam verifikasi lebih lanjut.
- **`lemma`** — pembantu lokal (sama seperti `theorem`, dengan visibilitas lebih rendah).
- **`axiom`** — asersi yang tidak diperiksa. Digunakan secara hemat.
- **`corollary`** — gula sintaksis untuk "mengikuti dari X".

## Memilih taktik {#choosing-a-tactic}

| Bentuk sasaran | Taktik yang disarankan | Contoh penggunaan |
|---|---|---|
| Aritmetika bilangan bulat linear / pertidaksamaan | `omega` | `a <= b => 2 * a <= 2 * b`, batas larik |
| Kesamaan gelanggang (*ring*) / polinomial | `ring` | `a * (b + c) == a * b + a * c` |
| Penyederhanaan aljabar & definisional | `simp` / `unfold` | Menguraikan definisi pembantu murni |
| Rekursi struktural pada daftar, pohon, bilangan asli | `induction x { ... }` | `reverse_reverse`, pelestarian panjang |
| Penalaran ekuasional langkah demi langkah | `calc { a == { by ... } b }` | Penurunan aljabar bertahap yang mudah dibaca |
| Logika orde-pertama umum / teori campuran | `auto` / `smt` | Menggabungkan pertidaksamaan, larik, dan lema |
| Membantah cabang yang mustahil | `contradiction` | Menuntaskan lengan `match` yang tidak terjangkau |

## Taktik {#tactics}

Produksi `tactic_name` pada tata bahasa mencantumkan nama-nama berikut:

### Prosedur keputusan {#decision-procedures}

| Taktik | Peran |
|--------|-------|
| `auto`    | mencoba SMT + prosedur keputusan umum |
| `smt`     | mengirim langsung ke perute kapabilitas |
| `simp`    | penulisan ulang penyederhanaan (*simplification rewriting*) |
| `ring`    | penulisan ulang aksioma gelanggang (untuk aritmetika) |
| `field`   | penulisan ulang aksioma lapangan (*field*) |
| `omega`   | aritmetika bilangan bulat / rasional linear |
| `blast`   | penutupan kongruensi agresif + penulisan ulang |
| `trivial` | menyelesaikan dengan refleksivitas / secara langsung |

### Struktur bukti {#proof-structure}

| Taktik | Peran |
|--------|-------|
| `assumption`    | menutup sasaran dari hipotesis yang ada dalam cakupan |
| `contradiction` | menurunkan kontradiksi (*false*) dari himpunan hipotesis |
| `induction x`   | induksi struktural pada `x` |
| `cases x`       | pemisahan kasus (*case-split*) pada `x` |
| `rewrite lemma` / `rewrite < lemma` | menulis ulang menggunakan sebuah lema (`<` opsional membalik arah; `at h` opsional menargetkan hipotesis; `rw` adalah singkatan) |
| `unfold name`   | membuka (*unfold*) sebuah definisi |
| `apply lemma`   | menerapkan lema bernama |
| `exact term`    | menutup dengan term yang diberikan |
| `intro` / `intros` | memperkenalkan hipotesis |

### Khusus Cubical / HoTT {#cubical-hott-specific}

| Taktik | Peran |
|--------|-------|
| `cubical`         | merutekan ke penormal kubikal (*cubical normaliser*) |
| `category_simp`   | penulisan ulang teori kategori |
| `category_law`    | menerapkan hukum kategori secara otomatis pada sasaran (`category_law<C>()`, tanpa argumen nama hukum) |
| `descent_check`   | memverifikasi properti bergaya *descent* |

### Kombinator {#combinators}

```
try { T } [else { T' }]      // coba T, beralih ke T' jika gagal
repeat { T }                 // terapkan T hingga titik tetap (repeat(n) berbatas dicadangkan dalam EBNF)
first { T1; T2; ... }        // coba alternatif secara berurutan, berhenti pada keberhasilan pertama
all_goals { T }              // terapkan T ke setiap sasaran yang tersisa
focus { T }                  // terapkan T ke sasaran yang difokuskan (focus(n) dicadangkan dalam EBNF)
```

### Kata kunci bukti terstruktur {#structured-proof-keywords}

```
have   h : T by ...          // memperkenalkan asumsi lokal beserta buktinya
show   goal                  // menegaskan apa yang sedang kita buktikan
suffices T by ...            // mereduksi hingga cukup menunjukkan T
obtain (a, b) from ex        // mendekonstruksi sebuah eksistensial
qed                          // menutup sasaran saat ini (terminal)
```

Taktik pengguna memperluas himpunan ini melalui kata kunci deklarasi `tactic`
(lihat **Ekstensibilitas taktik** di bawah).

## `calc` — penalaran ekuasional {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## Pemeriksaan mesin {#machine-checking}

Setiap term bukti — baik yang ditulis langsung, dihasilkan oleh taktik,
maupun dihasilkan dari sertifikat SMT — mencapai **`verum_kernel`**,
pemeriksa tepercaya bergaya LCF. Kernel memeriksa ulang term bukti tersebut
terhadap tipe yang dideklarasikannya menggunakan satu aturan pengetikan per
konstruktor `CoreTerm` — Var / Universe / Pi / Lam / App / Sigma / Pair /
Fst / Snd / PathTy / Refl / PathOver / HComp / Transport / Glue /
Refine / Quotient / QuotIntro / QuotElim / Inductive / Elim /
Axiom ditambah operator Diakrisis ε/α + modal + kohesif (∫ ⊣ ♭ ⊣ ♯).
Taksonomi aturan lengkapnya menyebutkan 38 aturan kernel bernama
(`KernelRule` di `proof_tree.rs::full_list()`); lihat
[kernel tepercaya](/id/docs/architecture/trusted-kernel) untuk daftar
lengkap dan batas penegakan pastinya (aturan `HComp` dan `Glue` bernama
saat ini mengembalikan `UnsupportedCubical`, dan `replay_smt_cert` memvalidasi
amplop sertifikat serta hash kewajiban sebelum mengembalikan
`Err(KernelError.UnsupportedSmtCertificate)` — sertifikat SMT tidak
dipercaya atau diputar ulang di dalam kernel). Pemutaran ulang bukti tertutup portabel
(`verum-native/1` dan `verum-native-funext/1` opsional) berjalan melalui
pemeriksa substitusi + NbE ganda milik `verum_proof`, dan teorema tingkat atas
eksak (termasuk hipotesis hukum dependen rank-2 khusus-meta
`fn<i: meta X>() -> E(...)` yang diinstansiasi melalui `law(j)`) dielaborasikan
melalui `verum_source_proof`.

Inilah sebabnya taktik berada *di luar* basis komputasi tepercaya Verum —
taktik yang bermasalah akan gagal membangun term bukti atau menghasilkan term
yang salah-tipe (*ill-typed*) yang ditolak oleh kernel; taktik tidak dapat
menyelundupkan teorema palsu melewati gerbang tersebut.

`@verify(certified)` selain itu menjalankan validasi silang melalui teknik
verifikasi ortogonal (via `solve_cross_validate` di
`verum_smt::portfolio_executor`) dan pemeriksaan pembentukan kernel. Sertifikat
bukti asli tertutup menggunakan format `.vproof` / `verum-native/1` yang
diperiksa ulang melalui `verum check-proof`. Perhatikan bahwa `verum export`
mendukung `typed-ir` dan `owl2-fs` serta menolak format asisten pembuktian
eksternal (Lean, Coq, Agda, Dedukti, Metamath) dengan kode keluar `106` sebelum
menulis berkas apa pun — lihat [Ekspor bukti](./proof-export.md). Lihat
**[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel)**
untuk himpunan aturan lengkapnya dan
**[Aksioma kerangka kerja](/id/docs/verification/framework-axioms)** untuk cara
hasil yang dipostulatkan diaudit di seluruh korpus.

## Bytecode pembawa bukti {#proof-carrying-bytecode}

Format VBC Verum secara opsional menyematkan sertifikat bukti bersama
bytecode (melalui `verum_smt::proof_carrying_code`). Konsumen modul
dapat:

- memverifikasi bukti secara independen (tanpa menjalankan ulang kompiler);
- mempercayai sertifikat dan melewati verifikasi;
- menolak modul jika sertifikat tidak valid.

Hal ini memungkinkan distribusi pustaka terverifikasi yang buktinya dapat
diaudit secara luring oleh konsumen.

## Membangun bukti dari bawah ke atas {#building-a-proof-bottom-up}

1. Mulai dengan `by auto` dan lihat sejauh mana SMT mampu menyelesaikannya.
2. Jika gagal, periksa contoh penyangkalnya (*counter-example*).
3. Perkenalkan lema (`have h: T by ...`) yang menguraikan masalah.
4. Lakukan induksi di bagian yang diperlukan.
5. Capai `qed`.

Alur kerja khas pengguna berpengalaman: 60% kewajiban selesai dengan `by auto`,
30% dengan `by induction X; auto`, dan 10% membutuhkan pekerjaan nyata.

## Pola umum {#common-patterns}

### Induksi struktural pada daftar {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### Analisis kasus pada tipe jumlah {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### Kontradiksi {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... turunkan kemustahilan dari cara len() didefinisikan
        qed
    }
}
```

## Ekstensibilitas taktik {#tactic-extensibility}

Pengguna dapat mendefinisikan taktik kustom yang dapat digunakan ulang dengan
kata kunci deklarasi `tactic` (`grammar/verum.ebnf` `tactic_decl`). Perhatikan
bahwa pengiriman pencarian bukti langsung untuk taktik bernama kustom dari
`proof by custom_tactic()` belum dihubungkan ke `verum verify` (lihat
[DSL Taktik](./tactic-dsl.md)):

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

Lihat **[DSL Taktik](./tactic-dsl.md)** untuk taktik berparameter, aljabar
kombinator, primitif pemrograman meta, dan pustaka taktik standar
(`core.proof.tactics`).

## Lihat juga {#see-also}

- **[Verifikasi bertahap](/id/docs/verification/gradual-verification)**
  — kapan perlu beralih ke bukti; pengiriman strategi dua lapis.
- **[Cubical & HoTT](/id/docs/verification/cubical-hott)** — teknik
  pembuktian untuk tipe lintasan (*path types*).
- **[Aksioma kerangka kerja](/id/docs/verification/framework-axioms)** —
  mempostulatkan hasil eksternal (Lurie HTT, Connes, Petz, …) dengan
  sitasi eksplisit, dikonsumsi oleh `apply` di dalam badan bukti.
- **[Arsitektur → integrasi SMT](/id/docs/architecture/smt-integration)**
  — cara taktik memanggil solver.
- **[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel)**
  — putaran pemeriksaan LCF yang memverifikasi ulang setiap term bukti yang
  dipancarkan oleh taktik; masing-masing dari 22 taktik tata bahasa berada di
  luar TCB karena pemeriksaan kernel adalah satu-satunya gerbang.
