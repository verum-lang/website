---
sidebar_position: 2
title: Jam Pertama Anda
description: "Buka ruang kerja Studio, jalankan program dan skrip, serta verifikasi kontrak fungsi terbatas."
locale: "id"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/id/docs/getting-started/first-hour"
---

# Jam Pertama Anda dengan Verum {#your-first-hour-with-verum}

Gunakan Studio untuk menyunting dan memeriksa kode sumber Anda, lalu gunakan toolchain
Verum yang sama untuk menjalankannya serta memverifikasi kontrak fungsi. Setiap contoh
di bawah ini adalah berkas yang lengkap.

## Buka ruang kerja {#open-a-workspace}

[Pasang Verum](/id/docs/getting-started/installation), buat direktori kosong,
lalu buka direktori tersebut:

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

Buka URL yang dicetak oleh perintah tersebut. Jaga kerahasiaan kredensial sesinya.
Jika instalasi Anda tidak menyertakan perintah Studio, ikuti
[petunjuk pembangunan Studio mandiri](/id/docs/tooling/studio#start-a-workspace).

Studio menampilkan penjelajah berkas, editor, dan panel hasil. Arahkan kursor ke
ikon tindakan untuk melihat label dan pintasannya. Buka Settings untuk mengubah bahasa
antarmuka atau pengikatan tombol kibor. Studio berjalan secara lokal dan mengeksekusi
program dengan izin akun Anda; gunakan ruang kerja dengan kode yang Anda percaya.

## Jalankan program lengkap {#run-a-complete-program}

Simpan kode berikut sebagai `main.vr` di ruang kerja Anda, segarkan Explorer, lalu buka berkas tersebut:

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

Pilih **Check source** (tombol **Check**), lalu **Run source** (**Run**). Program
mencetak `49`. Saat editor aktif, Command/Ctrl + Shift + Enter menjalankan
**Check source** dan Command/Ctrl + Enter menjalankan **Run source**. Kedua
tindakan tersebut menggunakan buffer editor yang dikirimkan, sehingga suntingan
yang belum disimpan dapat memiliki hasilnya sendiri. Command/Ctrl + S
menyimpan kode sumber ke disk.

Perintah terminal yang setara menggunakan berkas yang telah disimpan:

```bash
verum check main.vr
verum run --interp main.vr
```

Ubah argumen menjadi `8` dan jalankan kembali: keluarannya menjadi `64`. Tinjau
identitas sumber dan status eksekusi yang dipilih pada panel Results sebelum menggunakan
hasil sebelumnya untuk menilai kode Anda saat ini. Eksekusi yang berhasil membuktikan apa
yang terjadi pada masukan tersebut; hal itu tidak membuktikan fungsi tersebut untuk setiap bilangan bulat.

## Bereksperimen dengan skrip {#experiment-with-a-script}

Simpan kode ini sebagai `experiment.vr` dan buka di Studio:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Pilih **Run source** (**Run**) untuk mencetak `42`. Baris shebang memilih penguraian skrip, yang
mengizinkan pernyataan tingkat atas tanpa `fn main()`. Skrip tersimpan yang sama dapat
dijalankan secara langsung:

```bash
verum experiment.vr
```

Skrip berbagi bahasa dan pustaka standar Verum bersama aplikasi. Lihat
[mode skrip](/id/docs/getting-started/script-mode) untuk argumen, izin, dan
backend eksekusi.

## Verifikasi kontrak terbatas {#verify-a-bounded-contract}

Simpan program lengkap ini sebagai `increment.vr`:

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

Prakondisi membatasi masukan yang diterima pada `0` hingga `99`, di mana penambahan satu
tidak dapat meluap (`overflow`) pada `Int`. Pascakondisi mensyaratkan nilai kembalian lebih
besar daripada masukannya. Di terminal, minta verifikasi untuk fungsi ini:

```bash
verum verify increment.vr --function increment --timeout 15
```

Baris ringkasan melaporkan setiap kategori hasil secara terpisah — untuk berkas ini:
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
(dengan `1 without obligations` adalah `main`). Periksa bahwa `proved` bernilai
`1` dan bahwa `failed`, `timeout`, serta `skipped` semuanya bernilai `0`. Ini adalah hasil
mesin verifikasi formal untuk fungsi yang dipilih beserta kontraknya yang dinyatakan
di bawah model pemverifikasi. Ini bukan pembuktian atas keseluruhan aplikasi,
kompiler, atau semua perilaku waktu jalan. Kewajiban yang mengalami timeout atau dilewati
bukanlah pembuktian yang berhasil.

Ganti `value + 1` dengan `value - 1` dan jalankan perintah verifikasi yang sama.
Pascakondisi gagal; laporan menyediakan contoh penyangkal dan perintah keluar dengan
status gagal. Kembalikan implementasi asli sebelum melanjutkan.

Tindakan **Check a declaration** di Studio (Alt + Shift + Enter) memeriksa
deklarasi **Logical theorem** dan deklarasi **Finite function contract**
(fungsi Boolean dan varian tanpa medan). Gunakan perintah CLI `verum verify` di atas
untuk kontrak fungsi aritmetika bilangan bulat seperti `increment`; pemeriksaan modul
dan eksekusi yang berhasil tidak menggantikan verifikasi formal.

## Lanjutkan belajar {#continue-learning}

- [Tur Bahasa](/id/docs/getting-started/tour) — tipe, fungsi, dan alur kendali.
- [Studio](/id/docs/tooling/studio) — navigasi proyek, diagnostik, suntingan agen
  yang ditinjau, dan hasil yang terikat pada sumber.
- [REPL](/id/docs/tooling/repl) — sesi terminal untuk eksperimen singkat.
- [Verifikasi bertahap](/id/docs/verification/gradual-verification) — kontrak dan
  tingkat verifikasi.
