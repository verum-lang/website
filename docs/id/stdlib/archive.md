---
sidebar_position: 5
title: archive
description: "Membuat arsip tar, memeriksa tampilan entri pinjaman, dan memvalidasi aliran arsip terbatas yang lengkap."
status: regression-only
locale: "id"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/id/docs/stdlib/archive"
---

# `core.archive` — Pengemasan arsip berkas {#core-archive-file-archive-packaging}

Sebuah arsip mengelompokkan entri bernama ke dalam satu aliran bita. Kompresi bersifat terpisah:
`core.archive.tar` membaca dan menulis bita tar; `core.compress.mod_gzip.Gzip`
mendekodekan bita gzip sebelum bita tersebut mencapai pembaca tar.

Gunakan `read_archive_strict` untuk validasi masukan yang lengkap. Fungsi ini memeriksa pembingkaian dan
batas sumber daya sebelum mengembalikan entri. Pemanggil tetap harus memvalidasi jalur,
jenis entri, dan metadata aplikasi sebelum menggunakan arsip yang tidak tepercaya.

## Membuat dan memeriksa arsip tar {#create-and-inspect-a-tar-archive}

Program lengkap ini menulis entri berkas biner dan membacanya kembali dengan batas
eksplisit. Jalankan dengan `verum run --tier interpret` di dalam sebuah proyek.

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

Contoh tersebut menguji eksekusi penafsir. Contoh ini tidak membuktikan dukungan
AOT asli untuk setiap operasi arsip.

## Tampilan entri pinjaman {#borrowed-entry-views}

`TarEntry` menyimpan bidang-bidangnya secara privat. Pengakses meminjam nilai yang tersimpan;
membaca jalur, jenis, atau muatan tidak memerlukan penyalinan seluruh entri.

| Metode | Tipe kembalian | Makna |
|---|---|---|
| `path()` | `&Text` | Jalur arsip, dengan pemisah `/`. |
| `entry_type()` | `&EntryType` | Berkas biasa, direktori, tautan, atau jenis tar lainnya. |
| `content()` | `&List<Byte>` | Muatan biner persis. |
| `mode()` | `Int` | Bit mode POSIX. |
| `mtime()` | `Int` | Waktu modifikasi dalam detik Unix. |

Pertahankan tampilan pinjaman di dalam masa hidup entrinya. Buat salinan eksplisit
jika nilai tersebut harus bertahan lebih lama daripada pemiliknya. Periksa `EntryType.Symlink(target)` dan
`EntryType.Hardlink(target)` untuk membaca target tautan; tautan bukanlah berkas biasa.

## Konstruktor dan penulisan {#constructors-and-writing}

Fungsi-fungsi berikut berada di `core.archive.tar` dan mengembalikan `TarEntry`:

| Konstruktor | Argumen |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`; mode bawaannya adalah `0o777`. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` mengembalikan `Result<List<Byte>, TarError>` yang berisi
bita tar tak-terkompresi. Fungsi ini tidak menulis berkas, memampatkan hasil, atau memberikan
izin untuk mengekstrak entri. Untuk membungkus bita tar dalam gzip, teruskan bersama tingkat
kompresi dan penyangga keluaran ke [`Gzip.encode`](/id/docs/stdlib/compress).

## Pembacaan aliran lengkap yang ketat {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` mengembalikan
`Result<List<TarEntry>, TarReadError>`. Profil yang didukungnya mencakup:

- Header USTAR dan GNU yang persis, termasuk bilangan oktal tak-negatif terperiksa dan bilangan biner GNU.
- Berkas biasa, direktori, tautan simbolik, dan tautan keras.
- Ekstensi jalur-panjang dan tautan-panjang GNU.
- Satu header PAX lokal per entri, dengan bidang `path`, `linkpath`, `size`, `uid`, `gid`,
  `uname`, `gname`, dan `mtime` bilangan bulat. `size` PAX mengontrol muatan fisik
  dan pengisi entri berikutnya.

Jalur dan metadata tekstual harus berupa UTF-8. Pembaca menolak NUL tertanam dalam
nilai ekstensi, ekstensi duplikat atau bersaing, ekstensi yatim, PAX
global, berkas jarang, perangkat, FIFO, kunci PAX tak dikenal, dan bendera tipe yang tidak didukung.
Metadata numerik negatif atau pecahan ditolak. Bilangan biner GNU
yang ambigu dengan bit tanda disetel akan ditolak.

Setiap muatan memerlukan pengisi nol yang lengkap. Arsip harus diakhiri dengan dua blok
nol; masukan yang tersisa harus seluruhnya terdiri atas blok nol utuh yang terbatas.
Tidak ada daftar entri parsial yang dikembalikan ketika entri berikutnya atau bita jejak gagal.

### Batas sumber daya {#resource-limits}

Setiap bidang `TarReadLimits` bersifat publik dan wajib. Semua batas bernilai
tak-negatif; nol melarang sumber daya tersebut. Arsip kosong yang valid tetap memerlukan
setidaknya 1024 bita masukan untuk dua blok penutupnya.

