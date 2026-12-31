---
sidebar_position: 3
title: "interoperabilitas teori"
description: "Registri teori, translasi ekstensi-Kan, audit koherensi descent, protokol pertukaran JSON-RPC, koordinat MSFS, penutupan kongruensi Nieuwenhuis-Oliveras, dan jembatan Morita lintas kerangka kerja."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus di seluruh 5 submodul dalam core-tests/theory_interop: bridges berstatus complete (dengan oc_dc_bridge memiliki rangkaian partial sendiri), serta core, protocol, congruence_closure, coord, dan coord_ordinal memiliki cakupan partial; paritas AOT native dan rangkaian MsfsCoord/MsfsTheoremCoord dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/id/docs/stdlib/theory-interop"
---

# `core.theory_interop` — primitif pertukaran teori {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` mengorganisasi, menerjemahkan, dan mengaudit **teori yang
direpresentasikan secara formal** sebagai objek dalam suatu ∞-topos. Modul ini
ditujukan bagi infrastruktur pembuktian dan perkakas eksternal (jembatan pembuktian
teorema, plugin IDE, dan penerjemah berbantuan LLM) yang saling bertukar atau
membandingkan teori formal antar sistem.

- **Lapisan cincin:** Cincin 5 (`domain`) di `core/rings.toml`; submodul
  `core.theory_interop.coord` yang ringan-ketergantungan berada lebih rendah pada
  **Cincin 3 (`runtime`)** sehingga `core.math.frameworks.registry` dan perkakas
  audit dapat menyelesaikan koordinat tanpa menarik seluruh lapisan ∞-topos atau
  JSON-RPC.
- **Jalur mount:** `core.theory_interop` (submodul `core`, `protocol`, `coord`,
  `congruence_closure`, dan `bridges`).

:::caution{title="Audiens"}
Jika Anda menulis kode aplikasi biasa, Anda tidak memerlukan modul ini.
Jika Anda sedang membangun perkakas verifikasi, jembatan asisten-pembuktian,
atau layanan perbandingan teori otomatis di atas Verum, lanjutkan membaca.
:::

## Tata letak modul {#module-layout}

| Submodul | Cincin | Operasi |
| --- | --- | --- |
| `core.theory_interop.core` | Cincin 5 | Memuat teori, menerjemahkan klaim (manual atau berbantuan orakel), memeriksa koherensi descent, mengaudit graf ketergantungan, dan mengklasifikasikan putusan |
| `core.theory_interop.protocol` | Cincin 5 | Tipe kawat JSON-RPC 2.0, pengurai parameter bertipe, server berstatus, dan penyalur (dispatcher) metode |
| `core.theory_interop.coord` | Cincin 3 | Klasifikasi putusan obstruksi (`TranslationVerdict`), aljabar `Ordinal` terhitung, dan koordinat MSFS `(framework, ν, τ)` |
| `core.theory_interop.congruence_closure` | Cincin 5 | Penutupan kongruensi Nieuwenhuis–Oliveras atas DAG term dasar (ground-term) berhingga |
| `core.theory_interop.bridges` | Cincin 5 | Registri jembatan Morita lintas kerangka kerja (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) dan penanda translasi berarah |

## Tumpukan arsitektur {#architecture-stack}

`core.theory_interop` adalah **lapisan aplikasi** di atas fondasi matematis di
bawah [`core.math`](/id/docs/stdlib/math). Konsumen `core.math` lainnya —
verifikasi, meta-teorema keabsahan kernel, dan logika pemisahan — tidak
menanggung biaya impor server JSON-RPC maupun registri jembatan.

```text
Lapisan aplikasi theory-interop (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — server JSON-RPC (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Cincin 3)
 ├── congruence_closure.vr — penutupan kongruensi term dasar Nieuwenhuis-Oliveras
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, registri MoritaBridgePair
        │
        ▼
Fondasi matematis (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, propagasi status
 ├── infinity_topos.vr  — ∞-topos, descent, pelanggaran koherensi
 ├── kan_extension.vr  — Lan/Ran, kategori koma, obstruksi
 ├── quantum_logic.vr  — status epistemik kuantum, matriks densitas
 ├── giry.vr           — monad Giry, LlmOracle, sample_above
 ├── cohesive.vr       — modalitas kohesif (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, ekstensi kognitif
 └── hott.vr           — HoTT kubikal, tipe jalur, ekuivalensi
```

