---
title: Dosya G/Ç
description: Senkron ve asenkron olarak dosya okuma, yazma, akışla işleme, üst verileri inceleme ve dizinlerde gezinme.
locale: "tr"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/tr/docs/cookbook/file-io"
---

# Dosya G/Ç {#file-i-o}

Verum dosya işlemlerini `core.io` altında iki eşlikçi modüle ayırır:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile` ve `read`,
  `read_to_string`, `write`, `write_bytes`, `read_async`,
  `read_to_string_async`, `write_async`, `write_bytes_async` gibi kolaylık
  işlevleri) yolları `&Text` olarak kabul eder.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`,
  `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`,
  `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`,
  `read_link`, `set_permissions`) yolları `&Path` olarak kabul eder.

Tam API başvurusu için [`stdlib/io`](/tr/docs/stdlib/io) sayfasına bakın.

## Hızlı Başlangıç {#quick-start}

`core.io.file.write` ile UTF-8 metin yazın, `read_to_string` ile geri okuyun,
içeriği doğrulayın ve geçici dosyayı `core.io.fs.remove_file` ile silin:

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

## Bir dosyayı satır satır okuma {#read-a-file-line-by-line}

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

:::caution{title="Bilinen kısıtlama — AOT altında BufReader.lines()"}
Yorumlayıcı her satırı okurken, bir AOT ikilisi `reader.lines()` üzerinde
yineleme yaparken ilk yinelemede `BufReader.read_until` içinde hata verir.
Satır odaklı `BufReader.lines()` yinelemesi şu anda yalnızca yorumlayıcıya
özgüdür. `fs.read_to_string` ardından `Text.lines()` her iki katmanda da
çalışır ve `reader.next_line()` ise `BufRead.read_until` dilim-yineleme
yolundan kaçınır.
:::

`BufReader.new(file)` okuyucuyu varsayılan olarak 8 KiB'lik bir arabelleğe sarar;
büyük sıralı iş yükleri için daha büyük bir arabellek ayırın:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Dosyanın tamamını tek seferde okuma {#read-the-whole-file-at-once}

Bir dosya belleğe rahatça sığdığında, `core.io.fs` (`&Path` alan) veya
`core.io.file` (`&Text` alan) içindeki tek seferlik yardımcıları kullanın:

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Baytlar:
    let _bytes: List<Byte> = fs.read(path)?;

    // Metin (UTF-8 doğrular — geçersizse InvalidData döndürür):
    let text: Text = fs.read_to_string(path)?;

    // Satırlar — hevesli (eager) olarak somutlaştırılır:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

Kullanılabilir bellekten büyük dosyalar için, dosyanın tamamını belleğe
yüklemek yerine `BufReader` ile parçalar halinde akışla okuyun.

## Bir dosyaya yazma {#write-a-file}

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
    w.flush()?;                                         // açıkça boşalt (flush)
    Result.Ok(())
}
```

### Atomik yazmalar {#atomic-writes}

`File.create` ile `flush` arasında oluşan bir çökme yarım kalmış bir dosya
bırakır. Kritik veriler için kardeş bir dosyaya yazın, boşaltıp diske
eşitleyin ve ardından yerine yeniden adlandırın — POSIX, aynı dosya sistemi
içinde yeniden adlandırmanın atomik olduğunu garanti eder:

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
        w.flush()?;                                     // arabellek -> File
        w.get_ref().sync_data()?;                       // File -> disk
    }
    fs.rename(&tmp.as_path(), path)?;                   // atomik
    Result.Ok(())
}
```

`sync_data`, işletim sisteminden dosya verilerini kalıcı depolamaya
yazmasını ister; bu olmadan, `flush` döndükten sonra bile baytlar yalnızca
işletim sisteminin sayfa önbelleğinde (page cache) kalabilir.

## Bir dosyanın sonuna ekleme {#append-to-a-file}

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

## Tuzak — boşaltmayı (flush) unutmak {#pitfall-forgetting-to-flush}

`BufWriter`'ın `Drop` gerçekleştirimi en iyi çaba (best-effort) boşaltması
yapar ve olası G/Ç hatalarını atar (`let _ = self.flush_buf()`). Kritik
yazma işlemlerinde hataların yayılması için yazıcı kapsam dışına çıkmadan
önce mutlaka `.flush()?` çağrısı yapın:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // hataları yayar
    Result.Ok(())
}
```

## Kopyalama, yeniden adlandırma, silme {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // dosya sistemi içinde atomik
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // boş değilse başarısız olur
    fs.remove_dir_all(dir)?;                            // özyinelemeli
    Result.Ok(())
}
```

## Bir dizini listeleme {#list-a-directory}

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

`read_dir`, bir `List` somutlaştırmak yerine akış tabanlı bir `ReadDir`
yineleyicisi döndürür. `Path` için `entry.path()`, `&Text` için
`entry.file_name()`, `FileType` için `entry.file_type()` ve `Metadata`
için `entry.metadata()?` çağırın.

### Özyinelemeli gezinme {#recursive-walk}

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

`DirEntry.file_type()` doğrudan `FileType` döndürür (bir `IoResult` değildir).

