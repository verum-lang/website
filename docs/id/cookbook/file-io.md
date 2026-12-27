---
title: I/O Berkas
description: Baca, tulis, alirkan (stream), periksa metadata, dan telusuri berkas — secara sinkron dan asinkron.
locale: "id"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/id/docs/cookbook/file-io"
---

# I/O Berkas {#file-i-o}

Verum membagi operasi berkas ke dalam dua modul pendamping di bawah `core.io`:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile`, dan fungsi-fungsi praktis seperti `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async`) menerima jalur sebagai `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`, `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`, `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`, `read_link`, `set_permissions`) menerima jalur sebagai `&Path`.

Lihat [`stdlib/io`](/id/docs/stdlib/io) untuk referensi API lengkap.

## Mulai cepat {#quick-start}

Tulis teks UTF-8 dengan `core.io.file.write`, baca kembali dengan `read_to_string`,
verifikasi isinya, dan hapus berkas sementara melalui `core.io.fs.remove_file`:

```verum
mount core.io.file.{read_to_string, write};
mount core.io.fs.{remove_file};
mount core.io.path.{Path};

fn main() {
    let path = "/tmp/verum_cookbook_file_io_demo.txt";
    let payload = "alpha\nbeta\ngamma\n";
    write(&path, &payload).unwrap();

    let loaded = read_to_string(&path).unwrap();
    assert_eq(loaded, payload);
    assert(loaded.contains(&"beta"));

    let _ = remove_file(&Path.from_str(&path));
    print("file-io ok");
}
```

## Membaca berkas baris demi baris {#read-a-file-line-by-line}

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn count_errors(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;                                 // IoResult<Text>
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::caution{title="Keterbatasan yang diketahui — BufReader.lines() di bawah AOT"}
Interpreter membaca setiap baris, sedangkan biner AOT mengalami kegagalan (fault) di dalam `BufReader.read_until` pada iterasi pertama saat mengiterasi `reader.lines()`. Iterasi `BufReader.lines()` berorientasi baris saat ini hanya berlaku untuk interpreter. `fs.read_to_string` yang diikuti oleh `Text.lines()` bekerja di kedua tingkat, dan `reader.next_line()` menghindari jalur iterasi irisan `BufRead.read_until`.
:::

`BufReader.new(file)` membungkus pembaca dalam buffer 8 KiB secara default; untuk beban kerja berurutan yang besar, alokasikan buffer yang lebih besar:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Membaca seluruh berkas sekaligus {#read-the-whole-file-at-once}

Ketika sebuah berkas muat dengan nyaman di memori, gunakan helper sekali jalan di `core.io.fs` (menerima `&Path`) atau `core.io.file` (menerima `&Text`):

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Byte:
    let _bytes: List<Byte> = fs.read(path)?;

    // Teks (memvalidasi UTF-8 — mengembalikan InvalidData jika tidak valid):
    let text: Text = fs.read_to_string(path)?;

    // Baris — dimaterialisasi secara eager:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

Untuk berkas yang lebih besar daripada memori yang tersedia, alirkan potongan data dengan `BufReader` alih-alih memuat seluruh berkas ke dalam memori.

## Menulis berkas {#write-a-file}

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_lines(path: &Text, records: &List<Text>) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    for record in records {
        w.write_all(record.as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // flush secara eksplisit
    Result.Ok(())
}
```

### Penulisan atomik {#atomic-writes}

Kegagalan mendadak (crash) antara `File.create` dan `flush` meninggalkan berkas yang tidak utuh. Untuk data kritis, tulis ke berkas pendamping, flush dan sinkronkan ke disk, lalu ganti namanya ke tempat tujuan — POSIX menjamin penggantian nama bersifat atomik dalam sistem berkas yang sama:

```verum
mount core.io.fs;
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.path.Path;
mount core.io.IoResult;

fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()> {
    let tmp = path.with_extension(&"tmp");
    let tmp_text = tmp.to_text();
    {
        let mut w = BufWriter.new(File.create(&tmp_text)?);
        w.write_all(contents)?;
        w.flush()?;                                     // buffer -> File
        w.get_ref().sync_data()?;                       // File -> disk
    }
    fs.rename(&tmp.as_path(), path)?;                   // atomik
    Result.Ok(())
}
```

