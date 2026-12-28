---
sidebar_position: 3
title: "Verifikasi Bertahap"
description: "Tangga tiga belas strategi dari asersi runtime hingga sertifikat bukti yang divalidasi silang dan pemeriksaan koherensi."
locale: "id"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/id/docs/foundations/gradual-verification"
---

# Verifikasi Bertahap {#gradual-verification}

Verifikasi di Verum adalah sebuah **spektrum**, bukan sebuah mode. Satu program
umumnya membentang melintasi tiga belas strategi — `runtime` pada prototipe,
`formal` pada logika bisnis, `certified` pada satu halaman kode yang
harus benar atau roket akan jatuh dari langit.

Halaman ini menjelaskan tangga tersebut, semantiknya, biayanya, dan kapan harus
menaiki satu anak tangga.

## Mulai cepat {#quick-start}

Gabungkan tipe yang disempurnakan, pascasyarat fungsi yang diperiksa, dan teorema yang dituntaskan SMT dalam satu modul yang dapat dieksekusi:

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## Prinsip: maksud, bukan backend {#principle-intent-not-backend}

`@verify(...)` menerima sebuah **strategi**, bukan nama solver. Kompilator
mengirimkan kewajiban ke satu adaptor tunggal, portofolio, sintesis, atau pencarian taktik murni
melalui perute kapabilitasnya berdasarkan bentuk tujuan. Ketika versi mendatang
menambahkan backend yang lebih baik, anotasi Anda tidak berubah.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

Atribut `@verify(formal)` menyatakan "gunakan apa pun yang berhasil". Perute
memeriksa teori dari kewajiban tersebut — aritmetika bilangan bulat linear,
larik bebas-kuantor, bitvector — dan memilih adaptor yang sesuai.

Lihat [verification/smt-routing](/id/docs/verification/smt-routing) untuk
aturan pengiriman.

## Tiga belas strategi {#the-thirteen-strategies}

Enumerasi dari tata bahasa itu sendiri (`grammar/verum.ebnf`):

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**Maksud**: "periksa saat runtime".

- `assert`, `requires`, `ensures`, dan predikat penyempurnaan menjadi
  **panik runtime**.
- Tanpa SMT. Tanpa bukti statis.
- Biaya: nanodetik hingga mikrodetik per pemanggilan; pemeriksaan dieliminasi
  ketika `debug_assert` digunakan dan build berjenis rilis.
- Penggunaan: prototipe, kode eksploratif, kode jalur panas di mana invarian
  belum sepenuhnya diketahui.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures diperiksa saat runtime
}
```

### `static` {#static}

**Maksud**: "periksa apa yang mampu diperiksa sistem tipe".

- Aliran data: state mutable yang tidak terpakai, pembacaan yang belum diinisialisasi, pencocokan
  yang hilang.
- CBGR: tingkat referensi (lihat
  [language/cbgr](/id/docs/language/cbgr)).
- Pengetikan penyempurnaan ketika predikatnya asli-SMT dan dapat diputuskan (decidable).
- Tidak ada solver yang dijalankan untuk kewajiban non-trivial — kewajiban tersebut menjadi pemeriksaan
  runtime.
- Biaya: waktu kompilasi saja; aktifkan melalui `@verify(static)`,
  `[verify].default_strategy = "static"`, atau `verification = "static"`
  di dalam profil bangun.
- Penggunaan: di mana pun pemeriksaan statis kompilator sudah mencukupi.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // tidak perlu pemeriksaan pembagian-dengan-nol
}
```

### `formal` {#formal}

**Maksud**: "buktikan setiap kewajiban dengan mesin SMT".

- Semua tujuan yang dapat dilepaskan SMT dikirim ke solver.
- Solver berjalan dengan batas waktu yang dikonfigurasi (`[verify].solver_timeout_ms`
  secara bawaan bernilai 10 000 ms di `verum.toml`; `verum verify --timeout`
  secara bawaan bernilai 120 dtk di CLI).
