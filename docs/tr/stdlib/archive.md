---
sidebar_position: 5
title: archive
description: "USTAR/GNU/PAX tar arşivleri oluşturun ve doğrulayın (core.archive.tar), ArchiveEntry ve TarEntry görünümlerini inceleyin, sınırlı katı okumayı uygulayın ve core.compress ile birleştirin."
status: partial
status_detail: "USTAR/GNU/PAX tar yazımı, katı sınırlı okuma, evrensel Archive/TarFormat gidiş-dönüşleri ve gzip boru hattı bileşimi core-tests/archive/{tar,mod} genelinde yorumlayıcı altında kapsanır; yerel AOT denkliği ve zip/ar/cpio biçimleri izlenmeye devam etmektedir."
locale: "tr"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/tr/docs/stdlib/archive"
---

# `core.archive` — Dosya arşivi paketleme {#core-archive-file-archive-packaging}

`core.archive`, **Katman 4 (language-services)** düzeyinde çok dosyalı arşiv paketleme sağlar. Paketlemeyi (`List<Entry> -> List<Byte>`) bayt akışı sıkıştırmasından ([`core.compress`](/tr/docs/stdlib/compress)) ayırır: `core.archive.tar` sıkıştırılmamış tar akışlarını okur ve yazar; çağıranlar ise gzip veya zstd katmanlarını açıkça sarar veya açar.

Güvenilmeyen arşivleri okurken her zaman açık `TarReadLimits` ile `core.archive.tar.read_archive_strict` kullanın. Herhangi bir girdiyi döndürmeden önce tam çerçevelemeyi, sayısal sınırları, uzantıları ve sıfır dolgusunu doğrular.

## Modül düzeni {#module-layout}