## Dosya üst verileri {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs`, Unix saniyelerini `Int` olarak döndürür.
    // `permissions()`, `Permissions` döndürür; sayısal kip bitleri için `.mode()` çağırın.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Sembolik bağlantılar {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // sembolik bağlantı oluştur
    let _meta = fs.symlink_metadata(link_path)?;        // bağlantıyı takip etmez
    fs.read_link(link_path)                             // IoResult<PathBuf> döndürür
}
```

## İzinler {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // `Permissions.from_mode(mode)` ile `Permissions` oluşturun.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Geçerli kipi okuyun, çalıştırma bitlerini ayarlayın ve geri yazın:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Bellek eşlemeli dosyalar {#memory-mapped-files}

:::caution{title="Kullanılabilir değil"}
`core.io` bellek eşleme modülü içermez (`core.io.mmap`, `Mmap` ve `MmapMut`
mevcut değildir). Büyük dosyaları tek seferde belleğe yüklemeden taramak
için `BufReader` üzerinden sabit boyutlu parçalar okuyun:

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
        // `read` işlevine bir bayt alt dilimi `&mut chunk[..]` geçirin.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## Asenkron G/Ç {#async-i-o}

`core.io.file`, tamamı `&Text` alan dört tek seferlik asenkron serbest
işlevin (`read_to_string_async`, `read_async`, `write_async`,
`write_bytes_async`) yanı sıra ayrılmış bir tanıtıcı türü olarak
`AsyncFile` sunar:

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
    // `BufReader<R: Read>`, `File` gibi bir `Read` tanıtıcısını sarar ve
    // `next_line_async()` sağlar.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="AsyncFile ve next_line_async için yürütme modeli"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`,
`read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`,
`seek`) ve `BufReader.next_line_async`, senkron `File` işlemlerini sarar
ve yoklama iş parçacığında (polling thread) yürütülür. `AsyncFile`,
`Read` protokolünü gerçekleştirmez; bu nedenle `BufReader.new` içine
`File` (veya `FdReader`) geçirin. Platformun engelleyici olmayan G/Ç
yoklaması (Linux'ta `io_uring`, macOS'ta `kqueue`, Windows'ta `IOCP`)
için doğrudan `core.io.engine` kullanın.
:::

`core.io.file` içindeki tek seferlik asenkron serbest işlevler:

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

## Hata işleme {#error-handling}

`IoError`, `StreamError { kind: IoErrorKind, message: Maybe<Text> }` için
bir tür takma adıdır. `e.kind()` değerini `core.io.IoErrorKind` ile karşılaştırın:

| `IoErrorKind` varyantı | Tipik dosya G/Ç nedeni |
|---|---|
| `NotFound` | Yol mevcut değil (`ENOENT`). |
| `PermissionDenied` | Okuma, yazma veya çalıştırma izni eksik (`EACCES`). |
| `AlreadyExists` | Mevcut bir yol üzerinde `create_new(true)` (`EEXIST`). |
| `InvalidInput` | Geçersiz yol, bayrak veya argüman (`EINVAL`). |
| `InvalidData` | `read_to_string` veya `next_line` içinde geçersiz UTF-8 ile karşılaşıldı. |
| `Interrupted` | Bir sinyal sistem çağrısını kesti (`EINTR`). |
| `UnexpectedEof` | Okuma tamamlanmadan dosya sonuna ulaşıldı. |
| `WriteZero` | Yazma çağrısı sıfır bayt yazılarak tamamlandı. |
| `OutOfMemory` | Bellek ayırma veya çekirdek belleği tükenmesi (`ENOMEM`). |
| `Unsupported` | İşlem geçerli hedefte desteklenmiyor. |
| `Other` | Sınıflandırılmamış işletim sistemi veya G/Ç hatası (`e.message()` değerini denetleyin). |

`IoError`, `Display` protokolünü gerçekleştirir; dolayısıyla `f"{e}"`
okunabilir bir tanılama üretir. Hata yayılımı kalıpları için
[dil/hata-isleme](/tr/docs/language/error-handling) sayfasına bakın.

## Sanal dosya sistemiyle test etme {#testing-with-a-virtual-filesystem}

`core.io.fs` ve `core.io.file` doğrudan işletim sistemi dosya sistemi
çağrılarını kullanır. Birim testlerinin diske dokunmadan dosya sistemi
erişimini yalıtmasını istediğinizde, `core.context.standard` içindeki
standart `FileSystem` bağlamına (`read_text`, `read_bytes`, `write_text`,
`write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`) göre
programlayın. Standart kütüphane yerleşik bir bellek içi sağlayıcı
sunmaz; bu nedenle testler kendi hafif eşlem (map) destekli
gerçekleştirimlerini sağlar:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Test gerçekleştiriminizi `provide FileSystem = ... in { ... }` ile
bağlayın; böylece `using [FileSystem]` ile türlendirilmiş çağıranlar
konak dosya sistemi yerine bellekten okur.

## Ayrıca bakınız {#see-also}

- **[`stdlib/io`](/tr/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  `BufReader`, `BufWriter` ve `AsyncFile`.
- **[`stdlib/text`](/tr/docs/stdlib/text)** — `Text.from_utf8`, satır
  yineleme ve kodlama yardımcıları.
- **[`stdlib/sys`](/tr/docs/stdlib/sys)** — yollar, ortam değişkenleri ve dosya
  tanıtıcıları.
- **[CLI aracı öğreticisi](/tr/docs/tutorials/cli-tool)** — dosya G/Ç'sini
  yapılandırma ve raporlamayla birleştiren bir proje.
