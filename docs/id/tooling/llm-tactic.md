---
sidebar_position: 17
title: Protokol taktik LLM
description: "Dokumentasi Verum: Protokol taktik LLM."
locale: "id"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/id/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — Pengusul bukti LLM fail-closed bergaya LCF {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum adalah asisten pembuktian pertama di mana bantuan LLM
dijamin valid *secara konstruksi*. Sebuah LLM dapat mengusulkan urutan
taktik untuk tujuan apa pun, tetapi usulan tersebut **selalu diperiksa ulang oleh
kernel** sebelum diterapkan. Jika kernel menolak langkah mana pun,
usulan dibuang dan jejak audit mencatat
penolakan tersebut.

LLM tidak pernah memintas kernel. Ini adalah prinsip LCF,
yang digeneralisasikan: setiap term diperiksa oleh kernel terlepas dari
siapa / apa yang mengusulkannya.

## Mulai cepat {#quick-start}

Tujuan aritmetika terverifikasi yang transkrip buktinya dapat diusulkan, diaudit, dan diputar ulang melalui `verum llm-tactic`:

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## Model mental {#mental-model}

Protokol ini memiliki empat bagian:

1. **Ringkasan tujuan** — proyeksi bertipe dari status bukti
   yang difokuskan (nama teorema + proposisi + hipotesis + lema dalam
   cakupan + riwayat taktik terkini + aksioma kerangka kerja dalam cakupan).
2. **Adapter LLM** — mengusulkan urutan taktik untuk tujuan tersebut.
   Mengembalikan id model + hash dari prompt + hash dari
   penyelesaian (completion) + urutan taktik yang telah diurai.
3. **Pemeriksa kernel** — memeriksa ulang setiap langkah yang diusulkan terhadap
   tujuan. Fail-closed: langkah apa pun yang tidak dapat *dibuktikan* valid oleh
   pemeriksa akan ditolak.
4. **Jejak audit** — log peristiwa hanya-tambah yang dikunci berdasarkan id model +
   hash prompt + hash penyelesaian sehingga setiap bukti dapat direproduksi
   dari log.

`verum llm-tactic propose` mengatur satu putaran protokol
secara menyeluruh.

## Referensi subperintah {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

Menjalankan satu putaran: meminta adapter yang dikonfigurasi untuk urutan taktik;
memeriksa ulang setiap langkah melalui gerbang; memancarkan putusan. Memberikan
`--hint <TEXT>` menjalankan adapter `echo` (berlabel `--model`,
yang bawaannya `mock`); mengabaikan `--hint` menjalankan adapter `mock`
dengan urutan bawaannya (`intro`, `auto`).

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

Usulan yang tidak valid:

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

(Penolakan kernel menghasilkan keluaran bukan nol; CI menangkap hal ini
secara otomatis.)

### `audit-trail` {#audit-trail}

Membaca setiap peristiwa yang tercatat dari disk:

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

Setiap peristiwa membawa **model_id + prompt_hash +
completion_hash** sehingga bukti dapat direproduksi: menjalankan ulang
adapter dengan prompt yang sama seharusnya menghasilkan penyelesaian yang sama,
yang diperiksa ulang oleh kernel secara identik.

### `models` {#models}

Mencantumkan adapter yang tersedia:

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## Empat jenis peristiwa {#the-four-event-kinds}

Setiap putaran protokol menghasilkan 1–2 peristiwa audit:

| Peristiwa | Kapan |
|---|---|
| `LlmInvoked` | Adapter dikueri dan mengembalikan usulan (terlepas dari hasil kernel). |
| `KernelAccepted` | Kernel berhasil memeriksa ulang setiap langkah. |
| `KernelRejected` | Kernel menolak setidaknya satu langkah (membawa `failed_step_index` + `reason`). |
| `ProtocolError` | Adapter itu sendiri mengalami kesalahan (transpor / konfigurasi / penolakan). |

Putaran yang berhasil memancarkan `LlmInvoked` + `KernelAccepted`. Putaran yang
ditolak memancarkan `LlmInvoked` + `KernelRejected`. Kegagalan adapter hanya
memancarkan `ProtocolError`.

## Kontrak validasi — `verum llm-tactic propose` {#validation-contract}

| Aturan | Kesalahan |
|---|---|
| `--theorem` kosong | `--theorem must be non-empty` |
| `--goal` kosong | `--goal must be non-empty` |
| `--format` bukan `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` cacat (tanpa `:::`) | ``--lemma must be `name:::signature`, got `<value>` `` |
| Nama atau tanda tangan `--lemma` kosong | `--lemma name + signature must be non-empty` |
| `--hyp` cacat (tanpa `:`) | ``--hyp must be `name:type`, got `<value>` `` |
| Nama atau tipe `--hyp` kosong | `--hyp name + type must be non-empty` |
| Kernel menolak usulan | keluar bukan nol, `kernel rejected the LLM proposal` |

## Persistensi {#persistence}

Secara bawaan jejak audit tetap berada di memori selama durasi satu
pemanggilan `propose`. Berikan `--persist` untuk mengosongkan peristiwa ke disk:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

Tanpa `--audit`, jalur bawaannya adalah
`target/.verum_cache/llm-proofs.jsonl` (relatif terhadap direktori
manifes proyek).

## Kontrak fail-closed {#the-fail-closed-contract}

Invarian penentu protokol ini: **putusan kernel bersifat
otoritatif**. Apa pun yang diusulkan LLM, apa pun yang
dikatakan jejak audit, satu-satunya cara untuk menerapkan urutan taktik ke
badan bukti Anda adalah agar kernel menerima setiap langkah.

Ini berarti:

- LLM yang bermasalah (berhalusinasi taktik yang tidak ada) selalu
  menghasilkan peristiwa `KernelRejected`. Badan bukti tidak berubah.
- Adapter jahat (mencoba menyuntikkan `apply axiom_of_choice` untuk
  membuktikan `False`) tidak dapat berhasil kecuali `axiom_of_choice` sudah
  merupakan sitasi kerangka kerja yang sah dalam cakupan — pada titik mana
  pengguna bertanggung jawab atas kepercayaan tersebut.
- Kegagalan jaringan (LLM cloud tidak terjangkau) menghasilkan peristiwa
  `ProtocolError`. Badan bukti tidak berubah; pengguna
  dapat mencoba lagi atau mengganti adapter.

Dalam setiap mode kegagalan, **kernel adalah sumber kebenaran**.

### Batas pemeriksaan {#checking-boundary}

Di CLI, `verum llm-tactic propose` menjalankan `PatternKernelChecker`
dari `verum_verification::llm_tactic`, yang memvalidasi kepala taktik setiap langkah
terhadap daftar taktik kanonik dan memverifikasi bahwa
setiap target `apply NAME` muncul dalam daftar `--lemma` yang diberikan.
Konsumen pustaka dan kompilator yang memegang
`verum_kernel::AxiomRegistry` aktif dapat menggunakan `KernelInferChecker` untuk menegakkan
resolusi `apply NAME` yang teratestasi kernel terhadap aksioma dan definisi
terdaftar; pelepasan bukti semantik penuh berjalan melalui
`verum verify` dan `verum elaborate-proof`.

## Lokal vs. cloud {#local-vs-cloud}

CLI saat ini menyertakan dua adapter referensi (`mock` untuk
eksekusi pengujian deterministik dan `echo` untuk urutan yang dimasukkan manual
melalui `--hint`). Adapter lokal di perangkat atau HTTP jarak jauh eksternal
terintegrasi melalui antarmuka Rust `verum_verification::llm_tactic::LlmTacticAdapter`
yang sama dan melewati pemeriksaan ulang `KernelGate` serta
pencatatan `AuditTrail` JSONL yang sama (`model_id`, `prompt_hash`, dan
`completion_hash`).

## Penggunaan CI {#ci-usage}

Sematkan jumlah peristiwa jejak audit untuk korpus pengujian regresi agar
regresi usulan di masa mendatang segera terlihat:

```bash
# Setelah mencatat usulan dengan `verum llm-tactic propose --persist`:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

Jejak audit juga menjadi garis dasar untuk **pengauditan
riwayat bukti**: peninjau dapat menjalankan `verum llm-tactic audit-trail` untuk
melihat langkah mana tepatnya yang diusulkan oleh model mana, memungkinkan
keputusan kepercayaan yang terinformasi tentang bukti berbantuan LLM dalam korpus.

## Referensi silang {#cross-references}

- **[Katalog taktik](/id/docs/tooling/tactic-catalogue)** — permukaan
  kombinator yang harus dipatuhi setiap taktik yang diusulkan.
- **[Penyusunan draf bukti](/id/docs/tooling/proof-drafting)** — jalur
  saran berperingkat non-LLM; berguna untuk panel hover IDE ketika Anda
  tidak menginginkan model berada di dalam lingkaran.
- **[Perbaikan bukti](/id/docs/tooling/proof-repair)** — ketika kernel
  menolak, minta mesin perbaikan memberikan perbaikan terstruktur berperingkat.
- **[Verifikasi → contoh penyangkal](/id/docs/verification/counterexamples)**
  — ketika SMT mengembalikan SAT pada langkah yang ditolak kernel, modelnya adalah
  detail kegagalan.