- Tujuan yang tidak dapat dipenuhi (unsatisfiable) menjadi galat kompilasi beserta contoh-penyangkal.
- Biaya: 10 ms – 10 dtk per kewajiban.
- Penggunaan: logika bisnis, invarian domain, fungsi kritis pada
  layanan normal.
- Ini adalah **anak tangga awal yang direkomendasikan**. Anak tangga ini menangkap sebagian
  besar manfaat verifikasi tanpa memperlambat waktu kompilasi.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**Maksud**: "ini bukti taktik saya — periksa ulang".

Secara historis merupakan alias dari `formal`; kini merupakan strategi yang **berbeda**:

- Pengguna menyediakan blok taktik `proof { … }`; kernel tepercaya
  memeriksanya ulang.
- Waktu pengguna tak terbatas, hasil diperiksa secara mekanis; menerima induksi
  dan segala hal lain yang tidak dapat dijangkau SMT saja (ν = ω + 1 — anak tangga
  pertama yang mendominasi SMT murni).
- Penggunaan: teorema (berbeda dengan kontrak kode), apa pun yang membutuhkan
  induksi atau dekomposisi lemma.

### `fast` {#fast}

**Maksud**: "buktikan sebanyak mungkin secara cepat; turunkan sisanya ke
runtime".

- SMT dengan batas waktu ketat (`0.3×` dari `[verify].solver_timeout_ms` dasar).
- Kewajiban yang habis waktunya diturunkan secara diam-diam menjadi pemeriksaan runtime.
- Kompilator mencatat pewaktuan verifikasi dan perincian biaya (lihat
  `verum verify --profile --show-cost`).
- Biaya: 3× lebih cepat daripada `formal` saat kompilasi; nol biaya runtime
  tambahan untuk kewajiban yang terbukti, biaya kecil untuk yang diturunkan.
- Penggunaan: siklus pengembangan iteratif, CI pada branch, kode berkekritisan
  rendah di mana waktu build menjadi kendala utama.

Pertukaran (trade-off): Anda dapat menggabungkan kode yang seharusnya ditolak oleh strategi
yang lebih ketat. Jalankan `@verify(formal)` di main sebelum rilis.

### `complexity_typed` {#complexitytyped}

**Maksud**: "lepaskan kewajiban waktu-polinomial di dalam teori
aritmetika terbatas".

- Verifikasi aritmetika terbatas: kewajiban dirutekan melalui
  stratum `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0`
  yang dipilih pada tingkat pragma.
- Berada secara ketat di antara `fast` dan `formal` pada tangga (ν = 3).
- Anggaran CI ≤ 30 dtk; UNKNOWN diturunkan menjadi penerimaan konservatif, seperti
  `fast`.
- Penggunaan: kode yang sensitif terhadap kompleksitas di mana *batas sumber daya itu sendiri*
  merupakan bagian dari kontrak (jaminan waktu-polinomial, bukti kelayakan).

### `thorough` {#thorough}

**Maksud**: "kerahkan semuanya secara paralel".

- Memperlombakan adaptor solver yang tersedia dan strategi pencarian taktik secara paralel.
- Penutupan pertama yang berhasil menang.
- Strategi yang gagal dicoba ulang dengan taktik, himpunan lemma,
  dan heuristik yang berbeda.
- Mensyaratkan disiplin spesifikasi penuh: klausa `decreases`,
  `invariant`, `frame` wajib (ν = ω · 2).
- Biaya: 2× lebih lambat daripada `formal` pada waktu kompilasi; nol biaya runtime
  tambahan.
- Penggunaan: Tujuan sulit yang tidak dapat ditutup `formal`; modul yang sarat
  verifikasi; tahap pengetatan pra-rilis.

### `reliable` {#reliable}

**Maksud**: "dua solver independen harus sepakat".

Secara historis merupakan alias dari `thorough`; kini merupakan strategi yang **berbeda**:

- Menjalankan `thorough`, lalu menuntut agar **mesin verifikasi independen**
  mengembalikan UNSAT secara sepakat; ketidaksepakatan apa pun diturunkan menjadi UNKNOWN
  (ν = ω · 2 + 1).
- Biaya: ≈ 2× `thorough`.
- Penggunaan: hasil yang keandalannya akan dikutip — gerbang peninjauan,
  kehati-hatian terhadap bug solver, pemeriksaan silang sebelum `certified`.

### `certified` {#certified}

**Maksud**: mewajibkan bukti yang dapat diperiksa secara independen untuk suatu pernyataan persis.

Nama strategi saja tidak menyediakan bukti tersebut. Periksa jenis bukti aktual
dan hasil pemeriksa dalam laporan. Kesepakatan antar solver,
amplop sertifikat struktural, atau catatan asal-usul sumber bukanlah term bukti
asli. Tidak ada arsip sertifikat eksternal umum yang dipancarkan oleh
`verum check --export-proofs`.

[Profil pemutaran ulang bukti asli](/id/docs/tooling/native-proof-replay) menyediakan
jalur pemeriksaan konkret untuk penilaian yang diterimanya. Profil sumber persisnya
membedakan teorema logis dependen dari kontrak badan fungsi
berhingga. Pemutaran ulang yang berhasil menuntut pernyataan dan sertifikat aktual
lolos kedua algoritma asli di bawah fondasi dan batas yang dipilih.
Pernyataan yang tidak didukung dan kehabisan sumber daya merupakan kegagalan eksplisit.

[Ekspor bukti proyek eksternal](/id/docs/verification/proof-export) tetap
tidak tersedia hingga pernyataan sumber bertipe lengkap dan buktinya dapat dibawa
melalui terjemahan. Label verifikasi tidak menetapkan sertifikasi
regulasi atau kesesuaian antara sumber yang dibuktikan dan perilaku yang dapat dieksekusi.

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**Maksud**: "verifikasi bukan hanya klaimnya (α) tetapi juga koherensinya dengan
cerita runtime-nya (ε)".

Keluarga koherensi memeriksa dua artefak terhadap satu sama lain — sertifikat-α
statis dan sisi-ε (klaim perilaku-runtime yang
ditempelkan pada `@enact(epsilon = ...)`):

- **`coherent_static`** — sisi-α diverifikasi bergaya `certified`,
  sisi-ε dilepaskan melalui klaim-ε *simbolis*; tanpa monitor
  runtime. Polinomial; anggaran CI ≤ 60 dtk (ν = ω·2 + 3).
- **`coherent_runtime`** — sisi-α `certified`, sisi-ε diperiksa saat
  runtime melalui lapisan monitor-ε runtime (perhatikan bahwa
  `verum audit --coherent` saat ini melaporkan status tertunda selagi
  verifikasi kernel aturan koheren penuh dirampungkan).
  Terbatas-jejak; anggaran CI ≤ 5 mnt (ν = ω·2 + 4).
- **`coherent`** — bentuk ketat: **baik** artikulasi-α maupun
  koordinat-ε dilepaskan pada waktu kompilasi dan kernel
  memeriksa ulang kedua sertifikat. Eksponensial-tunggal; anggaran CI ≤ 30 mnt
  (ν = ω·2 + 5).

Didukung oleh mesin koherensi `verum_kernel::eps_mu` (lihat
[Actic dual](../verification/actic-dual.md) dan
[verifikasi bertahap di bagian verifikasi](../verification/gradual-verification.md)).
Penggunaan: korpus bukti dan kernel di mana klaim yang dibuktikan secara statis harus
terbukti cocok dengan semantik yang dapat dieksekusi, bukan sekadar berdampingan
dengannya.

### `synthesize` {#synthesize}

**Maksud**: "jangan periksa implementasi saya; hasilkan satu implementasi dari
spesifikasi".

