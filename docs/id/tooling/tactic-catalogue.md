---
sidebar_position: 11
title: Katalog taktik
description: "Dokumentasi Verum: Katalog taktik."
locale: "id"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/id/docs/tooling/tactic-catalogue"
---

# `verum tactic` — Katalog kombinator taktik kelas industri {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

Halaman ini adalah referensi lengkap untuk sistem taktik Verum —
ditulis untuk pengembang yang belum pernah membuktikan teorema
sebelumnya. Kita mulai dari prinsip dasar (*apa* itu taktik? mengapa
kita membutuhkannya?), membangun model mental tumpukan tujuan, dan baru
kemudian menyelami 15 kombinator kanonis beserta hukum-hukum aljabarnya.

Pada akhirnya Anda akan mengetahui:

- Apa itu tujuan bukti (*proof goal*) dan bagaimana Verum
  merepresentasikannya.
- Mengapa bukti dibangun satu taktik pada satu waktu, dengan kernel
  memeriksa setiap langkah.
- 15 kombinator kanonis yang menyusun bukti Verum apa pun.
- 12 hukum aljabar yang digunakan penyederhana bukti untuk
  mengkanonisasi ekspresi taktik.
- Bagaimana `verum tactic list / explain / laws` menampilkan katalog
  secara terprogram.

Jika Anda sudah mengenal Coq / Lean / Isabelle, langsung saja lompat ke
**[15 kombinator kanonis](#the-15-canonical-combinators)**. Jika Anda
belum pernah menulis bukti, mulailah dari sini.

---

## Mulai cepat {#quick-start}

Tuntaskan dua teorema identitas aljabar dengan `proof by auto` di dalam modul
yang sama dengan `fn main()` yang dapat dijalankan:

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## Apa itu taktik? {#what-is-a-tactic}

Sebuah **teorema** adalah suatu klaim: "untuk setiap bilangan bulat
`x`, jika `x > 0` maka `succ(x) > 0`". Sebuah **bukti** adalah
konstruksi yang menjustifikasi klaim tersebut.

Dalam bahasa pemrograman tanpa dukungan pembuktian, klaim hanyalah
sebuah komentar. Di Verum, Anda menulis teorema berdampingan dengan
buktinya, dan **kernel** — inti kecil Verum yang tepercaya — menerima
bukti tersebut hanya jika setiap langkah inferensi valid. Ketika kernel
menerimanya, teorema tersebut menjadi bagian dari korpus selamanya dan
tidak ada suntingan di masa mendatang yang dapat meruntuhkannya.

Namun bagaimana Anda *membangun* bukti tersebut? Anda dapat menulis
seluruh suku bukti (*proof term*) dengan tangan — setiap pengikatan
variabel, setiap kenaikan tipe, setiap pemanggilan aturan kernel. Untuk
teorema satu baris hal ini baik-baik saja; untuk korpus nyata hal ini
mustahil ditulis. Sebuah teorema Verum yang tipikal menghasilkan
puluhan penerapan aturan kernel di balik layar.

Sebuah **taktik** adalah instruksi kecil yang mengatakan "jalankan
langkah bukti ini pada tujuan saat ini." Contoh:

- `intro` — "jika tujuannya adalah `forall x. P(x)`, perkenalkan `x`
  dan reduksi tujuan menjadi `P(x)`."
- `apply succ_pos` — "lema `succ_pos` membuktikan sesuatu yang
  kesimpulannya cocok dengan tujuan saya; gunakan lema itu."
- `auto` — "coba otomatisasi standar: penyederhanaan, refleksivitas,
  prosedur keputusan, dll."

Anda menulis bukti sebagai **urutan taktik**. Kernel menelusuri setiap
taktik, memverifikasi efeknya, dan menerima (tujuan diselesaikan) atau
menolak (pesan kesalahan memberi tahu apa yang salah). Anda tidak pernah
mengkonstruksi suku kernel secara langsung — taktiklah yang
melakukannya untuk Anda.

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // perkenalkan x dan hipotesis x > 0
        apply add_pos_pos        // succ(x) = x + 1; kedua penjumlah positif
        auto                     // selesaikan tujuan trivial yang tersisa
    };
