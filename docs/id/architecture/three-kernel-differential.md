---
sidebar_position: 12
title: Diferensial Tiga Kernel
description: "Gerbang kesepakatan N-arah atas rangkaian kanonik 24-sertifikat: Slot A (proof_checker dua arah + WHNF), Slot B (Normalisation by Evaluation proof_checker_nbe), Slot C (pemverifikasi berbasis manifes kernel_v0). Dua algoritma pemeriksa term dan pembungkus kebijakan pemeriksa langsung dibandingkan sertifikat demi sertifikat; ketidaksepakatan menggagalkan audit."
locale: "id"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "a1dd892da0c354b9"
slug: "/id/docs/architecture/three-kernel-differential"
---

# Diferensial Tiga Kernel {#three-kernel-differential}

> Status: gerbang CI penahan beban (*load-bearing*). Rangkaian kanonik 24-sertifikat
> dijalankan melalui ketiga slot verifikasi terdaftar dalam proses pada
> setiap rilis; ketidaksepakatan putusan berpasangan akan menggagalkan audit.

## Mulai cepat {#quick-start}

Verifikasi identitas aritmetika distributif yang bersih yang diperiksa secara seragam oleh ketiga kernel diferensial:

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. Mengapa gerbang ini ada {#1-why-this-gate-exists}

Audit skema kernel menginventarisasi 38 aturan. Pemutaran ulang eksternal memeriksa
subset yang dikodekan oleh setiap pembukti yang dipilih. [Verifikasi pembukti eksternal](./external-prover-verification.md)

Gerbang pemeriksa Lean diferensial memeriksa **putusan kernel runtime
terhadap implementasi ulang Lean independen
lintas bahasa**
([differential-lean-checker](./differential-lean-checker.md)).

Tidak satu pun dari keduanya memeriksa pertanyaan ini:

> *Apakah beberapa implementasi kernel dalam proses konsisten
> satu sama lain?*

Basis tepercaya (`crates/verum_proof/src/proof_checker.rs`, diekspor ulang
oleh `verum_kernel`, lihat [Batas Kepercayaan Kernel](./trusted-kernel.md)) melakukan
pemeriksaan tipe dua arah dengan substitusi eksplisit + WHNF.
Registri tersebut juga berisi dua slot verifikasi:

* **`proof_checker_nbe.rs`** (`crates/verum_proof/src/proof_checker_nbe.rs`) —
  Normalisation by Evaluation. Evaluasi semantik berbasis *closure* +
  *quote* terindeks-level. Algoritma berbeda; relasi input/output yang sama.
* **pemverifikasi manifes `kernel_v0`** — bertumpu pada putusan struktural
  basis tepercaya, lalu melakukan pemeriksaan meta-kesahihan yang **ortogonal**:
  setiap aturan `kernel_v0` harus bersih-audit,
  jejak meta-kesahihan harus muat dalam `ZFC + 2 strongly-inaccessibles`,
  dan setiap *strict-intrinsic* per-aturan harus melakukan *dispatch* secara positif melalui
  registri kanonik.

Slot B dapat menyingkap cacat pemeriksaan term di Slot A karena algoritma
evaluasinya berbeda. Slot C memanggil Slot A lalu menambahkan pemeriksaan kebijakan;
ia berbagi putusan term apa pun dari panggilan tersebut. Oleh karena itu, kesepakatan di antara ketiga slot
tidak setara dengan tiga derivasi yang independen. Kedua algoritma term tersebut
juga berbagi sintaks dan pembantu tingkat-semesta (*universe-level*).

Lihat [§4](#4-bug-class-this-gate-is-designed-to-catch) untuk
kelas bug representatif yang dimunculkan oleh rancangan ini.

## 2. Ketiga kernel {#2-the-three-kernels}

| Slot | Algoritma |
|------|-----------|
| **A** | Pemeriksaan tipe dua arah dengan substitusi eksplisit + WHNF (`proof_checker.rs`). Basis tepercaya. |
| **B** | Normalisation by Evaluation dengan *closure* + *quote* terindeks-level (`proof_checker_nbe.rs`). Berbeda secara struktural dari Slot A. |
| **C** | Pemverifikasi meta-kesahihan berbasis manifes (`kernel_v0`). Bertumpu pada putusan struktural Slot A, lalu menelusuri registri aturan bootstrap sambil menegaskan kebersihan-audit + jejak meta-kesahihan + dispatch *strict-intrinsic*. |

`KernelRegistry` bawaan mendaftarkan ketiganya. Slot baru harus menentukan kalkulus, dependensi kepercayaan, dan perilaku
penyelesaiannya sebelum dapat bergabung dalam perbandingan secara bermakna.

## 3. Rangkaian kanonik {#3-the-canonical-battery}

Satu pustaka 24-sertifikat — registri rangkaian kanonik — menjadi
sumber kebenaran tunggal untuk **setiap** audit diferensial kernel.
Baik gerbang ini maupun `--differential-lean-checker` mengonsumsinya; gerbang
pertama menjalankannya melalui Slot A / B / C, sedangkan yang kedua melalui kernel
Rust + eksekutabel `ReferenceChecker` Lean. Satu rangkaian, dua
gerbang, cakupan saling melengkapi.

Rangkaian ini mencakup:

| Bagian | ID Sertifikat | Aturan kernel yang diuji |
|--------|---------------|--------------------------|
| Pembentukan semesta | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + batas atas menara semesta |
| Pencarian variabel | `var0-empty-ctx-fails` | T-Var (negatif) |
| Identitas | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Identitas polimorfik | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (kedalaman 2) |
| Pembentukan Pi | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Aplikasi | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Batas luapan semesta | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | Penolakan `Universe(u32::MAX)` + jalan keluar puncak menara |
| Validasi tipe terklaim | `defect-4-claimed-is-value` | `claimed_type` itu sendiri harus berupa tipe |
| Fungsi konstan | `const-fn` | T-Lam-Intro kedalaman 2 |
| Pengikat dalam | `deep-var` | T-Var kedalaman 3 |
| η-redeks | `eta-via-id-application` | T-Conv melalui η |
| Ketidakcocokan tipe | `id-claimed-as-universe` | T-Conv (negatif) |

Total: 24 sertifikat. Menambahkan entri baru mengunci regresi untuk setiap
kernel — sertifikat mengalir melalui Slot A / B / C dan melalui
`ReferenceChecker` Lean secara otomatis.

## 4. Kelas bug yang dirancang untuk ditangkap oleh gerbang ini {#4-bug-class-this-gate-is-designed-to-catch}

Pola diferensial menangkap bug algoritmik yang hanya terlihat ketika
dua kernel yang berbeda secara struktural tidak sepakat pada masukan yang sama.
Dua kasus representatif yang ditangkap gerbang ini:

1. **Luapan semesta di puncak menara.** Kernel NbE (Slot B)
   menerima `Universe(u32::MAX) : Universe(0)` karena cabang
   `Term::Universe(n)` miliknya menggunakan aritmetika naif `n + 1`, yang melingkar
   ke 0 pada build rilis — sementara kernel dua arah (Slot A)
   menolaknya dengan benar. Kedua kernel kini dirutekan melalui
   `Level::checked_succ`, mengembalikan `None` (→ `UniverseOverflow`)
   ketika pembawa konkret mencapai `u32::MAX`. Pembawa simbolik
   (`Var`/`Succ`/`Max`) tidak terbatas sehingga luapan mustahil secara
   konstruksi.

2. **App pada kepala non-fungsi.** Kernel NbE menerima
   `App(Universe(MAX-1), x) ≡ Universe(MAX-1)` karena
   cadangan `apply_value` diam-diam membuang aplikasi tersebut. Slot A
   menolak melalui `NotAFunction`; keruntuhan senyap Slot B memberikan
   penerimaan palsu. Diperbaiki dengan memperkenalkan `Neutral::NStuck(Arc<Value>)`:
   kepala non-fungsi dibungkus sebagai `NApp(NStuck(f), x)` sehingga `def_eq` melihat
   aplikasi tersebut secara struktural dan tidak pernah menyamakan `App(stuck, x)`
   dengan `stuck` polos. Gerbang yang sama kini membungkus `Fst`/`Snd` dan
   `J(_, _, scrutinee)` pada *scrutinee* non-kanonik.

Pada kedua kasus, bug tersebut akan terkirim diam-diam dalam build rilis NbE.
Gerbang diferensial menangkap keduanya pada eksekusi pertama terhadap
rangkaian kanonik; kedua kasus tepi tersebut kini dikunci sebagai pengujian regresi
+ invarian *property-fuzz*.

## 5. Menjalankan secara lokal {#5-running-locally}

```bash
# Bawaan — menjalankan ketiga kernel, mencetak matriks putusan per-sertifikat.
verum audit --differential-kernel

# Keluaran JSON untuk konsumsi mesin. Laporan ditulis ke
# target/audit-reports/differential-kernel.json.
verum audit --differential-kernel --format json
```

Tanpa dependensi eksternal — ketiga kernel berjalan dalam proses di Rust.

## 6. Pengkabelan di CI {#6-wiring-in-ci}

Bagian dari `verum audit --bundle` (audit payung).

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

Mode kegagalan CI: laporan merinci setiap sertifikat yang tidak sepakat beserta
kernel mana yang menerima vs menolak. Investigasi debug:

1. Baca `term` dan `claimed_type` sertifikat dari
   `crates/verum_kernel/src/canonical_battery.rs`.
2. Telusuri langkah kernel yang tidak sepakat secara independen. Setiap kernel memiliki
   titik masuk `verify` sendiri; tandai langkah reduksi yang gagal.
3. Kernel yang menghasilkan putusan yang *salah* menurut aturan pengetipan
   di `crates/verum_kernel/src/proof_tree.rs` dan
   `crates/verum_proof/src/proof_checker.rs` adalah yang memiliki bug.

## 7. Pemeliharaan {#7-maintenance}

Saat **menambahkan sertifikat** ke rangkaian kanonik:

1. Tambahkan `CanonicalCert::accept(id, term, claimed_type)` (atau
   `::reject(...)`) ke `canonical_battery()` di
   `crates/verum_kernel/src/canonical_battery.rs`. Setiap sertifikat membawa
   hasil yang diharapkan melalui bidang `expected_outcome: ReplayOutcome`
   (`ReplayOutcome::Accepted`, `ReplayOutcome::Rejected`, dll.), sehingga
   tidak ada tabel putusan paralel yang perlu dijaga sinkronisasinya.
2. Jalankan `verum audit --differential-kernel` dan
   `verum audit --differential-lean-checker`. Kedua gerbang harus
   mencapai kesepakatan bulat, dan pengujian kewarasan per-kernel
   harus sesuai dengan `cert.expected_outcome`, sebelum penggabungan (*merge*).

Saat **menemukan ketidaksepakatan kernel**:

1. Audit laporan untuk melihat slot *mana* yang tidak sepakat.
2. Rujuk silang putusan Slot A terhadap aturan pengetipan —
   Slot A adalah basis tepercaya, sehingga seharusnya benar kecuali
   aturan pengetipan itu sendiri yang berubah.
3. Perbaiki slot yang berperilaku keliru dan dokumentasikan kelas cacat tersebut di
   komentar rangkaian kanonik dan pengujian unit kernel.
4. Pastikan ketidaksepakatan berbalik menjadi sepakat bulat.

## 8. Referensi silang {#8-cross-references}

- [Kernel Tepercaya](./trusted-kernel.md) — Slot A.
- [Pemeriksa Lean Diferensial](./differential-lean-checker.md) —
  pelengkap lintas bahasa (kernel basis tepercaya ↔ Lean
  ReferenceChecker pada rangkaian kanonik yang sama).
- Untuk cakupan per-backend dari skema aturan yang diekspor, lihat [Verifikasi pembukti eksternal](./external-prover-verification.md).
- [Permukaan CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabel lengkap bendera audit.
