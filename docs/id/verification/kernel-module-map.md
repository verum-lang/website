---
sidebar_position: 5
title: "Peta modul kernel — inventaris infrastruktur tepercaya"
description: "Setiap modul dalam crate verum_kernel, apa fungsinya, kepercayaan apa yang ditanggungnya, dan bagaimana gerbang audit menggunakannya."
slug: "/id/docs/verification/kernel-module-map"
locale: "id"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "e347bf6cf6b98c1a"
---

# Peta modul kernel {#kernel-module-map}

Crate `verum_kernel` berisi pemeriksa bukti, mesin inferensi,
registri metadata, dan audit diagnostik. Keanggotaan dalam crate ini tidak
memberikan otoritas pembuktian kepada setiap modul. Peta ini membedakan perannya masing-masing; tinjauan kepercayaan
harus mengikuti jalur penerimaan tertentu yang digunakan oleh suatu sertifikat.

Untuk ikhtisar arsitektur berlapis lihat
[Kernel tepercaya](./trusted-kernel.md). Untuk gerbang audit yang
mengonsumsi modul-modul ini lihat
[Protokol audit](../architecture-types/audit-protocol.md).

---

## Mulai cepat {#quick-start}

Klasifikasikan batas kepercayaan berlapis Verum antara kernel inti tak tereduksi dan lapisan audit diferensial:

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## Memeriksa konteks pengetikan di Verum {#inspecting-a-typing-context-in-verum}

Dalam pustaka standar, `core.verify.kernel_soundness.judgment.Context` memiliki urutan teratur dari ikatan nama dan tipe. Buat konteks kosong dengan `Context.new()` dan perluas dengan `bind`. Ketika dua ikatan berbagi nama yang sama, `context_lookup` meminjam tipe yang paling baru. Nama yang tidak ada menghasilkan `Maybe.None`. `context_length` menghitung setiap ikatan, termasuk yang tertutupi (shadowed). Gunakan `core_term_head` untuk memeriksa bentuk luar dari suku yang dipinjam sementara konteks tetap mempertahankan muatannya.

## 1. Lapisan kepercayaan A — inti tak tereduksi {#1-trust-layer-a-the-irreducible-core}

Minimum yang harus dipercaya demi keabsahan (soundness):

| Modul | Peran |
|--------|------|
| `proof_checker` | Pemeriksa Π/Σ/Id berbasis substitusi, induktif-terindeks orde-pertama, dan `Let` transparan (17 aturan): `infer` / `check` dua arah, penanganan semesta (universe), `whnf` berbatas bahan bakar (fuel-bounded), dan substitusi penghindar-penangkapan (capture-avoiding). |
| `proof_checker_nbe` | Pemeriksa normalisasi-dengan-evaluasi (normalization-by-evaluation) menggunakan klosur dan kutipan berindeks tingkat. Lihat [pengujian diferensial](./two-kernel-architecture.md) untuk pemeriksaan kesepakatan pada keputusan (judgment) yang diberikan. |
| `proof_checker_meta` | Operasi pengangkatan semesta (universe-lift), termasuk `shift_universes` dan `shift_universes_in_context`. Transformasi suku tidak membuktikan teorema konsistensi-diri. |
| `support` | Keluarga penormal `CoreTerm` bersama (`normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives` di atas penggerak berbatas `NORMALIZE_STEP_LIMIT`), `substitute` penghindar-penangkapan, `definitional_eq` / `definitional_eq_with_axioms`, serta validator amplop gagal-tertutup `replay_smt_cert` / `replay_smt_cert_with_obligation` (yang memvalidasi skema/hash amplop dan mengembalikan `Err(KernelError::UnsupportedSmtCertificate)`). Operasi kofibrasi dan interval berada secara terpisah di `cofibration.rs` dan `interval.rs`. |
| `term` | Tipe data `CoreTerm` — representasi suku pembuktian. 32 konstruktor mencakup `Var` / `Constructor` / `Universe` / Π / Σ + kubikal (`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`) + penyempurnaan (refinement) + kuosien (`Quotient` / `QuotIntro` / `QuotElim`) + induktif (`Inductive` / `Elim`) + amplop SMT (`SmtProof`) + aksioma kerangka kerja + Diakrisis (`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`). |
| `ctx` | Konteks pengetikan (`Context`) + atribusi aksioma kerangka kerja (`FrameworkId`). Permukaan: `extend` / `lookup` / `depth`; setiap aksioma terdaftar membawa `FrameworkId` sehingga `verum audit --framework-axioms` dapat mencacah seluruh himpunan kepercayaan eksternal. |
| `errors` | `CheckError` / `KernelError` — permukaan galat kernel. |
| `verdict` | `VerificationVerdict` kanonik, termasuk `StructuralOnly`. Agregasi mempertahankan kewajiban struktural; kewajiban tersebut tidak dapat menjadi bukti yang tuntas melalui penggabungan dengan keputusan lain yang diterima yang tidak terkait. |
| `canonical_battery` | Rangkaian kanonik 24-sertifikat — sumber kebenaran tunggal yang dibagikan oleh `verum audit --differential-kernel` (N-kernel dalam proses) dan `--differential-lean-checker` (Rust ↔ Lean). Setiap `CanonicalCert` membawa `expected_outcome` miliknya sendiri (tanpa tabel pencarian paralel). |
| `equivalence` | Ekuivalensi-alfa sintaks `CoreTerm` bernama, yang membandingkan nama terikat berdasarkan posisi pengikat termasuk pembayangan leksikal sembari mempertahankan identitas nama bebas. |
| `antichain` | Kanonikalisasi bersama (`minimal`) untuk bentuk normal kisi distributif berhingga yang digunakan oleh aljabar interval dan kofibrasi. |
| `record_telescope` | Operasi rekaman bernama yang dielaborasi ke aturan Σ biasa milik kernel melalui substitusi terurut dan rencana tulis-parsial. |