```

Tiga taktik → teorema yang diterima kernel. Tanpa suku bukti mentah
yang terlihat.

---

## Model tumpukan tujuan {#the-goal-stack-model}

Ketika kernel mulai memeriksa sebuah bukti, kernel menyajikan kepada
Anda satu **tujuan**: teorema yang sedang Anda coba buktikan (klausa
`ensures` digabungkan dengan konteks lokal — variabel, hipotesis, lema
dalam cakupan).

Setiap taktik melakukan salah satu dari tiga hal:

1. **Menutup tujuan** — kernel menandai bukti selesai untuk tujuan ini.
   Tidak ada pekerjaan baru.
2. **Mengganti tujuan dengan tujuan yang lebih kecil** — mis. `intro`
   pada `P -> Q` mereduksi tujuan menjadi `Q` (dengan `P` dipindahkan ke
   dalam konteks hipotesis).
3. **Memecah tujuan menjadi beberapa tujuan** — mis. `split` pada
   `A ∧ B` menghasilkan dua tujuan: `A` dan `B`. Masing-masing harus
   diselesaikan secara terpisah.

Jadi pada saat mana pun status bukti Anda adalah **tumpukan tujuan
terbuka**. Badan bukti harus berakhir dengan tumpukan kosong. Jika
sebuah taktik menutup satu dari tiga tujuan, Anda masih memiliki dua
tujuan tersisa; taktik berikutnya beroperasi pada bagian paling atas
tumpukan.

Ini adalah fondasi dari **kombinator fokus** di bawah ini (`all_goals`,
`index_focus`, `named_focus`, `per_goal_split`): kombinator-kombinator
ini memungkinkan Anda mengarahkan perhatian ke seluruh tumpukan tujuan
terbuka, bukan hanya bagian paling atas.

---

## Apa arti "diperiksa kernel"? {#what-does-kernel-checked-mean}

Verum mengikuti **prinsip LCF**: hanya inti kecil (kernel) yang
dipercaya untuk mengkonstruksi suku bukti. Setiap taktik, betapapun
cerdasnya, pada akhirnya menghasilkan penerapan aturan kernel yang
diperiksa oleh kernel. Jika kernel menolak, taktik gagal — tidak ada
cara untuk memasukkan bukti palsu.

Artinya:

- Taktik buatan pengguna yang memiliki bug dapat gagal dengan jelas,
  tetapi tidak dapat menghasilkan teorema yang salah.
- Langkah bukti yang dihasilkan LLM (lihat **[Protokol taktik
  LLM](/id/docs/tooling/llm-tactic)**) diperiksa ulang oleh kernel;
  halusinasi LLM tidak dapat mencemari korpus.
- Otomatisasi yang salah konfigurasi (`auto` mengembalikan suku yang
  keliru) tertangkap di batas kernel, bukan setelah bukti disimpan.

Kernelnya kecil (kumpulan aturan inferensi tetap — 17 aturan pengetikan
dan konversi dalam `proof_checker` native portabel, 25 aturan teraudit
yang dimunculkan oleh `verum audit --kernel-rules`, serta 38 varian
bertipe dalam `verum_kernel::proof_tree::KernelRule`; lihat
**[Kernel tepercaya](/id/docs/verification/trusted-kernel)**). Segala sesuatu
yang Anda baca di halaman ini berada **di luar** kernel: taktik,
kombinator, penyederhana, pencarian bukti. Kernel tidak peduli taktik mana
yang menghasilkan sebuah suku; kernel hanya memeriksa bahwa suku tersebut
terbentuk dengan baik. Pemisahan inilah yang membuat batas kepercayaan Verum
tetap ketat.

---

## Mengapa kombinator? {#why-combinators}

Sekumpulan kecil taktik menangani tujuan individual, tetapi Anda perlu
menyusunnya: "lakukan ini, lalu itu"; "coba ini, jika gagal coba itu";
"ulangi ini sampai tujuan berhenti berubah"; "lakukan ini pada setiap
tujuan yang tersisa". Komposisi-komposisi inilah yang disebut
**kombinator**.

Verum menyediakan tepat 15 kombinator kanonis karena mereka mencakup
setiap pola komposisi tanpa tumpang tindih dan tanpa celah:

| Kebutuhan | Kombinator |
|---|---|
| jalankan dua taktik secara berurutan | `seq` (`a ; b`) |
| coba `a`; jika gagal, coba `b` | `orelse` (`a \|\| b`) |
| coba beberapa alternatif, ambil yang pertama berhasil | `first_of` (`first { … }`) |
| jalankan taktik hingga titik tetap | `repeat` |
| sama namun dibatasi oleh hitungan | `repeat_n` |
| coba taktik; jangan lakukan apa-apa jika gagal | `try` |
| berkomitmen untuk menutup tujuan sepenuhnya | `solve` |
| taktik yang selalu berhasil tanpa melakukan apa-apa | `skip` |
| taktik yang selalu gagal | `fail` |
| jalankan taktik pada setiap tujuan terbuka | `all_goals` |
| fokus pada tujuan terbuka ke-i | `index_focus` |
| fokus pada tujuan berdasarkan label | `named_focus` |
| bagi cabang satu-ke-satu ke seluruh tujuan terbuka | `per_goal_split` |
| perkenalkan fakta antara bergaya maju | `have` |
| terapkan lema dengan argumen eksplisit | `apply_with` |

Bersama-sama mereka membentuk aljabar kecil yang lengkap. Penyederhana
bukti menggunakan hukum aljabar di bawah untuk mengkanonisasi ekspresi
taktik sebelum kernel melihatnya — `skip ; t` menjadi `t`,
`(t || u) || v` menjadi `t || (u || v)`, dan seterusnya.

---

## Contoh lengkap dari awal hingga akhir {#end-to-end-worked-example}

Mari kita buktikan sebuah teorema dari nol hanya menggunakan kombinator
kanonis.

Klaimnya: **untuk setiap bilangan bulat x, jika x positif, maka x + 1
juga positif**.

```verum
mount core.proof.tactics.*;          // masukkan taktik standar ke dalam cakupan

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // Langkah 1: perkenalkan hipotesis `x > 0` ke dalam konteks
        // lokal sebagai hipotesis bernama `h`.
        intro h

        // Langkah 2: tulis ulang tujuan menggunakan aritmetika sederhana.
        // `linarith` adalah prosedur keputusan untuk aritmetika linear
        // atas bilangan bulat — ia melihat `h : x > 0` dan membuktikan
        // `x + 1 > 0`.
        linarith
    };