- Memperlakukan spesifikasi sebagai masalah sintesis.
- Menghasilkan badan fungsi yang secara terbukti memenuhi
  `requires` / `ensures` / tanda tangan tipe yang diberikan.
- Berguna untuk kode aljabar sederhana, tabel pencarian, mesin state
  yang terlalu melelahkan untuk ditulis dengan tangan.
- Biaya: dibatasi kedalaman pencarian — 5× `formal` untuk kasus praktis.
- Penggunaan: pembangkitan boilerplate, masalah "saya tahu apa yang saya inginkan, bukan bagaimana
  mendapatkannya".

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // badan disintesis oleh kompilator
}
```

Mesin sintesis bersifat terbatas; tujuan sintesis yang kompleks (dengan
eksistensial atau rekursi) saat ini gagal. Lebih baik tulis kodenya
dan gunakan `formal` kecuali fungsinya benar-benar bersifat mekanis.

## Default tanpa anotasi `@verify` {#default-without-a-verify-annotation}

Fungsi tanpa anotasi mengikuti profil proyek aktif dan bawaan manifes:
profil `application` dan `systems` secara bawaan menggunakan **`runtime`**
baik di `dev` maupun `release`, sedangkan profil `research` secara bawaan
menggunakan **`formal`** (`dev` / `test`) dan **`certified`** (`release`).
Secara terpisah, `[verify].default_strategy` di `verum.toml` secara bawaan
bernilai **`"formal"`** (dengan `solver_timeout_ms = 10000`).

Untuk mengonfigurasi bawaan verifikasi seluruh proyek secara eksplisit:

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## Campuran yang realistis {#a-realistic-mixture}

```verum
// Jalur panas, dibuktikan secara agresif
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Logika domain; SMT dengan kekuatan penuh
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Kode biasa — mengikuti bawaan profil aktif
public fn format_duration(d: Duration) -> Text { ... }

// Kode prototipe; perhalus nanti
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

Setiap anotasi bersifat eksplisit. Pada waktu peninjauan Anda dapat memindai
label strategi dan bertanya "mengapa ini masih `runtime`?" atau "apakah ini
layak mendapat `certified`?".

## Menaiki tangga {#moving-up-the-ladder}

Promosi bersifat **mekanis**:

1. Mulai dari `runtime`. Tulis asersi. Uji.
2. Periksa `verum verify --profile --show-cost` (atau
   `verum verify --ladder`) — perintah ini melaporkan waktu per fungsi,
   perincian biaya, dan putusan strategi.
3. Beri anotasi pada invarian panas dengan tipe penyempurnaan atau klausa `ensures`.
4. Tingkatkan ke `@verify(formal)`; kompilator memancarkan kewajiban SMT.
5. Untuk irisan kritis, eskalasi ke `@verify(thorough)` atau
   `@verify(certified)`.

Pada setiap langkah **kodenya tidak berubah** — hanya jaminannya yang berubah.

## Ringkasan biaya {#costs-summary}

| Strategi       | Waktu kompilasi vs. garis dasar | Biaya runtime      |
|----------------|---------------------------------|--------------------|
| `runtime`      | sama                            | pemeriksaan panik per pemanggilan |
| `static`       | sama (garis dasar)              | nol                |
| `fast`         | +5-15% per fungsi               | sebagian pemeriksaan panik |
| `complexity_typed` | terbatas (≤ 30 dtk anggaran CI) | nol (UNKNOWN diturunkan seperti `fast`) |
| `formal`       | +20-50% per fungsi              | nol                |
| `proof`        | waktu taktik penulis; pemeriksaan ulang kernel cepat | nol |
| `thorough`     | +50-150% per fungsi             | nol                |
| `reliable`     | ≈2× `thorough` (dua solver)     | nol                |
| `certified`    | +200-500% per fungsi            | nol                |
| `coherent_static` | polinomial (≤ 60 dtk anggaran CI) | nol           |
| `coherent_runtime` | ≤ 5 mnt anggaran CI          | monitor-ε pada jalur terjejak |
| `coherent`     | kasus terburuk eksponensial-tunggal | nol            |
| `synthesize`   | +500%+ per fungsi               | nol                |

