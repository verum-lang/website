---
sidebar_position: 5
title: archive
description: "Membuat dan memvalidasi arsip tar USTAR/GNU/PAX (core.archive.tar), memeriksa tampilan ArchiveEntry dan TarEntry, menegakkan pembacaan ketat terbatas, serta menyusunnya dengan core.compress."
status: partial
status_detail: "Penulisan tar USTAR/GNU/PAX, pembacaan ketat terbatas, round-trip Archive/TarFormat universal, dan komposisi alur pipa gzip tercakup di bawah interpreter di core-tests/archive/{tar,mod}; paritas AOT native dan format zip/ar/cpio tetap dilacak."
locale: "id"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/id/docs/stdlib/archive"
---

# `core.archive` — Pengemasan arsip berkas {#core-archive-file-archive-packaging}

`core.archive` menyediakan pengemasan arsip multi-berkas pada **Ring 4 (language-services)**. Modul ini memisahkan pengemasan (`List<Entry> -> List<Byte>`) dari kompresi aliran bita ([`core.compress`](/id/docs/stdlib/compress)): `core.archive.tar` membaca dan menulis aliran tar tak terkompresi, dan pemanggil membungkus atau membuka lapisan gzip atau zstd secara eksplisit.

Gunakan `core.archive.tar.read_archive_strict` dengan `TarReadLimits` eksplisit setiap kali membaca arsip yang tidak tepercaya. Fungsi ini memvalidasi pembingkaian lengkap, batas numerik, ekstensi, dan padding nol sebelum mengembalikan entri apa pun.

## Tata letak modul {#module-layout}

