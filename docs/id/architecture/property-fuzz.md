---
sidebar_position: 13
title: Fuzz Properti
description: "Fuzz properti berbasis mutasi + generatif atas daftar benih canonical-battery. Setiap iterasi memilih satu benih, mengambil sampel rantai mutasi 1–3 elemen, menerapkannya, lalu menjalankan mutan melalui registri kernel bawaan (Slot A / B / C). Ketidaksepakatan disusutkan secara otomatis ke kasus gagal minimal; bias pengambilan sampel dapat diamati melalui instrumentasi cakupan per mutasi, per benih, dan distribusi panjang rantai."
locale: "id"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/id/docs/architecture/property-fuzz"
---

# Fuzz Properti {#property-fuzz}

> Status: gerbang CI penopang utama. 500 iterasi fuzz pada setiap
> rilis. Ketidaksepakatan disusutkan secara otomatis ke kasus gagal minimal
> untuk triase; instrumentasi cakupan menampakkan bias pengambilan sampel
> saat gerbang lolos.

## Mulai cepat {#quick-start}

Jalankan properti involusi aljabar deterministik (`reverse(reverse(xs)) == xs`) yang mewakili invarian pengujian properti dan fuzzing Verum:

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. Mengapa gerbang ini ada {#1-why-this-gate-exists}

Baterai kanonik 24 sertifikat menguji permukaan yang terkurasi — bentuk-bentuk
yang terpikirkan oleh penulis kernel untuk diuji. Namun suatu kernel dapat cocok
pada setiap sertifikat terkurasi tetapi menyimpang pada kasus sudut yang tidak pernah
dipertimbangkan kurator. Dua kernel yang berbeda secara algoritmik namun
berbagi jalur penolakan-cepat merupakan titik buta klasik: keduanya
menolak lebih awal pada keluarga term cacat yang sama dan tampak
identik, padahal berbeda secara halus pada bentuk yang nyaris bertipe baik.

**Fuzz properti** adalah pelengkap ekor-panjangnya: ia mengambil sertifikat
kanonik jalur-terima sebagai **benih** (*seed*), menerapkan mutasi struktural
(1–3 per iterasi), lalu menjalankan setiap mutan melalui setiap
kernel terdaftar. Invarian propertinya adalah:

> *Untuk setiap mutan, setiap kernel terdaftar mencapai putusan
> yang sama (terima atau tolak).*

Ketidaksepakatan adalah sinyal kegagalan-audit — bug implementasi kernel
adalah tepat kasus tersebut. Seluruh 500 iterasi dieksekusi murni di dalam proses
tanpa ketergantungan eksternal, menjaga gerbang tetap ringan di CI.

Gerbang ini melengkapi
[`--differential-kernel`](./three-kernel-differential.md) (yang
menjalankan baterai kanonik *terkurasi* melalui registri yang sama)
dan [`--differential-lean-checker`](./differential-lean-checker.md)
(yang menjalankan baterai terkurasi lintas-bahasa Rust↔Lean).

## 2. Arsitektur {#2-architecture}

```
        seed_certificates() (15 sertifikat kanonik jalur-terima +
                             1 benih lebih dalam buatan tangan kombinator-K = 16 benih)
                       ↓
     [iterasi N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 mutasi dari tata bahasa berisi 11
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (putusan + laporan penyusutan + cakupan)
```

## 3. Daftar benih {#3-seed-roster}

Himpunan benih bersumber dari **sertifikat jalur-terima baterai
kanonik** — 15 sertifikat yang diterima oleh setiap kernel terdaftar. Ini
berbagi daftar benih dengan `--differential-kernel`: regresi di salah satu
gerbang menguji permukaan term yang sama.

Diperkaya dengan satu benih tambahan buatan tangan — **kombinator K**
(`λA. λB. λa. λ_. a` pada tipe `ΠA. ΠB. Πa. Π_. A`) — yang memiliki
penyarangan 4-pengikat (*4-binder*), lebih dalam daripada apa pun dalam baterai kanonik.
Ini memberi ruang bagi rantai mutasi untuk mencapai bentuk baru yang tidak dapat
dihasilkan oleh benih kanonik dangkal saja.

Total: 16 benih. Menambahkan sertifikat jalur-terima baru ke baterai
kanonik otomatis menambahkannya ke daftar benih fuzz.

## 4. Tata bahasa mutasi {#4-mutation-grammar}

11 mutasi mencakup tepi-tepi penopang utama kernel:

| Mutasi | Apa yang dilakukannya | Efek tipikal |
|--------|-----------------------|--------------|
| `LiftAllUniverses { delta }` | Menambahkan `delta` ke setiap `Universe(level)` di KEDUA term dan tipe, menelusuri suku `Concrete` pada `Level::Succ`/`Max` | Biasanya mempertahankan keterketikan (uji kumulativitas) |
| `LiftTermUniversesOnly { delta }` | Menaikkan semesta di sisi term saja | Biasanya rusak — kedua kernel HARUS menolak secara identik |
| `LiftClaimedTypeUniversesOnly { delta }` | Menaikkan semesta di sisi tipe saja | Biasanya rusak — sama |
| `ReplaceTermWithUniverseZero` | Mengganti term dengan `Universe(Concrete(0))` | Biasanya rusak |
| `ReplaceClaimedTypeWithUniverseZero` | Mengganti tipe dengan `Universe(Concrete(0))` | Biasanya rusak |
| `ReplaceTermWithFreeVariable { idx }` | Mengganti term dengan `Var(idx)` (bebas dalam konteks kosong) | HARUS ditolak sebagai `UnboundVariable` |
| `AppToNonFunction` | Membungkus term dalam `App(term, Universe(0))` | HARUS ditolak (`App` pada non-fungsi) |
| `WrapTermInExtraLam { domain }` | Membungkus term dalam lapisan lambda ekstra | Biasanya rusak (tipe term berubah) |
| `SwapTermAndType` | Menukar bidang `term` dan `claimed_type` | Biasanya rusak |
| `PiDomainToUniverseZero` | Mengganti domain pengikat-Pi teratas dengan `Universe(0)` | Sering merusak kesesuaian badan |
| `LamDomainToUniverseZero` | Mengganti domain pengikat-Lam teratas dengan `Universe(0)` | Sering merusak |

Sebuah **rantai mutasi** terdiri atas 1–3 mutasi yang diterapkan secara berurutan.
Rantai > 3 mengalami kejenuhan (mutasi berhenti menghasilkan bentuk baru) dan
memboroskan anggaran CI. `MAX_MUTATION_CHAIN_LEN = 3` adalah konstantanya.

## 5. Determinisme + keterulangan {#5-determinism-reproducibility}

PRNG-nya adalah xorshift64* yang dibenihi konstanta `base_seed` kampanye
(`0xA174_F022_5EE7_DEAD`). Tanpa ketergantungan *crate* `rand` —
kernel menjaga permukaan ketergantungannya tetap minimal.

**Benih sama → urutan mutan sama.** Ketidaksepakatan yang ditemukan di CI
dapat dibiseksi dengan menjalankan ulang secara lokal menggunakan benih yang tercatat; tupel
`(iteration, seed_index, chain_tags)` yang tepat pada laporan audit
mengidentifikasi mutan yang gagal secara unik.

## 6. Penyusutan {#6-shrinking}

Ketika ketidaksepakatan ditemukan, penguji secara otomatis **menyusutkan**
rantai tersebut menjadi kasus gagal minimal.

Algoritmanya: penghapusan 1-elemen rakus (*greedy*), diulang hingga titik tetap (*fixpoint*). Pada
setiap langkah, coba hapus satu mutasi dari rantai (pada setiap
posisi) lalu jalankan ulang melalui registri. Penghapusan pertama yang
*mempertahankan* ketidaksepakatan menjadi rantai baru; ulangi. Berhenti
ketika tidak ada penghapusan satu-elemen yang mempertahankan ketidaksepakatan.

Untuk `MAX_MUTATION_CHAIN_LEN = 3`, proses ini paling banyak membutuhkan 6 panggilan
registri per penyusutan — biaya yang dapat diabaikan dibanding anggaran waktu CI.

Rantai yang menyusut hingga kosong merupakan kelas bug berprioritas tertinggi:
benihnya sendiri sudah tidak sepakat, artinya penyimpangan implementasi kernel
terjadi pada permukaan terkurasi yang *tidak dimutasi*. Ini dilaporkan
secara tersendiri dalam keluaran audit.

## 7. Instrumentasi cakupan {#7-coverage-instrumentation}

Tiga sumbu cakupan dicatat untuk setiap kampanye:

* **`per_mutation_hits`** — hitungan per tag mutasi. Mutasi
  dengan nol hitungan di sepanjang 500 iterasi patut dicurigai (kemungkinan
  bug `sample_mutation` atau penggantian nama tag).
* **`per_seed_hits`** — hitungan per indeks benih. Dalam kampanye
  500-iterasi atas 16 benih, setiap benih semestinya mendapat ≈ 31
  hitungan (penjadwalan *round-robin*).
* **`chain_length_distribution`** — histogram panjang rantai yang
  diamati. Indeks `i` menyimpan jumlah iterasi yang rantainya
  memiliki panjang `i+1`. Distribusi semestinya kira-kira seragam pada
  1..=`MAX_MUTATION_CHAIN_LEN`.

Ditampilkan dalam keluaran format polos ketika gerbang **lolos** —
menangkap bias pengambilan sampel sebelum sempat menyembunyikan bug kernel.

## 8. Cacat yang dirancang untuk ditangkap gerbang ini {#8-defects-this-gate-is-designed-to-catch}

Kelas bug yang ditangkap gerbang ini namun tidak dapat ditangkap
`--differential-kernel` (baterai terkurasi):

* **Pergeseran de Bruijn yang keliru di satu kernel** — pergeseran yang
  konsisten terhadap dirinya sendiri tetapi tidak sepakat dengan kernel berbasis
  penutup (*closure*). Rantai mutasi yang menaikkan semesta secara mendalam
  menguji kaskade pergeseran tersebut.
* **Melenceng-satu (*off-by-one*) dalam aritmetika semesta** — setiap rantai
  yang diawali `LiftAllUniverses` menyelidiki tangga semesta.
* **Penyimpangan ekuivalensi-η** — `WrapTermInExtraLam` menghasilkan bentuk
  redeks-η; kernel yang kekurangan ekuivalensi-η akan menyimpang.
* **Penangkapan-substitusi pada pengikat yang terbayangi (*shadowed*)** — penulisan
  ulang domain berantai (`PiDomainToUniverseZero` lalu
  `WrapTermInExtraLam`) membangun pola pembayangan tersebut.

## 9. Menjalankan secara lokal {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# Keluaran JSON (detail ketidaksepakatan lengkap + matriks cakupan).
verum audit --differential-kernel-fuzz --format json
```

Keluaran (kutipan — gerbang lolos):

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. Pengkabelan di CI {#10-wiring-in-ci}

Bagian dari `verum audit --bundle`. Tanpa ketergantungan eksternal — sepenuhnya
Rust dalam-proses.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. Pemeliharaan {#11-maintenance}

**Menambah benih**: tambahkan sertifikat jalur-terima ke baterai
kanonik. Daftar benih fuzz akan mengambilnya secara otomatis.

**Menambah mutasi**:

1. Tambahkan varian ke enum `Mutation` di modul
   differential-fuzz.
2. Implementasikan lengan `apply_mutation`-nya.
3. Perluas tag diagnostik stabil varian tersebut.
4. Perluas `sample_mutation` untuk mengambilnya.
5. Jalankan `verum audit --differential-kernel-fuzz`; tag baru tersebut
   harus muncul di matriks cakupan dengan hitungan bukan-nol.

**Menangani triase ketidaksepakatan**:

1. Baca detail ketidaksepakatan + rantai minimal hasil penyusutan dari
   laporan audit.
2. Rekonstruksi mutan dengan menerapkan rantai minimal pada
   `seed_certificates()[seed_index]`.
3. Telusuri kernel yang tidak sepakat secara terpisah — kernel yang
   menghasilkan putusan keliru menurut aturan pengetikan di
   `crates/verum_kernel/src/proof_tree.rs` dan
   `crates/verum_proof/src/proof_checker.rs` itulah bug-nya.
4. Tambahkan sertifikat regresi yang mencerminkan mutan minimal ke dalam
   baterai kanonik agar bug tersebut tidak pernah muncul kembali secara diam-diam.

## 12. Referensi silang {#12-cross-references}

- [Kernel Tepercaya](./trusted-kernel.md) — Slot A.
- [Diferensial Tiga Kernel](./three-kernel-differential.md) —
  gerbang saudari baterai-terkurasi (registri sama, distribusi masukan
  berbeda).
- [Pemeriksa Lean Diferensial](./differential-lean-checker.md) —
  pelengkap lintas bahasa.
- [Permukaan CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabel lengkap bendera audit.