## Memilih submodul interoperabilitas teori {#choosing-a-theory-interop-submodule}

| Kebutuhan | Gunakan | Permukaan utama |
| --- | --- | --- |
| Memuat graf klaim, menjalankan translasi manual atau berbantuan orakel, memeriksa koherensi descent, dan mengaudit siklus/tautan menggantung | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Memaparkan registri teori, translasi, audit, dan pemeriksaan koherensi melalui batas JSON-RPC 2.0 yang ketat | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Menyelesaikan koordinat MSFS `(framework, ν, τ)`, membandingkan ordinal terhitung, atau mengklasifikasikan putusan obstruksi di Cincin 3 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Memutuskan kesetaraan term dasar atas DAG berhingga dengan jaminan penghentian | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Memeriksa registri jembatan Morita dua arah (`OC ↔ DC`, `OWL 2 ↔ HTT`) atau menjalankan keputusan gauge konstruktif | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Menggunakan primitif matematis yang mendasarinya atau pelepasan bukti kernel mandiri tanpa JSON-RPC atau jembatan | [`core.math`](/id/docs/stdlib/math), [`core.proof`](/id/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Mulai cepat {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Operasi inti (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Registri dan pemuatan teori {#registry-and-theory-loading}

`new_registry()` mengembalikan `TheoryRegistry` kosong. `list_theories(&registry)`
mengembalikan nama-nama terdaftar dalam urutan pemuatan. `find_theory(&registry, &name)`
mengembalikan `Maybe<&LoadedTheory>`. `load_theory(&mut registry, theory)`
mengembalikan `Maybe.None` untuk nama kosong atau duplikat tanpa menghabiskan
handle; setiap teori yang diterima memperoleh handle bilangan bulat berurutan
berikutnya dimulai dari `1`.

`Theory.new(name)` membuat graf klaim bernama yang kosong. `add_claim(claim)`
menerima setiap pengenal klaim tak-kosong satu kali dalam urutan penyisipan
(yang mendefinisikan indeks bilangan bulat dalam pemetaan klaim).
`add_dependency(source, target)` mencatat tepi prasyarat dari klaim yang
dikenal, menolak target kosong dan tepi duplikat sembari mempertahankan target
yang hilang agar auditor dapat melaporkannya sebagai referensi menggantung.

| Tipe / Fungsi | Tanda tangan | Semantik |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | Registri dalam memori untuk teori yang dimuat dan translasi yang dicatat |
| `new_registry` | `fn() -> TheoryRegistry` | Membuat registri kosong (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Metode: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Mendaftarkan nama teori yang unik dan tak-kosong |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Meminjam entri teori terdaftar berdasarkan nama |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Nama terdaftar dalam urutan penerimaan |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `true` jhj terdapat catatan translasi untuk `(source, target)` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Memvalidasi dan mencatat (atau mengganti secara atomik) pemetaan klaim; pemetaan tak valid mempertahankan catatan sebelumnya |

### Translasi dan pemetaan berbantuan orakel {#translation-and-oracle-assisted-mapping}

Setiap klaim target menerima sebuah slot dalam `TranslationResult`.
`optimistic_rank(index)` mengembalikan peringkat status sumber terkuat yang
dipetakan ke target tersebut, dan `conservative_rank(index)` mengembalikan yang
terlemah (keduanya mengembalikan `Maybe.None` untuk target tak terpetakan atau
indeks di luar jangkauan). `target_count()` menghitung semua klaim target,
termasuk yang tidak terpetakan.

Untuk setiap target terpetakan, obstruksi lokal adalah
`min(|conservative - original| / max(original, 1), 1.0)`. Setiap target yang
tidak terpetakan menyumbangkan `1.0`. `quality()` sama dengan
`1.0 - average_obstruction()`, dan teori target yang kosong memiliki kualitas `1.0`.

| Tipe / Fungsi | Tanda tangan | Semantik |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Korespondensi tersimpan antara dua teori bernama |
| `TranslationResult` | Metode: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Batas status per-target dan statistik obstruksi agregat |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Mengevaluasi fungsi parsial dari pasangan `(source_idx, target_idx)`; mengembalikan `Maybe.None` pada indeks sumber berulang atau di luar jangkauan |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Meminta `sample_above(oracle, &ctx, confidence)` untuk setiap klaim sumber menggunakan `ContextEmbedding` yang diturunkan dari ID klaim, menyelesaikan ID klaim target yang cocok, melewati entri di luar kosakata atau keyakinan rendah, lalu mendelegasikan ke `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Mengklasifikasikan `result.average_obstruction()` melalui `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` untuk setiap putusan selain `TranslationVerdict.Untranslatable` |

### Pemeriksaan koherensi {#coherence-checking}

`check_coherence(&registry, &pairs)` memeriksa translasi yang tercatat untuk
pasangan nama teori berurutan yang diberikan. Catatan yang hilang menimbulkan
pelanggaran; untuk pasangan yang dapat dikomposisikan, ia memeriksa bahwa klaim
terpetakan berlanjut ke teori berikutnya serta membandingkan translasi langsung
dengan translasi komposisi dan deviasinya.

`CoherenceResult` mengimplementasikan `Display` dan `Debug` (`Eq` sengaja tidak
disertakan karena `Obstruction` membawa `List<CoherenceViolation>`).

| Tipe / Fungsi | Tanda tangan | Semantik |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Metode: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Pemeriksaan koherensi descent atas translasi yang tercatat |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` untuk `Coherent`, `false` untuk `Obstruction` (bahkan jika `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Mengembalikan `global_quality` ketika `Coherent`, atau `max(0.0, 1.0 - severity)` ketika `Obstruction` |

### Audit ketergantungan (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` mempropagasi status di seluruh graf klaim
(menurunkan status klaim yang prasyaratnya berstatus lebih lemah) dan menelusuri
graf secara iteratif untuk mendeteksi siklus serta referensi menggantung.
Kesehatan dihitung sebagai `1.0 - min(total_issues / claim_count, 1.0)` (atau
`1.0` ketika `claim_count == 0`). `audit_meta()` mengaudit meta-teori bawaan
tiga-klaim `T_meta`.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

Metode pengakses pada `AuditResult` (yang field-nya bersifat privat-modul): `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int`, dan `health(&self) -> Float`.

Teorema formal terbuktikan internal (`@verify(formal)`, `proof by auto`,
privat-modul di `core.theory_interop.core`): `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds`, dan `zero_obstruction_exact`.

## Protokol kawat JSON-RPC (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Tipe amplop dan pembantu respons {#envelope-types-and-response-helpers}

| Tipe / Fungsi | Tanda tangan / Field | Semantik |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(field privat)* | Konstruktor `JsonRpcRequest.new(id, method, params)`; `id = -1` menandai notifikasi |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(field privat)* | Pengakses `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; tepat satu dari `result` atau `error` terisi |
| `JsonRpcError` | `{ code: Int, message: Text }` *(field privat)* | Mengimplementasikan `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Konstruktor praktis yang menetapkan `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` jhj `resp.result` adalah `Maybe.Some(_)` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` jhj `resp.error` adalah `Maybe.Some(_)` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Mengembalikan kode galat numerik, atau `0` bila tidak ada galat |

### Rekaman parameter bertipe dan pengurai {#typed-parameter-records-and-parsers}

Pendekode parameter mengurai satu dokumen JSON lengkap melalui penguraian JSON
ketat (`core.encoding.json.parse_strict`) dan menolak kunci objek duplikat,
field tak dikenal di dalam badan teori, atau pengenal kosong. Muatan `body`
atau array pasangan (`map` / `pairs`) dapat diteruskan langsung sebagai JSON
maupun bersarang sebagai string terkode-JSON.

| Rekaman | Field | Fungsi pengurai |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(field privat)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — mengharapkan `name` dan `body` (`claims` dan/atau `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(field privat)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — mengharapkan `source`, `target`, dan `map` opsional |
| `AuditParams` | `{ theory_name: Text }` *(field privat)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — mengharapkan `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(field privat)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — mengharapkan `pairs` |

Setiap objek klaim dalam `body.claims` harus membawa tepat empat field:
`id`, `claim_type` (nama varian `ClaimType`), `content`, dan `status`
(nama varian `EpistemicStatus`).

### Server dan katalog metode {#server-and-method-catalogue}

`new_server()` mengembalikan `TheoryInteropServer` kosong.
`handle_request(&mut server, req)` (dibungkus oleh `serve_request`, yang
diekspor ulang di akar payung `core.theory_interop`) menyalurkan satu
permintaan dan mengembalikan responsnya.

| Metode | Parameter | Hasil JSON berhasil |
| --- | --- | --- |
| `theory/list` | Objek JSON (`{}`) | Array nama teori terdaftar dalam urutan pemuatan |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, hitungan (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`), dan `health` (mengaudit cuplikan dimiliki) |
| `claim/translate` | `source`, `target`, `map` opsional | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` atau `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | Objek JSON (`{}`) | Hasil audit `T_meta` bawaan |

**Kode galat yang dikembalikan oleh penyalur:**

| Kode | Arti |
| --- | --- |
| `-32601` | Metode tidak dikenal |
| `-32602` | Parameter tidak valid atau cacat, nama teori duplikat, atau pemetaan klaim di luar jangkauan |
| `1001` | Teori bernama tidak ditemukan dalam registri |
| `1002` | Pasangan teori yang diminta tidak memiliki translasi tercatat selama `theory/coherence` |

Contoh muatan parameter `theory/load`:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Jembatan lintas kerangka kerja (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` mendaftarkan paket penanda translasi berarah
sebagai entri `MoritaBridgePair` terpadu yang diaudit oleh
`verum audit --bridge-discharge`.

| Item | Tanda tangan / Nilai | Semantik |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Rekaman metadata untuk pasangan jembatan dua arah |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` jhj `pair.verdict` adalah `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Mendelegasikan ke `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` jhj `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `@framework(diakrisis, ...)` `axiom` | Klaim keabsahan generik yang menegaskan pasangan seimbang dan round-trip yang dapat diterima |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, penanda `1` / `1` | Pasangan Morita AC/OC terdaftar |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, penanda `31` / `31` | Pasangan Morita OWL 2 ↔ HTT terdaftar untuk fragmen yang dapat diputuskan DL |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Mengembalikan `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` dan `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

Jembatan maju (`owl2_to_htt.vr`) memetakan operator OWL 2 Direct Semantics
(`core.math.frameworks.owl2_fs`) ke citra kategoris Lurie HTT (presheaf,
monomorfisme, pasangan adjoint, limit/kolimit, dan funktor diperkaya), dan
jembatan balik (`htt_to_owl2.vr`) memetakan citra HTT tersebut kembali ke
pra-citra OWL 2 untuk fragmen yang dapat diputuskan DL. Kedua jembatan
mendeklarasikan **31 aksioma translasi publik berpasangan** yang cocok dengan
`MORITA_PAIR_OWL2_HTT` (`forward_markers: 31`, `inverse_markers: 31`) di enam
tingkatan: 5 aksioma tingkat kelas, 6 aksioma properti objek, 8 aksioma bendera
karakteristik, 7 aksioma ekspresi kelas, 2 aksioma individu, dan 3 aksioma
properti data (`DataProperty`, `DataSomeValuesFrom`, dan `DataAllValuesFrom`).

Setiap aksioma di `owl2_to_htt.vr` maupun `htt_to_owl2.vr` diparameterkan-saksi
atas protokol `Interpretation` OWL 2 dan ekspresi sumber dengan klausa `ensures`
tak-hampa yang digerbangi `Interpretation`.

:::note{title="Cakupan fragmen OWL 2 ↔ HTT"}
Ekuivalensi Morita bersifat setia untuk fragmen OWL 2 DL Direct Semantics
tanpa menyuntikkan asumsi dunia tertutup; objek HTT lebih tinggi di luar
fragmen yang dapat diputuskan DL hanya diaproksimasi.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

Beroperasi pada `Articulation` dan `Enactment` dari `core.action`:

| Item | Jenis / Tanda tangan | Semantik |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Adjoint kiri `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Adjoint kanan `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Wakil kanonik identitas pada fragmen saat ini |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Saksi ekuivalensi/pemisahan konstruktif |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Membandingkan artikulasi terkanonikalisasi secara konstruktif |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Klasifikasi keterputusan operasional |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Saat ini mengembalikan `GaugeVerdict.SemiDecidable` secara konservatif untuk setiap pasangan |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Rekaman saksi | Saksi terstruktur untuk aksioma Diakrisis Bab 16 (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## Koordinat MSFS dan aljabar ordinal (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` mengodekan ordinal terhitung berbentuk `ω · n + k` di bawah `ε_0`
menggunakan `{ public omega_coefficient: Int, public finite_offset: Int }`, diurutkan secara
leksikografis. Kedua komponen harus non-negatif; konstruktor mempertahankan
masukan `Int` mentah untuk diagnostik, sementara pasangan negatif yang tidak
valid tidak memiliki urutan ordinal ataupun label yang valid.

| Fungsi | Tanda tangan | Semantik |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Ordinal berhingga `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Urutan ketat leksikografis (`omega_coefficient` lalu `finite_offset`); `false` jika salah satu operan memiliki komponen negatif |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Kesetaraan struktural per-komponen (termasuk pasangan tidak valid) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Maksimum leksikografis; merambatkan operan yang tidak valid jika salah satu sisi tidak valid |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `true` jhj `o` valid dan `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `true` jhj `o` valid dan `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Merender `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"`, dll., atau `"invalid"` ketika salah satu komponen bernilai negatif |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord`, dan `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Deklarasi koordinat membedakan asal-usul label `(ν, τ)` suatu kerangka kerja
(`tau == true` untuk intensional, `false` untuk ekstensional) alih-alih
merekayasa label cadangan untuk kerangka kerja yang tidak dikenal:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — label koordinat
  `(ν, τ)` yang valid.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — memasangkan nama
  kerangka kerja dengan asal-usulnya (`msfs_coord(framework, ordinal, tau)`
  membangun entri `MsfsCoordOrigin.Supplied`; `coord_of(articulation)` mencari
  kerangka kerja artikulasi tersebut di katalog bawaan).
- Pengakses: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (mengembalikan `Maybe.None` untuk
  `Unregistered`, `MetaClassifier`, atau ordinal negatif tidak valid yang
  dipasok), `coord_as_text(c) -> Text`, dan `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` mempertahankan `MsfsCoord` yang sama
  (diverifikasi oleh `auto_induced_epsilon_coord_preserves(c)`).

| Kerangka kerja | Asal / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (label tidak berlaku) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | ekstensional (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | ekstensional (`false`) |
| `owl2_fs` | `Catalogue(1)` | intensional (`true`) |
| `petz_classification` | `Catalogue(2)` | ekstensional (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | intensional (`true`) |
| `lurie_htt` | `Catalogue(ω)` | intensional (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | ekstensional (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | intensional (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | intensional (`true`) |
| Nama kerangka kerja lainnya | `Unregistered` (`coord_label` mengembalikan `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
mengagregasi ketergantungan multi-kerangka-kerja suatu teorema melalui
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` dan merendernya
melalui `theorem_coord_as_text(t)`:

- `dependency_coords(t) -> List<MsfsCoord>` mengembalikan koordinat masukan
  secara berurutan (termasuk pengulangan dan asal-usul).
- `dependency_label(t) -> Maybe<MsfsLabel>` mengembalikan `Maybe.Some` dengan
  maksimum ordinal (`ord_max`) dan konjungsi `tau` di seluruh masukan ketika
  `coords` tidak kosong dan setiap ketergantungan memiliki `coord_label` yang
  valid; masukan kosong atau ketergantungan apa pun yang tidak berlabel/tidak
  valid menghasilkan `Maybe.None`. Lipatan ini menghitung batas atas
  ketergantungan dan tidak pernah menetapkan batas minimum penilaian
  (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`, `Untranslatable`;
mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`, `Debug`)
mengklasifikasikan skor obstruksi melalui `verdict_of(obstruction: Float)`.
`verdict_as_text` merender tag huruf kecil (`"morita"`, `"strong"`, `"moderate"`,
`"weak"`, `"untranslatable"`), dan `verdict_admits` mengembalikan `true` untuk
setiap varian kecuali `Untranslatable`.

| Obstruksi | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Penutupan kongruensi (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` mengimplementasikan prosedur penutupan
kongruensi term dasar **Nieuwenhuis–Oliveras** di atas
`core.collections.union_find.UnionFindInt`. Penyelesaian Knuth–Bendix sengaja
dihindari karena dapat divergen; penutupan kongruensi tabel-tanda-tangan atas
DAG term dasar berhingga selalu berhenti dalam paling banyak `O(|terms|)` putaran
(setiap putaran meng-hash tanda tangan term non-konstan `"symbol|c0,c1,..."`
dalam `O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### Referensi API {#api-reference}

| Tipe / Fungsi | Tanda tangan / Field | Semantik |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(field privat)* | Simpul dalam DAG term dasar berindeks bilangan bulat (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Mengonstruksi term dan menyimpan tembolok `arity` |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` jhj `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Kesetaraan sintaktis pra-penutupan pada `symbol`, `arity`, dan `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(field privat)* | Kesamaan masukan `lhs ≡ rhs` atas ID term |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Mengonstruksi persamaan |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(field privat)* | Semesta term berhingga lengkap dan persamaan yang akan ditutup |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Mengonstruksi himpunan persamaan |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(field privat)* | Kelas ekuivalensi akhir dan jumlah iterasi konvergensi |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Menyemai `UnionFindInt` dengan `eqs.equations` dan mengiterasi penggabungan tabel-tanda-tangan hingga titik tetap |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | ID wakil kanonik dari kelas ekuivalensi `t_id` |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `true` jhj `t1_id` dan `t2_id` berbagi wakil yang sama |

Aksioma batas-tepercaya `@framework(diakrisis, ...)` di `congruence_closure.vr`:
`congruence_close_terminates`, `congruence_close_sound`,
`congruence_close_complete`, dan `gauge_decidability_via_congruence_closure`.

### Contoh: menurunkan `f(a) ≡ f(b)` dari `a ≡ b` {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) mencakup `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta`, dan pembantu putusan |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) mencakup pengurai parameter JSON-RPC 2.0, keenam metode server, dan jalur galat `-32601`/`-32602`/`1001`/`1002` |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) mencakup konstruktor `Term`, kesetaraan sintaktis, propagasi kongruensi Nieuwenhuis–Oliveras, dan konvergensi titik tetap |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) dan `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) lulus di bawah interpreter; rangkaian `MsfsCoord` / `MsfsTheoremCoord` dilacak secara terpisah |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) mencakup `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`, dan `registered_morita_pairs()`, serta [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) mencakup `translate`, `inverse`, `canonicalize`, dan `decide_gauge_on_fragment`; `htt_to_owl2` bersifat setia pada fragmen yang dapat diputuskan DL dengan 31 penanda invers berparameter saksi yang dipasangkan 1-ke-1 dengan `owl2_to_htt` |

## Lihat juga {#see-also}

- **[Stdlib → math](/id/docs/stdlib/math)** — konstruksi ∞-topos, ekstensi-Kan, epistemik, dan Giry yang mendasarinya.
- **[Stdlib → action](/id/docs/stdlib/action)** — tipe `Articulation` dan `Enactment` yang dikonsumsi oleh `oc_dc_bridge` dan `coord`.
- **[Stdlib → proof](/id/docs/stdlib/proof)** — sertifikat bukti untuk teorema terjemahan.
- **[Verifikasi → proofs](/id/docs/verification/proofs)** — bagaimana teorema terjemahan muncul sebagai deklarasi `theorem` Verum.
- **[Verifikasi → MSFS coord](/id/docs/verification/msfs-coord)** — audit konsistensi koordinat operasional.
- **[Verifikasi → OWL 2](/id/docs/verification/owl2)** — sisi OWL 2 dari jembatan `owl2_to_htt`.
- **[Verifikasi → framework axioms](/id/docs/verification/framework-axioms)** — mengaudit batas `@framework` dan `@framework_translate`.
- **[Verifikasi → actic-dual](/id/docs/verification/actic-dual)** — dualitas AC/OC yang diwujudkan oleh `oc_dc_bridge`.
- **[Buku resep → OWL 2 reasoning](/id/docs/cookbook/owl2-reasoning)** — contoh penalaran ontologi ujung-ke-ujung.