Relatif terhadap garis dasar tanpa verifikasi sama sekali. Angka nyata bergantung pada kompleksitas
tujuan; perkirakan mendekati 10× untuk proyek yang disetel dengan baik dan 100× pada
kasus patologis yang jarang terjadi.

## Apa yang *tidak* dimaksud dengan bertahap {#what-gradual-does-not-mean}

Verifikasi bertahap bukanlah "bayar lebih untuk mendapat lebih." Pelepasan SMT
**gratis saat runtime** — kewajiban yang terbukti dihapus seluruhnya.

Yang Anda bayar adalah waktu kompilasi dan biaya kognitif menulis
invarian. *Produknya* — biner — sering kali **lebih kecil** ketika
lebih banyak hal dibuktikan, karena pemeriksaan runtime yang redundan gugur.

Bertahap juga bukan **kesinambungan** kepercayaan: fungsi `runtime`
tidak dipercaya secara parsial oleh pemanggil `formal`. Anotasi `formal`
pemanggil sendiri berarti "buktikan kewajiban Anda"; jika sebagian berasal dari
terpanggil `runtime`, solver akan melihatnya sebagai aksioma — yang
ditandai dengan jelas dalam keluaran bukti dan dalam setiap sertifikat
`.vproof` yang dielaborasi (diperiksa ulang melalui `verum check-proof`).

## Interaksi dengan strategi `@verify` lintas batas pemanggilan {#interaction-with-verify-strategies-across-call-boundaries}

Ketika fungsi `@verify(formal)` memanggil fungsi `@verify(runtime)`:

- `ensures` milik terpanggil menjadi **asumsi waktu kompilasi** dalam
  konteks pemanggil.
- `requires` milik terpanggil tetap harus dilepaskan di titik pemanggilan
  (oleh strategi pemanggil).

Ini adalah satu-satunya tempat di mana strategi tidak bersifat aditif secara ketat — tetapi
itu adalah default yang tepat. Hal ini memungkinkan arsitektur "inti formal, cangkang runtime"
bekerja: fungsi cangkang menggunakan `runtime`, tidak membuktikan apa pun,
tetapi tanda tangannya memasok bukti bagi inti.

## Perkakas {#tooling}

- **`verum check`** — periksa tipe dan jalankan pemeriksaan statis di bawah
  konfigurasi aktif.
- **`verum check -Z verify.default_strategy=formal`** (atau
  **`verum build --verify formal`**) — timpa sementara strategi
  verifikasi bawaan dari CLI.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — laporkan
  waktu verifikasi per fungsi, perincian biaya, dan putusan tangga
  13-strategi (teruskan `--export <PATH>` untuk menyimpan JSON).
- **[Pemutaran ulang bukti asli](/id/docs/tooling/native-proof-replay)** — periksa
  penilaian asli yang tepat atau deklarasi sumber yang didukung di bawah profil
  eksplisit.

Lihat [tooling/cli](/id/docs/tooling/cli) untuk permukaan perintah lengkap.

## Lihat juga {#see-also}

- **[Prinsip Rekayasa](/id/docs/foundations/principles)** — prinsip 4.
- **[verification/gradual-verification](/id/docs/verification/gradual-verification)** —
  mekanika bagaimana strategi berkomposisi.
- **[verification/smt-routing](/id/docs/verification/smt-routing)** —
  bagaimana perute memilih backend.
- **[verification/proofs](/id/docs/verification/proofs)** — contoh kerja
  yang mempromosikan fungsi menaiki tangga.
- **[language/proof-dsl](/id/docs/language/proof-dsl)** — bukti tingkat
  teorema yang menopang strategi `formal` / `certified`.
