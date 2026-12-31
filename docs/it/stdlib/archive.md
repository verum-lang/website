---
sidebar_position: 5
title: archive
description: "Crea e valida archivi tar USTAR/GNU/PAX (core.archive.tar), ispeziona viste ArchiveEntry e TarEntry, applica lettura rigorosa con limiti e componi con core.compress."
status: partial
status_detail: "La scrittura tar USTAR/GNU/PAX, la lettura rigorosa limitata, i round-trip universali Archive/TarFormat e la composizione della pipeline gzip sono coperti sotto l'interprete in core-tests/archive/{tar,mod}; la parità AOT nativa e i formati zip/ar/cpio restano tracciati."
locale: "it"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/it/docs/stdlib/archive"
---

# `core.archive` — Impacchettamento di archivi di file {#core-archive-file-archive-packaging}

`core.archive` fornisce l'impacchettamento di archivi multifile al **Ring 4 (language-services)**. Separa l'impacchettamento (`List<Entry> -> List<Byte>`) dalla compressione dei flussi di byte ([`core.compress`](/it/docs/stdlib/compress)): `core.archive.tar` legge e scrive flussi tar non compressi, mentre i chiamanti avvolgono o svolgono esplicitamente gli strati gzip o zstd.

Usare `core.archive.tar.read_archive_strict` con `TarReadLimits` espliciti ogniqualvolta si leggano archivi non fidati. Convalida l'intero framing, i limiti numerici, le estensioni e il padding a zero prima di restituire qualsiasi voce.

## Struttura dei moduli {#module-layout}

