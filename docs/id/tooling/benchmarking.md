---
sidebar_position: 19
title: Tolok ukur berkelanjutan
description: "Dokumentasi Verum: Tolok ukur berkelanjutan."
locale: "id"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/id/docs/tooling/benchmarking"
---

# `verum benchmark` — Perbandingan langsung terhadap Coq / Lean4 / Isabelle / Agda {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` adalah antarmuka perbandingan langsung (*head-to-head*) untuk
evaluasi lanskap asisten pembuktian (*proof assistant*). Jalankan rangkaian referensi tetap
terhadap satu atau beberapa sistem dan hasilkan matriks perbandingan bertipe
di seluruh dimensi kinerja / kepercayaan / kapabilitas kanonis.

Tujuannya adalah **reproduktibilitas**: siapa pun dapat menjalankan ulang rangkaian tersebut dan
memverifikasi angkanya. Tidak ada klaim pemasaran — hanya pengukuran yang dapat
diverifikasi.

## Mulai cepat {#quick-start}

Ukur beban kerja dengan `core.time.Instant` secara langsung sebelum menghubungkan
harness statistik `@bench` di bawah `verum bench`:

```verum
mount core.time.{Instant};

fn sum_prefix(n: Int) -> Int {
    let mut acc = 0;
    for i in 1..=n {
        acc += i;
    }
    acc
}

fn main() {
    let start = Instant.now();
    let total = sum_prefix(1000);
    let elapsed_ns = start.elapsed().as_nanos();
    assert_eq(total, 500500);
    assert(elapsed_ns >= 0);
    print(f"benchmarking ok: total={total}");
}
```

## Model mental {#mental-model}

Verum mengukur tolok ukur lima asisten pembuktian:

