---
sidebar_position: 3
title: "interoperabilitas teori"
description: "Registri teori, penerjemahan, audit koherensi, protokol pertukaran JSON-RPC."
status: partial
locale: "id"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/id/docs/stdlib/theory-interop"
---

# `core.theory_interop` — primitif pertukaran teori {#core-theoryinterop-theory-interchange-primitives}

Modul pustaka standar berorientasi riset yang mengorganisasi, menerjemahkan, dan
mengaudit **teori yang direpresentasikan secara formal** sebagai objek dalam suatu
∞-topos. Ditujukan bagi infrastruktur pembuktian dan perkakas eksternal
yang perlu bertukar atau membandingkan teori antarperkakas
(jembatan pembuktian teorema, plugin IDE, penerjemah berbasis LLM).

:::note{title="Jalur modul kanonis"}
Impor API interoperabilitas teori dari `core.theory_interop` (atau
submodulnya `core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure`, dan `bridges`).
:::

:::caution{title="Audiens"}
Jika Anda menulis kode aplikasi, Anda tidak memerlukan modul ini.
Jika Anda membangun pembukti teorema di atas Verum atau
mengintegrasikan penalar otomatis eksternal, lanjutkan membaca.
:::

## Tata letak modul {#module-layout}

| Modul | Operasi |
|---|---|
| `core` | Memuat teori, menerjemahkan klaim, memeriksa koherensi, dan mengaudit kebergantungan |
| `protocol` | Menyalurkan permintaan dan menyandikan hasil JSON |
| `coord` | Menyelesaikan kerangka kerja yang dipublikasikan menjadi koordinat |
| `congruence_closure` | Memutuskan kesamaan antar-term dengan simbol fungsi tak terinterpretasi |
| `bridges` | Menerjemahkan antar-representasi teori yang didukung |

## Tumpukan arsitektur {#architecture-stack}

`core.theory_interop` adalah **lapisan aplikasi** dari tumpukan matematika
yang jauh lebih besar di bawah [`math`](/id/docs/stdlib/math). Pemanggil memperoleh API
satu baris; teori kategori tetap berada di luar titik pemanggilan.

Pemisahan ini disengaja. `core/math/` adalah rumah kanonis bagi
primitif matematika dan dapat digunakan kembali dari mana saja; modul ini adalah
antarmuka sempit yang berhadapan dengan pengguna untuk interoperabilitas teori. Hal lain yang
dibangun di atas `core/math/` — verifikasi, metateorema kesahihan kernel,
logika pemisahan — tidak menanggung biaya impor server JSON-RPC atau
registri jembatan.

```
Lapisan aplikasi interoperabilitas teori (modul ini)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — server JSON-RPC (theory/list, claim/translate, …)
        │
        ▼
Fondasi matematika (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory, dan cakupan klaim berhingga
 ├── infinity_topos.vr  — ∞-topos, descent, pelanggaran koherensi
 ├── kan_extension.vr   — Lan/Ran, kategori koma, obstruksi
 ├── quantum_logic.vr   — keadaan epistemik kuantum, matriks densitas
 ├── giry.vr            — monad Giry, orakel LLM
 ├── cohesive.vr        — modalitas kohesif (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, ekstensi kognitif
 └── hott.vr            — HoTT kubikal, tipe jalur, ekuivalensi
```

## Mulai cepat {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Tipe inti {#core-types}

### Registri {#registry}

`new_registry()` mengembalikan registri kosong. `list_theories(&registry)` mengembalikan
nama-nama dalam urutan pemuatan. `find_theory(&registry, &name)` mengembalikan entri
pinjaman saat nama tersebut ada. `load_theory` mengembalikan `None` untuk nama yang kosong atau
sudah terdaftar. Pemuatan berikutnya yang berhasil menerima handle berikutnya.

### `LoadedTheory` {#loadedtheory}

`handle()` mengidentifikasi entri. `claim_count()` menghitung pernyataan dan
`dependency_count()` menghitung setiap tepi berarah secara individual. `snapshot()` mengembalikan
graf milik sendiri untuk operasi seperti perambatan status.

### Pemuatan {#loading}

`Theory.new(name)` membuat graf klaim bernama yang kosong. `add_claim(claim)`
menerima setiap pengidentifikasi klaim tak kosong satu kali. Pengidentifikasi mempertahankan urutan
penyisipannya, yang menentukan indeks yang digunakan dalam pemetaan klaim. `add_dependency(source,
target)` mencatat tepi dari klaim yang diketahui ke suatu prasyarat. Metode ini menolak
target kosong dan tepi duplikat, serta mempertahankan target yang hilang untuk auditor.

