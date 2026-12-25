---
id: "page:/id/blog/architecture-as-types"
slug: "/id/blog/architecture-as-types"
title: "Cache menunjukkan 42. Apa yang bertahan setelah mulai ulang?"
description: "Pindahkan satu baris dalam pengujian Verum untuk mengakui penulisan terlalu dini. Lalu hilangkan hanya kunci permintaan dan lihat mengapa percobaan ulang akan membuat versi 43."
publishedAt: "2026-04-25"
authors: ["Verum Team"]
cover: { src: "/img/blog/architecture-as-types.svg", width: 960, height: 540 }
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "id"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# Cache menunjukkan 42. Apa yang bertahan setelah mulai ulang? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Blog Teknik Verum](/id/blog) · 2 / 3 · *Diterbitkan 2026-04-25 · Verum Team*

```text
queued cache=42 recovered=41 ack=true
```

Baris tersebut berasal dari pengujian Verum yang gagal. Klien menerima konfirmasi untuk versi 42. Pembacaan melalui cache akan mengembalikan 42. Pembaca yang hanya memiliki akses ke baris yang telah dikomit akan mendapatkan 41.

Hanya dibutuhkan satu baris kode untuk menghasilkan ketidaksesuaian ini. Kita akan memindahkan pengakuan (acknowledgement) melintasi batas komit, lalu mencoba perubahan kedua yang mempertahankan dokumen tetapi menghilangkan informasi yang diperlukan untuk menangani percobaan ulang. Eksperimen ini berjalan sepenuhnya di memori. Kita memilih dengan tepat state mana yang bertahan di setiap interupsi.

## Apa yang telah dijanjikan kepada klien? {#start-with-questions-the-system-must-answer}

Ambil satu dokumen dan satu penulis (writer). Versi 41 berisi `"red"`. Sebuah permintaan dengan kunci 7 meminta untuk menggantinya dengan `"blue"`. Tidak ada penyuntingan lanjutan. Kita menginginkan tiga hal.

- Setelah klien menerima keberhasilan, pemulihan harus mengembalikan versi 42 dengan isi `"blue"`.
- Jika klien melewatkan balasan, mencoba ulang permintaan yang sudah dikomit dengan kunci dan isi yang sama harus menggunakan kembali versi 42. Kunci yang sama dengan konten yang berbeda harus menghasilkan konflik.
- Pada jalur tanpa interupsi, klien harus benar-benar menerima balasan. Keheningan akan membuat kondisi pertama terlalu mudah untuk dipenuhi.

Kita akan memodelkan satu komit atomik untuk versi, kunci, dan isi. Cache menyimpan baris yang diusulkan. Hanya `saved` yang bertahan dari simulasi interupsi. Klien menyimpan pengamatannya sendiri, `ack`, sehingga kegagalan penulis tidak dapat menghapus janji yang sudah diterima klien.

## Berhenti di tiga titik selama penulisan {#architectural-analysis-has-a-model-boundary}

Di direktori kosong, buat `tests/recovery.vr`. Setiap pemanggilan ke `probe` menanyakan apa yang akan dilihat oleh dua pembaca jika penulisan berhenti di titik tersebut. Eksekusi kemudian berlanjut sehingga satu kali jalan mencakup titik interupsi berikutnya. Fungsi percobaan ulang hanya menerima baris yang bertahan dan permintaan yang masuk. Hasilnya menjelaskan apa yang harus dilakukan selanjutnya.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

Interpreter mencetak tiga baris dan keluar dengan sukses.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

Perhatikan dua baris pertama. Klien yang menunggu balasan melihat hal yang sama pada kedua kasus. Begitu pula pembaca yang menggunakan cache. Namun percobaan ulang harus melakukan pekerjaan yang berbeda. Sebelum komit, ia harus menambahkan versi 42. Setelah komit, ia harus menggunakan kembali 42. Pengujian yang hanya memeriksa angka yang dikembalikan oleh percobaan ulang bisa melewatkan perbedaan ini. Itulah sebabnya asersi memeriksa baik varian maupun muatannya, `Append(42)` atau `Reuse(42)`.

## Membuat pembacaan cache memberi kepastian palsu {#three-axes-three-different-obligations}

Pindahkan `ack = true;` dari akhir `main` ke tepat sebelum `probe("queued", cache, saved, ack);`. Pertahankan kedua `probe` yang mengikutinya dan jalankan ulang perintah tersebut.