```

Dua taktik. Kernel menelusurinya:

- `intro h` — melihat `forall x. x > 0 -> x + 1 > 0` (tujuan yang telah
  dielaborasi); memperkenalkan `x` dan mengikat `x > 0` sebagai `h`;
  tujuan baru: `x + 1 > 0`.
- `linarith` — melihat tujuan `x + 1 > 0` dengan `h : x > 0` dalam
  cakupan; menjalankan prosedur keputusan aritmetika linear; menghasilkan
  bukti tertutup; tumpukan tujuan kini kosong.

Bukti selesai. Kernel mengeluarkan sertifikat, hash penutupan (*closure
hash*) dicatat (lihat **[Tembolok inkremental](/id/docs/tooling/incremental-cache)**),
dan teorema menjadi bagian permanen dari korpus.

Jika Anda menulis taktik yang salah — katakanlah
`apply some_nonsense_lemma` — kernel menghasilkan penolakan terstruktur
yang memberi tahu langkah mana yang gagal dan alasannya. Lihat
**[Perbaikan bukti](/id/docs/tooling/proof-repair)** untuk mesin saran
terstruktur yang mengubah penolakan tersebut menjadi perbaikan yang dapat
ditindaklanjuti.

---

## 15 kombinator kanonis {#the-15-canonical-combinators}

Katalog adalah **sumber kebenaran tunggal** untuk sistem taktik Verum.
Pelengkapan IDE, generator dokumentasi, penyederhana bukti, dan penguncian
bentuk CI semuanya membaca darinya. Subperintah `verum tactic`
menampilkan katalog ini secara terprogram.

### Kategori {#categories}

Ke-15 kombinator dikelompokkan ke dalam 5 kategori konseptual:

| Kategori | Anggota | Peran |
|---|---|---|
| **identity** | `skip`, `fail` | Elemen identitas untuk `seq` / `orelse` (kenetralan aljabar). |
| **composition** | `seq`, `orelse`, `first_of` | Menggabungkan beberapa taktik menjadi satu. |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | Mengendalikan alur evaluasi (perulangan, gagal-lunak, penjaga penyelesaian total). |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | Mengarahkan perhatian ke seluruh tumpukan tujuan terbuka. |
| **forward** | `have`, `apply_with` | Perantaian maju bergaya Lean / SSReflect. |

`verum tactic list --category <C>` menyaring berdasarkan kategori;
`verum tactic explain <name>` memberikan dokumen lengkap untuk satu
kombinator.

### Identitas {#identity}

#### `skip` {#skip}

Taktik identitas. Selalu berhasil, membiarkan status bukti tidak
berubah. Elemen identitas untuk `seq`: `skip ; t ≡ t ≡ t ; skip`.

Anda tidak akan pernah menulis `skip` secara mandiri, tetapi taktik ini
menjadi penopang penting dalam kombinator kondisional:

```verum
if has_hypothesis(h) { intro } else { skip }
```

Jika `h` berada dalam cakupan, `intro` dijalankan; jika tidak, ekspresi
kondisional menyusut menjadi tanpa-operasi (*no-op*).

#### `fail` {#fail}

Taktik yang selalu gagal. Elemen identitas untuk `orelse`:
`fail || t ≡ t`. Memaksa pengguna menyediakan cabang yang berhasil dalam
rantai di mana jatuh ke "tidak melakukan apa-apa" akan menjadi bug:

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      HARUS menutup tujuan; tanpa cadangan.
```