## Penerjemahan {#translation}

### `TranslationResult` {#translationresult}

Setiap target memiliki tempat di dalam hasil. `optimistic_rank(index)` mengembalikan
status terkuat di antara klaim yang dipetakan ke sana. `conservative_rank(index)`
mengembalikan status terlemah. Keduanya mengembalikan `None` jika target tidak memiliki kontribusi atau
indeks berada di luar jangkauan. `target_count()` mencakup target yang tidak dipetakan.

Untuk target yang dipetakan, obstruksinya adalah jarak mutlak antara
peringkat status konservatif dan asli, dibagi dengan nilai terbesar antara satu dan
peringkat asli, dibatasi maksimal satu. Target yang tidak dipetakan berkontribusi satu.
`quality()` sama dengan satu dikurangi rata-rata obstruksi. Target kosong memiliki
kualitas satu.

### Operasi {#operations}

`translate(&source, &target, &mapping)` mengembalikan `Some(result)` untuk fungsi parsial
yang valid. Setiap pasangan menghubungkan indeks sumber ke indeks target.
Beberapa sumber dapat dipetakan ke satu target. Sumber yang berulang atau indeks
di luar jangkauan mengembalikan `None`.

`registry.translate_claims(&source_name, &target_name, &mapping)` juga
mencatat korespondensi tersebut untuk pemeriksaan koherensi. Pemanggilan yang berhasil menggantikan
korespondensi sebelumnya untuk pasangan terurut tersebut. Pemetaan yang tidak valid
tetap mempertahankan catatan sebelumnya.

## Koherensi {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` melaporkan putusannya. `coherence_quality(&result)`
melaporkan kualitas global. Hasil yang terhalang juga mengekspos
`violation_count()` dan `obstruction_severity()`.

### Operasi {#operations-1}

`check_coherence(&registry, &pairs)` memeriksa penerjemahan yang tercatat untuk
pasangan terurut nama teori yang diberikan. Catatan yang hilang menghasilkan pelanggaran.
Untuk pasangan yang dapat dikomposisikan, fungsi ini memeriksa apakah klaim yang dipetakan dapat berlanjut ke
teori berikutnya. Bila terdapat penerjemahan langsung, fungsi ini membandingkan target
klaim aktual serta deviasi antara penerjemahan langsung dan penerjemahan terkomposisi.

## Pengauditan {#auditing}

`audit_theory(&mut theory)` merambatkan status melalui graf klaim.
Klaim dengan prasyarat yang lebih lemah dapat diturunkan peringkatnya. Hasilnya melaporkan
jumlah perubahan status, siklus kebergantungan yang terdeteksi dan referensi menggantung,
serta jumlah klaim dan tepi. Operasi RPC mengaudit cuplikan milik sendiri.
`audit_meta()` mengaudit graf tiga-klaim bawaan.

## Protokol JSON-RPC (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### Tipe amplop {#envelope-types}

Bangun permintaan dengan `JsonRpcRequest.new(id, method, params)`. ID berupa
bilangan bulat dan parameternya berupa teks objek JSON. Respons mempertahankan
ID tersebut. Respons yang berhasil membawa teks JSON di `result()`. Pada kegagalan,
`error_code(&response)` mengembalikan kode numeriknya.

### Rekaman parameter bertipe {#typed-parameter-records}

Dekoder membaca dokumen JSON yang lengkap dan menolak kunci objek yang didekodekan secara
duplikat. Badan pemuatan berisi larik opsional `claims` dan `dependencies`.
Sebuah klaim menyediakan `id` uniknya, `claim_type`, teks `content`,
dan `status` menggunakan nama varian dari `core.math.epistemic`. Setiap
kebergantungan adalah pasangan pengidentifikasi klaim. Peta penerjemahan berisi pasangan
indeks bilangan bulat. Permintaan koherensi berisi pasangan nama teori.
Badan atau larik pasangan juga dapat diberikan sebagai string bersandi JSON.

### Server {#server}

`new_server()` mengembalikan server kosong. `handle_request(&mut server, request)`
(juga diekspor ulang di akar payung sebagai `serve_request`)
mengonsumsi sebuah permintaan dan mengembalikan responsnya. Klaim, pemetaan, atau kebergantungan yang
cacat menghasilkan galat `-32602` sebelum server memublikasikan status baru.
Memuat nama yang sudah ada juga merupakan galat. Teori yang tidak dikenal menghasilkan
`1001`. Permintaan koherensi tanpa penerjemahan yang tercatat menghasilkan
`1002`. Metode yang tidak dikenal menghasilkan `-32601`.