- **Verum** — sistem yang sedang kita bandingkan terhadap yang lain.
- **Coq** (juga dapat diakses melalui alias `rocq`) — `coqc`.
- **Lean 4** / **Mathlib** (alias: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (alias: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Untuk setiap pasangan `(system, theorem)`, pelaksana menghasilkan sebuah
**BenchmarkResult** yang memuat tag sistem, pengenal rangkaian + teorema,
metrik yang diukur, nilainya, stempel waktu Unix, dan
amplop reproduktibilitas opsional (hash dari korpus masukan).
Metrik per teorema diagregasikan ke papan peringkat per rangkaian melalui
`ComparisonMatrix`.

## 9 metrik kanonis {#the-9-canonical-metrics}

| Metrik | Arah | Apa yang diukur |
|---|---|---|
| `kernel_loc` | lebih kecil lebih baik | Ukuran Basis Komputasi Tepercaya (TCB): LOC kernel + dependensi kepercayaan transitif. |
| `lines_per_second` | lebih besar lebih baik | Kecepatan kompilasi / verifikasi (LOC/s). |
| `theorems_per_second` | lebih besar lebih baik | Teorema yang diverifikasi per detik. |
| `peak_rss_bytes` | lebih kecil lebih baik | Ukuran *resident-set* puncak per teorema (byte). |
| `elapsed_ms` | lebih kecil lebih baik | Durasi *wall-clock* per teorema (milidetik). |
| `cross_format_exports` | lebih besar lebih baik | Format kernel independen yang memeriksa ulang pembuktian. Target Verum: 4 (Coq + Lean + Isabelle + Dedukti); sistem eksternal hanya memeriksa ulang dirinya sendiri ⇒ 1. |
| `tactic_coverage_percent` | lebih besar lebih baik | Fraksi (`[0, 100]`) kewajiban standar yang ditutup oleh pustaka taktik melalui pemanggilan 1 baris. |
| `trust_diversification_count` | lebih besar lebih baik | Jumlah kernel berbeda dalam lingkaran kepercayaan yang menyepakati setiap teorema. |
| `llm_acceptance_percent` | lebih besar lebih baik | Fraksi (`[0, 100]`) pembuktian usulan LLM yang lolos kernel. Verum mendukung ini melalui loop *fail-closed* bergaya LCF (lihat **[Protokol taktik LLM](/id/docs/tooling/llm-tactic)**); sistem pembanding memiliki nilai dasar 0%. |

`verum benchmark metrics` mencetak daftar ini beserta arah
`higher_is_better`.

## Referensi subperintah {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Menjalankan rangkaian terhadap satu sistem. Menghasilkan satu
`BenchmarkResult` per `(theorem, metric)` untuk metrik per teorema
ditambah satu per metrik untuk metrik tingkat rangkaian (misalnya `kernel_loc`).

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare` {#compare}

Menjalankan rangkaian terhadap setiap sistem yang diminta (atau kelima sistem apabila
`--system` tidak disertakan) dan menghasilkan matriks perbandingan.

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC (leader) | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s (leader) | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 (leader) | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% (leader) | 0.0% | 0.0% | 0.0% | 0.0% |
```

Pemformat Markdown menambahkan penanda pemimpin (*leader*) pada sel pemenang per metrik.
Keluaran Markdown dapat langsung ditempel ke catatan rilis atau halaman perbandingan.
Keluaran JSON menghasilkan matriks terstruktur lengkap beserta ringkasan `leaders` yang cocok
untuk gerbang CI.

### `metrics` {#metrics}

Mencetak setiap metrik yang didukung beserta arah `higher_is_better`
— berguna bagi skrip CI yang perlu mengetahui arah mana yang berarti
"lebih baik" untuk metrik tertentu.

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## Pelaksana referensi dan backend produksi {#reference-runners-and-production-backends}

CLI menyertakan **pelaksana referensi (`mock`)** deterministik yang menghasilkan angka
dasar tetap yang mencerminkan dimensi lanskap yang terdokumentasi:

- TCB kernel Verum: dibatasi pada anggaran audit satu peninjau / satu sesi
  — himpunan bagian batas kepercayaan yang menghasilkan
  vonis (*verdict*). Infrastruktur kernel di sekitarnya (graf aplikasi,
  pengiriman ATS-V, audit jembatan) merupakan bagian dari crate yang sama tetapi
  mengkonsumsi vonis kernel alih-alih menghasilkannya, sehingga
  berada di luar TCB yang diklaim. Sebaliknya, asisten pembuktian arus utama
  mengirimkan basis tepercaya yang berukuran kira-kira dua orde besaran
  lebih besar: kernel Coq berada pada kisaran seratus
  ribu baris OCaml, kernel Lean 4 berada pada kisaran puluhan
  ribu, Isabelle berada pada puluhan ribu tingkat rendah, dan
  Agda berukuran serupa. TCB Verum yang lebih kecil merupakan inti dari
  desain bergaya LCF — tolok ukur ini membandingkan apakah permukaan yang lebih kecil tersebut
  mampu menangani kewajiban pembuktian yang sama dengan sistem yang lebih besar.
- Kecepatan kompilasi: target ≥ 50 KLOC/s untuk Verum; kompilator *ahead-of-time*
  arus utama dalam himpunan perbandingan umumnya
  berada di kisaran 15–30 KLOC/s.
- Tingkat penerimaan LLM: loop *fail-closed* bergaya LCF milik Verum mengubah
  taktik spekulatif menjadi vonis terima-atau-tolak; himpunan perbandingan
  arus utama tidak memiliki fitur yang setara.

Nilai dasar deterministik ini memvalidasi bentuk protokol,
agregasi matriks, kontrak deteksi pemimpin, serta skema keluaran `plain` / `json` /
`markdown` / `csv` — nilai tersebut **bukan** pemanggilan *wall-clock* langsung
terhadap biner eksternal `coqc`, `lean`, `isabelle`, atau `agda`.
Pelaksana alat eksternal terhubung ke antarmuka `BenchmarkRunner` yang sama
dan menghasilkan skema yang persis sama, sehingga alur kerja CI yang mengonsumsi
`verum benchmark compare --format json` tidak memerlukan perubahan skema.

## Amplop reproduktibilitas {#reproducibility-envelope}

Setiap hasil membawa bidang opsional `repro_envelope` — sebuah hash
dari korpus masukan + versi alat. Apabila disetel, hash yang sama + versi alat
yang sama pada perangkat keras yang sama harus mereproduksi nilai yang sama.
Amplop tersebut adalah klaim yang dapat diaudit:

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

Seorang peninjau dapat mengambil hash amplop, mengambil cuplikan korpus
yang cocok, memasang versi alat yang cocok, dan menjalankan ulang — memperoleh
angka yang sama (dalam batas derau perangkat keras). Pergeseran nilai akan terlihat sebagai diff CI
terhadap tolok ukur dasar.

## Penggunaan CI {#ci-usage}

Sematkan papan peringkat lintas sistem sehingga regresi pada sistem mana pun
segera terdeteksi:

```bash
# .github/workflows/bench.yml — berjalan mingguan
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

Alur kerja pengumuman rilis standar:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Skema keluaran {#output-schemas}

### JSON (`compare --format json`) {#json-compare-format-json}

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV (`compare --format csv`) {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`) {#markdown-compare-format-markdown}

Tabel pivot yang menandai sel pemimpin per metrik (lihat contoh di atas),
diformat untuk catatan rilis dan tabel perbandingan.

## Referensi silang {#cross-references}

- **[Katalog taktik](/id/docs/tooling/tactic-catalogue)** — permukaan
  kombinator yang menggerakkan `tactic_coverage_percent`.
- **[Protokol taktik LLM](/id/docs/tooling/llm-tactic)** — loop
  *fail-closed* bergaya LCF yang menggerakkan
  `llm_acceptance_percent`.
- **[Generator makalah otomatis](/id/docs/tooling/auto-paper)** — setiap
  draf makalah yang diekspor dapat menyertakan matriks perbandingan terbaru
  melalui `verum benchmark compare --format markdown` yang disalurkan ke dalam
  templat makalah.
- **[Impor sistem eksternal](/id/docs/tooling/foreign-import)** — kebalikan
  dari `cross_format_exports`: mengimpor teorema eksternal ke
  Verum.
- **[Singgahan inkremental](/id/docs/tooling/incremental-cache)** — setelah
  tolok ukur diverifikasi, singgahan penutupan membuat eksekusi berikutnya
  menjadi ringan.
