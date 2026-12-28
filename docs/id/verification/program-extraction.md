---
sidebar_position: 14
title: "Ekstraksi program"
description: "Pengangkatan Curry-Howard bukti konstruktif menjadi kode yang dapat dijalankan (Verum / OCaml / Lean / Coq), dengan pembungkus pengikatan asli melalui realize=."
locale: "id"
canonicalId: "verification/program-extraction"
canonicalSha256: "2464196067b288f7"
slug: "/id/docs/verification/program-extraction"
---

# Ekstraksi program {#program-extraction}

`verum extract` menelusuri setiap penanda `@extract` / `@extract_witness` /
`@extract_contract` di proyek Anda dan memancarkan
**konten komputasional** dari setiap deklarasi yang ditandai sebagai kode
bahasa target yang dapat dijalankan. Perintah ini merupakan pelengkap operasional dari `verum
export` (yang mengekspor `typed-ir` dan `owl2-fs`, sekaligus menolak format
sertifikat asisten-pembuktian eksternal dengan kode keluar `106`; lihat
[Ekspor bukti](./proof-export.md)).

## Mulai cepat {#quick-start}

Ekstrak kode yang dapat dijalankan secara langsung dari fungsi murni yang terverifikasi
secara formal dengan kewajiban pembuktian yang dihapus saat waktu jalan:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. Landasan teoretis — korespondensi Curry-Howard {#1-theoretical-underpinning-the-curry-howard-correspondence}

Identifikasi mendasar dalam teori tipe antara *bukti* dengan
*program* adalah hal yang membuat ekstraksi masuk akal:

```text
                  Sisi logika                  Sisi komputasional
      ----------------------------       ------------------------------
      Proposisi           A              Tipe                      A
      Bukti dari A        a : A          Term bertipe A            a : A
      Implikasi           A → B          Tipe fungsi               A → B
      Konjungsi           A ∧ B          Tipe produk               A × B
      Disjungsi           A ∨ B          Tipe jumlah               A + B
      Kuantor universal   ∀ x:A. P(x)    Fungsi dependen      Π x:A. P(x)
      Kuantor eksistens.  ∃ x:A. P(x)    Pasangan dependen    Σ x:A. P(x)
      Negasi              ¬A             Fungsi ke ⊥               A → Empty
      Kesamaan (HoTT)     a = b          Tipe jalur                Path<A>(a,b)
      Penyempurnaan       {x:A | P(x)}   Sigma atas Bool      Σ x:A. P(x)
```

Dengan demikian, bukti dari `∀x. ∃y. P(x, y)` adalah fungsi yang, jika diberikan
sembarang `x`, menghasilkan baik sebuah `y` maupun bukti bahwa `P(x, y)` berlaku.
*Konten komputasionalnya* adalah fungsi `λ x → y` itu sendiri; selebihnya
adalah bukti milik pemverifikasi.

`verum extract` menandai jenis ekstraksi di dalam komentar tajuk yang
dipancarkan (`@extract` / `@extract_witness` / `@extract_contract`) dan
memancarkan kerangka untuk target yang Anda pilih. (Pada pemancar saat
ini, ketiga penanda menggunakan penurunan badan `emit_scaffold` yang sama
dan belum menyintesis asersi kontrak waktu jalan untuk `@extract_contract`
maupun mengekstrak badan bukti untuk `@extract_witness`.)

### Mengapa ini penting dalam praktik {#why-this-matters-in-practice}

- Kode yang dikirim ke produksi *sudah terbukti benar* di dalam
  pemverifikasi Verum. Ekstraksi bukanlah langkah pembuktian terpisah —
  ia adalah proyeksi term terverifikasi ke permukaan yang dapat
  dijalankan.
- Kode hasil ekstraksi tidak bergantung pada Verum saat waktu jalan; Anda
  dapat mengirimkannya ke lingkungan mana pun yang mengompilasi OCaml / Lean / Coq
  atau yang menjalankan Verum secara langsung.
- Permukaan kutu menyusut menjadi *penurun (lowerer)*, *kompilator target*,
  dan *waktu jalan* — tidak satu pun yang berada di dalam TCB bukti.

## 2. Tiga mode ekstraksi {#2-the-three-extraction-modes}

| Penanda | Apa yang dipancarkan | Penggunaan umum |
|--------|-------------------|-------------|
| `@extract` | badan deklarasi (inti murni yang diturunkan atau kerangka) | algoritma konkret dengan prakondisi/prakondisi-pasca terverifikasi |
| `@extract_witness` | ekspresi proposisi deklarasi (ditandai sebagai `@extract_witness` di tajuk) | spesifikasi eksistensi konstruktif |
| `@extract_contract` | badan deklarasi yang ditandai sebagai `@extract_contract` di tajuk (sintesis asersi kontrak waktu jalan belum dipancarkan) | deklarasi batas yang ditandai untuk pelestarian kontrak |

Setiap penanda menerima:

- **Target** posisional opsional: `verum` (bawaan), `ocaml`,
  `lean`, atau `coq`.
- Kata kunci **`realize="<fn_name>"`** opsional yang mendelegasikan ke
  fungsi asli tulisan tangan alih-alih menyintesis badannya.

Satu deklarasi dapat membawa beberapa penanda `@extract`; semua target
menulis ke satu direktori keluaran datar (`extracted/<decl>.<ext>`).

### 2.1 `@extract` — ekstraksi badan penuh {#2-1-extract-full-body-extraction}

Gunakan ketika fungsi atau teorema memiliki konten
komputasional yang bermakna yang Anda inginkan sebagai kode yang dapat dijalankan:

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

Setelah `verum extract`, `extracted/factorial.vr` memancarkan kerangka
target Verum. Untuk target non-Verum (`ocaml`, `lean`, `coq`),
`emit_scaffold` saat ini memancarkan kerangka unit berargumen-nol
(`let factorial () = …`, `def factorial : Unit := …`,
`Definition factorial := … .`) tanpa menurunkan daftar parameter maupun
tipe kembalian, sehingga deklarasi berparameter memerlukan penyambungan
parameter terlebih dahulu sebelum dikompilasi di bawah `dune`, `lake`,
atau `coqc`.

### 2.2 `@extract_witness` — ekstraksi saksi saja {#2-2-extractwitness-witness-only-extraction}

Gunakan untuk menandai teorema konstruktif bagi ekstraksi saksi. Pada
pemancar saat ini, `collect_extract_requests` menurunkan ekspresi
`proposition` teorema ke kerangka berargumen-nol yang ditandai dengan
`@extract_witness`, alih-alih menyintesis saksi yang dapat dijalankan dari
badan `proof`:

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

### 2.3 `@extract_contract` — ekstraksi pelestari kontrak {#2-3-extractcontract-contract-preserving-extraction}

Menandai deklarasi yang penyempurnaannya dimaksudkan untuk diperiksa pada
batas FFI atau batas bertipe lebih lemah:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Pada pemancar saat ini (`emit_scaffold`), `@extract_contract` mencatat
jenis penanda di dalam komentar tajuk berkas dan memancarkan kerangka
badan terendahkan yang sama seperti `@extract` — injeksi asersi waktu
jalan otomatis belum dihasilkan.

## 3. Target dan konvensi per target {#3-targets-and-per-target-conventions}

| Target | Ekstensi | Komentar | Sintaks blok | Bentuk modul |
|--------|-----------|---------|--------------|--------------|
| `verum` | `.vr` | `//` | `{ … }` | periksa ulang dengan `verum check` |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

Jalur keluaran bawaannya adalah `<project>/extracted/<decl-name>.<ext>`;
timpa dengan `--output <dir>`.

### 3.1 Matriks cakupan {#3-1-coverage-matrix}

Penurun OCaml / Lean / Coq bersifat *cakupan-parsial secara rancangan* —
mereka menerjemahkan inti fungsional murni secara idiomatik dan beralih ke
kerangka komentar metadata untuk bentuk di luar kosakata mereka.
Target `verum` bersifat struktural (tanda tangan + badan apa adanya) dan
mencakup semua yang diterima `verum check`.

| Konstruk | Verum | OCaml | Lean 4 | Coq |
|-----------|:-----:|:-----:|:------:|:---:|
| Literal (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| Variabel / jalur | ✓ | ✓ (diubah/mangled) | ✓ | ✓ |
| Operasi biner (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| Perbandingan (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| Bitwise (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / dll. | `&&&` / `\|\|\|` | ✗ (hanya prefiks) |
| Logika && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| Penggabungan `++` | ✓ | `@` | `++` | `++` |
| Uner `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| Pemanggilan fungsi | ✓ | ✓ | ✓ | ✓ |
| Pemanggilan metode `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| Akses bidang `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| Alur `\|>` | ✓ | ✓ (asli) | ✓ (asli) | `(f x)` (tulis ulang) |
| Tupel `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| TupleIndex `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| Indeks `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (perlu nilai bawaan) |
| NullCoalesce `a ?? b` | ✓ | match-on-Option | match-on-`some` | match-on-`Some` |
| Ekspresi match | ✓ | ✓ | ✓ | ✓ |
| Penutupan `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Penjaga cabang match | ✓ | ✗ | ✗ | ✗ |
| Penutupan dengan `async` / `move` / konteks | ✓ | ✗ | ✗ | ✗ |
| Metode generik dengan `<T>` | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| Mutasi, async, await | ✓ | ✗ | ✗ | ✗ |
| Pola rekaman / irisan / rentang | ✓ | ✗ | ✗ | ✗ |

Ketika sub-bentuk tidak didukung, penurun mengembalikan `None` dan
pemancar mundur ke komentar metadata yang berisi
sumber Verum asli untuk diterjemahkan secara manual:

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

Ini menjaga berkas tetap terbentuk baik secara struktural (dikompilasi sebagai stub)
tanpa memancarkan kode yang salah secara diam-diam.

### 3.2 Penyesuaian nama pengidentifikasi (mangling) {#3-2-identifier-mangling}

OCaml memiliki aturan pengidentifikasi yang lebih ketat daripada Verum:

- Pengidentifikasi Verum berupa alfanumerik + garis bawah — sudah valid
  di OCaml.
- Nama Verum yang diawali angka diberi awalan `_`
  (mis. `1foo` → `_1foo`).
- Karakter non-alfanumerik dalam nama buatan pengguna dipetakan ke `_`
  (mis. `plus.comm` → `plus_comm`).
- Nama pengikatan OCaml tingkat atas (`mangle_ocaml_ident`) memberi
  awalan `_` pada nama berawalan huruf besar ASCII dan mengubah huruf
  pertamanya menjadi huruf kecil (mis. `Foo` → `_foo`), sedangkan
  `ocaml_lower::mangle_ident` tingkat ekspresi mempertahankan konstruktor
  varian berawalan huruf besar.

Pemancar Lean dan Coq tidak melakukan mangling terhadap pengidentifikasi.

### 3.3 Pelolosan string {#3-3-string-escaping}

Konvensi tanda kutip dan pelolosan masing-masing target dihormati:

| Target | `"` | `\` | baris baru | non-ASCII |
|--------|-----|-----|---------|-----------|
| OCaml  | `\"` | `\\` | `\n` | lewat apa adanya (UTF-8) |
| Lean   | `\"` | `\\` | `\n` | lewat apa adanya (UTF-8) |
| Coq    | `""` | lewat apa adanya | lewat apa adanya | lewat apa adanya |


## 4. Direktif `realize="<fn_name>"` {#4-the-realize-directive}

`realize=` memintas jalur sintesis badan: alih-alih
menurunkan term bukti, pemancar menghasilkan pembungkus tipis yang
mendelegasikan ke fungsi asli bernama tersebut. Tanda tangan permukaan
terverifikasi tetap terjaga; badannya menjadi satu pemanggilan delegasi.

Ini adalah pola kanonik untuk mengikat spesifikasi terverifikasi
ke intrinsik waktu jalan, pembungkus syscall asing, atau primitif
SIMD/rakitan tulisan tangan — tanpa kehilangan tipe yang telah diperiksa
buktinya di perbatasan.

### 4.1 Kapan menggunakannya {#4-1-when-to-use-it}

- Bukti menangkap *kontrak* suatu primitif yang sudah
  ada di waktu jalan lain (libc, OpenSSL, intrinsik perangkat keras).
- Badan Verum adalah penampung (placeholder) atau pseudokode yang bukan
  jalur waktu jalan yang dimaksud.
- Anda ingin pemverifikasi menegakkan penyempurnaan di situs pemanggilan
  tetapi komputasi aktualnya harus mengenai implementasi yang disetel manual.

### 4.2 Bentuk pembungkus per target {#4-2-per-target-wrapper-shapes}

| Target | Pembungkus |
|--------|---------|
| Verum  | `@extracted public fn name(...) { native_fn() }` |
| OCaml  | `let name () = native_fn ()` |
| Lean   | `def name : Unit := native_fn ()` |
| Coq    | `Definition name := native_fn tt.` |

### 4.3 Contoh kerja — pengikatan `realize` asli {#4-3-worked-example-x25519-binding}

```verum
// Contoh ilustrasi pengikatan `@extract(ocaml, realize = ...)` untuk
// pembungkus perkalian skalar X25519 (di dalam stdlib,
// `core/security/ecc/x25519.vr` mengikat secara langsung melalui
// `@intrinsic("verum.x25519.scalar_mult")` alih-alih `@extract`).
// Meneruskan `ocaml` secara eksplisit memilih keluaran `.ml`;
// menghilangkan target akan menggunakan `verum` (`.vr`) secara bawaan.

@extract(ocaml, realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // Badan adalah penampung — pengikatan realize mengambil alih
    // pada waktu ekstraksi. Pemverifikasi tetap memeriksa tipe
    // permukaan, sehingga pemanggil mendapat tanda tangan teruji-bukti
    // tanpa membayar biaya port referensi dalam Verum.
    ...
}
```

Setelah `verum extract`, keluaran OCaml adalah:

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(ocaml)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

Anda dapat menggabungkan target eksplisit dengan `realize=`:

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 Banyak target, satu pengikatan {#4-4-multiple-targets-one-binding}

Tumpuk penanda `@extract` untuk menyebarkan satu pengikatan realize ke
berbagai keluarga target:

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. Alur kerja CLI — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| Argumen | Makna |
|----------|---------|
| (tanpa argumen) | telusuri setiap `.vr` di bawah direktori manifes |
| `<file.vr>` | pindai hanya berkas yang disebutkan |
| `--output <dir>` | tulis ke `<dir>/` (bawaan `extracted/`) |

Kode keluar:

- `0` — selesai dijalankan (termasuk ketika tidak ada penanda yang ditemukan
  atau ketika berkas individual yang tidak dapat diurai dihitung sebagai `skipped`).
- bukan nol — galat IO atau galat argumen CLI berat.

`discover_vr_files` menelusuri pohon proyek melalui `walkdir::WalkDir`
(urutan sistem berkas, tidak diurutkan) dan menulis satu berkas per
deklarasi yang diekstrak ke `<output>/<decl>.<ext>`.

## 6. Jejak audit dan batas tepercaya {#6-audit-trail-and-trusted-boundary}

Setiap berkas yang dipancarkan membawa tajuk yang menyebutkan:

1. Jenis ekstraksi (`@extract` / `@extract_witness` /
   `@extract_contract`).
2. Target.
3. Berkas `.vr` sumber asal deklarasi tersebut.
4. Apakah pengikatan `realize=` berlaku, dan nama fungsi asli
   yang diikat.
5. Apakah penurunan badan berhasil atau mundur ke
   kerangka komentar metadata.

Kelima baris ini stabil, dapat dibaca mesin, dan dirancang agar
dapat di-grep oleh auditor di hilir:

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

Pengikatan realize adalah bagian dari batas tepercaya — pemverifikasi
membuktikan *permukaannya*, bukan implementasi aslinya. Lacak mereka
secara eksplisit dalam audit rantai pasok Anda.

## 7. Perbandingan — extract vs. export {#7-comparison-extract-vs-export}

| Sumbu | `verum extract` | `verum export` |
|------|-----------------|----------------|
| Keluaran | kode yang dapat dijalankan / kerangka | IR bertipe berversi (`typed-ir`) atau ontologi Sintaksis Fungsional OWL 2 (`owl2-fs`) |
| Target bawaan | Verum (dapat diperiksa ulang) | tidak ada (harus meneruskan `--to`) |
| Target didukung | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (format asisten-pembuktian eksternal `dedukti`, `coq`, `lean`, `agda`, `metamath` ditolak dengan kode keluar `106` sebelum menulis) |
| Penggerak per deklarasi | atribut bertipe `@extract*` | satu berkas terperiksa (`typed-ir`) atau atribut `@owl2_*` proyek (`owl2-fs`) |
| Jalur keluaran bawaan | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) atau `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| Dukungan `realize=` | ya | tidak |

Gunakan `verum extract` ketika Anda menginginkan **kode yang dapat dijalankan** yang diturunkan
dari deklarasi terverifikasi. Gunakan `verum export --to typed-ir` atau
`--to owl2-fs` untuk artefak AST bertipe atau ontologi OWL 2; untuk sertifikat
bukti native terperiksa (`verum-native/1` / `.vproof`), lihat
[Ekspor bukti](./proof-export.md) dan
[Pemutaran ulang bukti native](../tooling/native-proof-replay.md).

## 8. Pola dan resep umum {#8-common-patterns-and-recipes}

### 8.1 Ekstraksi multi-target {#8-1-multi-target-extraction}

Pancarkan definisi terverifikasi yang sama ke beberapa bahasa target
dengan menumpuk penanda `@extract`:

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Alur CI (setelah menyambungkan tanda tangan parameter ke kerangka unit non-Verum mana pun):

```bash
verum extract --output build/extracted
verum check build/extracted/safe_div.vr
```

### 8.2 Menandai ekspor FFI dengan `@extract_contract` {#82-refinement-preserving-ffi-export}

Tandai deklarasi batas dengan `@extract_contract` agar peninjauan dan
perkakas hilir mengetahui bahwa penyempurnaan tersebut membawa kontrak
(dengan mengingat bahwa `emit_scaffold` saat ini mencatat
`@extract_contract` di komentar tajuk tanpa menyintesis asersi waktu
jalan):

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

### 8.3 Spesifikasi terverifikasi, implementasi disetel manual {#8-3-verified-spec-hand-tuned-implementation}

Sematkan permukaan terverifikasi ke rutin yang disetel manual tanpa kehilangan
tanda tangan yang telah diperiksa buktinya:

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // Badan Verum membuktikan prakondisi pasca; pengikatan realize
    // merutekan pemanggilan waktu jalan ke primitif SIMD.
    ...
}
```

### 8.4 Ekstraksi selektif {#8-4-selective-extraction}

Telusuri hanya satu berkas:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

Berguna untuk putaran CI dalam yang ketat di mana penelusuran proyek penuh
terlalu berlebihan.

## 9. Jebakan umum {#9-common-pitfalls}

- **Kemunduran penurun bukanlah kegagalan.** Kerangka komentar metadata
  di keluaran OCaml/Lean/Coq berarti konstruk tersebut keluar dari
  subhimpunan cakupan parsial; sumber Verum terverifikasi dipertahankan
  di dalam komentar. Terjemahkan secara manual atau tetap gunakan target
  Verum.
- **`realize=` melewati penurunan badan sepenuhnya.** Jika Anda menyetel
  `realize="..."`, maka badan diganti dengan pembungkus delegasi
  tanpa syarat — penurun tidak pernah dipanggil. Gunakan ini ketika
  Anda secara eksplisit *menginginkan* pengikatan tersebut.
- **Sintaks target bersifat idiomatik per target, bukan Verum harfiah.**
  `Eq` diturunkan ke `=` di OCaml, `==` di Lean (kesamaan waktu jalan
  Decidable), `=?` di Coq (kesamaan Bool mathcomp). Baca
  tabel cakupan di §3.1 sebelum mengandalkan permukaan tertentu.
- **Pengidentifikasi yang diubah (khusus OCaml).** Keluaran OCaml tingkat
  atas mengubah `plus.comm` menjadi `plus_comm` dan `Foo` berawalan
  huruf besar menjadi `_foo`. Pemancar Lean dan Coq mempertahankan nama
  pengidentifikasi Verum secara harfiah tanpa mangling.
- **Penjaga match ditinggalkan.** Cabang `match` dengan penjaga `when`
  mengembalikan `None` dari penurun (kemunduran halus).
  Susun ulang sebagai `if` bersarang di dalam badan agar penurun parsial
  dapat menanganinya.

## 10. Lihat juga {#10-see-also}

- **[Referensi → Registri atribut](/id/docs/reference/attribute-registry#program-extraction)** — tabel atribut lengkap.
- **[Referensi → Perintah CLI](/id/docs/reference/cli-commands#verum-extract-file-output-dir)** — referensi bendera.
- **[Verifikasi → Ekspor bukti](/id/docs/verification/proof-export)** — mengekspor *sertifikat bukti* (alih-alih konten program).
- **[Verifikasi → Alur kerja CLI](/id/docs/verification/cli-workflow)** — antarmuka CLI verifikasi lengkap.
- **[Bahasa → atribut](/id/docs/language/attributes)** — panduan atribut tingkat penggunaan.