| Modul | Ekspor |
| --- | --- |
| `core.archive` | `public module tar`, protokol `Archive`, `ArchiveEntry` (dan getter-nya), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, konstruktor universal (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), ekspor ulang `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` tanpa awalan, serta ekspor ulang fungsi berawalan `tar_` (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive`, dan pembangun entri) dari `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (dan getter-nya), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Memilih API arsip {#choosing-an-archive-api}

| Kebutuhan | API | Catatan keamanan / batasan |
| --- | --- | --- |
| Membaca arsip tar yang tidak tepercaya atau dipasok dari luar | `read_archive_strict(bytes, &limits)` | Menegakkan `TarReadLimits` eksplisit (bita masukan, entri, konten, ekstensi PAX, padding akhir) sebelum mengembalikan entri apa pun |
| Membaca buffer tar internal yang tepercaya | `read_archive(bytes)` | Dekoder praktis tanpa penyetelan anggaran sumber daya kustom |
| Menulis arsip tar portabel (termasuk jalur panjang) | `write_archive(&entries)` | Memancarkan header USTAR dengan dua blok nol pengakhir; secara otomatis menambahkan header PAX di depan saat jalur melebihi 155 + 100 bita |
| Menghasilkan atau membongkar bundel `.tar.gz` / `.tar.zst` | `core.archive.tar` + [`core.compress`](/id/docs/stdlib/compress) (`Gzip` / `Zstd`) | Selalu batasi keluaran dekompresi terlebih dahulu (`Gzip.decode_single` / `Zstd.decode`), lalu teruskan bita hasil dekompresi ke `read_archive_strict` |
| Menulis alur pipa pengarsipan yang agnostik terhadap format | Protokol `Archive` + `TarFormat` / `adapter_for` | Menggunakan abstraksi universal `ArchiveEntry`, `ArchiveEntryKind`, dan `ArchiveAlgorithm` |

## Mulai cepat: membuat dan memverifikasi arsip tar secara ketat {#quick-start}

Program lengkap ini membangun arsip tar yang berisi satu entri biner dan memvalidasinya dengan `TarReadLimits` eksplisit (jalankan dengan `verum run --tier interpret`):

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, read_archive_strict, write_archive,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();

    let limits = TarReadLimits {
        max_input_bytes: 4096,
        max_entries: 1,
        max_entry_bytes: 3,
        max_total_content_bytes: 3,
        max_extensions: 0,
        max_extension_bytes: 0,
        max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

## Menyusun `core.archive` dengan `core.compress` (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` secara sengaja memisahkan kompresi secara ortogonal. Untuk menghasilkan dan membongkar bundel `.tar.gz` secara aman, sandikan bita tar dengan `core.compress.mod_gzip.Gzip.encode` saat menulis, dan dekodekan dengan `Gzip.decode_single` terbatas sebelum meneruskan bita hasil dekompresi ke `read_archive_strict` saat membaca:

```verum
mount core.archive.tar.{
    TarEntry, TarReadError, TarReadLimits, entry_for_file,
    read_archive_strict, write_archive,
};
mount core.compress.mod_gzip.Gzip;

fn pack_tar_gz(entries: &List<TarEntry>) -> List<Byte> {
    let tar_bytes = write_archive(entries).unwrap();
    let mut gz_out: List<Byte> = List.new();
    let _ = Gzip.encode(tar_bytes.as_slice(), 6, &mut gz_out).unwrap();
    gz_out
}

fn unpack_tar_gz(
    gz_bytes: &[Byte],
    max_uncompressed: Int,
    limits: &TarReadLimits,
) -> Result<List<TarEntry>, TarReadError> {
    let mut tar_bytes: List<Byte> = List.new();
    let _ = Gzip.decode_single(gz_bytes, max_uncompressed, &mut tar_bytes).unwrap();
    read_archive_strict(tar_bytes.as_slice(), limits)
}
```

Tukar `Gzip.encode` / `Gzip.decode_single` dengan `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode` untuk menghasilkan dan memverifikasi bundel `.tar.zst` dengan disiplin pembatasan dua tahap yang sama.

## `core.archive.tar` — Entri tar, tipe, dan penulisan {#core-archive-tar-tar-entries-types-and-writing}

### Bidang dan tampilan pinjaman `TarEntry` {#tarentry-borrowed-views}

Kesepuluh bidang `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) bersifat `public`, dan `TarEntry` juga menyediakan metode tampilan pinjaman sehingga pemanggil dapat memeriksa jalur, jenis, dan payload biner melalui referensi tanpa menyalin:

| Metode | Tipe kembalian | Arti |
| --- | --- | --- |
| `path()` | `&Text` | Jalur arsip menggunakan pemisah `/` (belum divalidasi; pemanggil harus menormalisasi/menyaring sebelum ekstraksi ke disk). |
| `entry_type()` | `&EntryType` | Berkas biasa, direktori, symlink/hardlink (membawa target `&Text`), atau tipe tar khusus. |
| `content()` | `&List<Byte>` | Payload biner persis (tidak kosong hanya untuk berkas biasa). |
| `mode()` | `Int` | Bit mode POSIX (misalnya `0o644` atau `0o755`). |
| `mtime()` | `Int` | Waktu modifikasi dalam detik Unix. |

### `EntryType` dan konstruktor {#entrytype-and-constructors}

`EntryType` memiliki sembilan varian (`RegularFile`, `Directory`, `Symlink(Text)`, `Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`, `PaxGlobalHeader`), yang dipetakan ke bita ASCII typeflag USTAR kanonis (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) melalui `entry_type_byte(&EntryType) -> Byte`.

| Konstruktor (`core.archive.tar`) | Tanda tangan | Catatan |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Berkas biasa; menyetel `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Entri direktori dengan konten kosong. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Symlink menggunakan mode konvensional `0o777`. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Symlink yang mempertahankan mode POSIX eksplisit. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Hardlink yang menyimpan `target` tanpa akses sistem berkas. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` memancarkan header USTAR dengan dua blok nol pengakhir 512-bita. Jalur yang tidak dapat dibagi pada batas `/` menjadi prefiks 155-bita dan nama 100-bita secara otomatis menerima header diperluas PAX lokal pendahulu yang membawa `path`.

`TarError` (9 varian, mengimplementasikan `Display`, `Debug`, `Clone`, `PartialEq`, dan `Eq`): `TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Pembacaan aliran lengkap yang ketat {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` memvalidasi seluruh penyangga tar tak terkompresi terhadap profil eksplisit dan anggaran sumber daya sebelum mengembalikan entri apa pun.

**Profil yang diterima:**

- Header USTAR (`"ustar\000"`) dan GNU (`"ustar  \0"`) 512-bita persis dengan checksum terperiksa dan bidang numerik oktal atau biner GNU nonnegatif.
- Berkas biasa (`'0'` / NUL), direktori (`'5'`), hard link (`'1'`), dan symbolic link (`'2'`).
- Ekstensi GNU long-path (`'L'`) dan long-link (`'K'`) (harus diakhiri dengan satu NUL dan tidak memuat NUL tertanam).
- Paling banyak satu header PAX lokal (`'x'`) per entri, dibatasi pada `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname`, dan `mtime` bilangan bulat. `size` PAX mengatur payload dan padding entri, bukan badan header ekstensi itu sendiri.

**Masukan yang ditolak:**

- PAX global (`'g'`), berkas jarang (*sparse*), perangkat karakter/blok, FIFO, typeflag tak dikenal, dan kunci PAX tak dikenal.
- Teks non-UTF-8, NUL tertanam di ekstensi, penimpaan GNU/PAX ganda atau saling bersaing, ekstensi yatim, entri non-berkas dengan payload tak nol, angka negatif atau pecahan, serta bidang biner GNU dengan bit tanda aktif.
- Padding payload tak nol, blok terminator nol yang hilang atau terisolasi, dan data susulan yang tidak nol atau tidak sejajar blok.

### `TarReadLimits`, `TarReadLimit`, dan `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

Setiap bidang `TarReadLimits` bersifat publik dan harus nonnegatif (`0` melarang sumber daya tersebut; bahkan arsip valid kosong memerlukan `max_input_bytes >= 1024` untuk kedua blok terminator nol). `TarReadLimits` mengimplementasikan `Default` (64 MiB masukan/total konten, 10.000 entri/ekstensi, 16 MiB per entri, 1 MiB bita ekstensi, 4 KiB teks, 10 KiB padding susulan), `Clone`, `PartialEq`, `Eq`, dan `Debug`:

| Bidang `TarReadLimits` | Varian `TarReadLimit` yang cocok | Anggaran yang dikendalikan |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Total panjang penyangga masukan tak terkompresi. |
| `max_entries` | `EntryCount` | Entri yang dikembalikan (tidak termasuk header ekstensi). |
| `max_entry_bytes` | `EntryBytes` | Ukuran payload dari satu entri mana pun yang dikembalikan. |
| `max_total_content_bytes` | `TotalContentBytes` | Gabungan bita payload di seluruh semua entri yang dikembalikan. |
| `max_extensions` | `ExtensionCount` | Jumlah header ekstensi PAX / GNU. |
| `max_extension_bytes` | `ExtensionBytes` | Gabungan bita payload di seluruh semua header ekstensi. |
| `max_text_bytes` | `TextBytes` | Panjang bita dari jalur, target tautan, atau string pemilik mana pun yang didekodekan. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Blok nol utuh yang diizinkan setelah dua blok akhir wajib. |

`TarReadLimit` mengimplementasikan `Clone`, `PartialEq`, dan `Eq`. `TarReadError` (11 varian, mengimplementasikan `Display`, `Debug`, `Clone`, `PartialEq`, dan `Eq`): `Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`, `UnsupportedPaxKey(Text)`.

### Penerimaan aplikasi dan pembaca permisif {#application-admission-and-the-permissive-reader}

:::caution{title="Validasi format ketat bukanlah keamanan ekstraksi"}
`read_archive_strict` hanya memvalidasi pembingkaian wire dan batas sumber daya. Sebelum mengekstrak arsip tak tepercaya ke disk, aplikasi harus secara independen menolak jalur absolut, komponen traversal `..`, jalur berkas/direktori ganda atau bertabrakan, serta symlink atau hardlink yang tidak diinginkan, dan membatasi ekspansi terkompresi sebelum penguraian tar. Lihat [arsip sumber](/id/docs/tooling/cog-packages#source-archive) untuk pemeriksaan publikasi Cog.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` mempertahankan perilaku pembingkaian permisif warisan (menoleransi blok akhir yang hilang dan header PAX global tanpa batas sumber daya). `TarFormat.unpack` mendelegasikan ke `read_archive`; panggil `read_archive_strict` secara langsung kapan pun validasi penerimaan ketat diperlukan.

## Protokol `Archive` universal dan `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` mendefinisikan lapisan netral-format di atas `ArchiveEntry` dan protokol `Archive`:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### Pengakses dan konstruktor `ArchiveEntry` {#archiveentry-accessors-and-constructors}

`ArchiveEntry` menyimpan bidangnya secara privat dan memaparkan lima pengakses hanya-baca:

| Metode | Tipe kembalian | Arti |
| --- | --- | --- |
| `path()` | `&Text` | Jalur entri di dalam arsip. |
| `mode()` | `Int` | Bit mode POSIX (misalnya `0o644`). |
| `mtime()` | `Int` | Waktu modifikasi dalam detik Unix (`0` jika belum disetel). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)`, atau `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Bita payload berkas (tidak kosong untuk berkas biasa). |

Konstruksi entri universal dengan `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` (akar juga mengekspor ulang konstruktor khusus tar sebagai `tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`, `tar_read_archive`, dan `tar_write_archive`).

### Contoh terapan `Archive` universal {#universal-archive-worked-example}

```verum
mount core.archive.{
    Archive, ArchiveEntry, ArchiveEntryKind, ArchiveError,
    entry_for_directory, entry_for_file, tar_format,
};

fn roundtrip_universal() -> Result<(), ArchiveError> {
    let entries: List<ArchiveEntry> = [
        entry_for_directory("src", 0o755, 0),
        entry_for_file("src/main.vr", "fn main() {}".as_bytes().to_list(), 0o644, 0),
    ];

    let fmt = tar_format();
    let archive_bytes = fmt.pack(&entries)?;
    let decoded = fmt.unpack(archive_bytes.as_slice())?;

    assert_eq(decoded.len(), 2);
    assert_eq(*decoded[0].path(), "src");
    assert_eq(decoded[0].mode(), 0o755);
    assert(decoded[0].kind() is ArchiveEntryKind.ArchiveDirectory);
    assert_eq(*decoded[1].path(), "src/main.vr");
    assert_eq(decoded[1].mtime(), 0);
    assert(!decoded[1].content().is_empty());
    Result.Ok(())
}
```

### Konversi `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-conversion}

| Fungsi | Tanda tangan | Catatan |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Mempertahankan jalur, mode, mtime, konten, dan target tautan yang didukung. Menolak jenis perangkat, FIFO, dan PAX dengan `ArchiveError.InvalidEntry`. Membuang `uid`, `gid`, `uname`, dan `gname`. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Merekonstruksi `TarEntry` dengan metadata pemilik bawaan (`uid/gid = Some(0)`, `uname`/`gname` kosong). |

### Pengiriman algoritme {#algorithm-dispatch}

`tar_format() -> TarFormat` mengonstruksi adaptor tar konkret yang mengimplementasikan `Archive`. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` mengembalikan `ArchiveError.UnsupportedAlgorithm` untuk format yang belum diimplementasikan; perhatikan bahwa koersi `Heap<dyn Archive>` dinamis dapat gagal pada pemeriksaan sumber ketat, sehingga utamakan `tar_format()` secara langsung.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Adaptor konkret |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Belum diimplementasikan (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Belum diimplementasikan (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Belum diimplementasikan (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm`, dan `ArchiveError` semuanya mengimplementasikan `Clone`, `PartialEq`, dan `Eq`; `TarFormat` mengimplementasikan `Default`, `Clone`, dan `Debug`. `ArchiveError` juga mengimplementasikan `Display` dan `Debug`: `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — protokol `Archive` universal, `TarFormat`, `ArchiveEntry`, konversi, `TarReadLimits.default()`, dan komposisi `.tar.gz` tercakup di bawah interpreter. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — penulis USTAR/GNU/PAX, pembaca ketat terbatas, tampilan entri, dan taksonomi galat tercakup di bawah interpreter. |

## Lihat juga {#see-also}

- [`core.compress`](/id/docs/stdlib/compress) — kodek gzip, Brotli, Zstd, dan LZ4 yang disusun di sekitar aliran arsip.
- [`core.encoding`](/id/docs/stdlib/encoding) — format serialisasi data terstruktur.
- [`core.io`](/id/docs/stdlib/io) — primitif I/O aliran bita.
- [Arsip sumber Cog](/id/docs/tooling/cog-packages#source-archive) — tata letak arsip paket dan pemeriksaan manifes.