| Modül | Dışa aktarımlar |
| --- | --- |
| `core.archive` | `public module tar`, `Archive` protokolü, `ArchiveEntry` (ve alıcıları), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, evrensel yapıcılar (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), ön eksiz `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` yeniden dışa aktarımları ve `core.archive.tar` modülünden `tar_` ön ekli işlev yeniden dışa aktarımları (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive` ve girdi oluşturucuları). |
| `core.archive.tar` | `TarEntry` (ve alıcıları), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Bir arşiv API'si seçme {#choosing-an-archive-api}

| Gereksinim | API | Güvenlik / sınır notları |
| --- | --- | --- |
| Güvenilmeyen veya dışarıdan sağlanan tar arşivlerini okuma | `read_archive_strict(bytes, &limits)` | Herhangi bir girdiyi döndürmeden önce açık `TarReadLimits` sınırlarını (girdi baytları, girdiler, içerik, PAX uzantıları, sondaki dolgu) zorunlu kılar |
| Güvenilir dahili tar tamponlarını okuma | `read_archive(bytes)` | Özel kaynak bütçesi ayarı olmadan kolaylık çözücüsü |
| Taşınabilir tar arşivleri yazma (uzun yollar dahil) | `write_archive(&entries)` | İki sonlandırıcı sıfır bloğuyla USTAR başlıkları yayar; yollar 155 + 100 baytı aştığında otomatik olarak PAX başlıklarını başa ekler |
| `.tar.gz` / `.tar.zst` paketleri üretme veya açma | `core.archive.tar` + [`core.compress`](/tr/docs/stdlib/compress) (`Gzip` / `Zstd`) | Önce her zaman sıkıştırma açma çıktısını sınırlayın (`Gzip.decode_single` / `Zstd.decode`), ardından açılmış baytları `read_archive_strict` işlevine geçirin |
| Biçimden bağımsız arşivleme boru hatları yazma | `Archive` protokolü + `TarFormat` / `adapter_for` | Evrensel `ArchiveEntry`, `ArchiveEntryKind` ve `ArchiveAlgorithm` soyutlamalarını kullanır |

## Hızlı başlangıç: bir tar arşivi oluşturma ve katı biçimde doğrulama {#quick-start}

Bu eksiksiz program tek bir ikili girdi içeren bir tar arşivi oluşturur ve onu açık `TarReadLimits` ile doğrular (`verum run --tier interpret` ile çalıştırın):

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

## `core.archive` ve `core.compress` birleştirme (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` sıkıştırmayı bilinçli olarak dikey (orthogonal) tutar. Bir `.tar.gz` paketi üretmek ve güvenle açmak için, yazarken tar baytlarını `core.compress.mod_gzip.Gzip.encode` ile kodlayın ve okurken sıkıştırılmış baytları `read_archive_strict` işlevine geçirmeden önce sınırlı `Gzip.decode_single` ile çözün:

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

Aynı iki aşamalı sınırlama disipliniyle `.tar.zst` paketleri üretmek ve doğrulamak için `Gzip.encode` / `Gzip.decode_single` yerine `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode` kullanın.

## `core.archive.tar` — Tar girdileri, türler ve yazma {#core-archive-tar-tar-entries-types-and-writing}

### `TarEntry` alanları ve ödünç alınmış görünümleri {#tarentry-borrowed-views}

`TarEntry` türünün on alanının tümü (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) `public` görünürlüğündedir ve `TarEntry`, çağıranların yolları, türleri ve ikili yükleri kopyalamadan referansla inceleyebilmesi için ödünç alınmış görünüm yöntemleri de sunar:

| Yöntem | Dönüş türü | Anlam |
| --- | --- | --- |
| `path()` | `&Text` | `/` ayırıcılarını kullanan arşiv yolu (doğrulanmamıştır; çağıranlar diske çıkarmadan önce normalleştirmeli/taramalıdır). |
| `entry_type()` | `&EntryType` | Normal dosya, dizin, sembolik bağ/sabit bağ (hedef `&Text` taşır) veya özel tar türü. |
| `content()` | `&List<Byte>` | Tam ikili yük (yalnızca normal dosyalar için boş değildir). |
| `mode()` | `Int` | POSIX kip bitleri (örneğin `0o644` veya `0o755`). |
| `mtime()` | `Int` | Unix saniyesi cinsinden değişiklik zamanı. |

### `EntryType` ve yapıcılar {#entrytype-and-constructors}

`EntryType` dokuz varyanta sahiptir (`RegularFile`, `Directory`, `Symlink(Text)`, `Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`, `PaxGlobalHeader`) ve `entry_type_byte(&EntryType) -> Byte` aracılığıyla kurallı USTAR tür bayrağı ASCII baytlarına (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) eşlenir.

| Yapıcı (`core.archive.tar`) | İmza | Notlar |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Normal dosya; `size = content.len()`, `uid/gid = Some(0)` ayarlar. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Boş içerikli dizin girdisi. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Geleneksel `0o777` kipini kullanan sembolik bağ. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Açık bir POSIX kipini koruyan sembolik bağ. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Dosya sistemi erişimi olmadan `target` saklayan sabit bağ. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>`, iki sonlandırıcı 512 baytlık sıfır bloğuyla USTAR başlıkları yayar. Bir `/` sınırında 155 baytlık bir ön eke ve 100 baytlık bir ada bölünemeyen yollar, `path` taşıyan öncü bir yerel PAX genişletilmiş başlığı otomatik olarak alır.

`TarError` (9 varyant; `Display`, `Debug`, `Clone`, `PartialEq` ve `Eq` uygular): `TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Katı tam-akış okuma {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>`, herhangi bir girdiyi döndürmeden önce tüm sıkıştırılmamış tar tamponunu açık bir profil ve kaynak bütçesine karşı doğrular.

**Kabul edilen profil:**

- Doğrulanmış sağlama toplamlarına ve negatif olmayan sekizli veya GNU ikili sayısal alanlara sahip tam USTAR (`"ustar\000"`) ve GNU (`"ustar  \0"`) 512 baytlık başlıklar.
- Normal dosyalar (`'0'` / NUL), dizinler (`'5'`), sabit bağlar (`'1'`) ve sembolik bağlar (`'2'`).
- GNU uzun yol (`'L'`) ve uzun bağ (`'K'`) uzantıları (tek bir NUL ile bitmeli ve gömülü NUL içermemelidir).
- Girdi başına en fazla bir yerel PAX başlığı (`'x'`); `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` ve tamsayı `mtime` ile sınırlıdır. PAX `size` girdinin yükünü ve dolgusunu yönetir, asla bir uzantı başlığının kendi gövdesini yönetmez.

**Reddedilen girdiler:**

- Küresel PAX (`'g'`), seyrek dosyalar, karakter/blok aygıtları, FIFO'lar, bilinmeyen tür bayrakları ve bilinmeyen PAX anahtarları.
- UTF-8 olmayan metin, uzantılarda gömülü NUL, yinelenen veya çakışan GNU/PAX geçersiz kılmaları, sahipsiz uzantılar, sıfır olmayan yüke sahip dosya dışı girdiler, negatif veya kesirli sayılar ve işaret biti ayarlı GNU ikili alanları.
- Sıfır olmayan yük dolgusu, eksik veya yalıtılmış sıfır sonlandırıcı blokları ve sıfır olmayan veya blok hizalı olmayan artçı veriler.

### `TarReadLimits`, `TarReadLimit` ve `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

`TarReadLimits` türünün her alanı herkese açıktır ve negatif olmamalıdır (`0` o kaynağı yasaklar; boş geçerli bir arşiv bile iki sıfır sonlandırıcı bloğu için `max_input_bytes >= 1024` gerektirir). `TarReadLimits`; `Default` (64 MiB girdi/toplam içerik, 10.000 girdi/uzantı, girdi başına 16 MiB, 1 MiB uzantı baytı, 4 KiB metin, 10 KiB artçı dolgu), `Clone`, `PartialEq`, `Eq` ve `Debug` uygular:

| `TarReadLimits` alanı | Eşleşen `TarReadLimit` varyantı | Denetlenen bütçe |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Toplam sıkıştırılmamış girdi tamponu uzunluğu. |
| `max_entries` | `EntryCount` | Döndürülen girdiler (uzantı başlıkları hariç). |
| `max_entry_bytes` | `EntryBytes` | Döndürülen tek bir girdinin yük boyutu. |
| `max_total_content_bytes` | `TotalContentBytes` | Döndürülen tüm girdiler genelindeki birleşik yük baytları. |
| `max_extensions` | `ExtensionCount` | PAX / GNU uzantı başlıklarının sayısı. |
| `max_extension_bytes` | `ExtensionBytes` | Tüm uzantı başlıkları genelindeki birleşik yük baytları. |
| `max_text_bytes` | `TextBytes` | Çözülen herhangi bir yol, bağ hedefi veya sahip dizgesinin bayt uzunluğu. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Gereken iki bitiş bloğundan sonra izin verilen tam sıfır blokları. |

`TarReadLimit`; `Clone`, `PartialEq` ve `Eq` uygular. `TarReadError` (11 varyant; `Display`, `Debug`, `Clone`, `PartialEq` ve `Eq` uygular): `Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`, `UnsupportedPaxKey(Text)`.

### Uygulama kabulü ve esnek okuyucu {#application-admission-and-the-permissive-reader}

:::caution{title="Katı biçim doğrulaması çıkarma güvenliği değildir"}
`read_archive_strict` yalnızca tel çerçevelemesini ve kaynak sınırlarını doğrular. Güvenilmeyen bir arşivi diske çıkarmadan önce uygulamalar mutlak yolları, `..` geçiş bileşenlerini, yinelenen veya çakışan dosya/dizin yollarını ve istenmeyen sembolik veya sabit bağları bağımsız olarak reddetmeli ve tar ayrıştırmasından önce sıkıştırılmış açılmayı sınırlamalıdır. Cog yayımlama denetimleri için [kaynak arşivleri](/tr/docs/tooling/cog-packages#source-archive) bölümüne bakın.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` eski esnek çerçeveleme davranışını korur (kaynak sınırları olmadan eksik bitiş bloklarını ve küresel PAX başlıklarını tolere eder). `TarFormat.unpack`, `read_archive` işlevine devreder; katı kabul doğrulaması gerektiğinde doğrudan `read_archive_strict` çağırın.

## Evrensel `Archive` protokolü ve `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive`, `ArchiveEntry` ve `Archive` protokolü üzerinde biçimden bağımsız bir katman tanımlar:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### `ArchiveEntry` erişicileri ve yapıcıları {#archiveentry-accessors-and-constructors}

`ArchiveEntry` alanlarını özel olarak saklar ve beş salt okunur erişici sunar:

| Yöntem | Dönüş türü | Anlam |
| --- | --- | --- |
| `path()` | `&Text` | Arşiv içindeki girdi yolu. |
| `mode()` | `Int` | POSIX kip bitleri (örneğin `0o644`). |
| `mtime()` | `Int` | Unix saniyesi cinsinden değişiklik zamanı (ayarlanmamışsa `0`). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` veya `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Dosya yük baytları (normal dosyalar için boş değildir). |

`core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` ile evrensel girdiler oluşturun (kök ayrıca tar'a özgü yapıcıları `tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`, `tar_read_archive` ve `tar_write_archive` olarak yeniden dışa aktarır).

### Evrensel `Archive` işlenmiş örneği {#universal-archive-worked-example}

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

### `TarEntry` ↔ `ArchiveEntry` dönüştürme {#tarentry-archiveentry-conversion}

| İşlev | İmza | Notlar |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Yolu, kipi, mtime değerini, içeriği ve desteklenen bağ hedeflerini korur. Aygıt, FIFO ve PAX türlerini `ArchiveError.InvalidEntry` ile reddeder. `uid`, `gid`, `uname` ve `gname` alanlarını düşürür. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Varsayılan sahip üst verileriyle (`uid/gid = Some(0)`, boş `uname`/`gname`) bir `TarEntry` yeniden oluşturur. |

### Algoritma dağıtımı {#algorithm-dispatch}

`tar_format() -> TarFormat`, `Archive` protokolünü uygulayan somut tar bağdaştırıcısını oluşturur. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` uygulanmamış biçimler için `ArchiveError.UnsupportedAlgorithm` döndürür; dinamik `Heap<dyn Archive>` zorlaması katı kaynak denetiminde başarısız olabileceğinden doğrudan `tar_format()` tercih edin.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Somut bağdaştırıcı |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Uygulanmamış (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Uygulanmamış (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Uygulanmamış (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm` ve `ArchiveError` türlerinin tümü `Clone`, `PartialEq` ve `Eq` uygular; `TarFormat` ise `Default`, `Clone` ve `Debug` uygular. `ArchiveError` ayrıca `Display` ve `Debug` uygular: `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — yorumlayıcı altında kapsanan evrensel `Archive` protokolü, `TarFormat`, `ArchiveEntry`, dönüştürmeler, `TarReadLimits.default()` ve `.tar.gz` bileşimi. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — yorumlayıcı altında kapsanan USTAR/GNU/PAX yazıcısı, katı sınırlı okuyucu, girdi görünümleri ve hata taksonomisi. |

## Ayrıca bakınız {#see-also}

- [`core.compress`](/tr/docs/stdlib/compress) — arşiv akışları etrafında birleştirilen gzip, Brotli, Zstd ve LZ4 kodekleri.
- [`core.encoding`](/tr/docs/stdlib/encoding) — yapılandırılmış veri serileştirme biçimleri.
- [`core.io`](/tr/docs/stdlib/io) — bayt akışı G/Ç ilkelleri.
- [Cog kaynak arşivleri](/tr/docs/tooling/cog-packages#source-archive) — paket arşivi düzeni ve bildirim denetimleri.
