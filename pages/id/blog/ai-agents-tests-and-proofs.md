---
id: "page:/id/blog/ai-agents-tests-and-proofs"
slug: "/id/blog/ai-agents-tests-and-proofs"
title: "Meninjau patch AI yang lolos setiap kasus input"
description: "Kedelapan asersi tetap lolos setelah penyuntingan cabang. Jika salah satu asersi justru dirusak, buktinya masih tetap lolos. Reproduksi kedua hasilnya di Verum."
publishedAt: "2026-10-28"
authors: ["Tim Verum"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "id"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Meninjau patch AI yang lolos setiap kasus input {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Blog Rekayasa Verum](/id/blog) · 3 / 3 · *Diterbitkan 2026-10-28 · Tim Verum*

Cobalah latihan peninjauan ini bersama agen pengodean. Tanyakan apakah aman menyederhanakan `if ready && requested` menjadi `if requested`. Argumen yang paling jelas mendukungnya adalah bahwa fungsi pembantu sudah memeriksa `ready` saat menghitung hasil, dan pengujiannya mencakup setiap kombinasi dari ketiga input Boolean tersebut.

Pada contoh di bawah ini, program yang telah disunting benar-benar lolos kedelapan asersi tersebut. Pemverifikasi mengidentifikasi sebuah pemanggilan yang melanggar kontrak fungsi pembantu untuk dua di antara input tersebut. Kita dapat mereproduksi kedua hasil itu, lalu membalikkan eksperimen dengan merusak hanya satu asersi.

## Tabel lengkap nilai kembalian {#the-feedback-loop-can-validate-its-own-misunderstanding}

Simpan [contoh Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) ini sebagai `contracted_transition.vr`. Titik masuknya menguji setiap input ke `publish` satu kali. Publikasi di sini hanyalah sebuah keputusan Boolean. Tidak ada pesan yang keluar dari proses.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Jalankan ketiga perintah tersebut secara terpisah agar kegagalan pada satu perintah tidak menyembunyikan hasil berikutnya.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

Program mencetak `contracted-transition: all input cases passed`. [Laporan verifikasi](/id/docs/architecture/verification-pipeline) menunjukkan tiga fungsi yang terbukti dan `main: no obligations`. Ingat baik-baik baris terakhir tersebut.

## Menghapus satu penjaga {#more-execution-is-not-necessarily-more-discrimination}

Lakukan hanya perubahan ini di `publish` dan ulangi ketiga perintah tersebut.

```diff
-    if ready && requested {
+    if requested {
```

`check` berhasil. Interpreter mencetak pesan yang persis sama. Dalam laporan verifikasi, `finish` dan `checked_finish` masih lolos. Kegagalannya berada di `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Mengapa `accepted` tidak muncul dalam contoh tandingan untuk fungsi dengan tiga argumen? Substitusikan kedua nilai yang diberikan pemverifikasi kepada kita.

| `accepted` | Jalur asli | Jalur yang disunting | Keduanya mengembalikan |
|---|---|---|---|
| `false` | Lewati pemanggilan | `checked_finish(false, false)` | `false` |
| `true` | Lewati pemanggilan | `checked_finish(false, true)` | `false` |

Kedua pemanggilan tersebut melanggar `requires ready` sebelum nilai `accepted` berpengaruh. Pada eksekusi interpreter, evaluasi `ready && accepted` di `finish` tetap menghasilkan `false`. Itulah tepatnya yang diharapkan oleh asersi ketiga dan keempat. Menambahkan lebih banyak baris ke tabel ini tidak akan dapat membedakan kedua jalur tersebut.

Bagaimana jika agen menghapus `requires ready` dari kedua fungsi pembantu? Itu mengubah apa yang boleh dilakukan oleh setiap pemanggil. Hal itu juga menciptakan kewajiban baru. Untuk `finish(false, true)`, badan fungsi menghasilkan `false` sementara `ensures result == accepted` menuntut `true`. Perubahan pada kontrak memerlukan peninjauan tersendiri.

## Merusak pengujian sebagai gantinya {#the-evaluator-itself-can-be-wrong}

Kembalikan cabang aslinya. Ubah hanya asersi terakhir di `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Kali ini interpreter berhenti pada asersi tersebut. Pemverifikasi tetap melaporkan tiga fungsi yang terbukti dan `main: no obligations`. Asersi tersebut meminta jawaban yang salah. Tidak ada satu pun kontrak pada ketiga fungsi itu yang berubah.

Berikut adalah perbandingan hasilnya secara berdampingan. Setiap penyuntingan dimulai dari berkas asli.

| Sumber | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Asli | Lolos | Kedelapan kasus lolos | Tiga fungsi terbukti |
| Hapus `ready &&` | Lolos | Kedelapan kasus lolos | Prakondisi pemanggilan gagal di `publish` |
| Balikkan asersi terakhir | Lolos | Asersi gagal di `main` | Tiga fungsi terbukti |

Kedua penyuntingan kecil ini menguji prosedur peninjauan itu sendiri. Jika otomatisasi Anda menerima salah satunya, Anda dapat mengetahui pengamatan mana yang terlewat.

## Memeriksa bukti untuk satu deklarasi {#the-verum-workflow-we-want-to-make-ordinary}

Ada cara kedua untuk memeriksa pemanggilan tersebut. Cara ini memerlukan `jq` dan [worker pemutaran ulang bukti sumber asli](/id/docs/tooling/native-proof-replay) yang terpisah. Jalankan blok berikut di direktori terpisah untuk setiap versi `contracted_transition.vr` agar ketiga laporan tetap tersimpan.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Untuk berkas asli, hasilnya adalah `verified` dengan `accepted` bernilai `true`. Fungsi yang dipilih memiliki delapan kasus input. Laporan mencantumkan lima kewajiban. Tiga di antaranya adalah entri `function_contract`. Kedua entri `body_call` mendeskripsikan pemanggilan dari `publish` ke `checked_finish` dan dari `checked_finish` ke `finish`. Ini adalah dua titik pemanggilan di dalam kode sumber. Kedua baris dalam tabel kita adalah input yang berbeda yang mencapai titik yang sama.

Cabang yang diubah menghasilkan `rejected`, `accepted` bernilai `false`, dan kode diagnostik `type_mismatch`. Pesannya menyebutkan kewajiban `BodyCall` di `publish`. Kode sumber tersebut sebelumnya sudah lolos `verum check`. Ketidakcocokan di sini muncul saat pemeriksa asli sedang memeriksa sebuah bukti.

Berkas dengan asersi yang dibalikkan tetap menghasilkan `verified`. Lihat `source.sha256` dan `source.span.sha256` dalam laporan lengkap. Hash berkas berubah, sementara hash deklarasi yang dipilih tetap sama. `main` memanggil `publish`. Memeriksa `publish` beserta fungsi pembantu yang dijangkaunya tidak memeriksa ekspektasi pemanggilnya.

## Apa yang perlu diminta dari agen {#what-exists-and-what-remains-to-build}

Ketiga proses worker keluar dengan kode 0, termasuk proses yang menolak bukti. Simpan permintaan dan respons lengkap beserta kode sumber persisnya, identitas alat, dan status keluarnya. Periksa deklarasi yang dipilih dan putusannya. Jika pengujian negatif dimaksudkan untuk mengungkap pemanggilan yang buruk, tuntut diagnostik untuk pemanggilan tersebut. Sintaks yang tidak didukung atau batas sumber daya akan membuat eksperimen belum terselesaikan.

Untuk patch ini, mintalah agen untuk menunjukkan bagaimana penjaga tersebut menetapkan `ready` di titik pemanggilan. Penjaga asli melakukannya. Pengganti yang diusulkan tidak mampu melakukannya. Salah satu baris di atas sudah cukup untuk menjelaskan mengapa patch tersebut harus ditolak meskipun setiap nilai kembaliannya cocok.

[Contoh port](/id/blog/verum-examined) menguji apakah suatu kontrak menangkap keseluruhan persyaratan. [Contoh pemulihan](/id/blog/architecture-as-types) menunjukkan bagaimana dua percobaan ulang dapat menghasilkan nomor versi yang sama dengan melakukan pekerjaan yang berbeda.