### Katalog metode {#method-catalogue}

| Metode | Parameter | Hasil |
|---|---|---|
| `theory/list` | Objek | Nama teori terdaftar dalam urutan pemuatan |
| `theory/load` | `name`, `body` | Nama terdaftar dan handle |
| `theory/audit` | `theory` | Jumlah, perubahan status, jumlah siklus dan referensi menggantung, kesehatan |
| `claim/translate` | `source`, `target`, `map` opsional | Jumlah ekstensi, obstruksi rata-rata dan maksimum, kualitas |
| `theory/coherence` | `pairs` | Putusan koherensi dan kualitas global atau tingkat keparahan |
| `meta/audit` | Objek | Hasil audit bawaan |

## Contoh {#example}

Permintaan pemuatan dapat membawa objek JSON biasa sebagai badannya.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Jembatan lintas kerangka kerja (`bridges/`) {#cross-framework-bridges-bridges}

Penerjemahan konkret antar kerangka kerja eksternal bernama. Setiap
jembatan merupakan artefak penopang beban yang didaftarkan dengan
penanda `@framework(...)` dan diaudit oleh
`verum audit --bridge-discharge`.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — pasangan Morita {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

**Pasangan ekuivalen Morita** OWL 2 Direct Semantics ↔ Higher Topos Theory.
Jembatan maju (`owl2_to_htt.vr`) memetakan
setiap operator OWL 2 ke citra kategorisnya dalam HTT
(presheaf / monomorfisme / pasangan adjoin / kategori funktor);
jembatan balik (`htt_to_owl2.vr`) memetakan setiap citra HTT kembali
ke pra-citra OWL 2-nya. **31 penanda di setiap arah**, dipasangkan
1-ke-1.

**Entri registri tunggal.** Pasangan ini didaftarkan di
`bridges/mod.vr` sebagai `MORITA_PAIR_OWL2_HTT`, menggunakan
rekaman `MoritaBridgePair` terpadu yang merangkum setiap pasangan jembatan
yang disertakan Verum. Tidak ada pengklasifikasi `Fidelity` per jembatan
atau modul bolak-balik per jembatan: enum kanonis
`TranslationVerdict` dari `core.theory_interop.coord`
mengklasifikasikan setiap pasangan secara seragam, dan satu aksioma tunggal
`bridge_round_trip_property` menopang klaim kesahihan setiap pasangan.

**Klaim kesahihan.** Penerjemahan setia sesuai W3C OWL 2 Direct
Semantics §5.6 — tidak ada asumsi dunia-tertutup yang disisipkan secara
diam-diam. Ekuivalensi Morita dikomitmenkan secara struktural melalui
pemasangan penanda terpadu dan aksioma tunggal
`bridge_round_trip_property` yang menopang setiap pasangan terdaftar.

**Referensi silang:**

- [Verifikasi → Integrasi OWL 2](/id/docs/verification/owl2)
  — tumpukan OWL 2 lengkap.
- [Buku Resep → Penalaran OWL 2](/id/docs/cookbook/owl2-reasoning)
  — demo ujung-ke-ujung bergaya Pizza.
- [Paket kerangka kerja `owl2_fs`](/id/docs/verification/framework-axioms)
  — inventaris aksioma kerangka kerja.

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

Jembatan ini beroperasi pada rekaman `Articulation` dan `Enactment` dari
`core.action`. `translate(articulation)` membuat sebuah enactment yang berisi
articulation yang diberikan. `inverse(enactment)` mengembalikan articulation
tersimpan tersebut, dengan mempertahankan kerangka kerja, sitasi, dan silsilahnya.

`canonicalize(articulation)` mengembalikan masukannya. `decide_gauge_on_fragment`
membandingkan articulation yang dikanonisasi dan mengembalikan sebuah
`GaugeDecision` konstruktif (`Equivalent { canonical_rep }` atau
`Distinct { left_normal, right_normal }`). Predikat tolok
`gauge_verdict_for(&left, &right)` menerima dua articulation dan mengembalikan
`GaugeVerdict.SemiDecidable` untuk setiap pasangan. Modul ini juga mendefinisikan
rekaman saksi `RoundTripCertificate`, `Sigma1Certificate`, dan
`UndecidabilityReduction`, bersama dengan aksioma kerangka kerja Diakrisis atas
tipe-tipe tersebut. `bridges/mod.vr` mendaftarkan baik `MORITA_PAIR_OC_DC` maupun
`MORITA_PAIR_OWL2_HTT` dalam `registered_morita_pairs()`.

---

## Koordinat MSFS (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)` mengembalikan `MsfsCoord` yang berisi nama kerangka
kerjanya, suatu ordinal ν, dan nilai Boolean τ. Nilai τ benar dirender sebagai intensional
dan τ salah dirender sebagai ekstensional. Nama kerangka kerja menentukan
koordinatnya. Dua articulation dengan kerangka kerja yang sama dan sitasi
berbeda memiliki koordinat yang sama.

| Kerangka kerja | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | ekstensional |
| `petz_classification` | 2 | ekstensional |
| `arnold_catastrophe` | 2 | intensional |
| `owl2_fs` | 1 | intensional |
| `lurie_htt` | ω | intensional |
| `connes_reconstruction` | ω | ekstensional |
| `baez_dolan` | ω + 1 | intensional |
| `schreiber_dcct` | ω + 2 | intensional |
| Nama kerangka kerja lainnya | 0 | intensional |

`Ordinal` menyimpan koefisien bilangan bulat dari ω dan suatu offset berhingga.
`ord_omega_times_plus(n, k)` membangun ω·n + k. `ord_lt` membandingkan
koefisien terlebih dahulu lalu offset-nya. `theorem_coord` mempertahankan nama
kerangka kerja dalam urutan masukan dan mengambil ordinal terbesar. Nilai τ-nya intensional
bila setiap masukan bersifat intensional. Masukan kosong memiliki ordinal nol dan
τ intensional.

`verdict_of(obstruction)` mengklasifikasikan penerjemahan berdasarkan skor obstruksinya.
`verdict_admits` menerima empat putusan pertama pada tabel.

| Obstruksi | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| Di atas 0 hingga 0.05 | `Strong` |
| Di atas 0.05 hingga 0.20 | `Moderate` |
| Di atas 0.20 hingga 0.50 | `Weak` |
| Di atas 0.50 | `Untranslatable` |

---

## Penutupan kongruensi (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

Mekanisme penutupan kongruensi berbasis union-find untuk fragmen
kesamaan dari teori yang diimpor. Digunakan oleh jalur pemutaran ulang SMT ketika
basis tepercaya perlu mengenali kesamaan struktural yang diangkat
dari objek bukti milik pembukti eksternal. Implementasinya adalah
E-graph bergaya Nelson-Oppen standar beserta perwakilan
kuosien.

---

## Status {#status}

| Berkas | Status | Catatan |
|---|---|---|
| `core.vr` | **undocumented** | load / translate / check_coherence / audit lengkap — belum ada rangkaian kesesuaian di `core-tests/` |
| `protocol.vr` | **undocumented** | enam metode JSON-RPC (`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) — belum ada rangkaian kesesuaian di `core-tests/` |
| `congruence_closure.vr` | **undocumented** | union-find + aturan kongruensi + saturasi — belum ada rangkaian kesesuaian di `core-tests/` |
| `coord.vr` | **unverified** | registri lengkap + penyelesai koordinat ordinal — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / campuran | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) mencakup `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`, dan `registered_morita_pairs()`; `htt_to_owl2` mencakup fragmen DL-decidable tanpa ∞-groupoid |

## Lihat juga {#see-also}

- **[math → infinity_topos](/id/docs/stdlib/math)** — konstruksi
  ∞-topos yang mendasarinya.
- **[math → kan_extension](/id/docs/stdlib/math)** — penerjemahan funktorial
  yang mempertahankan teorema.
- **[proof](/id/docs/stdlib/proof)** — sertifikat bukti untuk teorema yang
  diterjemahkan.
- **[Verifikasi → bukti](/id/docs/verification/proofs)** — bagaimana
  teorema hasil terjemahan interoperabilitas menjadi deklarasi `theorem` Verum.
- **[Verifikasi → koordinat MSFS](/id/docs/verification/msfs-coord)** —
  mekanisme konsistensi koordinat operasional.
- **[Verifikasi → OWL 2](/id/docs/verification/owl2)** — sisi OWL 2
  dari jembatan `owl2_to_htt`.
- **[Verifikasi → actic-dual](/id/docs/verification/actic-dual)** —
  dualitas AC/OC yang diwujudkan oleh `oc_dc_bridge`.
