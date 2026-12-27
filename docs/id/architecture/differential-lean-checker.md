---
sidebar_position: 11
title: "Pemeriksa Lean Diferensial"
description: "Gerbang kesepakatan sertifikat demi sertifikat antara kernel basis tepercaya Verum dan eksekutable Lean independen (verum_replay_checker). Baterai kanonik 24-sertifikat dijalankan melalui keduanya; putusan per-sertifikat harus sepakat. Di mana pemutaran ulang tri-prover memeriksa bentuk meta-teori dari ekspor kesahihan, gerbang ini memeriksa kernel operasional — penilaian terima/tolak yang sama seperti implementasi ulang."
locale: "id"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/id/docs/architecture/differential-lean-checker"
---

# Pemeriksa Lean Diferensial {#differential-lean-checker}

> Status: gerbang CI penopang beban. Baterai kanonik 24-sertifikat
> dijalankan melalui kernel basis tepercaya dan ReferenceChecker Lean pada
> setiap rilis; ketidaksepakatan putusan sertifikat demi sertifikat menggagalkan audit.

## Mulai cepat {#quick-start}

Jalankan hukum asosiatif terbatas yang diverifikasi secara identik oleh pemeriksa bukti independen bersama pemeriksaan runtime-nya:

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. Mengapa gerbang ini ada {#1-why-this-gate-exists}

Audit skema memeriksa inventaris aturan yang dideklarasikan dan mengekspor
penilaian pengetikan abstrak. Lean dan Coq dapat memutar ulang skema aturan yang didukung.
Isabelle memeriksa fragmen struktural. Agda mencatat inventaris.
[Verifikasi pembuktian eksternal](./external-prover-verification.md)

Pemeriksa diferensial menanyakan apakah pemeriksa native dan padanan Lean-nya
menerima atau menolak sertifikat yang sama.

Bug pada salah satu kernel yang tidak muncul sebagai ketidakcocokan bentuk
meta-teori — pergeseran de Bruijn yang salah, kasus eta yang terlewat,
substitusi yang keliru, selisih satu pada aritmetika semesta — adalah
jenis bug yang tidak dapat ditangkap oleh pemeriksa meta-teori. Perbaikan
penopang bebannya adalah **menjalankan sertifikat yang sama melalui kedua
implementasi dan membandingkan putusannya**.

Itulah `--differential-lean-checker`. Lihat
[§5](#5-bug-class-this-gate-is-designed-to-catch) untuk kelas
bug representatif yang diungkap oleh pola desain ini.

## 2. Kedua kernel {#2-the-two-kernels}

| Kernel | Implementasi |
|--------|--------------|
| **Basis tepercaya (Trusted-base)** | Pemeriksa tipe dua arah milik kernel di atas kalkulus `Term` de Bruijn. Otoritas putusan. |
| **Referensi Lean** | Implementasi ulang independen di Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) di atas ADT `Term` yang identik secara struktural. Mencerminkan keempat invarian kernel yang diperkuat: kelengkapan η, penjaga luapan semesta, batas bahan bakar WHNF, dan validasi tipe-yang-diklaim. |

Kedua implementasi ditulis secara terpisah terhadap spesifikasi aturan
pengetikan yang sama (`crates/verum_kernel/src/proof_tree.rs` dan
`crates/verum_proof/src/proof_checker.rs`) — keduanya dimaksudkan
untuk tidak sepakat hanya ketika salah satunya memiliki bug.

## 3. Baterai kanonik 24-sertifikat {#3-the-24-cert-canonical-battery}

Baterai ini
(`canonical_battery()` di `crates/verum_kernel/src/canonical_battery.rs`)
dirancang secara manual untuk menguji setiap jalur kernel penopang beban dan
berada di dalam crate kernel sebagai sumber kebenaran tunggal: 24 sertifikat yang
sama mengalir melalui gerbang ini (lintas-bahasa Rust↔Lean) **dan**
melalui gerbang N-kernel dalam-proses
([three-kernel-differential](./three-kernel-differential.md)).
Mengedit baterai terjadi di satu tempat; kedua gerbang mengambil cakupan
baru tersebut secara otomatis.

### Sertifikat jalur-terima (15 sertifikat — kedua kernel harus menerima) {#accept-path-certificates-15-certs-both-kernels-must-accept}

| ID Sertifikat | Term | Tipe yang diklaim | Aturan kernel yang diuji |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ pada semesta terendah |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | T-Univ menara tengah |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | T-Lam-Intro + T-Var pada `U(0)` |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | T-Lam-Intro + T-Var pada `U(3)` |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Identitas polimorfik (kedalaman 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form (`max` dari domain/kodomain) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | Batas puncak menara semesta |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + pencarian pengikat luar |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | T-Pi-Form pada semesta lebih tinggi |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | Panah identitas pada `U(0)` |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | Pencarian pengikat dalam (kedalaman 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | T-Conv melalui reduksi β/η |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form bersarang (kedalaman 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | T-Lam-Intro bersarang (kedalaman 2) |

### Sertifikat jalur-tolak (9 sertifikat — kedua kernel harus menolak) {#reject-path-certificates-9-certs-both-kernels-must-reject}

| ID Sertifikat | Term | Tipe yang diklaim | Alasan ditolak |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | T-Univ dilanggar (melompati satu tingkat semesta) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | T-Var variabel tidak terikat dalam konteks kosong |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | Ketidakcocokan T-Conv (fungsi diklaim sebagai `U(0)`) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | Ketidakcocokan domain T-App-Elim (`U(5)` vs `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | T-App-Elim diterapkan pada bukan fungsi |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | Penerus semesta persis tidak boleh membungkus kembali ke `0` |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | Validasi `claimed_type`: harus berupa tipe itu sendiri |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | Ketidakcocokan domain T-App-Elim bersarang |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | Ketidakcocokan T-Conv (fungsi diklaim sebagai `U(1)`) |

Total: 24 sertifikat (15 terima + 9 tolak). Baterai ini tertutup terhadap
regresi — setiap cacat baru yang ditemukan terhadap kernel menambahkan entri
regresi ke `canonical_battery()`.

## 4. Protokol {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 CanonicalCert entries      │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ trusted-base kernel│           │ Serialise battery  │
  │                    │           │ → JSON file        │
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ for each cert      │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (Lean exe) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Run Lean exe       │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → JSON verdicts    │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ Cross-check          │
                 │ cert-by-cert ok      │
                 │ field parity         │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total: 24, Agreements:   │
               │ 24, Disagreements: 0     │
               └──────────────────────────┘
```

Eksekutable Lean (`verum_replay_checker`) adalah target Lake yang
didefinisikan di `verification/external/lean/lakefile.toml`. Harness audit
Rust (`load_differential_battery()` di
`crates/verum_cli/src/commands/audit.rs`) membangunnya sesuai permintaan (di-cache
setelah build pertama), lalu memanggilnya dengan jalur JSON baterai sebagai
argumen baris perintah pertamanya. Keluaran dibaca dari stdout, diurai,
dan dibandingkan silang terhadap putusan Rust.

Putusan hanya membandingkan bidang `ok : Bool` — tag kesalahan
disimpan untuk pembacaan diagnostik tetapi **tidak** wajib cocok
antar-implementasi (kategori kesalahan yang berbeda adalah
pilihan implementasi, bukan klaim kebenaran).

## 5. Kelas bug yang dirancang untuk ditangkap gerbang ini {#5-bug-class-this-gate-is-designed-to-catch}

Pola diferensial menangkap divergensi algoritmik yang hanya terlihat
ketika dua kernel yang berbeda secara struktural tidak sepakat pada input
yang sama. Kasus representatif dalam baterai regresi: batas puncak
menara semesta. Ketika pemverifikasi sertifikat kernel menginferensikan
kind dari `claimed_type`, sebuah `Universe(u32::MAX)` memicu
`UniverseOverflow` pada penerusnya — meskipun `claimed_type` tersebut *adalah*
tipe yang valid di puncak menara semesta. `Nat` milik Lean tidak terbatas,
sehingga implementasi Lean yang naif menerima sertifikat tersebut sementara
kernel basis tepercaya menolaknya dengan benar.

Resolusi Verum: verifikasi sertifikat memperlakukan `UniverseOverflow` dari
langkah pemeriksaan kind sebagai "claimed_type berada di puncak menara
semesta — tetap sebuah tipe." Pemeriksaan kesetaraan definisional berikutnya
antara tipe yang diinferensikan vs yang diklaim menangkap ketidakcocokan tipe
asli apa pun di hilir. Sertifikat batas tersebut
(`defect-2-univ-max-minus-one-ok`) secara permanen menjadi bagian dari
baterai regresi.

## Sertifikat jejak umum {#general-trace-certificates}

Pemeriksa portabel mendukung deklarasi tipe data orde pertama lengkap,
konstruktor yang dimiliki, bidang konstruktor dependen, keluarga terindeks,
induksi dependen, dan definisi lokal terperiksa. Domain indeks membentuk
teleskop dependen; indeks hasil konstruktor dan indeks bidang rekursif
harus diperiksa terhadapnya.
`verification/certificates/check_indexed_induction.py` memutar ulang teorema
panjang-vektor terindeks umum dan menolak indeks atau bukti induksi yang
diubah. Pemeriksa referensi Lean independen mengonsumsi sertifikat berseri
yang sama; pemeriksa tidak memilih aturan bukti dari nama teorema atau metadata.

`verification/certificates/generate_conservative_refinement.py` membangun
bukti umum tertutup untuk eksekusi terbatas dan pelestarian observasi. Bukti
tersebut mengkuantifikasi di atas tipe status dan aksi, fungsi transisi,
pengangkatan aksi bergantung status, serta proyeksi. Komutasi langkah
diwajibkan pada setiap aksi yang dapat diterima yang dieksekusi. Kesimpulannya
melestarikan status yang dikunjungi serta hasil lanjutkan, hentikan, dan tolak
yang berbeda, termasuk muatan terminal dan penolakan. Pelestarian observasi
secara tambahan mensyaratkan komutasi observasi titik demi titik.

Jalankan pemeriksaan penerimaan dari akar repositori Verum:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

Pelari menggunakan proses native terbatas yang sebenarnya dan pemutaran ulang
Lean independen. Kontrol mengubah status kelanjutan, klasifikasi hasil, muatan,
penerimaan rekursif, dan bukti observasi sambil mempertahankan pernyataan
formal aslinya. Penolakan harus mencapai pemeriksaan bukti; kesalahan dekode
atau anggaran sumber daya yang habis tidak dihitung sebagai kontrol negatif
yang berhasil.

Bukti-bukti ini adalah hukum eksekusi bersyarat. Mereka tidak menetapkan
kualitas pembelajaran, pencarian, atau seleksi, ketersediaan universal
status terangkat awal, atau implementasi runtime tertentu dari premis
transisi dan pengiriman. Kesepakatan pemeriksa referensi independen juga
tidak merupakan bukti kebenaran implementasi pemeriksa Rust.

## 6. Menjalankan secara lokal {#6-running-locally}

Jalankan perintah dari akar repositori Verum.
`verification/external/lean/lean-toolchain` memilih versi Lean persis;
gunakan pin tersebut untuk pemeriksaan lokal dan CI alih-alih mempertahankan
versi kedua.


```bash
# Default — runs trusted-base kernel + Lean exe, reports per-cert verdicts.
verum audit --differential-lean-checker

# JSON output for machine consumption.  Battery + Rust verdicts
# saved to target/audit-reports/differential-lean/battery.json;
# Lean verdicts and final verdict to stdout.
verum audit --differential-lean-checker --format json
```

Prasyarat:
- Lean 4 melalui elan: <https://leanprover.github.io/get_started/>
- Langkah build Lake bersifat inkremental: build awal mengompilasi
  `verum_replay_checker`, dan eksekusi berikutnya menggunakan ulang biner yang di-cache.

## 7. Pemasangan di CI {#7-wiring-in-ci}

Gerbang ini merupakan bagian dari `verum audit --bundle` (audit payung).
Tambahkan ke matriks GitHub Actions bersama pemutaran ulang tri-prover:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (required for both gates)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

Mode kegagalan CI: jika ada sertifikat yang tidak sepakat, harness keluar
dengan kode bukan nol dan mencetak ID sertifikat yang tidak sepakat bersama
kedua putusannya. Pola investigasi debug adalah:

1. Baca `term` dan `claimed_type` sertifikat dari JSON baterai.
2. Telusuri kedua implementasi (pemeriksa native melalui `cargo test
   -p verum_proof` dan `cargo test -p verum_kernel canonical_battery
   -- --nocapture`; Lean melalui `lake env lean` pada `ReferenceChecker.lean`).
3. Kernel yang menghasilkan putusan yang *salah* menurut aturan pengetikan
   di `crates/verum_kernel/src/proof_tree.rs` dan
   `crates/verum_proof/src/proof_checker.rs` adalah yang memiliki bug.

## 8. Pemeliharaan {#8-maintenance}

Saat **menambahkan sertifikat baru** ke baterai:

1. Tambahkan entri `CanonicalCert::accept(...)` atau `CanonicalCert::reject(...)`
   ke `canonical_battery()` di
   `crates/verum_kernel/src/canonical_battery.rs`. Gunakan ID kebab-case
   yang stabil untuk referensi regresi di masa mendatang; `load_differential_battery()` di
   `crates/verum_cli/src/commands/audit.rs` memproyeksikan langsung dari
   sumber kebenaran tunggal ini.
2. Jalankan `verum audit --differential-lean-checker` dan
   `verum audit --differential-kernel`. Baterai yang diperbarui harus mencapai
   kesepakatan bulat sebelum digabungkan (merge).

Saat **menemukan ketidaksepakatan kernel** (yaitu, gerbang gagal):

1. Tambahkan sertifikat regresi gagal minimal ke `canonical_battery()`.
2. Perbaiki kernel yang bermasalah dan dokumentasikan kelas cacatnya di
   komentar baterai kanonik serta pengujian unit kernel.
3. Pastikan sertifikat beralih ke kesepakatan bulat di semua pemeriksa.

## 9. Referensi silang {#9-cross-references}

- Cakupan dan asumsi skema aturan yang dihasilkan dijelaskan dalam [Verifikasi pembuktian eksternal](./external-prover-verification.md).
- [Kernel Tepercaya](./trusted-kernel.md) — TCB tempat gerbang ini menjadi satu
  lapisan opini kedua diferensial.
- [Permukaan CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabel flag audit lengkap.