Jalur penerimaan asli portabel di `verum_proof` menggunakan pemeriksa substitusi
dan normalisasi untuk suatu keputusan eksak. Sertifikasi sumber menambahkan
pengurai (parser) dan pengelaborasi bercakupan ke jalur tersebut. Aturan `CoreTerm` lain, adaptor
solver, dan manifes bootstrap memiliki kewajiban kepercayaan terpisah; mengutip
pemeriksa asli tidak membuktikan kebenaran adaptor tersebut.

---

## 2. Lapisan kepercayaan B — lapisan diferensial dan registri {#2-trust-layer-b-the-differential-and-registry-layer}

| Modul | Peran |
|--------|------|
| `differential` | Perangkat uji kernel diferensial — menjalankan setiap sertifikat melalui setiap kernel yang terdaftar. |
| `differential_fuzz` | Fuzzer mutasi berbasis properti di atas registri kernel (tata bahasa mutasi 11-varian). |
| `kernel_registry` | Trait registri N-kernel `KernelChecker` (`name` + `description` + `verify`) + `KernelV0Kernel` (Algoritma C) + agregator `verify_all` yang menghasilkan `AgreementVerdict`. |

Modul-modul ini memunculkan kepercayaan *implementasi-kernel* pada waktu audit
(`verum audit --differential-kernel{,-fuzz}`).

---

## 3. Lapisan kepercayaan C — registri audit & meta-keabsahan {#3-trust-layer-c-the-audit-registry-meta-soundness}

| Modul | Peran |
|--------|------|
| `zfc_self_recognition` | Registri audit `KernelRuleId` 7-aturan + dekomposisi ZFC + kardinal tak terjangkau per aturan. |
| `reflection_tower` | Jejak yang dideklarasikan dan diagnostik refleksi berhingga; `StructuralOnly`, tanpa penuntasan bukti ([menara refleksi](./reflection-tower.md)). |
| `reflection` | Primitif refleksi tingkat-meta (pengkodean Gödel, refleksi suku). |
| `godel_coding` | Penomoran Gödel untuk manipulasi bukti tingkat-meta. |

Modul-modul ini mengorganisasi meta-teori yang dimaksud dan diagnostiknya. Suatu
sampel berhingga, jejak kardinal yang dideklarasikan, atau entri bibliografi bukanlah
bukti dari teorema matematika yang disebutkan. Secara khusus, registri ini tidak
membentuk jalan memutar terhadap teorema ketidaklengkapan Gödel.

---

## 4. Sistem tipe arsitektural (ATS-V) {#4-architectural-type-system-ats-v}

