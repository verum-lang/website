---
title: "Koherensi operasional (pratinjau pustaka standar VVA-6)"
sidebar_position: 20
description: "Dokumentasi Verum: Koherensi operasional (pratinjau pustaka standar VVA-6)."
locale: "id"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/id/docs/verification/coherence"
---

# Koherensi operasional (pratinjau pustaka standar VVA-6, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

Bab **VVA-6** dari VVA Bagian B memerlukan aturan kernel yang memutuskan
korespondensi α-cert ⟺ ε-cert (dualitas AC/OC dari MSFS §10 +
Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Aturan kernel lengkapnya terblokir
pracetak pada lapisan kernel; **M4.E** menyediakan permukaan sisi pustaka standar
yang akan ditautkan oleh aturan kernel tersebut saat hadir.

## Tangga verifikasi tiga strategi {#three-strategy-verify-ladder}

Strategi `@verify(...)` yang sesuai sudah tersedia di sisi
Rust (`verum_ast::attr::VerificationMode`) dan kini dicerminkan dalam
pustaka standar Verum (`core/verify/level.vr::VerificationLevel`):

| Strategi | ν | Perilaku |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + klaim-ε simbolik. Waktu polinomial; anggaran CI ≤ 60 detik |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + pemantau-ε runtime. Terbatas jejak; ≤ 5 menit |
| `@verify(coherent)` | ω·2+5 | pemeriksaan dua arah α/ε (ketat). Eksponensial tunggal; ≤ 30 menit |

Pra-M4.E, `VerificationLevel` pustaka standar hanya memiliki 9 strategi dasar;
tiga serangkai Coherent hanya ada di sisi Rust, menciptakan
pergeseran antara pustaka standar dan Rust. Pasca-M4.E kedua sisi sepakat pada 12 varian
(Runtime / Static / Fast / Formal / Proof / Thorough / Reliable /
Certified / **CoherentStatic / CoherentRuntime / Coherent** /
Synthesize).

Predikat baru `requires_coherence_checker(level)` mengembalikan `true`
jikka levelnya adalah salah satu dari tiga varian Coherent — digunakan oleh
cabang pengiriman SMT `verum_smt::coherence` untuk merutekan ke pemeriksa
koherensi operasional alih-alih portofolio standar.

## `core/verify/coherence.vr` — permukaan pustaka standar {#core-verify-coherence-vr-stdlib-surface}

Modul ini menyediakan:

```verum
mount core.verify.coherence;

// Pengklasifikasi bernilai tiga untuk korespondensi α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### Varian `CoherenceVerdict` {#coherenceverdict-variants}

* **`Decidable`** — teorema teraksiomatisasi berhingga; α/ε keduanya berhenti
  dalam waktu eksponensial tunggal menurut Diakrisis 18.T₂. Ini adalah
  putusan yang diharapkan korpus `audit-reports/round-trip.json` untuk baris
  "siap produksi".
* **`SemiDecidable { bound }`** — prosedur semi-keputusan ada tetapi
  tidak ada batas terminasi seragam. Kasus umum: aksiomatisasi kerangka kerja
  menjangkau kardinal tak terjangkau (Lurie HTT, Schreiber DCCT).
  `bound` adalah teks sitasi yang menjelaskan bentuk prosedur
  semi-keputusan.
* **`Undecidable { reason }`** — korespondensi α-cert / ε-cert tidak dapat
  diputuskan secara umum. Kasus umum: teorema MSFS peka-tumpukan-pengklasifikasi
  di mana pemeriksa ekuivalensi-*gauge* bersifat co-RE.

### Pengakses `CoherenceCert` {#coherencecert-accessors}

Setiap pengakses meminjam sertifikat. Referensi ke artikulasi dan
*enactment*-nya tetap terikat pada pinjaman tersebut. Sertifikat konkret dan
`dyn CoherenceCert` yang dipinjam keduanya mendukung klasifikasi. Implementasi
harus menjaga `is_round_trip_id` dan `verdict` tetap murni (`pure`). Fungsi verifikasi
pertama mengembalikan putusan yang dideklarasikan sertifikat. Pemeriksaan kesiapan
memerlukan baik identitas pulang-pergi (*round-trip*) maupun putusan yang dapat diputuskan.

| Pengakses | Mengembalikan | Apa yang disertifikasi |
|---|---|---|
| `theorem_identifier()` | `Text` | Pengidentifikasi stabil untuk teorema bersertifikat (digunakan penelusur audit untuk referensi silang) |
| `articulation_witness()` | `&Articulation` | Proyeksi α-cert sisi-AC (kerangka kerja + sitasi) |
| `enactment_witness()` | `&Enactment` | Proyeksi ε-cert sisi-DC (α terinferensi + ε) |
| `is_round_trip_id()` | `Bool` | `true` jikka `α(ε(α)) ≃ α` DAN `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | Klasifikasi desidabilitas bernilai tiga |

## Instans referensi konkret {#concrete-reference-instance}

`IdentityCoherenceCert` adalah instans siap pakai untuk kasus identitas
koheren-trivial — teorema yang α-cert dan ε-cert-nya
identik (misalnya, teorema yang ε-nya adalah `epsilon(α)` terinduksi-otomatis
menurut VVA §11.3, di mana `α(epsilon(α)) = α` adalah perjalanan pulang-pergi
terinduksi-otomatis Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

Instans ini selalu melaporkan `is_round_trip_id() == true` dan
`verdict() == Decidable` — *enactment* terinduksi-otomatis teraksiomatisasi
secara berhingga oleh Diakrisis 18.T₂.

## Catatan arsitektur — penautan aturan kernel {#architectural-note-kernel-rule-docking}

Pra-M4.E, penanda `@verify(coherent)` yang sesuai dalam korpus MSFS /
Diakrisis dikirimkan melalui `verum audit --coherent` yang
melaporkan `Status::Pending` untuk setiap baris — permukaan audit hadir
sebelum pembawa pustaka standar tersedia. Pasca-M4.E:

1. Protokol pembawa sudah tersedia.
2. Instans konkret dapat dibangun oleh kode pengguna.
3. Penelusur audit dapat mengklasifikasikan desidabilitas dengan tepat ketika
   aturan kernel hadir.

Ketika aturan kernel lengkap VVA-6 hadir (ketergantungan pracetak),
fungsi murni `verify_alpha_epsilon_correspondence` menjadi penilaian
periksa-ulang-kernel. Pra-aturan ia adalah permukaan berbentuk pustaka standar yang
menjadi sasaran pengiriman penelusur audit; pasca-aturan ia tetap fungsi yang
sama tetapi dengan periksa-ulang-kernel pada setiap titik pemanggilan.

## `core/verify/level.vr` — VerificationLevel yang diperluas {#core-verify-level-vr-extended-verificationlevel}

Enum `VerificationLevel` pustaka standar Verum diperlebar dari 9 menjadi 12
varian di M4.E:

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3  (BARU M4.E)
    | CoherentRuntime  // ν = ω·2+4  (BARU M4.E)
    | Coherent         // ν = ω·2+5  (BARU M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

Semua blok `match` dalam `level.vr` telah diperbarui agar tuntas (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`,
`emits_certificate`). Predikat baru `requires_coherence_checker`
mengembalikan `true` untuk ketiga varian Coherent:

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

`emits_certificate` juga diperbarui — `Coherent` kini melaporkan `true`
(ia mengeluarkan `CoherenceCert`); `CoherentStatic` / `CoherentRuntime`
melaporkan `false` (hanya putusan SMT / terbatas jejak).

## Permukaan terkait {#related-surfaces}

* **[Verifikasi bertahap](./gradual-verification.md)** — referensi tangga
  9-strategi lengkap (kini diperluas menjadi 12 dengan varian
  Coherent).
* **[`verum audit --coherent`](./actic-dual)** — penelusur audit
  koherensi operasional (konsumen dari `CoherenceCert`).
* **[Lapisan ganda AC/OC](./actic-dual)** — pembawa `core.action.*` Articulation
  / Enactment yang mendasari saksi dua arah.
* **[Koordinat MSFS](./msfs-coord)** — proyeksi `(Framework, ν, τ)`
  untuk teorema yang membawa tingkat verifikasi Coherent.
