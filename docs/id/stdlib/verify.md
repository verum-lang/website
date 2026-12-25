---
sidebar_position: 32
title: verify
description: API verifikasi kelas satu untuk kode pengguna — sematkan verifikasi internal kompiler ke dalam program Verum sebagai tipe, makro, dan kueri yang ergonomis.
status: regression-only
locale: "id"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/id/docs/stdlib/verify"
---

# `core.verify` — API penyematan verifikasi {#core-verify-verification-embedding-api}

`core.verify` adalah titik masuk yang berhadapan dengan pengguna untuk
menyematkan verifikasi ke dalam program Verum. Modul ini merupakan
pelengkap pustaka standar bagi jalur pipa verifikasi internal kompiler
(pengiriman SMT, ekstraksi bukti, pemutaran ulang kernel, ekspor
sertifikat).

## Filosofi desain {#design-philosophy}

Kompiler memiliki jalur pipa verifikasi; modul ini memaparkan API yang
sempit dan ergonomis di atasnya sehingga kode pengguna dapat:

1. **Memanggil verifikasi pada tingkat nilai** — `assert_verified!(x > 0)`
   memeriksa pada waktu kompilasi di bawah semantik `@verify(proof)`.
2. **Membawa saksi status verifikasi di dalam tipe** — anotasi
   `Verified<T>` / `Proven<P>` menyandikan "nilai ini telah terbukti
   memenuhi P".
3. **Menanyakan tingkat / strategi verifikasi saat ini** — kode pustaka
   yang harus berperilaku berbeda pada tingkat pembuktian dibanding
   tingkat runtime dapat bercabang berdasarkan hal tersebut.
4. **Menempelkan direktif verifikasi pada posisi nilai** — atribut
   `@verify(strategy)` / `@trigger(pattern)` yang dapat disusun dari
   kode pengguna.

## Tata letak {#layout}