| Bidang | Anggaran |
|---|---|
| `max_input_bytes` | Total masukan tar tak-terkompresi. |
| `max_entries` | Entri yang dikembalikan, tidak termasuk header ekstensi. |
| `max_entry_bytes` | Bita muatan dari satu entri yang dikembalikan. |
| `max_total_content_bytes` | Gabungan bita muatan dari entri yang dikembalikan. |
| `max_extensions` | Jumlah header ekstensi. |
| `max_extension_bytes` | Gabungan bita muatan ekstensi. |
| `max_text_bytes` | Panjang bidang tekstual yang didekodekan. |
| `max_trailing_padding_bytes` | Pengisi nol setelah blok akhir yang disyaratkan. |

Kegagalan batas mengembalikan `TarReadError.LimitExceeded(TarReadLimit)` yang mengidentifikasi
anggaran tersebut. Galat lain membedakan header, pengisi, penutup,
data jejak, dan rekaman ekstensi yang cacat. `TarReadError.Format(TarError)` mempertahankan
galat header atau numerik yang mendasarinya; `TarReadError.InvalidLimits` menolak
anggaran negatif.

### Admisi aplikasi {#application-admission}

Validasi format yang ketat tidak membuat jalur arsip aman untuk diekstrak.
Aplikasi harus secara independen menolak jalur absolut, penjelajahan direktori, nama
duplikat, dan jalur berkas/direktori yang berkonflik, serta memilih apakah tautan
diizinkan. Masukan terkompresi memerlukan batas ekspansi terpisah sebelum penguraian.
Publikasi cog juga mensyaratkan kesepakatan checksum dan manifes; lihat
[arsip sumber](/id/docs/tooling/cog-packages#source-archive).

### Pembaca permisif {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` mempertahankan
perilaku permisif lamanya. Fungsi ini bukan validator admisi: ia tidak
mensyaratkan pembingkaian masukan-lengkap yang ketat dan tidak mengimplementasikan profil GNU
yang ketat. `TarFormat.unpack` menggunakan pembaca ini; gunakan `read_archive_strict` secara langsung
ketika kontrak yang ketat diperlukan.

## Protokol arsip universal {#universal-archive-protocol}

`core.archive.Archive` mendefinisikan `algorithm()`, `pack(&List<ArchiveEntry>)`, dan
`unpack(&[Byte])`. Pengemasan mengembalikan bita arsip; pembongkaran mengembalikan entri;
kedua operasi mengembalikan `Result<…, ArchiveError>`.

`ArchiveEntry` secara privat menyimpan jalur, mode POSIX, waktu modifikasi, jenis, dan
muatan biner. `ArchiveEntryKind` merepresentasikan berkas biasa, direktori,
tautan simbolik, dan tautan keras. `entry_for_file`,
`entry_for_directory`, dan `entry_for_symlink` di modul induk membangun entri universal.
Padanannya di `core.archive.tar` membangun entri khusus-format; modul
induk juga mengekspor ulang konstruktor tersebut dengan awalan `tar_`.

### Adaptor TarEntry ↔ ArchiveEntry {#tarentry-archiveentry-adapters}

| Fungsi | Hasil |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

Konversi menggunakan tampilan pinjaman dan konstruktor publik. Konversi tersebut mempertahankan jalur,
mode, waktu modifikasi, konten biner, dan target tautan yang didukung. Jenis tar yang tidak didukung
mengembalikan `ArchiveError.InvalidEntry`; mereka tidak pernah diberi label ulang sebagai
berkas biasa. `TarFormat.unpack` meneruskan kegagalan tersebut tanpa mengembalikan
daftar entri universal parsial.

Model universal tidak memiliki bidang UID, GID, atau nama-pemilik. Bidang-bidang tersebut hilang
saat konversi; mengonversi kembali menggunakan nilai pemilik bawaan konstruktor tar.
Gunakan `TarEntry` secara langsung ketika metadata kepemilikan khusus-format penting.

### Pengiriman algoritme {#algorithm-dispatch}

`tar_format() -> TarFormat` membangun adaptor tar konkret. Fungsi yang dideklarasikan
`adapter_for(ArchiveAlgorithm)` mengembalikan `Result<Heap<dyn Archive>, ArchiveError>`;
koersi generik heap-ke-protokolnya tidak dibuktikan oleh contoh adaptor
konkret dan dapat gagal pada pemeriksaan sumber yang ketat. Gunakan adaptor konkret apabila
pabrik tersebut ditolak.

| Algoritme | Tag | Ekstensi | Adaptor |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | Belum diimplementasikan. |
| `Ar` | `ar` | `a`, `ar` | Belum diimplementasikan. |
| `Cpio` | `cpio` | `cpio` | Belum diimplementasikan. |

`archive_algorithm_tag` dan `archive_algorithm_extensions` menerima
`&ArchiveAlgorithm`; keduanya mengidentifikasi format terpilih tanpa memeriksa bita.
Adaptor yang tidak tersedia mengembalikan `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`.
Galat format menggunakan `ArchiveError.Format(Text)`; entri yang tidak didukung menggunakan
`ArchiveError.InvalidEntry(Text)`.

## Referensi implementasi {#implementation-references}

- [Sumber dan API publik Tar](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [Adaptor arsip universal](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [Kontrol arsip dapat dieksekusi](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
