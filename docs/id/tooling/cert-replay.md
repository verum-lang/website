---
sidebar_position: 20
title: Inspeksi sertifikat SMT
description: "Dokumentasi Verum: Inspeksi sertifikat SMT — format, pipeline pemutaran ulang struktural, backend, skema JSON, dan batas otoritas."
locale: "id"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/id/docs/tooling/cert-replay"
---

# `verum cert-replay` — Inspeksi sertifikat SMT {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` memeriksa amplop sertifikat SMT (`SmtCertificate`),
menjalankan pemeriksa struktural intrinsik Verum (`kernel_only`), dan
mengumpulkan putusan pemutaran ulang per backend di seluruh slot pemverifikasi
yang dikenali.

Adaptor `kernel_only` memeriksa integritas konten (`body_hash` BLAKE3),
keanggotaan teori SMT-LIB, dekomposisi langkah khusus-format, dan keanggotaan
nama aturan di dalam registri aturan kanonik. Adaptor ini **tidak**
memverifikasi validitas logis dari setiap langkah inferensi dari
premis-premisnya ke kesimpulannya. Oleh karena itu, hasil keberhasilannya adalah
`StructuralOnly`, bukan `Accepted`.

Sebuah sertifikat dapat berisi kesimpulan yang salah sekaligus hash BLAKE3 yang
baru dihitung dan cocok sempurna. Demikian pula, mengenali nama aturan seperti
`refl` tidak membuktikan bahwa kedua suku dalam kesimpulan langkah tersebut
setara. Integritas dan cakupan nama aturan merupakan diagnostik yang berguna
untuk menangkap keluaran pemecah yang rusak atau cacat, tetapi keduanya tidak
mengeluarkan pemecah SMT dari basis komputasi tepercaya.

Untuk suku pembuktian asli yang diperiksa terhadap pernyataan persis oleh
pemeriksa asli tepercaya milik Verum, gunakan
[pemutaran ulang bukti asli](./native-proof-replay.md).

## Mulai cepat {#quick-start}

Modelkan putusan amplop `StructuralOnly` vs `Rejected` yang dikembalikan oleh `verum cert-replay` sebelum memanggil backend pemutaran ulang eksternal:

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## Referensi subperintah {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### Mode masukan (`--cert` vs. bendera sebaris) {#input-modes-cert-vs-inline-flags}

Baik `replay` maupun `cross-check` menerima sertifikat melalui salah satu dari
dua cara yang saling eksklusif:

- **Masukan berkas (`--cert <FILE>`)**: membaca `SmtCertificate` berformat JSON
  dari disk dan memeriksa `body_hash` tersimpannya terhadap digest BLAKE3 dari
  `body`. Diutamakan untuk sertifikat yang disimpan dan deteksi perusakan.
- **Masukan sebaris (`--format`, `--theory`, `--conclusion`, `--body`)**:
  membangun `SmtCertificate` di dalam memori dan menghitung `body_hash` secara
  otomatis dari `--body`. Setiap bendera `--format`, `--theory`,
  `--conclusion`, dan `--body` wajib diberikan dan tidak boleh kosong.

Ketika `--cert` diberikan, bendera sebaris diabaikan.

### Opsi umum {#common-options}

| Bendera | Bawaan | Makna |
| --- | --- | --- |
| `--backend <BACKEND>` | *(wajib pada `replay`; opsional & dapat diulang pada `cross-check`)* | Slot backend yang dipanggil. Pada `cross-check`, menghilangkan `--backend` akan menjalankan semua slot backend eksternal bersama garis dasar `kernel_only` yang selalu aktif. |
| `--cert <FILE>` | — | Jalur ke berkas JSON `SmtCertificate` (misalnya `proof.cert.json`). |
| `--format <FMT>` | `""` | Tag format sertifikat sebaris (wajib bila `--cert` tidak diberikan). |
| `--theory <TH>` | `""` | Nama teori SMT-LIB sebaris (wajib bila `--cert` tidak diberikan). |
| `--conclusion <C>` | `""` | String kesimpulan berbentuk teorema sebaris (wajib bila `--cert` tidak diberikan). |
| `--body <BODY>` | `""` | Teks badan sertifikat mentah sebaris (wajib bila `--cert` tidak diberikan). |
| `--require-consensus` | `false` | Pada `cross-check`, menegaskan tambahan bahwa setiap backend non-`ToolMissing` mengembalikan `Accepted`. |
| `--output <FMT>` | `plain` | Format laporan: `plain`, `json`, atau `markdown`. |

## Skema JSON sertifikat (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

Berkas yang diberikan ke `--cert` dideserialisasi langsung menjadi
`verum_verification::cert_replay::SmtCertificate`:

| Bidang | Tipe | Wajib | Deskripsi |
| --- | --- | --- | --- |
| `format` | string | ya | Pengidentifikasi format `snake_case` kanonik (lihat `verum cert-replay formats`). |
| `theory` | string | ya | Tag teori SMT-LIB yang dideklarasikan (divalidasi terhadap daftar putih `KNOWN_THEORIES` berisi 20 entri). |
| `conclusion` | string | ya | Kesimpulan berbentuk teorema yang diklaim sertifikat (harus tidak kosong). |
| `body` | string | ya | Muatan jejak bukti mentah khusus-format (harus tidak kosong). |
| `body_hash` | string | ya | Digest BLAKE3 heksadesimal huruf kecil 64 karakter dari `body`. Diperiksa oleh `kernel_only` untuk mendeteksi modifikasi pasca-emisi. |
| `source_solver` | string \| `null` | tidak | String asal-usul (*provenance*) bentuk bebas opsional yang mengidentifikasi build pemverifikasi asal. |

Contoh `proof.cert.json` menggunakan format `verum_canonical` yang independen
terhadap backend:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## Format sertifikat yang didukung (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` menyebutkan **6** format sertifikat yang dikenali
oleh dekomposer struktural: empat format jejak netral-backend atau lintas-pemecah
ditambah dua format bukti asli untuk backend SMT primer dan sekunder.

| Format / alias | Sintaks jejak yang diurai oleh `decompose_cert` | Sintaks komentar |
| --- | --- | --- |
| `verum_canonical` (alias: `canonical`, `verum`) | Berorientasi baris: `step <id> <rule> [<premise>...] : <conclusion>` | `;` hingga akhir baris |
| `alethe` | Bentuk berkurung: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` hingga akhir baris |
| `lfsc_pattern` (alias: `lfsc`) | Ekspresi-S bersarang yang atom kepala daftarnya teresolusi di registri aturan kanonik | `;` hingga akhir baris |
| `open_smt` (alias: `opensmt`, `opensmt2`) | Berorientasi baris: `<id> := <rule> [<premise>...] : <conclusion>` | `;` hingga akhir baris |
| `mathsat` (alias: `mathsat5`) | Berorientasi baris: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` hingga akhir baris |
| Format bukti asli pemecah primer | Pohon ekspresi-S bersarang `(rule_name <subproof>* <conclusion>)` yang ditelusuri *depth-first* | `;` hingga akhir baris |

Jalankan `verum cert-replay formats --output json` untuk memeriksa ke-6
pengidentifikasi format persis yang terdaftar di build toolchain Anda:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Tercantumnya suatu format berarti dekomposer struktural dapat mengurai sintaks
langkahnya dan memeriksa nama aturannya — hal ini **tidak** menyiratkan
pemutaran ulang inferensi semantik.

## Backend pemutaran ulang yang dikenali (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` menyebutkan **6** slot backend yang dikenali:

- **`kernel_only`** (alias: `kernel`, `is_intrinsic: true`): garis dasar
  inspeksi struktural bawaan Verum. Selalu berjalan lebih dulu pada baik
  `replay` maupun `cross-check`. Mengembalikan `StructuralOnly` atau `Rejected`
  (tidak pernah `Accepted`).
- **Slot adaptor eksternal** (`is_intrinsic: false`): `verit`, `open_smt`
  (alias: `opensmt`, `opensmt2`), `mathsat` (alias: `mathsat5`), ditambah
  slot pemecah SMT primer dan sekunder yang dicetak oleh
  `verum cert-replay backends`.

:::warning{title="Adaptor pemutaran ulang inferensi eksternal belum diimplementasikan"}
Memilih backend eksternal mana pun menghasilkan `ReplayVerdict::Error` dengan pesan
`certificate inference replay adapter for <backend> is not implemented`.
Memasang berkas eksekusi pemecah di `PATH` **tidak** mengimplementasikan
adaptor tersebut. *Test double* (`MockReplayEngine`) hanya ada dalam pengujian
unit crate dan tidak dapat dipilih melalui CLI.
:::

Contoh bentuk `verum cert-replay backends --output json`:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## Tahap inspeksi struktural dan diagnostik `Rejected` {#structural-inspection-stages-and-rejected-diagnostics}

Setiap eksekusi `replay` dan `cross-check` menjalankan `KernelOnlyReplayEngine`
terlebih dahulu melalui enam pemeriksaan berurutan. Kegagalan pada pemeriksaan
mana pun mengembalikan `ReplayVerdict::Rejected` disertai `reason` khusus-tahap:

| Tahap | Pemeriksaan yang dilakukan | `reason` penolakan |
| --- | --- | --- |
| 1. Keberadaan badan | `body` tidak kosong | `empty body` |
| 2. Keberadaan kesimpulan | `conclusion` tidak kosong | `empty conclusion` |
| 3. Daftar putih teori | `theory` berada di dalam `KNOWN_THEORIES` (20 logika SMT-LIB: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. Integritas BLAKE3 | Digest heksadesimal BLAKE3 yang dihitung ulang dari `body` sama dengan `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Dekomposisi langkah | `decompose_cert` mengurai `body` untuk `format` menjadi satu atau lebih rekaman `InferenceStep` | `cert body malformed (line N): <detail>` atau `cert body decomposed to zero steps` |
| 6. Registri nama aturan | Setiap `rule` langkah memetakan ke entri dalam `KERNEL_RULE_REGISTRY` (proposisional/resolusi, De Morgan/ITE/XOR, kesamaan, modus ponens/asumsi, kuantor/pengikat, aritmetika linear/non-linear, larik, penulisan ulang, definisi, dan penanda penutup) | `rules not in canonical kernel-rule registry: <sorted list>` |

Ketika keenam pemeriksaan lolos, `kernel_only` memancarkan `StructuralOnly`
dengan `detail`:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Contoh terapan {#worked-examples}

### Inspeksi struktural sebaris (teks biasa) {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

Perintah ini mencetak laporan lengkap dan keluar dengan kode bukan nol karena
inspeksi struktural saja belum menetapkan otoritas pembuktian.

### Laporan JSON (`--output json`) {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Laporan Markdown (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Sertifikat yang ditolak (aturan tidak terdaftar) {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### Laporan pemeriksaan silang (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## Otoritas hasil dan status keluar {#result-authority-and-exit-status}

| Hasil | Arti | Menetapkan otoritas pembuktian? |
| --- | --- | --- |
| `StructuralOnly` | Integritas, teori, sintaks, dan nama aturan telah diperiksa; validitas inferensi logis tidak diperiksa. | Tidak |
| `Accepted` | Adaptor yang dipilih memeriksa ulang langkah pembuktian dan menerima sertifikat (memerlukan adaptor pemutaran ulang inferensi yang terimplementasi dengan batas kepercayaan eksplisit). | Bergantung pada adaptor |
| `Rejected` | Inspeksi atau pemutaran ulang menolak artefak; periksa `reason` untuk tahap yang gagal. | Tidak |
| `ToolMissing` | Berkas eksekusi pemutaran ulang eksternal yang diminta tidak tersedia di `PATH`. | Tidak |
| `Error` | Adaptor pemutaran ulang belum diimplementasikan atau gagal dengan galat internal/transpor. | Tidak |

### Kontrak kode keluar {#exit-code-contract}

- `verum cert-replay formats` dan `verum cert-replay backends` keluar dengan
  kode `0` ketika `--output` valid.
- `verum cert-replay replay` dan `verum cert-replay cross-check` selalu
  mencetak laporannya (`plain`, `json`, atau `markdown`) sebelum mengembalikan
  status. Keduanya keluar dengan kode **bukan nol** kapan pun otoritas
  pembuktian tidak ada — termasuk ketika `kernel_only` mengembalikan
  `StructuralOnly`, ketika backend eksternal mengembalikan `Error` atau
  `ToolMissing`, atau ketika `cross-check` dijalankan tanpa
  `--require-consensus`. Menghapus `--require-consensus` tidak pernah mengubah
  inspeksi struktural atau adaptor yang hilang menjadi kode keluar yang lolos.

Sertifikasi teorema asli memerlukan pernyataan yang terbentuk baik, suku
pembuktian yang diperiksa terhadapnya, asumsi eksplisit, dan elaborasi yang
setia dari sumber. Sertifikasi lintas-format selain itu memerlukan
penerjemahan yang mempertahankan pernyataan dan pemeriksaan oleh sistem tujuan.
Baik nama berkas sertifikat maupun lolosnya inspeksi struktural tidak
menetapkan kewajiban-kewajiban ini.

## Kontrak validasi {#validation-contract}

| Aturan | Galat |
| --- | --- |
| `--output` bukan `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| `--format` tidak dikenal | Galat argumen tidak valid yang mencantumkan nama format dan alias yang dikenali |
| `--backend` tidak dikenal | Galat argumen tidak valid yang mencantumkan nama backend yang dikenali |
| `--theory`, `--conclusion`, atau `--body` sebaris kosong | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| Berkas `--cert` tidak terbaca atau JSON tidak valid | Kegagalan I/O atau `cert file <path> must be valid SmtCertificate JSON: ...` |

## Lihat juga {#see-also}

- **[Pemutaran ulang bukti asli](./native-proof-replay.md)** — penilaian asli
  yang diperiksa kernel (`verum-native/1`) dan pembawa bukti sumber.
- **[Verifikasi → ekspor bukti](../verification/proof-export.md)** — tabel
  pembedaan artefak dan batas ekspor saat ini.
- **[Verifikasi → kernel tepercaya](../verification/trusted-kernel.md)** —
  `proof_checker` asli yang portabel dan basis komputasi tepercaya.
- **[Referensi CLI](./cli.md#smt-certificate-replay)** — ringkasan CLI
  tingkat atas.