Kode sumber tersebut masih lolos `check`. Interpreter mencetak baris di bagian atas artikel ini dan keluar dengan kode 1. Asersi pada `warm` berhasil. Asersi pertama di dalam `if ack` gagal karena `cold` masih bernilai 41. Ini adalah interval tepat di mana respons sukses dapat bertahan lebih lama daripada data yang dijelaskannya.

Untuk menyimpannya sebagai [pengujian proyek](/id/docs/tooling/testing), tambahkan berkas bernama `Verum.toml` di samping direktori `tests`.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

Runner menemukan satu pengujian berkas utuh. Dengan balasan dini tersebut, runner melaporkan kegagalan di `probe`. Kembalikan baris tersebut ke posisi semula dan jalankan pengujian lagi. Pengujian seharusnya melaporkan satu kali lolos. Manifes yang hilang menghentikan penemuan pengujian sebelum program dijalankan.

## Kehilangan hanya kuncinya {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Mulai dari versi yang lolos, ganti `saved = cache;` dengan `saved = Row { version: 42, key: 6, body: "blue" };`. Jalankan interpreter lagi. Dua baris pertama yang dicetak terlihat persis seperti pada eksekusi yang lolos. Asersi yang mengharapkan `Reuse(42)` kini gagal.

Baris yang bertahan membawa kunci dari permintaan sebelumnya. Ketika kunci 7 tiba lagi, `retry` mengambil cabang pertama dan mengusulkan `Append(43)`. Bahkan pembaca baru yang memeriksa versi dan isi pun akan melewatkan kunci yang hilang tersebut. Ini adalah alasan untuk mengomit catatan permintaan bersama dengan hasilnya.

Pulihkan penetapan tersebut dan coba hapus `ack = true;` seluruhnya. Ketiga pemanggilan ke `probe` selesai. `assert(ack)` terakhir gagal. Asersi terakhir tersebut memeriksa jalur keberhasilan tertentu dalam program ini. Batas waktu tunggu bagi klien yang nyata memerlukan pengujian terpisah.

## Apa yang ditetapkan oleh deklarasi arsitektural? {#what-the-compiler-actually-checks}

Kedua perubahan di atas berkaitan dengan urutan operasi dan isi sebuah baris. Anda dapat melakukan keduanya sambil tetap mempertahankan izin menulis yang persis sama. Untuk melihat cakupan sebuah [tipe arsitektural](/id/docs/architecture-types/primitives), simpan deklarasi berikut secara terpisah sebagai `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

Dalam larik `modules`, temukan `example.publisher`. Penanda `annotated`-nya bernilai true, dan `shape.requires` mencatat akses tulis ke basis data bernama `versions`. Berkas ini lolos tanpa implementasi penulis sama sekali.

Ubah `Lifecycle.Definition` menjadi `Lifecycle.Theorem("1.0")` dan jalankan perintah itu lagi. Pemeriksa melaporkan `CveIncomplete`. Siklus hidup tersebut membutuhkan saksi konstruktif, strategi verifikasi, dan artefak yang dapat dieksekusi. Mengubah labelnya saja tidak menyediakan satu pun dari hal-hal tersebut. Anda tetap perlu menentukan properti penulis mana yang harus dibuktikan oleh bukti tersebut.

## Di mana harus menginterupsi penulis yang nyata {#the-direction-less-annotation-stronger-correspondence}

Dalam model, satu penetapan membuat seluruh baris dapat dipulihkan. Dalam pengujian penyimpanan yang nyata, identifikasi operasi yang kontraknya menjanjikan hasil tersebut untuk kegagalan yang Anda perhatikan. Jeda penulis di kedua sisi operasi tersebut. Catat setiap balasan di luar penulis, interupsi penulis, lalu buka pembaca baru dan periksa versi, konten, serta keputusan percobaan ulang. Sertakan eksekusi yang kehilangan balasan setelah komit.

Contoh ini tidak pernah memanggil `fsync` atau menulis berkas. Memulai ulang sebuah proses dapat membiarkan penulisan yang di-cache oleh sistem operasi tetap utuh. Klaim tentang kehilangan daya memerlukan lingkungan pengujian yang dapat membuang penulisan yang belum di-flush. Dan begitu penyuntingan lanjutan diizinkan, menyimpan hanya kunci permintaan terbaru tidak lagi cukup untuk mengenali percobaan ulang yang lebih lama.

[Contoh port tersebut](/id/blog/verum-examined) menunjukkan bagaimana kontrak yang tampak masuk akal dapat menerima fungsi yang tidak berguna. [Artikel berikutnya](/id/blog/ai-agents-tests-and-proofs) menanyakan apa yang bisa terlewatkan oleh peninjau bahkan setelah memeriksa setiap nilai kembalian.
