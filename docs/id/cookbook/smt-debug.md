---
title: Men-debug kegagalan SMT
description: "Saat solver tidak dapat membuktikan kewajiban Anda — panduan diagnostik."
locale: "id"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/id/docs/cookbook/smt-debug"
---

# Men-debug kegagalan SMT {#debugging-smt-failures}

Anda menambahkan `@verify(formal)` ke sebuah fungsi, kompilator mengatakan bahwa
solver tidak dapat membuktikan pascakondisi, dan Anda tidak tahu alasannya. Halaman
ini adalah panduan penanganannya.

## Mulai cepat {#quick-start}

Bandingkan contoh penyangkal yang gagal dengan pascakondisi `@verify(formal)`
yang diperbaiki (`result >= 0`) dan terselesaikan dengan bersih di bawah SMT:

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### Empat status {#the-four-states}

| Jawaban solver | Arti | Langkah Anda |
|---|---|---|
| `unsat` | kewajiban bernilai benar | tidak ada — kompilasi berlanjut |
| `sat` + contoh penyangkal | **salah** — kewajiban dapat dilanggar | perbaiki kode atau perlemah kontrak |
| `unknown` | tidak dapat diputuskan tepat waktu / terlalu sulit | sederhanakan kewajiban |
| timeout | tidak selesai dalam `solver_timeout_ms` | sederhanakan atau naikkan anggaran waktu |

### Membaca contoh penyangkal {#read-the-counter-example}

`verum verify` mencetak laporan per fungsi alih-alih diagnostik yang
tertambat pada baris sumber. Misalnya, memverifikasi
`fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }` menghasilkan:

