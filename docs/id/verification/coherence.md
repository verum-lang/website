---
title: "Koherensi operasional (permukaan pustaka standar VVA-6)"
sidebar_position: 20
description: "Pembawa pustaka standar, putusan desidabilitas bernilai tiga, dan tingkat verifikasi untuk koherensi operasional alpha-cert / epsilon-cert."
locale: "id"
canonicalId: "verification/coherence"
canonicalSha256: "7f0b2d102a49e4b1"
slug: "/id/docs/verification/coherence"
---

# Koherensi operasional (permukaan pustaka standar VVA-6) {#operational-coherence-vva-6-stdlib-surface}

Bab **VVA-6** dari VVA Bagian B menetapkan disiplin koherensi operasional
yang mengaitkan sertifikat-α dan sertifikat-ε (dualitas AC/OC dari MSFS §10
dan Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Sementara aturan keputusan penuh pada
tingkat kernel masih tertunda, pustaka standar menyediakan protokol pembawa
bertipe, representasi saksi pulang-pergi (*round-trip*), putusan desidabilitas
bernilai tiga, dan permukaan tingkat verifikasi yang dikonsumsi baik oleh kode
pengguna maupun penelusur audit.

## Mulai cepat {#quick-start}

Buktikan pascakondisi multi-klausa (`result >= a`, `result >= b`, `result >= 0`)
di bawah `@verify(formal)` sehingga kontrak yang sama terselesaikan secara koheren
di berbagai strategi verifikasi:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## Strategi koheren pada tangga verifikasi {#coherent-strategies-on-the-verification-ladder}

Ketiga strategi koherensi operasional dibagikan di seluruh
AST kompilator (`verum_ast::attr::VerificationMode`) dan pustaka standar
(`core.verify.level.VerificationLevel`):

| Strategi | ν | Perilaku |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + klaim-ε simbolik. Waktu polinomial; anggaran CI ≤ 60 detik |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + pemantau-ε runtime. Terbatas jejak; ≤ 5 menit |
| `@verify(coherent)` | ω·2+5 | pemeriksaan dua arah α/ε (ketat). Eksponensial tunggal; ≤ 30 menit |

`core.verify.level.VerificationLevel` memaparkan 12 varian (`Runtime`, `Static`,
`Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), sedangkan
AST kompilator `verum_ast::attr::VerificationMode` mendefinisikan 13 varian (12
varian yang sama ditambah `ComplexityTyped` untuk `@verify(complexity_typed)`).

Predikat `requires_coherence_checker(level)` mengembalikan `true` jikka `level`
merupakan salah satu dari tiga varian Coherent, sehingga pengiriman verifikasi
(`verum_smt::coherence`) dapat merutekan kewajiban koherensi operasional secara
terpisah dari portofolio SMT standar.

## `core/verify/coherence.vr` — permukaan pustaka standar {#core-verify-coherence-vr-stdlib-surface}

Modul `core.verify.coherence` mengekspor saksi pulang-pergi (*round-trip*),
pengklasifikasi putusan, protokol pembawa dua arah, proyeksi pembantu, dan
instans referensi identitas:

```verum
mount core.verify.coherence;

// Saksi konstruktif untuk identitas pulang-pergi Diakrisis 108.T
// α → ε(α) → α(ε(α)) ≃ α dan dual ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Pengklasifikasi bernilai tiga untuk korespondensi α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` juga mengimplementasikan `PartialEq`, `Eq`, `Display`, dan `Debug`.

### Varian `RoundTripWitness` {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — saksi identitas konstruktif trivial ketika
  α-cert dan ε-cert berimpit berdasarkan konstruksi (misalnya, *enactment*
  `epsilon(α)` yang terinduksi otomatis).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — saksi eksplisit
  yang membawa pasangan tag artikulasi dan *enactment* yang menetapkan
  ekuivalensi pulang-pergi.

### Varian `CoherenceVerdict` {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — teorema teraksiomatisasi berhingga; α/ε
  keduanya berhenti dalam waktu eksponensial tunggal menurut Diakrisis 18.T₂.
  Ini adalah putusan yang diharapkan untuk baris koherensi yang siap produksi.
* **`CoherenceVerdict.SemiDecidable { bound }`** — prosedur semi-keputusan
  ada tanpa batas terminasi seragam (misalnya, aksiomatisasi kerangka kerja
  yang menjangkau kardinal tak terjangkau seperti Lurie HTT atau Schreiber DCCT).
  `bound` membawa teks sitasi yang menjelaskan bentuk prosedur semi-keputusan.
* **`CoherenceVerdict.Undecidable { reason }`** — korespondensi α-cert / ε-cert
  tidak dapat diputuskan secara umum (misalnya, teorema MSFS peka-tumpukan-pengklasifikasi
  di mana pemeriksaan ekuivalensi-*gauge* bersifat co-RE).

`coherence_verdict_is_decidable` mengembalikan `true` hanya untuk
`CoherenceVerdict.Decidable`. `coherence_verdict_tag` merender `"Decidable"`,
`"SemiDecidable"`, atau `"Undecidable"` untuk keluaran audit terstruktur.

### Pengakses `CoherenceCert` {#coherencecert-accessors}

Setiap pengakses meminjam sertifikat; referensi ke artikulasi dan
*enactment*-nya tetap terikat pada pinjaman tersebut. Baik sertifikat konkret
maupun nilai `dyn CoherenceCert` yang dipinjam mendukung klasifikasi.
Implementasi harus menjaga `round_trip_witness`, `is_round_trip_id`, dan
`verdict` tetap murni (`pure`).

`verify_alpha_epsilon_correspondence` mengembalikan putusan yang dideklarasikan
sertifikat, dan `cert_is_production_ready` mensyaratkan baik adanya saksi
pulang-pergi (`is_round_trip_id()`) maupun putusan `CoherenceVerdict.Decidable`.

| Pengakses | Mengembalikan | Apa yang disertifikasi |
|---|---|---|
| `theorem_identifier()` | `Text` | Pengidentifikasi stabil untuk teorema bersertifikat (digunakan penelusur audit untuk referensi silang) |
| `articulation_witness()` | `&Articulation` | Proyeksi α-cert sisi-AC (kerangka kerja + sitasi) |
| `enactment_witness()` | `&Enactment` | Proyeksi ε-cert sisi-DC (α terinferensi + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Saksi konstruktif untuk `α(ε(α)) ≃ α` dan `ε(α(ε)) ≃ ε`; `Maybe.None` apabila belum ada saksi pulang-pergi yang ditetapkan |
| `is_round_trip_id()` | `Bool` | Kueri turunan: `true` jikka `round_trip_witness()` bernilai `Maybe.Some(_)` |
| `verdict()` | `CoherenceVerdict` | Klasifikasi desidabilitas bernilai tiga |

## Instans referensi konkret {#concrete-reference-instance}

`IdentityCoherenceCert` adalah instans siap pakai untuk kasus identitas
koheren-trivial — teorema yang α-cert dan ε-cert-nya berimpit (misalnya,
teorema yang ε-nya adalah `epsilon(α)` terinduksi-otomatis menurut VVA §11.3,
di mana `α(epsilon(α)) = α` adalah perjalanan pulang-pergi terinduksi-otomatis
Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` mengembalikan `Maybe.Some(RoundTripWitness.Identity)`
dari `round_trip_witness()`, `true` dari `is_round_trip_id()`, dan
`CoherenceVerdict.Decidable` dari `verdict()`.

## Penelusur audit dan batas aturan kernel {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (dan `--format json`) memindai deklarasi proyek
untuk anotasi `@verify(coherent)`, `@verify(coherent_static)`, dan
`@verify(coherent_runtime)`. Sementara aturan korespondensi dua arah tingkat
kernel masih tertunda, penelusur audit mencantumkan setiap deklarasi yang cocok
dengan `"status": "Pending"`:

```bash
verum audit --coherent
verum audit --coherent --format json
```

Kode pengguna dapat membangun instans `CoherenceCert` konkret melalui
`core.verify.coherence` hari ini, dan `verify_alpha_epsilon_correspondence`
menyediakan tanda tangan titik pemanggilan yang stabil tempat pemeriksaan
korespondensi periksa-ulang-kernel akan ditautkan.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` memaparkan seluruh 12 strategi verifikasi
dalam urutan ordinal-ν yang monoton:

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
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

Seluruh pembantu proyeksi di `core/verify/level.vr` (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker`, dan `is_stricter_than`) menangani semua 12 varian:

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

Dalam `emits_certificate`:

* `VerificationLevel.Coherent` mengembalikan `true` (memancarkan saksi dua arah
  `CoherenceCert`).
* `VerificationLevel.CoherentStatic` dan `VerificationLevel.CoherentRuntime`
  mengembalikan `false` (hanya putusan SMT simbolik atau pemantauan
  terbatas-jejak runtime).

## Permukaan terkait {#related-surfaces}

* **[Verifikasi bertahap](./gradual-verification.md)** — tangga strategi
  verifikasi lengkap termasuk varian Coherent.
* **[Protokol audit](../architecture-types/audit-protocol.md)** — katalog
  gerbang `verum audit` termasuk `verum audit --coherent`.
* **[Lapisan ganda AC/OC](./actic-dual.md)** — pembawa `core.action.*`
  Articulation / Enactment yang mendasari saksi dua arah.
* **[Koordinat MSFS](./msfs-coord.md)** — proyeksi `(Framework, ν, τ)`
  untuk teorema yang membawa tingkat verifikasi Coherent.