| Berkas | Isi |
|---|---|
| `mod.vr` | ekspor ulang + antarmuka pengguna |
| `level.vr` | enum `VerificationLevel` + predikat sadar-tingkat |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + pengiriman kebijakan dan predikat hasil |
| `certificate.vr` | sertifikat bukti (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | pemeriksaan koherensi implementasi (tumpang tindih, aturan yatim/orphan) |
| `kernel_v0/` | deklarasi aturan bootstrap dan konstruktor derivasi terperiksa |
| `kernel_soundness/` | registri meta-teorema — bukti kesahihan aturan kernel itu sendiri |
| `codegen_soundness/` | registri meta-teorema — bukti kesahihan lintasan codegen |
| `separation_soundness/` | registri meta-teorema — kesahihan logika pemisahan |
| `kernel_self_soundness/` | registri meta-teorema — kesahihan-diri kernel |
| `proof_term_examples/` | korpus suku bukti kanonis |

## Tingkat verifikasi {#verification-levels}

```verum
// Dua belas tingkat pada satu tangga ordinal, bukan empat. Tidak ada `Off`:
// `Runtime` (ν = 0) adalah batas bawahnya, dan tetap memeriksa — secara dinamis.
public type VerificationLevel is
    | Runtime          // ν = 0     — pemeriksaan dinamis
    | Static           // ν = 1     — aliran data / CBGR / pelipatan konstanta
    | Fast             // ν = 2     — SMT pemecah tunggal terbatas
    | Formal           // ν = ω     — portofolio SMT penuh
    | Proof            // ν = ω+1   — bukti taktik + pemeriksaan ulang kernel
    | Thorough         // ν = ω·2   — formal + kewajiban invarian
    | Reliable         // ν = ω·2+1 — thorough + kesepakatan lintas pemecah
    | Certified        // ν = ω·2+2 — reliable + ekspor sertifikat
    | CoherentStatic   // ν = ω·2+3 — sertifikat-α + klaim-ε simbolis
    | CoherentRuntime  // ν = ω·2+4 — sertifikat-α + pemantau-ε runtime
    | Coherent         // ν = ω·2+5 — pemeriksaan dua arah α/ε
    | Synthesize;      // ν ≤ ω·3+1 — pencarian invers di seluruh 𝔐
```

`Refinement` dan `Termination` bukan merupakan tingkat — pemeriksaan
penyempurnaan terjadi mulai `Static` ke atas, sedangkan kewajiban
terminasi hadir bersama `Thorough`.

Tingkat ditetapkan pada lapisan manifes (`[verification].level = "proof"`).
Tidak ada `current_level()` untuk membacanya kembali dari kode pengguna;
yang ditawarkan `core.verify.level` sebagai gantinya adalah sekumpulan
predikat atas nilai tingkat yang DITERIMA oleh sebuah pustaka:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // ordinalnya,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // sebagai ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` mengembalikan `true` untuk `Runtime` dan
`Static`. `Fast`, `Formal`, `Proof`, serta seluruh strategi pembuktian
atau koheren lainnya mensyaratkan bukti yang berhasil. `is_stricter_than`
membandingkan peringkat ordinal; gunakan `evaluate_attempt` untuk
menentukan apa yang diizinkan oleh suatu hasil pembuktian tertentu.

## Saksi tingkat tipe {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` menyandikan "sebuah `Int` yang terbukti `> 0`".
Saksi ini dibangun melalui `try_verify`, yang mengirim ke backend SMT di
bawah `@verify(proof)`. Program yang mengonsumsi argumen `Verified<...>`
dapat MELEWATI pemeriksaan runtime yang redundan karena tipenya menjadi
saksi atas properti tersebut.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` adalah saksi bayangan (phantom witness) bahwa `P` memiliki
bukti. Suku bukti dasarnya disimpan di cache sertifikat; `proof_term`
mengambilnya kembali untuk komposisi lebih lanjut; `replay` memeriksanya
ulang terhadap kernel tepercaya tanpa menelusuri ulang pemecah SMT.

## API upaya verifikasi {#verification-attempt-api}

```verum
// Apa yang ditemukan PEMBUKTI:
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// Apa yang harus dilakukan KOMPILER tentang hal itu. Tidak generik, dan bukan
// laporan bukti — melainkan keputusannya.
public type VerificationOutcome is
    | ElideCheck                    // terbukti; hilangkan pemeriksaan runtime
    | EmitRuntimeCheck              // tidak terbukti; pertahankan pemeriksaan
    | FallbackWithWarning(Text)     // tidak terbukti; pertahankan, dan beri tahu
    | HardFail(Text);               // tidak terbukti, dan tingkat melarangnya

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Tipe dan fungsi ini tersedia melalui `core.verify` dan
`core.verify.attempt`. `ProofAttempt` mencatat hasil pembuktian;
`evaluate_attempt` memetakan hasil tersebut dan tingkat yang diberikan ke
sebuah keluaran.

| Tingkat | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| Semua strategi lain, termasuk `Fast` dan mode koheren | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Bukti yang gagal mempertahankan alasan yang diberikan. Bukti yang belum
dicoba menerima diagnostik yang menjelaskan bahwa tidak ada upaya pemecah
yang terjadi. Fungsi kebijakan ini tidak memanggil pemecah atau
memverifikasi bukti; pemanggil memasok hasil upaya tersebut.

## Koherensi {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Fungsi-fungsi ini mencerminkan penegakan koherensi kompiler dan dipaparkan
untuk perkakas (aturan lint, integrasi IDE) yang perlu berkonsultasi pada
registri yang sama.

## Cache sertifikat {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

Sertifikat dialamati berdasarkan konten melalui hash suku buktinya dan
diserialisasi untuk pengarsipan / pemutaran ulang lintas mesin.
`load_certificate + Proven::replay` adalah cara kanonis untuk
memverifikasi ulang sebuah bukti pada waktu deployment tanpa menjalankan
ulang pemecah SMT.

## Status {#status}

| Berkas | Status | Catatan |
|---|---|---|
| `mod.vr` | **belum terdokumentasi** | ekspor ulang — belum ada rangkaian uji kesesuaian |
| `level.vr` | **khusus regresi** | predikat sadar-tingkat — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **belum terdokumentasi** | `attempt_verify` stabil; pembantu percobaan ulang menyusul — belum ada rangkaian uji kesesuaian |
| `certificate.vr` | **belum terdokumentasi** | simpan/muat penuh + pengalamatan konten — belum ada rangkaian uji kesesuaian |
| `coherence.vr` | **belum terverifikasi** | pemeriksaan tumpang tindih + yatim — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **belum terverifikasi** | model aturan bootstrap dengan derivasi buram — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **belum terverifikasi** | registri meta-teorema (seluruh bukti kesahihan terdaftar) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **belum terdokumentasi** | registri meta-teorema — belum ada rangkaian uji kesesuaian |
| `separation_soundness/` | **belum terdokumentasi** | registri meta-teorema — belum ada rangkaian uji kesesuaian |
| `kernel_self_soundness/` | **belum terdokumentasi** | bukti kesahihan-diri — belum ada rangkaian uji kesesuaian |
| `proof_term_examples/` | **belum terdokumentasi** | korpus kanonis — belum ada rangkaian uji kesesuaian |

## Referensi sisi kompiler {#compiler-side-reference}

`core.verify` memaparkan tipe + makro yang ergonomis di atas jalur pipa
verifikasi kompiler. Jalur pipa tersebut sendiri diimplementasikan dalam:

  * `crates/verum_smt/` — pengiriman verifikasi formal yang agnostik terhadap pemecah
  * `crates/verum_kernel/` — kernel tepercaya minimal untuk pemutaran ulang bukti
  * `crates/verum_verification/` — pembuatan VC, orkestrasi kernel
  * `crates/verum_compiler/src/phases/verification_phase.rs` — integrasi jalur pipa

Lihat `docs/verification/` untuk spesifikasinya; `core.verify` adalah
proyeksi jalur pipa tersebut yang terlihat di runtime/pustaka.