### Komposisi {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

Komposisi berurutan: jalankan `t1`, lalu jalankan `t2` pada setiap
subtujuan yang dihasilkan. Bersifat asosiatif; penyederhana
mengkanonisasi ke asosiasi kanan.

```verum
intro ; split ; auto
```

Ini menjalankan `intro`, lalu pada setiap tujuan terbuka menjalankan
`split`, lalu pada setiap tujuan yang dihasilkan menjalankan `auto`.

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

Pilihan: coba `primary`; jika gagal, coba `fallback`. Keberhasilan
pertama yang menang. Banyak digunakan dalam rantai pengiriman
(*dispatch chains*):

```verum
ring || nlinarith
```

`ring` cepat tetapi hanya menangani identitas gelanggang; `nlinarith`
lebih lambat tetapi lebih umum. Coba `ring` dulu; jika gagal, gunakan
cadangannya.

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

Pilihan keberhasilan pertama atas sebuah daftar. Setara dengan `orelse`
bersarang tetapi lebih mudah dibaca pada tiga alternatif atau lebih.
Bentuk tunggal menyusut: `first_of([t]) ≡ t`.

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// Juga menerima bentuk daftar dengan koma:
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### Kendali {#control}

#### `repeat` {#repeat}

Pengulangan tak terbatas. Berhenti pada titik tetap atau ketika badan
gagal / tidak membuat kemajuan. Terminasi dijamin oleh detektor
"tujuan-tidak-berubah" milik pengelola status bukti — taktik apa pun
yang tidak memajukan status akan menghentikan perulangan.

```text
repeat { simp ; rewrite_with(assoc) }
```

Ini terus menyederhanakan dan menulis ulang hingga suku menjadi stabil.

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

Pengulangan terbatas; menjalankan `body` paling banyak `count` kali.
Dua pintasan aljabar yang dimanfaatkan penyederhana:

- `repeat_n(0, t) ≡ skip` — nol iterasi tidak dapat melakukan pekerjaan
  apa pun, sehingga menyusut.
- `repeat_n(1, t) ≡ t` — iterasi tunggal hanyalah badannya; overhead
  perulangan hanya terlihat pada `n ≥ 2`.

#### `try` (`try { t }`) {#try-try-t}

Gagal-lunak (*soft-fail*). Menjalankan `body`; jika gagal, status bukti
tetap tidak berubah dan `try` tetap berhasil. Dielaborasi (*desugars*)
menjadi `t || skip`.

```verum
try { norm_num } ; auto
```

Jalankan `norm_num` jika berlaku; jika tidak, biarkan status apa adanya
dan lanjutkan. Berguna sebagai awalan "baik jika bisa".

#### `solve` (`solve { t }`) {#solve-solve-t}

**Penjaga penyelesaian total.** Menjalankan `body`; jika masih ada tujuan
yang tersisa terbuka, MENGGAGALKAN seluruh taktik. Ini adalah kontrak
terkuat yang dapat dideklarasikan oleh sebuah kombinator: ia berkomitmen
untuk menutup tujuan yang difokuskan sepenuhnya.

```verum
solve { intro ; auto }   // berkomitmen untuk menutup tujuan sepenuhnya
```

Hukum aljabar: `solve { skip } ≡ fail` kapan pun tujuan yang tersisa
tidak kosong. Gunakan `solve` di daun bukti tempat Anda mengharapkan
penyelesaian total — jika "otomatisasi" Anda secara keliru membiarkan
suatu tujuan tetap terbuka, `solve` memunculkannya alih-alih membiarkan
bukti setengah berhasil secara diam-diam.

### Fokus {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

Terapkan `body` ke setiap tujuan terbuka secara independen. Gagal jika
`body` gagal pada tujuan mana pun. Sering dipasangkan dengan taktik
percabangan:

```verum
split ; all_goals { auto }
```

Setelah `split` menghasilkan dua tujuan (`A` dan `B`),
`all_goals { auto }` menjalankan `auto` pada masing-masingnya.

`all_goals { skip } ≡ skip` — menerapkan `skip` ke setiap tujuan secara
operasional adalah tanpa-operasi.

#### `index_focus` (`i: t`) {#indexfocus-i-t}

Fokus pada tujuan ke-`i` (berbasis 1). Menjalankan `body` hanya pada
tujuan tersebut; tujuan lain dipertahankan untuk nanti.

```text
split ; 1: { auto } ; 2: { ring }
```

Setelah `split` menghasilkan dua tujuan, jalankan `auto` pada yang
pertama dan `ring` pada yang kedua.

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

Fokus pada tujuan berlabel `label`. Label tujuan berasal dari
pengenalan `intro_as` / `case`.

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

Ketika `destruct h` menghasilkan dua tujuan bernama (`left` dan
`right`), setiap penangan hanya berjalan pada cabangnya masing-masing.

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

Distribusikan cabang ke seluruh tujuan terbuka satu-ke-satu. Gagal jika
jumlah tujuan berbeda dari jumlah cabang — pencocokan ketat ini
disengaja: membuang cabang secara diam-diam ketika jumlah tujuan lebih
sedikit dari yang diharapkan akan menyembunyikan kesalahan logika.

```verum
split ; [ auto ; ring ]
```

Cabang pertama menangani tujuan pertama, cabang kedua menangani tujuan
kedua. Jika `split` menghasilkan tiga tujuan alih-alih dua, taktik
segera gagal.

### Maju {#forward}

Kombinator bergaya maju memperkenalkan fakta antara yang dapat dirujuk
oleh sisa bukti berdasarkan nama. Ini kontras dengan perantaian mundur
(`intro` / `apply`) yang bekerja mundur dari tujuan.

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

Pengenalan hipotesis bergaya maju. Membuktikan `T` melalui `proof`,
mengikatnya sebagai `h`, dan melanjutkan dengan tujuan awal.

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

