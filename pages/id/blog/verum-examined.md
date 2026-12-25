---
id: "page:/id/blog/verum-examined"
slug: "/id/blog/verum-examined"
title: "Mengapa Verum menerima port nol di satu tempat dan menolaknya di tempat lain"
description: "Bandingkan dua pemanggilan pustaka standar, tangkap kesalahan di angka 65535, dan lihat mengapa pemverifikasi dapat menerima fungsi yang menolak setiap port."
publishedAt: "2026-04-17"
authors: ["Tim Verum"]
cover: { src: "/img/blog/verum-examined.svg", width: 960, height: 540 }
tags: ["scripting", "testing", "contracts", "verification"]
locale: "id"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Mengapa Verum menerima port nol di satu tempat dan menolaknya di tempat lain {#verum-examined-making-program-intent-checkable}

[Blog Rekayasa Verum](/id/blog) · 1 / 3 · *Diterbitkan 2026-04-17 · Tim Verum*

Nilai nol berhasil di satu bagian pustaka standar Verum dan gagal di bagian lain. Buatlah alamat soket IPv4 dengan port nol dan Anda dapat membaca nilai nol kembali. Teruskan bilangan bulat yang sama ke pengurai konfigurasi shell dan Anda akan mendapatkan galat. Mana yang harus diikuti oleh validator?

Kita menginginkan bidang konfigurasi yang menetapkan **port tetap**. Itu memberi kita aturan yang tepat. Terima setiap bilangan bulat dari 1 hingga 65535 dan tolak semua nilai lainnya. Kita akan membandingkan implementasi kecil dengan pustaka standar, menyisipkan kesalahan satu digit, lalu memberikan implementasi yang jauh lebih buruk kepada pemverifikasi yang tetap dapat dibuktikannya benar.

## Operasi mana yang menerima nol? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) membangun sebuah alamat. Rentangnya mencakup nol. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) menerima bilangan bulat dan mengembalikan `Result`. Batas bawahnya adalah satu. Kita dapat memanggil keduanya tanpa membuka soket.

Simpan kode ini sebagai `ports.vr`. Baris pertama menempatkan berkas dalam [mode skrip](/id/docs/getting-started/script-mode), sehingga pemanggilan dapat berada berdampingan dengan deklarasi fungsi.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

Asersi alamat lolos. Interpreter mencetak baris-baris berikut dan keluar dengan sukses.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

Mengapa menyertakan `expected` jika kita sudah memiliki dua implementasi untuk dibandingkan? Jika keduanya kebetulan menerima nol, keduanya akan saling sepakat dan melanggar aturan konfigurasi. Setiap asersi membandingkan jawabannya dengan keputusan yang tertulis dalam kasus uji.

## Baris terakhir sebelum asersi gagal {#verification-results-have-different-meanings}

Pada `valid_port` saja, ubah `n < 65536` menjadi `n < 65535`. Jalankan perintah yang sama. Kedua ekspresi bertipe `Bool`, sehingga `check` tetap berhasil. Interpreter berjalan hingga pasangan baris berikut.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

Asersi kedua pada `sample` gagal dan proses keluar dengan kode 1. Baris yang hilang untuk 65536 penting diperhatikan saat membaca laporan pengujian. Kasus tersebut ada di dalam berkas, tetapi eksekusi ini tidak pernah mencapainya. Kembalikan perbandingan semula.

## Minta masukan yang melanggar aturan {#types-and-contracts-make-requirements-inspectable}

Letakkan predikat tersebut di berkasnya sendiri, `policy.vr`. Tulis [pascakondisi](/id/docs/verification/contracts) menggunakan batas inklusif dari persyaratan. Pertahankan batas atas eksklusif di dalam badan fungsi.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

Laporan verifikasi menampilkan `1 proved`. Untuk mencari pelanggaran, pemverifikasi memerlukan bilangan bulat yang membuat badan fungsi dan pascakondisi tidak sepakat. Pada bilangan bulat, nilai terbesar yang berada tepat di bawah 65536 adalah 65535. Di ujung lainnya, bilangan bulat terkecil di atas nol adalah satu. Kedua ekspresi sepakat di sepanjang rentang tersebut maupun di luarnya.

Lakukan penyuntingan yang sama di badan fungsi `policy.vr`, dengan membiarkan `ensures` tidak tersentuh. Kali ini `verify` keluar dengan kegagalan dan memberikan contoh penyangkal berikut.

```text
n = 65535
result = false
```

Pemverifikasi tidak menerima daftar sampel port. Masukannya adalah sebuah fungsi dan klaim mengenai nilai yang dikembalikannya. Batas waktu habis atau laporan tanpa kewajiban pembuktian akan membiarkan klaim tersebut belum terselesaikan.

## Fungsi terverifikasi yang menolak setiap port {#packages-and-foundations-need-an-auditable-trust-boundary}

Komentar tinjauan yang masuk akal adalah “pastikan setiap port yang diterima berada dalam rentang”. Coba persis persyaratan tersebut di `weak.vr`.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

Laporan tersebut kembali menyatakan `1 proved`. Baca `!result || …` dari kiri ke kanan. Setiap kali fungsi menolak suatu port, suku pertama sudah bernilai benar. Tidak ada masukan di mana suku kedua harus bekerja sama sekali.

Ganti hanya `!result ||` dengan `result ==` dan verifikasi ulang berkas tersebut. Dengan aturan dua arah semula, pengujian kita menemukan `n = 1` dan `result = false`. Bilangan bulat apa pun dalam rentang yang diizinkan akan mengungkap cacat yang sama.

## Apa yang perlu dipertahankan dalam rangkaian pengujian {#dependencies-computation-and-architecture-answer-different-questions}

Pertahankan kasus nol di samping kedua pemanggilan pustaka tersebut. Kasus ini mencatat API mana yang cocok dengan bidang ini. Pertahankan kasus 65535 karena membedakan kedua batas atas. Dan saat meninjau kontrak baru, cobalah mengganti badan fungsi dengan konstanta. Jika bukti tetap lolos, periksa arah persyaratan mana yang Anda tuliskan.

Pembuktian untuk `policy.vr` mencakup predikat bilangan bulat tersebut. Skrip memeriksa pengurai pada tujuh masukan. Tidak satu pun dari kedua latihan itu mengurai string konfigurasi atau mencoba mengikat alamat. Pemeriksaan penerapan tetap perlu mencoba pengikatan yang sebenarnya dan menangani port yang sedang sibuk.

[Artikel berikutnya](/id/blog/architecture-as-types) mempertanyakan kapan penulis dapat mengakui suatu perubahan. [Artikel ketiga](/id/blog/ai-agents-tests-and-proofs) mengkaji perubahan yang mempertahankan setiap keluaran sambil melanggar kondisi pada suatu pemanggilan.