`sync_data` meminta OS untuk mem-flush data berkas ke penyimpanan stabil; tanpanya, byte mungkin hanya tersisa di cache halaman OS setelah `flush` kembali.

## Menambahkan ke berkas {#append-to-a-file}

```verum
mount core.io.file.File;
mount core.io.IoResult;

fn append_line(path: &Text, line: &Text) -> IoResult<()> {
    let mut f = File.options()
        .append(true)
        .create(true)
        .open(path)?;
    f.write_all(line.as_bytes())
}
```

## Jebakan — lupa mem-flush {#pitfall-forgetting-to-flush}

Implementasi `Drop` pada `BufWriter` melakukan flush sebaik mungkin (best-effort), mengabaikan kesalahan I/O apa pun (`let _ = self.flush_buf()`). Untuk penulisan kritis, selalu panggil `.flush()?` sebelum penulis keluar dari cakupan agar kesalahan dapat merambat:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // merambatkan kesalahan
    Result.Ok(())
}
```

## Salin, ganti nama, hapus {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // atomik dalam fs
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // gagal jika tidak kosong
    fs.remove_dir_all(dir)?;                            // rekursif
    Result.Ok(())
}
```

## Mendaftar isi direktori {#list-a-directory}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn list_dir(path: &Path) -> IoResult<()> {
    for entry in fs.read_dir(path)? {
        let entry = entry?;                             // IoResult<DirEntry>
        print(f"{entry.path()}  {entry.metadata()?.len()}B");
    }
    Result.Ok(())
}
```

`read_dir` mengembalikan iterator streaming `ReadDir` alih-alih mematerialisasi `List`. Panggil `entry.path()` untuk `Path`-nya, `entry.file_name()` untuk `&Text`, `entry.file_type()` untuk `FileType`, dan `entry.metadata()?` untuk `Metadata`.

### Penelusuran rekursif {#recursive-walk}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn count_regular_files(path: &Path) -> IoResult<Int> {
    let mut count = 0;
    for entry in fs.walk_dir(path)? {
        let entry = entry?;
        if entry.file_type().is_file() {
            count += 1;
        }
    }
    Result.Ok(count)
}
```

`DirEntry.file_type()` mengembalikan `FileType` secara langsung (bukan `IoResult`).