Setelah ini, `h` adalah hipotesis yang dapat Anda rujuk nanti dalam
bukti. Gagal jika `proof` tidak menyelesaikan `T` — nama yang terikat
hanya masuk ke cakupan jika berhasil.

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

Penerapan lema dengan instansiasi eksplisit. Digunakan ketika inferensi
tipe tidak dapat memilih saksi (*witness*) yang tepat. Argumen
disubstitusikan ke dalam variabel tipe lema sesuai urutan deklarasi;
aritas yang tidak cocok segera gagal.

```text
apply add_comm with [a, b]
```

Setara secara konsep dengan `apply add_comm; instantiate(a);
instantiate(b)`, tetapi dalam satu baris.

---

## 12 hukum aljabar {#the-12-algebraic-laws}

Penyederhana bukti memanfaatkan identitas ini untuk mengkanonisasi
ekspresi taktik sebelum evaluasi. Memahaminya berguna saat Anda membaca
atau men-debug suku bukti — penyederhana mungkin telah menulis ulang apa
yang Anda tulis.

| Hukum | Pernyataan |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

Setiap hukum dipetakan ke kombinator yang berpartisipasi dalam skema
JSON di bawah ini.

:::note{title="Apa arti &quot;berlaku&quot; bagi hukum-hukum ini"}
Delapan dari dua belas hukum memiliki predikat khusus
(`check_andthen_left_identity` dan pasangannya di
`crates/verum_smt/src/tactic_laws.rs`) yang memutuskannya berdasarkan
kesamaan struktural pohon kombinator; empat lainnya dijalankan melalui
`normalize()`. Satu rangkaian uji unit mencakup semuanya pada taktik
primitif, dan dua di antaranya mengunci inventarisnya sendiri — bahwa
`SIMPLIFIER_APPLIES` memiliki tepat dua belas entri, dan bahwa setiap
hukum katalog muncul di dalamnya — sehingga suatu hukum tidak dapat
diam-diam menjadi sekadar dokumentasi.

Hukum-hukum tersebut diperiksa sebagai **identitas aturan tulis-ulang
pada aljabar kombinator**, yakni tingkat tempat penyederhana
mengkonsumsinya. Hukum-hukum ini belum diperiksa mesin sebagai
ekuivalensi semantik atas status bukti: kombinator taktik belum
memiliki korpus bukti di sisi Verum saat ini, dan `core/proof/tactics/`
tidak memuat `theorem`.
:::

---

## Antarmuka CLI {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

Mencetak setiap kombinator dalam katalog kanonis beserta ringkasan
semantik satu baris. Keluaran JSON mengirimkan skema yang stabil:

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

Tanpa `--category`, `count` selalu 15. Dengan `--category <C>`, `count`
adalah kardinalitas kategori tersebut. Kelima kategori berjumlah 15.

### `verum tactic explain <name>` {#verum-tactic-explain}

Dokumentasi lengkap untuk satu kombinator: tanda tangan, semantik,
contoh, hukum aljabar yang diikuti kombinator ini (dengan tampilan
`lhs ≡ rhs` dan alasannya), serta `doc_anchor` stabil yang digunakan
oleh generator dokumentasi.

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

Nama yang tidak dikenal menghasilkan kode keluar bukan nol:

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

12 hukum aljabar kanonis sebagai daftar terstruktur. Setiap hukum yang
dirujuk dari entri kombinator HARUS muncul dalam inventaris ini —
katalog adalah sumber kebenaran tunggal baik bagi generator dokumentasi
maupun penyederhana bukti.

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## Pohon mount pustaka standar {#standard-library-mount-tree}

Pustaka standar Verum menyediakan delapan modul khusus topik di bawah
`core.proof.tactics`. Setiap modul mengekspor deklarasi `tactic` yang
membungkus kombinator kanonis dalam nama-nama khusus domain:

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

`mount` glob membawa seluruh pustaka ke dalam cakupan:

```verum
mount core.proof.tactics.*;
```

Untuk setiap taktik yang dibungkus, kombinator dasarnya didokumentasikan
di halaman ini; untuk pembungkusnya sendiri, lihat referensi per modul di
bawah **[Referensi → taktik](/id/docs/reference/tactics)**.

---

## Menyusun kombinator Anda sendiri {#composing-your-own-combinators}

Taktik buatan pengguna yang dideklarasikan dengan `tactic` bersifat
kelas satu — mereka dapat menerima taktik lain sebagai argumen dan
memanggil kombinator mana pun dari katalog:

```verum
// Pintasan khusus domain: coba ring, lalu linarith, lalu auto.
tactic algebra_try() {
    first { ring; linarith; auto }
}

// Varian solve-or-fail dari auto.
tactic auto_solve() {
    solve { auto }
}

// Terapkan lema dengan hingga dua argumen yang disimpulkan.
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

Penyederhana menerapkan 12 hukum aljabar ke setiap ekspresi taktik
sebelum eksekusi, sehingga `algebra_try() ; skip` secara otomatis
menyusut menjadi `algebra_try()` saja.

---

## Penggunaan CI {#ci-usage}

Mengunci bentuk katalog adalah gerbang CI standar:

```bash
# Blokir commit masa depan yang menambah / menghapus kombinator tanpa
# memperbarui sisa rangkaian perkakas.
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

Ini menangkap kelas bug di mana antarmuka taktik berevolusi tanpa alur
penyederhana atau dokumentasi ikut diperbarui agar cocok.

---

## Ringkasan model mental {#mental-model-summary}

- Sebuah **taktik** adalah instruksi kecil untuk satu langkah bukti.
- Sebuah **badan bukti** adalah urutan taktik yang menelusuri tumpukan
  tujuan terbuka hingga kosong.
- **Kernel** memverifikasi setiap langkah; taktik di luar kernel tidak
  dapat mengkonstruksi teorema palsu.
- Sebuah **kombinator** menyusun taktik: pengurutan, pilihan, iterasi,
  fokus, perantaian maju.
- Verum menyediakan 15 kombinator kanonis dan 12 hukum aljabar,
  semuanya ditampilkan melalui `verum tactic`.
- Katalog adalah sumber kebenaran tunggal — IDE / dokumentasi /
  penyederhana / CI semuanya membaca darinya.

---

## Referensi silang {#cross-references}

- **[Verifikasi → DSL taktik](/id/docs/verification/tactic-dsl)** —
  sintaks permukaan dan semantik tingkat makro untuk *menulis* taktik
  kustom.
- **[Verifikasi → bukti](/id/docs/verification/proofs)** — tata bahasa
  badan bukti dan bagaimana taktik berhubungan dengan kernel.
- **[Referensi → taktik](/id/docs/reference/tactics)** — referensi
  per taktik lengkap untuk setiap `tactic` di `core.proof.tactics.*`.
- **[Generator makalah otomatis](/id/docs/tooling/auto-paper)** —
  menggunakan bidang `doc_anchor` untuk tautan hiper lintas format yang
  stabil.
- **[Penyusunan bukti](/id/docs/tooling/proof-drafting)** — ketika Anda
  macet pada suatu tujuan, tanyakan mesin saran taktik mana yang harus
  diterapkan berikutnya.
- **[Perbaikan bukti](/id/docs/tooling/proof-repair)** — ketika kernel
  menolak suatu taktik, mintalah mesin perbaikan untuk memberikan
  perbaikan terstruktur berperingkat.
- **[Protokol taktik LLM](/id/docs/tooling/llm-tactic)** — loop
  gagal-tertutup bergaya LCF yang memungkinkan LLM mengusulkan taktik
  tanpa mengompromikan batas kepercayaan kernel.
- **[Tembolok inkremental](/id/docs/tooling/incremental-cache)** —
  begitu bukti diterima, hash penutupannya ditembolokkan sehingga
  pemanggilan berikutnya melewati pemeriksaan ulang kernel.
