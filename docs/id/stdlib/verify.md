---
sidebar_position: 32
title: verify
description: "Tingkat verifikasi bertahap, pengiriman kebijakan percobaan bukti, inspeksi amplop sertifikat, sertifikat koherensi AC/OC, dan inventaris keandalan kernel."
status: partial
status_detail: "Uji kesesuaian interpreter lulus di seluruh core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems}, dan core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*}, mencakup seluruh dua belas varian VerificationLevel, pengiriman kebijakan ProofAttempt, validasi CertificateSummary, sertifikat koherensi AC/OC, skema keandalan kernel abstrak, serta suku, derivasi, aturan pengetikan, dan pembantu lema pelepasan bootstrap kernel_v0. Modul aksioma kernel-discharge dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/id/docs/stdlib/verify"
---

# `core.verify` — Kebijakan verifikasi, sertifikat, dan inventaris keandalan {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` adalah pendamping pustaka standar di Cincin 4 (`language-services`
dalam `core/rings.toml`) bagi jalur pipa verifikasi milik kompiler Verum. Modul ini
terbagi secara rapi menjadi dua permukaan:

1. **Permukaan kebijakan dan sertifikat yang menghadap pengguna** — diekspor ulang
   di akar payung `core.verify.*`:
   - `core.verify.level`: tangga verifikasi bertahap 12-tingkat, proyeksi ordinal,
     dan predikat kapabilitas.
   - `core.verify.attempt`: pengiriman kebijakan `ProofAttempt` dan
     `VerificationOutcome` yang sesuai dengan tabel penghapusan pemeriksaan
     (check-elision) kompiler.
   - `core.verify.certificate`: inspeksi amplop `CertificateSummary` baca-saja dan
     validasi skema.
   - `core.verify.coherence`: sertifikat koherensi operasional α-cert ⟺ ε-cert
     (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`,
     `IdentityCoherenceCert`).
2. **Permukaan atestasi meta-teoretik dan keandalan (soundness)** — di-mount
   secara eksplisit melalui jalur terkualifikasi agar ruang nama yang menghadap
   pengguna tetap ringkas:
   - `core.verify.kernel_soundness`: inventaris skema kernel abstrak 38-aturan.
   - `core.verify.kernel_v0`: model Calculus of Constructions (CoC) bootstrap dan
     daftar audit 10-aturan.
   - `core.verify.kernel_self_soundness`: aksioma pelepasan menara refleksi predikatif.
   - `core.verify.codegen_soundness`: enam aksioma pelepasan simulasi lintasan kompiler.
   - `core.verify.separation_soundness`: aksioma pelepasan penyelarasan permukaan
     logika pemisahan.

## Memilih modul verifikasi {#choosing-a-verification-module}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Mengurai, membandingkan, dan merender 12 tingkat verifikasi bertahap (`Runtime`..`Synthesize`) | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (diekspor ulang di `core.verify`) |
| Mengevaluasi kebijakan penghapusan pemeriksaan (check-elision) bagi `ProofAttempt` terhadap tingkat target | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (diekspor ulang di `core.verify`) |
| Menginspeksi dan memvalidasi skema amplop sertifikat bukti yang dipancarkan | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (diekspor ulang di `core.verify`) |
| Memverifikasi saksi koherensi operasional α-cert ⟺ ε-cert | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (diekspor ulang di `core.verify`) |
| Mengaudit daftar aturan kernel, suku bootstrap CoC, atau aksioma pelepasan | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Submodul terkualifikasi `core.verify.*` |
| Menulis teorema formal, suku bukti, atau kombinator logika secara langsung | [`core.proof`](./proof) atau [`core.logic`](./logic) | Modul metode formal saudara |

## Memetakan tingkat ke atribut dan mode CLI {#level-attribute-mapping}

| Anotasi `@verify(...)` | `core.verify.level.VerificationLevel` | `verum verify --mode` | Jaminan |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Pemeriksaan asersi saat waktu jalan saja |
| `@verify(static)` | `Static` | `proof` | Pelepasan sintaksis / aliran data cepat tanpa SMT berat |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (bawaan) | Verifikasi SMT standar untuk penyempurnaan dan kontrak |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Batas waktu diperpanjang, balapan portofolio, terminasi & invarian |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Kewajiban tervalidasi silang + sertifikat bukti yang diperiksa ulang kernel |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | Koherensi operasional AC/OC (α-cert ⟺ ε-cert simbolis/runtime/dua arah) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Sintesis saksi (batas atas ortogonal secara modal) |

:::note{title="Permukaan kebijakan dan atestasi, bukan solver runtime"}
Kompiler memiliki kendali penuh atas pemecahan SMT, ekstraksi bukti, pemutaran
ulang kernel, dan penandatanganan sertifikat. Fungsi di `core.verify` beroperasi
pada nilai kebijakan dan metadata murni yang diteruskan ke kode pustaka: memanggil
`evaluate_attempt`, `validate_schema`, atau `verify_alpha_epsilon_correspondence`
tidak menjalankan solver SMT atau memalsukan jejak bukti yang diperiksa kernel.
:::

## Mulai cepat {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## Peta modul {#module-map}

| Submodul | Diekspor ulang di `core.verify`? | Peran |
|---|---|---|
| `core.verify.level` | Ya | `VerificationLevel` 12-varian, proyeksi ordinal, penguraian, dan predikat kapabilitas |
| `core.verify.attempt` | Ya | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, dan predikat hasil |
| `core.verify.certificate` | Ya | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, pencarian metadata |
| `core.verify.coherence` | Ya | Protokol koherensi α-cert ⟺ ε-cert, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | Tidak (mount terkualifikasi) | Inventaris `KernelRule` 38-aturan, klasifikasi `LemmaStatus`, dan kueri sensus |
| `core.verify.kernel_v0` | Tidak (mount terkualifikasi) | Model CoC bootstrap 5-konstruktor (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) dan `soundness_roster()` |
| `core.verify.kernel_self_soundness` | Tidak (mount terkualifikasi) | Aksioma `@kernel_discharge` menara refleksi predikatif |
| `core.verify.codegen_soundness` | Tidak (mount terkualifikasi) | Enam aksioma `@kernel_discharge` simulasi lintasan codegen |
| `core.verify.separation_soundness` | Tidak (mount terkualifikasi) | Aksioma `@kernel_discharge` penyelarasan permukaan `.vr` ↔ kernel logika pemisahan |

---

## Tingkat verifikasi {#verification-levels}

`core.verify.level` mendefinisikan dua belas strategi pelepasan yang diurutkan
secara ketat sepanjang tangga ordinal terhitung $\nu = \omega \cdot c + k$. Tidak ada
tingkat `Off`: `Runtime` ($\nu = 0$) adalah lantai dasarnya dan mempertahankan
pemeriksaan dinamis. `Refinement` dan `Termination` bukanlah tingkat terpisah —
pemeriksaan refinement dimulai pada `Static`, dan kewajiban terminasi/invarian
masuk pada `Thorough`.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — pemeriksaan dinamis
    | Static           // ν = 1     — aliran data / CBGR / pelipatan konstan
    | Fast             // ν = 2     — SMT solver tunggal terbatas
    | Formal           // ν = ω     — portofolio SMT penuh
    | Proof            // ν = ω+1   — bukti taktik + pemeriksaan ulang kernel
    | Thorough         // ν = ω·2   — formal + kewajiban invarian
    | Reliable         // ν = ω·2+1 — thorough + kesepakatan lintas-solver
    | Certified        // ν = ω·2+2 — reliable + ekspor sertifikat
    | CoherentStatic   // ν = ω·2+3 — α-cert + klaim ε simbolis
    | CoherentRuntime  // ν = ω·2+4 — α-cert + pemantau ε runtime
    | Coherent         // ν = ω·2+5 — pemeriksaan dua arah α/ε
    | Synthesize;      // ν ≤ ω·3+1 — pencarian terbalik melintasi ruang sintesis
```

`VerificationLevel` mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`
(merender string anotasi kanonik), dan `Debug` (merender nama varian).

### Tangga ordinal dan matriks kapabilitas {#ordinal-ladder-and-capability-matrix}

| Varian | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### Fungsi kueri tingkat {#level-query-functions}

Tingkat verifikasi proyek dikonfigurasi di `Verum.toml` atau melalui atribut
`@verify(<strategy>)` alih-alih dibaca dari status global ambien; `core.verify.level`
memaparkan fungsi murni atas `VerificationLevel` yang dipasok:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` bersifat peka huruf besar-kecil dan mengembalikan `Maybe.None` untuk
  string yang tidak dikenali.
- `is_stricter_than(a, b)` membandingkan pasangan ordinal secara leksikografis pada
  `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` mengembalikan `true` hanya untuk `Runtime` dan `Static`;
  `Fast` dan semua tingkat yang lebih kuat mensyaratkan bukti yang berhasil.

---

## Pengiriman percobaan bukti (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` mencerminkan `verum_verification::level` sehingga perkakas dan
pustaka pengguna dapat menerapkan kebijakan penghapusan pemeriksaan dan kegagalan
yang persis sama seperti kompiler.

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### Tabel keputusan kebijakan {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| `Fast` hingga `Synthesize` (termasuk strategi koheren) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` mengembalikan `true` untuk `EmitRuntimeCheck` dan
  `FallbackWithWarning(_)`, serta `false` untuk `ElideCheck` dan `HardFail(_)`.
- `is_hard_failure` mengembalikan `true` hanya untuk `HardFail(_)`.
- `is_warning` mengembalikan `true` hanya untuk `FallbackWithWarning(_)`.
- Baik `ProofAttempt` maupun `VerificationOutcome` mengimplementasikan
  `PartialEq`, `Eq`, `Clone`, dan `Debug`.

---

## Ringkasan amplop sertifikat (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` memaparkan tampilan minimal berorientasi baca atas
amplop sertifikat SMT kernel (`verum_kernel::SmtCertificate`). Membangun
sertifikat lengkap yang dapat diputar ulang dengan byte jejak bukti dibatasi hanya
untuk kernel agar kode pengguna tidak dapat memalsukan jejak.

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` mengembalikan `true` jika dan hanya jika
  `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`
  (versi `0` diterima untuk amplop pra-versi warisan).
- `get_metadata` memindai `cert.metadata` sesuai urutan penyisipan; jika satu kunci
  muncul lebih dari sekali, nilai kecocokan pertama yang menang.
- `metadata_count` mengembalikan `cert.metadata.len()`.
- `has_metadata` memeriksa keanggotaan kunci melalui referensi tanpa mengonsumsi
  `cert`.
- `CertificateSummary` mengimplementasikan `PartialEq`, `Eq`, `Clone`, dan `Debug`.
- Untuk penyimpanan bundel beralamat-isi bagi objek bukti di dalam arsip VBC, lihat
  [`core.proof.pcc`](/id/docs/stdlib/proof#proof-carrying-code-pcc-vr).

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## Koherensi operasional (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence` mendefinisikan permukaan saksi pustaka standar untuk
**koherensi operasional AC/OC** — memeriksa kesesuaian antara sertifikat
artikulasi ($\alpha$-cert, melalui `core.action.articulation.Articulation`)
dan sertifikat pemberlakuan ($\varepsilon$-cert, melalui
`core.action.enactments.Enactment`) di bawah strategi `@verify(coherent)`.

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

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
```

### Fungsi dan instans referensi {#functions-and-reference-instance}

| Simbol | Tanda tangan / peran |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` hanya untuk `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — mengembalikan `"Decidable"`, `"SemiDecidable"`, atau `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — membaca putusan keterputusan (decidability verdict) sertifikat |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` jika dan hanya jika `cert.is_round_trip_id()` dan `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Implementasi konkret `@derive(Clone)` dari `CoherenceCert` untuk teorema yang koheren secara trivial di mana $\alpha$-cert dan $\varepsilon$-cert berimpit (`round_trip_witness` mengembalikan `Maybe.Some(RoundTripWitness.Identity)`, `verdict` mengembalikan `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` mengimplementasikan `PartialEq`, `Eq`, `Display` (`"decidable"`,
`"semi-decidable (<bound>)"`, `"undecidable: <reason>"`), dan `Debug`.

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## Permukaan atestasi meta-teoretik dan keandalan {#meta-theoretic-and-soundness-attestation-surface}

Kelima modul di bawah ini **tidak** diekspor langsung dari akar `core.verify`.
Mount modul-modul tersebut melalui jalur terkualifikasi saat menulis penelusur audit,
inspeksi metateori, atau korpus bukti yang merujuk batas pelepasan kernel.

### Inventaris keandalan aturan kernel (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` mencerminkan 38 pengenal aturan yang dibagikan dengan
`crates/verum_kernel/` (`KERNEL_RULE_COUNT = 38`) di tujuh fragmen `RuleCategory`
(`CatStructural`, `CatCubical`, `CatRefinement`, `CatQuotient`,
`CatInductive`, `CatSmtAxiom`, `CatDiakrisis`).

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### Klasifikasi jujur per aturan {#honest-per-rule-classification}

Inventaris ini secara sengaja membedakan klasifikasi skema abstrak, penilaian
model yang hilang, penolakan yang dapat dieksekusi, dan sitasi kerangka kerja eksternal:

| Klasifikasi | Jumlah | Aturan | Arti |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Diklasifikasikan sebagai terbukti dalam **skema aturan abstrak**; bukti korespondensi tetap diperlukan untuk mengikat keputusan pemeriksa yang dapat dieksekusi ke model |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Pemeriksaan kernel yang dapat dieksekusi yang penilaiannya (pertidaksamaan kedalaman modal, registri deklarasi, kepositifan ketat, pengetikan cabang, pencarian aksioma otoritatif) tidak dapat diekspresikan dalam ekspor abstrak |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Secara eksplisit **ditolak** oleh kernel yang dapat dieksekusi (berbeda dari asumsi yang diterima/admitted) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Mempertahankan referensi `mathlib4` atau `zfc` hulu yang belum terverifikasi yang diarahkan melalui `core.verify.kernel_v0.lemmas.*` |
| `Admitted` | 0 | (tidak ada) | Nol penerimaan eksplisit dalam inventaris |

#### API Publik {#public-api}

| Modul / ekspor ulang | Simbol |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(bidang rekaman/varian bersifat privat)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(bidang rekaman/varian bersifat privat)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Model CoC bootstrap (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` mendefinisikan bahasa suku Calculus of Constructions
de Bruijn 5-konstruktor minimal dan model derivasi 10-aturan. Perhatikan bahwa
berkas payung `mod.vr` di bawah `kernel_v0`, `kernel_v0/lemmas`,
`kernel_self_soundness`, `codegen_soundness`, dan `separation_soundness` tidak
mengekspor ulang submodulnya secara publik; mount submodul daun secara langsung
(misalnya `core.verify.kernel_v0.soundness.soundness_roster`). Bidang
`RuleSoundnessRecord` dan `LemmaStatus` di `kernel_v0.soundness` bersifat publik
untuk inspeksi audit, sementara bidang suku/konteks/derivasi tingkat lebih
rendah tetap privat-modul (gunakan konstruktor dan pengakses yang disediakan):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`,
  `Lam`, `App`, dengan konstruktor `variable`, `universe`, `type_universe`,
  `product`, `abstraction`, `application`, serta `same_term`, `substitute`,
  `is_strictly_positive`, dan `occurs_in`.
- **`Context` dan `Judgment`** (`core.verify.kernel_v0.{context, judgment}`):
  tumpukan tipe de Bruijn (`empty`, `depth`, `extend_context`, `lookup`,
  `lookup_shifted`), `ForwardAxiomWitness`, dan penilaian pengetikan `Judgment`.
- **`Derivation` dan `DefinitionalEquality`**: `Derivation` 10-kasus (`Var`,
  `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`,
  `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`,
  dengan konstruktor `reflexivity`, `beta_step`, `eta_step`, `then_step`),
  `term_of`, `type_of`, dan konstruktor aturan di bawah `core.verify.kernel_v0.rules.*`.
- **Daftar audit (`core.verify.kernel_v0.soundness.soundness_roster()`)**:
  mengembalikan 10 entri `RuleSoundnessRecord` dengan
  `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 aturan
  (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) ditandai `Proved`, dan 6 aturan
  (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`) merujuk
  pada lima deklarasi lema `@framework` dalam berkas daun di bawah
  `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`,
  `cartesian_closure_for_pi`, `church_rosser_confluence`,
  `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Model bootstrap vs kernel native produksi"}
`core.verify.kernel_v0` adalah model bootstrap sisi Verum dan **berbeda dari
pemeriksa native produksi** di `crates/verum_kernel/`. Lima deklarasi
di `core.verify.kernel_v0.lemmas/` adalah aksioma `@framework` yang mengutip
literatur eksternal (`mathlib4` / `zfc`), bukan bukti Verum mandiri yang diperiksa
mesin. Jangan perlakukan `kernel_v0` sebagai bukti keandalan independen bagi
pemeriksa yang dapat dieksekusi.
:::

### Modul atestasi keandalan (aksioma `@kernel_discharge`) {#soundness-attestation-modules-kerneldischarge-axioms}

Tiga submodul khusus mendeklarasikan aksioma `@kernel_discharge(...)` yang dipasangkan
dengan sitasi `@framework(...)` agar korpus bukti dan subperintah audit dapat
merujuk batas meta-teoretik dan kompiler secara eksplisit:

| Modul | Aksioma `@kernel_discharge` terdeklarasi | Cakupan & catatan kepercayaan |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Mencatat batas menara refleksi meta-teoretik di bawah `ZFC + 2-inacc` (secara eksplisit mengakui ketaklengkapan Gödel alih-alih mengklaim konsistensi-diri internal) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Mencerminkan enam lintasan kompiler yang dilacak oleh `verum audit --codegen-attestation`; saat ini diterima dengan sitasi diagram simulasi terpublikasi alih-alih bukti simulasi Verum termekanisasi |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Mengatestasikan penyelarasan struktural antara `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) dan `crates/verum_kernel/` |

---

## Status kesesuaian {#conformance-status}

| Submodul | Status | Rangkaian kesesuaian & catatan |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Ekspor ulang payung dari submodul kebijakan dan sertifikat yang terverifikasi |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 tingkat, penguraian, proyeksi ordinal, predikat kapabilitas |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — pengiriman kebijakan (`evaluate_attempt`), predikat hasil, dan `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, pencarian metadata, `has_metadata`, dan `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — protokol koherensi α/ε dan `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — skema penilaian abstrak, tingkat model semesta, kategori aturan, inventaris korpus teorema, dan klasifikasi `LemmaStatus` (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — sintaksis/substitusi `CoreTerm`, `Context` de Bruijn, `Derivation`/`DefinitionalEquality`, aturan pengetikan yang dapat dieksekusi (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), pembantu lema pelepasan (`beta`, `cartesian`, `eta`, `sub`, `subst`), dan `soundness_roster()` 10-aturan |
| `core.verify.kernel_self_soundness` | **undocumented** | Aksioma `@kernel_discharge` menara refleksi |
| `core.verify.codegen_soundness` | **undocumented** | Aksioma `@kernel_discharge` simulasi lintasan codegen |
| `core.verify.separation_soundness` | **undocumented** | Aksioma `@kernel_discharge` penyelarasan logika pemisahan |

## Implementasi sisi kompiler {#compiler-side-implementation}

Jalur pipa verifikasi kompiler yang menopang deklarasi ini berada di:

- `crates/verum_smt/` — pengiriman verifikasi formal agnostik-solver
- `crates/verum_kernel/` — pemeriksa bukti tepercaya dan verifikasi sertifikat
- `crates/verum_verification/` — pembuatan kondisi verifikasi dan proyeksi tingkat
- `crates/verum_compiler/src/phases/verification_phase.rs` — integrasi jalur pipa kompiler

## Lihat juga {#see-also}

- **[Verifikasi → verifikasi bertahap](/id/docs/verification/gradual-verification)** — bagaimana tingkat `@verify(...)` mengarahkan kompilasi.
- **[Verifikasi → koherensi](/id/docs/verification/coherence)** — semantik koherensi operasional α/ε.
- **[Verifikasi → kernel tepercaya](/id/docs/verification/trusted-kernel)** — arsitektur pemeriksa bukti native.
- **[Verifikasi → kernel v0](/id/docs/verification/kernel-v0)** — spesifikasi CoC bootstrap.
- **[Verifikasi → atestasi codegen](/id/docs/verification/codegen-attestation)** — atestasi simulasi lintasan kompiler.
- **[Verifikasi → menara refleksi](/id/docs/verification/reflection-tower)** — batas refleksi predikatif.
- **[Stdlib → proof](/id/docs/stdlib/proof)** — bundel bukti, refleksi refinement, kontrak, taktik, dan jembatan kernel.
- **[Stdlib → logic](/id/docs/stdlib/logic)** — aljabar logika modal Kripke, linear, dan pemisahan.