| Modulo | Esportazioni |
| --- | --- |
| `core.archive` | `public module tar`, protocollo `Archive`, `ArchiveEntry` (e getter), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, costruttori universali (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), riesportazioni senza prefisso di `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` e riesportazioni di funzioni con prefisso `tar_` (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive` e costruttori di voci) da `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (e getter), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Scegliere un'API di archiviazione {#choosing-an-archive-api}

| Esigenza | API | Note di sicurezza / limiti |
| --- | --- | --- |
| Leggere archivi tar non fidati o forniti dall'esterno | `read_archive_strict(bytes, &limits)` | Applica `TarReadLimits` espliciti (byte di input, voci, contenuto, estensioni PAX, padding finale) prima di restituire qualsiasi voce |
| Leggere buffer tar interni fidati | `read_archive(bytes)` | Decodificatore di comodità senza taratura personalizzata del budget di risorse |
| Scrivere archivi tar portabili (inclusi percorsi lunghi) | `write_archive(&entries)` | Emette intestazioni USTAR con due blocchi finali a zero; antepone automaticamente intestazioni PAX quando i percorsi superano 155 + 100 byte |
| Produrre o estrarre bundle `.tar.gz` / `.tar.zst` | `core.archive.tar` + [`core.compress`](/it/docs/stdlib/compress) (`Gzip` / `Zstd`) | Limitare sempre prima l'output della decompressione (`Gzip.decode_single` / `Zstd.decode`), quindi passare i byte decompressi a `read_archive_strict` |
| Scrivere pipeline di archiviazione indipendenti dal formato | Protocollo `Archive` + `TarFormat` / `adapter_for` | Usa le astrazioni universali `ArchiveEntry`, `ArchiveEntryKind` e `ArchiveAlgorithm` |

## Avvio rapido: creare e verificare rigorosamente un archivio tar {#quick-start}

Questo programma completo costruisce un archivio tar contenente una voce binaria e lo valida con `TarReadLimits` espliciti (eseguibile con `verum run --tier interpret`):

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

## Comporre `core.archive` con `core.compress` (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` mantiene intenzionalmente ortogonale la compressione. Per produrre ed estrarre in sicurezza un bundle `.tar.gz`, codificare i byte tar con `core.compress.mod_gzip.Gzip.encode` in scrittura e decodificare con un `Gzip.decode_single` limitato prima di passare i byte decompressi a `read_archive_strict` in lettura:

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

Sostituire `Gzip.encode` / `Gzip.decode_single` con `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode` per produrre e verificare bundle `.tar.zst` con la medesima disciplina di limitazione a due stadi.

## `core.archive.tar` — Voci tar, tipi e scrittura {#core-archive-tar-tar-entries-types-and-writing}

### Campi e viste in prestito di `TarEntry` {#tarentry-borrowed-views}

Tutti e dieci i campi di `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) sono `public`, e `TarEntry` fornisce anche metodi per viste in prestito affinché i chiamanti possano ispezionare percorsi, tipi e payload binari per riferimento senza copiare:

| Metodo | Tipo restituito | Significato |
| --- | --- | --- |
| `path()` | `&Text` | Percorso nell'archivio con separatori `/` (non validato; i chiamanti devono normalizzare/filtrare prima dell'estrazione su disco). |
| `entry_type()` | `&EntryType` | File regolare, directory, symlink/hardlink (con target `&Text`) oppure tipo tar speciale. |
| `content()` | `&List<Byte>` | Payload binario esatto (non vuoto solo per i file regolari). |
| `mode()` | `Int` | Bit di modo POSIX (ad esempio `0o644` o `0o755`). |
| `mtime()` | `Int` | Istante di modifica in secondi Unix. |

### `EntryType` e costruttori {#entrytype-and-constructors}

`EntryType` possiede nove varianti (`RegularFile`, `Directory`, `Symlink(Text)`, `Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`, `PaxGlobalHeader`), mappate sui byte ASCII canonici typeflag USTAR (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) tramite `entry_type_byte(&EntryType) -> Byte`.

| Costruttore (`core.archive.tar`) | Firma | Note |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | File regolare; imposta `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Voce directory con contenuto vuoto. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Symlink con modo convenzionale `0o777`. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Symlink che preserva un modo POSIX esplicito. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Hardlink che memorizza `target` senza accedere al filesystem. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` emette intestazioni USTAR con due blocchi di chiusura a zero da 512 byte. I percorsi che non possono essere suddivisi su un confine `/` in un prefisso di 155 byte e un nome di 100 byte ricevono automaticamente un'intestazione estesa PAX locale precedente contenente `path`.

`TarError` (9 varianti, che implementano `Display`, `Debug`, `Clone`, `PartialEq` ed `Eq`): `TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Lettura rigorosa dell'intero flusso {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` convalida un intero buffer tar non compresso rispetto a un profilo esplicito e a un budget di risorse prima di restituire qualsiasi voce.

**Profilo accettato:**

- Intestazioni esatte da 512 byte USTAR (`"ustar\000"`) e GNU (`"ustar  \0"`) con checksum verificati e campi numerici ottali non negativi o binari GNU.
- File regolari (`'0'` / NUL), directory (`'5'`), hard link (`'1'`) e link simbolici (`'2'`).
- Estensioni GNU per percorso lungo (`'L'`) e link lungo (`'K'`) (devono terminare con un singolo NUL e non contenere NUL incorporati).
- Al più un'intestazione PAX locale (`'x'`) per voce, limitata a `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` e `mtime` intero. `size` PAX governa il payload e il padding della voce, mai il corpo della stessa intestazione di estensione.

**Input rifiutati:**

- PAX globale (`'g'`), file sparsi, dispositivi a caratteri/blocchi, FIFO, typeflag sconosciuti e chiavi PAX sconosciute.
- Testo non UTF-8, NUL incorporati nelle estensioni, override GNU/PAX duplicati o in conflitto, estensioni orfane, voci non-file con payload non nullo, numeri negativi o frazionari e campi binari GNU con il bit di segno impostato.
- Padding del payload non nullo, blocchi terminatori a zero mancanti o isolati e dati finali non nulli o non allineati ai blocchi.

### `TarReadLimits`, `TarReadLimit` e `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

Ogni campo di `TarReadLimits` è pubblico e deve essere non negativo (`0` vieta quella risorsa; perfino un archivio vuoto valido richiede `max_input_bytes >= 1024` per i due blocchi terminatori a zero). `TarReadLimits` implementa `Default` (64 MiB di input/contenuto totale, 10.000 voci/estensioni, 16 MiB per voce, 1 MiB di byte di estensione, 4 KiB di testo, 10 KiB di padding finale), `Clone`, `PartialEq`, `Eq` e `Debug`:

| Campo `TarReadLimits` | Variante `TarReadLimit` corrispondente | Budget controllato |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Lunghezza totale del buffer di ingresso non compresso. |
| `max_entries` | `EntryCount` | Voci restituite (escluse le intestazioni di estensione). |
| `max_entry_bytes` | `EntryBytes` | Dimensione del payload di qualsiasi singola voce restituita. |
| `max_total_content_bytes` | `TotalContentBytes` | Byte combinati di payload su tutte le voci restituite. |
| `max_extensions` | `ExtensionCount` | Numero di intestazioni di estensione PAX / GNU. |
| `max_extension_bytes` | `ExtensionBytes` | Byte combinati di payload su tutte le intestazioni di estensione. |
| `max_text_bytes` | `TextBytes` | Lunghezza in byte di qualsiasi percorso decodificato, target di link o stringa proprietario. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Blocchi interi a zero consentiti dopo i due blocchi finali obbligatori. |

`TarReadLimit` implementa `Clone`, `PartialEq` ed `Eq`. `TarReadError` (11 varianti, che implementano `Display`, `Debug`, `Clone`, `PartialEq` ed `Eq`): `Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`, `UnsupportedPaxKey(Text)`.

### Ammissione applicativa e lettore permissivo {#application-admission-and-the-permissive-reader}

:::caution{title="La validazione rigorosa del formato non equivale alla sicurezza di estrazione"}
`read_archive_strict` convalida esclusivamente il framing sul filo e i tetti delle risorse. Prima di estrarre su disco un archivio non fidato, le applicazioni devono rifiutare autonomamente percorsi assoluti, componenti di attraversamento `..`, percorsi file/directory duplicati o in collisione e symlink o hardlink indesiderati, nonché limitare l'espansione compressa prima del parsing tar. Vedere [archivi sorgente](/it/docs/tooling/cog-packages#source-archive) per i controlli di pubblicazione Cog.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` mantiene il comportamento permissivo legacy sul framing (tollerando blocchi finali mancanti e intestazioni PAX globali senza tetti di risorse). `TarFormat.unpack` delega a `read_archive`; chiamare direttamente `read_archive_strict` ogniqualvolta sia richiesta una validazione rigorosa all'ammissione.

## Protocollo universale `Archive` e `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` definisce uno strato indipendente dal formato su `ArchiveEntry` e sul protocollo `Archive`:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### Accessori e costruttori di `ArchiveEntry` {#archiveentry-accessors-and-constructors}

`ArchiveEntry` memorizza privatamente i propri campi ed espone cinque accessori in sola lettura:

| Metodo | Tipo restituito | Significato |
| --- | --- | --- |
| `path()` | `&Text` | Percorso della voce all'interno dell'archivio. |
| `mode()` | `Int` | Bit di modo POSIX (ad esempio `0o644`). |
| `mtime()` | `Int` | Istante di modifica in secondi Unix (`0` se non impostato). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` o `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Byte del payload del file (non vuoti per i file regolari). |

Costruire voci universali con `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` (la radice riesporta inoltre i costruttori specifici tar come `tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`, `tar_read_archive` e `tar_write_archive`).

### Esempio completo di `Archive` universale {#universal-archive-worked-example}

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

### Conversione `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-conversion}

| Funzione | Firma | Note |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Preserva percorso, modo, mtime, contenuto e target di link supportati. Rifiuta i tipi device, FIFO e PAX con `ArchiveError.InvalidEntry`. Scarta `uid`, `gid`, `uname` e `gname`. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Ricostruisce una `TarEntry` con metadati di proprietà predefiniti (`uid/gid = Some(0)`, `uname`/`gname` vuoti). |

### Dispatch degli algoritmi {#algorithm-dispatch}

`tar_format() -> TarFormat` costruisce l'adattatore tar concreto che implementa `Archive`. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` restituisce `ArchiveError.UnsupportedAlgorithm` per i formati non implementati; si noti che la coercizione dinamica `Heap<dyn Archive>` può fallire il controllo rigoroso dei sorgenti, pertanto è preferibile usare direttamente `tar_format()`.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Adattatore concreto |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Non implementato (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Non implementato (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Non implementato (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm` e `ArchiveError` implementano tutti `Clone`, `PartialEq` ed `Eq`; `TarFormat` implementa `Default`, `Clone` e `Debug`. `ArchiveError` implementa anche `Display` e `Debug`: `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — protocollo universale `Archive`, `TarFormat`, `ArchiveEntry`, conversioni, `TarReadLimits.default()` e composizione `.tar.gz` coperti sotto l'interprete. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — writer USTAR/GNU/PAX, lettore rigoroso limitato, viste delle voci e tassonomia degli errori coperti sotto l'interprete. |

## Vedere anche {#see-also}

- [`core.compress`](/it/docs/stdlib/compress) — codec gzip, Brotli, Zstd e LZ4 composti attorno ai flussi di archivio.
- [`core.encoding`](/it/docs/stdlib/encoding) — formati di serializzazione di dati strutturati.
- [`core.io`](/it/docs/stdlib/io) — primitive di I/O su flussi di byte.
- [Archivi sorgente Cog](/it/docs/tooling/cog-packages#source-archive) — struttura degli archivi di pacchetto e verifiche del manifest.