```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Tidak ada baris sumber atau penanda panah — contoh penyangkal berupa daftar datar
pengikatan di bawah `Counterexample:`, dan itu adalah masukan pelanggar *paling lemah*
yang ditemukan solver saat memeriksa fungsi secara simbolis, tidak selalu
berupa nilai yang terikat pada lokasi pemanggilan tertentu. Untuk kewajiban
bergaya `push`, Anda akan membaca bentuk yang sama, dengan bidang-bidang `self`
dan nilai yang didorong menggantikan `result`/`x`.

Sering kali contoh penyangkal mengungkap kasus tepi yang belum Anda
pertimbangkan (overflow, koleksi kosong, NaN).

### Flag diagnostik {#diagnostic-flags}

Minta pembukti (prover) untuk memaparkan apa yang dilakukannya:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

Setiap baris menyebutkan taktik, target yang dihadapinya, dan hasilnya; sebuah
`apply` juga melaporkan bagaimana lema diinstansiasi dan, saat terjadi
kegagalan, kedua sisi unifikasi. Ini membedakan dua kegagalan yang
tampak identik dari luar: target yang *sulit*, dan target yang
*tidak terkekang* karena predikatnya tidak pernah terefleksi.

Gunakan `verum verify --dump-smt <DIR>` untuk menyimpan kueri SMT-LIB yang dihasilkan guna
inspeksi luring dan `--check-smt-formula <FILE>` untuk memutar ulang satu kueri.

Ukur waktu tiap kewajiban:

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← slow
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### Panduan — "solver tidak dapat membuktikan kewajiban yang benar" {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. Apakah benar-benar bernilai benar? {#1-is-it-actually-true}

Jelas tetapi penting. Telusuri secara manual; tulis uji properti:

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

Jika uji properti menemukan contoh penyangkal, klaim tersebut salah.

#### 2. Invarian hilang {#2-missing-invariant}

Untuk perulangan: klausa `invariant` harus mengimplikasikan pascakondisi
ketika digabungkan dengan kondisi keluar. Kelalaian yang umum terjadi:

- Batas variabel perulangan (`0 <= i && i <= n`).
- Invarian akumulator (`sum == i * (i+1) / 2`).
- Invarian struktural (`xs.iter().take(i).all(|x| pred(x))`).

Tuliskan keadaan pasca-perulangan sebagai konjungsi; setiap konjung membutuhkan
dukungan eksplisit dari suatu invarian.

#### 3. `decreases` hilang {#3-missing-decreases}

Terminasi perulangan tidak dibuktikan secara otomatis untuk perulangan yang kompleks.
Berikan klausa `decreases measure;` secara eksplisit.

#### 4. Masalah kuantor {#4-quantifier-trouble}

`forall x: Int. P(x)` — tak terbatas — memaksa solver menyintesis
instansiasi. Beri batas:

```verum
forall i in 0..n. P(i)               // memiliki batas
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. Aritmetika nonlinier {#5-nonlinear-arithmetic}

Berbagai adaptor solver berbeda kekuatannya dalam aritmetika nonlinier. Perute
kapabilitas (capability router) sudah merutekan target nonlinier ke adaptor
terkuat yang tersedia, namun jika itu masih belum cukup, tingkatkan strateginya:

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)` menambahkan sintesis invarian yang lebih dalam di atas
portofolio SMT formal, dan `@verify(reliable)` melakukan pemeriksaan silang
putusan solver di berbagai adaptor. Jika tidak, berikan lema yang melinierkan
penalarannya.

#### 6. Fungsi pembantu tidak pernah terefleksi {#6-the-helper-never-reflected}

Jika predikat memanggil fungsi pembantu, fungsi pembantu tersebut harus memenuhi syarat untuk
refleksi (murni, ekspresi tunggal, berparameter). Jika tidak, solver
hanya melihat fungsi tak-terinterpretasi yang tidak dapat diuraikan — dan target
menjadi tidak terkekang, bukan sulit. Peringatan refleksi menyebutkan
simpul daun yang gagal.

Lihat [Fungsi logika](/id/docs/cookbook/logic-functions).

#### 7. Terlalu banyak kewajiban dalam satu fungsi {#7-too-many-obligations-in-one-function}

Pecah fungsi tersebut. Setiap kewajiban diselesaikan secara independen; target
yang lebih kecil lebih mudah diselesaikan.

### Panduan — "solver kehabisan waktu" {#playbook-solver-times-out}

1. **Naikkan anggaran waktu** (sementara, untuk melihat apakah ini masalah batas
   ketat):

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **Sederhanakan badan fungsi**. Ekstrak komputasi antara ke dalam
   fungsi pembantu dengan kontraknya sendiri. Pecah pascakondisi
   konjungtif.

3. **Tingkatkan strateginya**:

   ```verum
   @verify(thorough)    // portofolio SMT formal + pemeriksaan invarian penuh
   @verify(reliable)    // kesepakatan lintas-solver di berbagai adaptor
   @verify(certified)   // sertifikat bukti diperiksa ulang oleh kernel bukti
   ```

   Perute kapabilitas sudah merutekan target nonlinier / string /
   pencarian model hingga ke adaptor terkuat yang tersedia dan
   target LIA / bitvector / array ke adaptor paling ringan, sehingga Anda tidak
   perlu mengunci backend secara manual — meningkatkan strategi adalah tuas yang tepat.

4. **Berikan petunjuk induktif**:

   ```verum
   // Buktikan lema secara terpisah; gunakan di dalam bukti utama.
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **Gunakan `assume` hanya sebagai premis `unsafe` upaya terakhir** (utamakan
   `lemma` terbuktikan atau `assert(...)` terperiksa sebisa mungkin — `assume`
   yang salah merupakan perilaku tak terdefinisi pada waktu eksekusi):

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: invarian pemanggil menjamin `condition_that_holds` di sini.
   unsafe { assume(condition_that_holds); }
   // ... sisa fungsi ...
   ```

### Panduan — "contoh penyangkal tampak aneh" {#playbook-counter-example-is-weird}

"Aneh" biasanya berarti salah satu dari berikut:

- **Overflow bilangan bulat**: `Int` berukuran 64-bit; contoh penyangkal dapat
  melibatkan nilai di dekat `Int.MAX`. Tambahkan batas eksplisit.
- **NaN / tak hingga**: Bilangan floating-point mengizinkan NaN yang ≠ dengan segalanya.
  Gunakan penjaga `is_finite()`.
- **Koleksi kosong**: ukuran nol mematahkan banyak invarian. Tambahkan
  penyempurnaan `self.len() > 0` atau tangani kasus kosong.
- **Bidang hantu (ghost field)**: bidang yang nilainya tidak terkekang. Tambahkan
  invarian yang menautkannya ke keadaan yang dapat diamati.

### Panduan — "ketidaksepakatan solver" {#playbook-solver-disagreement}

Dengan `@verify(reliable)`, beberapa adaptor solver memeriksa kewajiban yang
sama dan harus sepakat. Jika dua adaptor mengembalikan putusan yang
bertentangan, itu berpotensi merupakan bug solver dan bukan cacat pada kode Anda.
Tindakan:

1. **Periksa kueri mentah dan jejak protokol** dengan
   `verum verify --dump-smt <DIR>` dan `verum verify --solver-protocol`.
2. **Periksa timeout** — terkadang `unknown` di bawah batas sumber daya
   muncul secara berbeda di seluruh adaptor.
3. **Laporkan bug** beserta reproducer minimal — baik ke Verum maupun
   ke pengelola solver hulu.

### Tips umum {#general-tips}

- **Mulai dari yang kecil**: verifikasi satu fungsi pendek secara penuh sebelum
  menambahkan `@verify(formal)` ke seluruh proyek.
- **Pembuktian inkremental**: buktikan sub-klaim sebagai `lemma` bernama yang
  dapat dipanggil dengan `apply` oleh teorema utama.
- **Kesadaran cache**: jika Anda hanya mengedit badan fungsi dan solver
  tiba-tiba mengeluh, coba `verum smt-stats --reset`.
- **Cetak info debug**: jalankan `VERUM_TRACE_PROOFS=1 verum verify <file>`
  untuk jejak pencarian taktik, `verum verify --solver-protocol <file>` untuk
  mencatat setiap perintah dan respons solver (`[→]` / `[←]`) di stderr, atau
  `verum verify --profile-obligation --function <name> <file>` untuk mengukur
  waktu tiap klausa kontrak pada satu fungsi.

### Lihat juga {#see-also}

- **[Verifikasi → Perutean SMT](/id/docs/verification/smt-routing)** —
  solver mana menangani apa.
- **[Verifikasi → Pembuktian](/id/docs/verification/proofs)** — ketika SMT
  tidak cukup, tulis sebuah bukti.
- **[Arsitektur → Pipeline verifikasi](/id/docs/architecture/verification-pipeline)**
  — arsitektur internal subsistem verifikasi SMT.