| Modul | Peran |
|--------|------|
| `arch` | Enam primitif arsitektural tingkat atas — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape` (relasi komposisi berada di `arch_composition`, klasifikasi stratum-MSFS di `MsfsStratum`). |
| `arch_parse` | Pengurai argumen-bernama `@arch_module(...)` → `Shape`. |
| `arch_phase` | Fase pemeriksaan-tipe arsitektural — fase pemeriksaan tipe arsitektural yang terhubung ke alur kompilator. |
| `arch_anti_pattern` | Katalog anti-pola 46-pola (`ATS-V-AP-001`..`ATS-V-AP-046`) dengan kode galat stabil yang mencakup arsitektur struktural, MTAC, higienitas artikulasi, dan kejujuran bukti. |
| `arch_composition` | Aljabar komposisi `Shape ⊗ Shape`. |
| `arch_corpus` | Invarian korpus lintas-cog (deteksi siklus, regresi siklus hidup transitif). |
| `arch_mtac` | Primitif Kalkulus Arsitektural Modal-Temporal (Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_probe` | Kuar contoh penyangkal yang dapat dieksekusi — satu kuar `Shape` + `DiagnosticContext` yang dapat dipalsukan per kode daftar anti-pola. |
| `arch_rows` | Aljabar baris-kapabilitas mengutamakan-inferensi (kisi tanpa puncak `⊤`, produk provenans, komposisi `carry(T)`, dan pemeriksaan aliran domain). |
| `arch_counterfactual` | Mesin penalaran kontrafaktual + ekstraksi metrik. |
| `arch_adjunction` | Penganalisis adjungsi untuk pemfaktoran ulang (4 adjungsi kanonik). |
| `arch_yoneda` | Pemeriksa ekuivalensi Yoneda sesuai spesifikasi ATS-V §20.7. |
| `arch_capability_inference` | Ontologi kapabilitas — penyelesai panggilan-primitif → `Capability` yang memasok `PhaseInputs.inferred_used_capabilities` (AP-001 CapabilityEscalation). |
| `arch_transitive` | Penjelajahan graf-sejawat transitif untuk pemeriksaan ATS-V multi-lompatan (AP-019 FoundationDowngrade, dll.). |

Untuk dokumentasi permukaan lihat
[Arsitektur-sebagai-Tipe](../architecture-types/index.md).

---

## 5. Tujuan verifikasi & penyalur {#5-verification-goals-dispatchers}

| Modul | Peran |
|--------|------|
| `verification_goal` | Tipe `VerificationGoal` terpadu — permukaan verifikasi tunggal yang mencakup kontrak fungsi, proposisi teorema, dan predikat tipe penyempurnaan. |
| `separation_logic` | Primitif logika pemisahan sadar-heap — permukaan verifikasi untuk program berkeadaan ([logika pemisahan](./separation-logic.md)). |
| `cert` | Amplop penyelesai `SmtCertificate` tak tepercaya (berversi skema, membawa bita jejak buram dan hash kewajiban). `replay_smt_cert` memvalidasi metadata amplop dan menolak semua amplop yang dikenali dengan `KernelError::UnsupportedSmtCertificate` karena jejak penyelesai yang buram tidak memiliki rekonstruksi bukti terperiksa; penyelesai otomatis tidak dikeluarkan dari TCB oleh amplop ini. |
| `intrinsic_dispatch` | Penyaluran diagnostik intrinsik. Penanda yang dihitung dan sitasi menghasilkan bukti struktural; keduanya tidak membuktikan teorema yang dinamai oleh suatu anotasi. |
| `inductive` | Pendaftaran tipe induktif + penjelajah positivitas-ketat (`K-Pos`). |
| `infer` | Mesin inferensi tipe untuk permukaan kernel yang lebih luas. |

---

## 6. Infrastruktur kategoris dan kubikal {#6-categorical-and-cubical-infrastructure}

Sebagian besar kernel mengirimkan primitif ∞-kategoris dan kubikal
yang digunakan oleh korpus pembuktian. Setiap modul berkorespondensi dengan struktur
matematika bernama:

| Modul | Struktur matematika |
|--------|----------------------|
| `adjoint_functor` | Teorema Funktor Adjoin (HTT 5.5.2.9 / Special AFT) — aturan kernel algoritmik V0 yang membangun pasangan adjoin L ⊣ R dari kondisi himpunan-solusi. |
| `cartesian_fibration` | Fibrasi Kartesian / koKartesian (HTT 3.1) + Pelurusan / Pelepasan-lurus (Straightening / Unstraightening, HTT 3.2.0.1) — aturan kernel algoritmik. |
| `cofibration` | Kalkulus kofibrasi kubikal — subsumsi interval dan aljabar rumus-muka. |
| `factorisation` | Sistem faktorisasi pada (∞,1)-kategori — aturan kernel algoritmik V0 (HTT 5.2.8). |
| `grothendieck` | Konstruksi ∞-Grothendieck (HTT 5.1.4) — aturan kernel algoritmik. |
| `infinity_category` | Infrastruktur kernel (∞,n)-kategoris asli. |
| `infinity_topos` | Infrastruktur (∞,1)-topos — aturan kernel algoritmik (Lurie HTT 6.1). |
| `interval` | Aljabar interval De Morgan bebas (`IntervalLiteral` / `IntervalExpr`), terpisah dari kofibrasi titik-ujung dan suku semesta fibran. |
| `limits_colimits` | Limit dan kolimit dalam (∞,1)-kategori — aturan kernel algoritmik (HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Bikategori pecahan Pronk (Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | Subkategori reflektif (HTT 5.2.7) — aturan kernel algoritmik. |
| `total_glue` (`total_glue.rs` + `total_glue/equivalence.rs`, `total_glue/partial.rs`, `total_glue/partial/substitution.rs`) | Aturan `Glue` ketat turunan pada muka total atau tutupan parsial berhingga (`GlueCover`), termasuk proyeksi bidang `Equiv<T, A>` terspesialisasi dan substitusi interval koordinat tunggal. |
| `truncation` | n-pemotongan τ_{≤n} untuk (∞,1)-kategori — aturan kernel algoritmik V0 (HTT 5.5.6). |
| `universe_ascent` | Aturan kernel koherensi-kategoris `K-Universe-Ascent` + `UniverseTier` — memverifikasi penerapan meta-pengklasifikasi `M_stack(α)` menaikkan hierarki semesta secara sah. |
| `whitehead` | Kriteria Whitehead untuk ekuivalensi (∞,n) — aturan kernel algoritmik V0 (HTT 1.2.4.3 yang digeneralisasi). |
| `yoneda` | Penyematan Yoneda + perluasan ∞-Kan — aturan kernel algoritmik. |

Modul-modul ini mengutip literatur matematika yang diterbitkan; isinya
diterima di bawah penanda `@framework(...)` yang terlihat oleh
[audit aksioma kerangka kerja](./framework-axioms.md).

---

## 7. Adaptor keabsahan {#7-soundness-adapters}

| Modul | Peran |
|--------|------|
| `axiom` | Konstruktor `CoreTerm::Axiom` — satu-satunya jalur dari sitasi eksternal menuju suku yang dapat diperiksa kernel. |
| `framework_citation` | `@framework(name, "...")` → lapisan data `FrameworkCitation` + pengumpul manifes. |
| `accessibility` | Adámek-Rosický 1.26 — penutupan kolimit terfilter-λ algoritmik dari kategori dapat-diakses-κ (poros penopang-beban MSFS kedua setelah konstruksi Grothendieck HTT 5.1.4; membuka blokir MSFS §6.1 bagian-β Langkah 4 dan konstruksi Lemma 10.3 (ι, r) berbasis AR-AFT). |
| `foundation_profile` | Enum `FoundationProfile` — 10 varian yang mencakup keluarga ZFC (`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), keluarga MLTT (`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical`, dan `Cic`. Menggerakkan klasifikasi fondasi per korpus + penyaringan audit. |
| `foreign_system` | Enum `ForeignSystem` — sumber kebenaran tunggal untuk 7 sistem pembuktian eksternal yang menjadi target ekspor / pemeriksaan ulang Verum (`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`). |
| `diakrisis_bridge` | Mencatat hasil jembatan yang diasumsikan secara eksplisit dalam `BridgeAudit` bagi konsumen pembantu bolak-balik (round-trip) dan koherensi. |
| `eps_mu` | Memeriksa kondisi pada suku artikulasi dan pemberlakuan (enactment) yang diberikan. Saksi-τ umum tetap merupakan asumsi jembatan. Oleh karena itu inventaris skema menghilangkan aturan pengetikan `K_Eps_Mu` umum. |
| `depth` | Saksi kedalaman iterasi-M untuk keluarga penyempurnaan — baik `m_depth` (bernilai berhingga, Diakrisis T-2f*, digunakan oleh `K-Refine` dasar) maupun `m_depth_omega` (bernilai ordinal melalui prefiks bentuk-normal-Cantor di bawah ε₀, stratifikasi transfinit Teorema 136.T, digunakan oleh `K-Refine-omega`). |

### 7a. Submodul `soundness/` {#7a-the-soundness-submodule}

Submodul `soundness/` berisi pemancar model-aturan untuk asisten pembuktian
eksternal. Pemancar ini terpisah dari sertifikasi sumber asli. Model yang
dihasilkan dapat mengasumsikan aturan pengetikannya sendiri, mempostulatkan suatu hasil, atau membuktikan klaim
tentang representasi yang disederhanakan; penerimaan oleh pembukti eksternal saja
tidak membuktikan keabsahan implementasi Verum ataupun korespondensi
dengan teorema korpus asli. Modul-modulnya meliputi:

| Modul | Peran |
|--------|------|
| `soundness::mod` | Memiliki inventaris status aturan kanonik, asumsi IOU terdaftar, dan pemeriksaan penyimpangan. Mencatat penolakan asli dan keputusan model yang hilang secara terpisah. |
| `soundness::lean` | Memancarkan skema `Typing` abstrak yang didukung beserta bukti konstruktornya di Lean. |
| `soundness::coq` | Memancarkan skema `Typing` abstrak yang didukung beserta bukti konstruktornya di Coq. |
| `soundness::isabelle` | Memancarkan bukti untuk fragmen struktural yang mencakup variabel, semesta, fungsi bergantung, dan pasangan bergantung. |
| `soundness::agda` | Memancarkan inventaris aturan dalam Cubical Agda. Artefak tersebut mencatat sitasi serta penghilangan dan tidak menyediakan bukti pengetikan. |
| `soundness::discharge_status` | Mendefinisikan `DischargeStatus` terpisah yang digunakan oleh manifes atestasi bootstrap dan codegen. |
| `soundness::kernel_v0_manifest` | Tabel pemverifikasi manifes `kernel_v0` (10 aturan bootstrap: K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | Penjelajah resolusi ketergantungan. Melaporkan `dependencies_resolved` secara terpisah dari `proof_status` dan `unverified_theorems`; modul ini tidak memeriksa tipe penerapan bukti. |
| `soundness::corpus_export` | Penyerialisasi korpus per fondasi. |
| `soundness::expr_translate` + `soundness::proof_body_translate` | Penerjemah AST → ekspresi / skrip-taktik per fondasi. |

`verum audit --trust-extension-report` mengklasifikasikan aturan-aturan dalam
`canonical_rules()` sebagai `Proved`, `UnverifiedFrameworkReference`,
`Admitted`, `Unsupported`, atau `ModelUnavailable`. Klasifikasi `Proved`
berkaitan dengan skema aturan abstrak. [Aksioma kerangka kerja](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. Atestasi pembangkitan kode (codegen-attestation) {#8-codegen-attestation}

| Modul | Peran |
|--------|------|
| `codegen_attestation` | Manifes penuntasan-kernel pembangkitan kode per lintas (teorema simulasi bergaya CompCert). |

Gerbang audit `verum audit --codegen-attestation` menelusuri invarian
per lintas dari setiap lintas pembangkitan kode.

---

## 9. Infrastruktur taktik + pembuktian {#9-tactic-proof-infrastructure}

| Modul | Peran |
|--------|------|
| `tactic_elaborator` | Elaborasi taktik-ke-suku-pembuktian — menghubungkan badan bukti Verum (blok `proof { ... }`) ke nilai `Certificate` yang dapat diperiksa kernel melalui `CoreTerm`. |
| `tactics_industrial` | Infrastruktur taktik kelas industri — taktik produksi (`lia` / `decide` / `induction` / `congruence` / `eauto` / …) yang menutup sub-tujuan melalui prosedur keputusan atau rekursi struktural, **bukan** melalui delegasi SMT. |
| `proof_tree` | Fondasi pemutaran ulang `KernelProofNode` + pohon bukti untuk konsumsi Verum-native, kanonik, dan format-bukti ALETHE. |
| `proof_view` | Penjelajah keadaan-bukti interaktif — permukaan saat ini untuk menapak melalui pohon inferensi kernel. |
| `mechanisation_roadmap` | Manifes peta jalan mekanisasi HTT + Adámek-Rosický — aturan kernel algoritmik V0 yang mematok lintasan dari admit yang disitasi menuju penuntasan yang sepenuhnya diperiksa kernel. |

---

## 10. Bolak-balik (round-trip) + lintas format {#10-round-trip-cross-format}

| Modul | Peran |
|--------|------|
| `round_trip` | Membandingkan suku yang diberikan melalui operasi struktural dan bentuk-kanonik. `check_round_trip_v2` mencatat asumsi jembatan yang digunakannya. Inventaris skema menghilangkan aturan pengetikan `K_Round_Trip` umum. |
| `cross_format_gate` | Gerbang keras CI lintas format — matriks cakupan yang melacak bukti mana yang diekspor ke pembukti mana, memunculkan celah ke alur audit. |

Modul-modul ini mencatat pemeriksaan terjemahan dan cakupan. Batas penerimaan
[ekspor bukti](./proof-export.md) publik tetap terpisah: ekspor teorema
asing yang merusak informasi (lossy) ditolak alih-alih dipancarkan sebagai sertifikat.

---

## 11. Performa + caching {#11-performance-caching}

| Modul | Peran |
|--------|------|
| `normalize_cache` | `NormalizeCache` — memo DashMap untuk `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` yang dikunci pada hash struktural stabil; jalur cepat `definitional_eq`. |
| `ordinal` | Aritmetika ordinal asli untuk kernel — bentuk normal Cantor dengan perluasan kardinal besar; dikonsumsi oleh mesin kedalaman modal (`depth::m_depth_omega`) dan menara refleksi. |

---

## 12. Titik masuk pustaka {#12-the-library-entry-point}

| Modul | Peran |
|--------|------|
| `lib` | Berkas `lib.rs` crate — mengekspor ulang API publik beserta kode integrasi (konstanta `KERNEL_RULE_NAMES`, ekspor ulang `KernelProofNode` API publik, pembantu `record_inference`, dll.). |

---

## 13. Ringkasan jumlah modul {#13-module-count-summary}

```text
Lapisan A — inti tak tereduksi & sintaks inti : 12 berkas
Lapisan B — diferensial / registri          :  3 berkas (termasuk KernelV0Kernel di kernel_registry.rs)
Lapisan C — meta-keabsahan                  :  4 berkas
ATS-V                                       : 14 berkas (termasuk arch_probe, arch_rows, arch_capability_inference, arch_transitive)
Tujuan verifikasi / penyalur                :  6 berkas
Infrastruktur kategoris & kubikal           : 19 berkas (16 tingkat-atas + 3 berkas di bawah total_glue/)
Adaptor keabsahan                           : 20 berkas (8 tingkat-atas + 12 berkas di bawah soundness/)
Atestasi codegen                            :  1 berkas
Taktik / pohon bukti                        :  5 berkas
Bolak-balik / lintas format                 :  2 berkas
Performa / caching                          :  2 berkas
Titik masuk pustaka                         :  1 berkas (lib.rs)
                                            ──────────
                                              89 berkas .rs total
```

Inti tak tereduksi Lapisan A (`proof_checker.rs` + penggerak `support.rs`
pendukung yang dikonsumsi setiap aturan kernel untuk
normalisasi dan kesamaan definisional) adalah basis tepercaya yang
dapat dibaca auditor. Segala hal lainnya mengutip Lapisan A atau mengonsumsi
keluarannya. `cargo test -p verum_kernel --lib` mematok rangkaian uji-lib
yang luas beserta uji integrasi terhadap batas ini.

---

## 14. Referensi silang {#14-cross-references}

- [Kernel tepercaya](./trusted-kernel.md) — arsitektur aturan
  tiga lapisan.
- [Arsitektur tiga-kernel](./two-kernel-architecture.md) — Lapisan B.
- [Menara refleksi](./reflection-tower.md) — Lapisan C.
- [Logika pemisahan](./separation-logic.md) — permukaan pengguna
  modul `separation_logic`.
- [Aksioma kerangka kerja](./framework-axioms.md) — inventaris sitasi
  yang mengonsumsi `framework_citation`.
- [Arsitektur-sebagai-Tipe](../architecture-types/index.md) — modul-modul
  `arch_*`.
- [Protokol audit](../architecture-types/audit-protocol.md) —
  gerbang yang mengonsumsi semua hal di atas.