## Metadata berkas {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` mengembalikan detik Unix sebagai `Int`.
    // `permissions()` mengembalikan `Permissions`; panggil `.mode()` untuk bit mode numerik.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Tautan simbolik {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // buat symlink
    let _meta = fs.symlink_metadata(link_path)?;        // tidak mengikuti tautan
    fs.read_link(link_path)                             // mengembalikan IoResult<PathBuf>
}
```

## Izin akses {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Bangun `Permissions` melalui `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Baca mode saat ini, atur bit eksekusi, dan tulis kembali:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Berkas terpetakan memori (memory-mapped) {#memory-mapped-files}

:::caution{title="Tidak tersedia"}
`core.io` tidak menyertakan modul pemetaan memori (`core.io.mmap`, `Mmap`, dan `MmapMut` tidak ada). Untuk memindai berkas besar tanpa memuat semuanya sekaligus, baca potongan berukuran tetap melalui `BufReader`:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn scan_chunks(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    let mut total = 0;
    loop {
        // Teruskan sub-irisan byte `&mut chunk[..]` ke `read`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## I/O Asinkron {#async-i-o}

`core.io.file` mengekspos `AsyncFile` sebagai tipe handle khusus bersama empat fungsi bebas asinkron sekali jalan (`read_to_string_async`, `read_async`, `write_async`, `write_bytes_async`), yang semuanya menerima `&Text`:

```verum
mount core.io.file.{AsyncFile, File};
mount core.io.buffer.BufReader;
mount core.io.IoResult;

async fn read_whole_async(path: &Text) -> IoResult<Text> {
    let mut file = AsyncFile.open(path).await?;
    let mut content = Text.new();
    file.read_to_string(&mut content).await?;
    Result.Ok(content)
}

async fn count_errors_async(path: &Text) -> IoResult<Int> {
    // `BufReader<R: Read>` membungkus handle `Read` seperti `File` dan
    // menyediakan `next_line_async()`.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Model eksekusi untuk AsyncFile dan next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`, `read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`, `seek`) dan `BufReader.next_line_async` membungkus operasi `File` sinkron dan dieksekusi pada thread polling. `AsyncFile` tidak mengimplementasikan `Read`, jadi teruskan `File` (atau `FdReader`) ke `BufReader.new`. Untuk polling I/O non-pemblokiran platform (`io_uring` di Linux, `kqueue` di macOS, `IOCP` di Windows), gunakan `core.io.engine` secara langsung.
:::

Fungsi bebas asinkron sekali jalan di `core.io.file`:

```verum
mount core.io.file.{
    read_to_string_async,
    read_async,
    write_async,
    write_bytes_async,
};
```

- `read_to_string_async(path: &Text) -> IoResult<Text>`
- `read_async(path: &Text) -> IoResult<List<Byte>>`
- `write_async(path: &Text, contents: &Text) -> IoResult<()>`
- `write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>`

## Penanganan kesalahan {#error-handling}

`IoError` adalah alias tipe untuk `StreamError { kind: IoErrorKind, message: Maybe<Text> }`.
Periksa `e.kind()` terhadap `core.io.IoErrorKind`:

| Varian `IoErrorKind` | Penyebab umum I/O berkas |
|---|---|
| `NotFound` | Jalur tidak ada (`ENOENT`). |
| `PermissionDenied` | Tidak memiliki izin baca, tulis, atau eksekusi (`EACCES`). |
| `AlreadyExists` | `create_new(true)` pada jalur yang sudah ada (`EEXIST`). |
| `InvalidInput` | Jalur, flag, atau argumen tidak valid (`EINVAL`). |
| `InvalidData` | UTF-8 tidak valid ditemukan dalam `read_to_string` atau `next_line`. |
| `Interrupted` | Sinyal menginterupsi syscall (`EINTR`). |
| `UnexpectedEof` | Akhir berkas tercapai sebelum menyelesaikan pembacaan. |
| `WriteZero` | Pemanggilan tulis selesai dengan nol byte tertulis. |
| `OutOfMemory` | Kehabisan alokasi atau memori kernel (`ENOMEM`). |
| `Unsupported` | Operasi tidak didukung pada target saat ini. |
| `Other` | Kesalahan OS atau I/O yang tidak terklasifikasi (periksa `e.message()`). |

`IoError` mengimplementasikan `Display`, sehingga `f"{e}"` menghasilkan diagnostik yang mudah dibaca. Lihat [language/error-handling](/id/docs/language/error-handling) untuk pola perambatan kesalahan.

## Pengujian dengan sistem berkas virtual {#testing-with-a-virtual-filesystem}

`core.io.fs` dan `core.io.file` memanggil panggilan sistem berkas OS secara langsung. Ketika Anda ingin pengujian unit mengisolasi akses sistem berkas tanpa menyentuh disk, programlah terhadap konteks standar `FileSystem` di `core.context.standard` (`read_text`, `read_bytes`, `write_text`, `write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`). Pustaka standar tidak menyertakan penyedia dalam-memori bawaan, sehingga pengujian menyediakan implementasi berbasis map ringan milik mereka sendiri:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Ikat implementasi pengujian Anda dengan `provide FileSystem = ... in { ... }` agar pemanggil bertipe `using [FileSystem]` membaca dari memori alih-alih sistem berkas host.

## Lihat juga {#see-also}

- **[`stdlib/io`](/id/docs/stdlib/io)** — `Read`, `Write`, `BufRead`, `BufReader`, `BufWriter`, dan `AsyncFile`.
- **[`stdlib/text`](/id/docs/stdlib/text)** — `Text.from_utf8`, iterasi baris, dan helper pengkodean.
- **[`stdlib/sys`](/id/docs/stdlib/sys)** — jalur, lingkungan, dan deskriptor berkas.
- **[Tutorial alat CLI](/id/docs/tutorials/cli-tool)** — proyek yang memadukan I/O berkas dengan konfigurasi dan pelaporan.
