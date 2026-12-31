---
sidebar_position: 5
title: Archiv
description: "USTAR-/GNU-/PAX-Tar-Archive erstellen und validieren (core.archive.tar), ArchiveEntry- und TarEntry-Sichten inspizieren, begrenztes striktes Lesen durchsetzen und mit core.compress kombinieren."
status: partial
status_detail: "USTAR-/GNU-/PAX-Tar-Schreiben, striktes begrenztes Lesen, universelle Archive-/TarFormat-Round-Trips und Gzip-Pipeline-Komposition sind unter dem Interpreter über core-tests/archive/{tar,mod} abgedeckt; native AOT-Parität und zip-/ar-/cpio-Formate bleiben nachverfolgt."
locale: "de"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/de/docs/stdlib/archive"
---

# `core.archive` — Paketierung von Dateiarchiven {#core-archive-file-archive-packaging}

`core.archive` bietet Mehrdatei-Archivpaketierung auf **Ring 4
(language-services)**. Es trennt die Paketierung (`List<Entry> -> List<Byte>`)
von der Byte-Stream-Komprimierung ([`core.compress`](/de/docs/stdlib/compress)):
`core.archive.tar` liest und schreibt unkomprimierte Tar-Streams, und Aufrufer
umhüllen oder entpacken Gzip- bzw. Zstd-Schichten explizit.

Verwenden Sie `core.archive.tar.read_archive_strict` mit expliziten
`TarReadLimits` immer dann, wenn nicht vertrauenswürdige Archive gelesen werden.
Es validiert vollständiges Framing, numerische Grenzen, Erweiterungen und
Null-Padding, bevor Einträge zurückgegeben werden.

## Modullayout {#module-layout}

| Modul | Exporte |
| --- | --- |
| `core.archive` | `public module tar`, `Archive`-Protokoll, `ArchiveEntry` (und Getter), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, universelle Konstruktoren (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), unpräfigierte Re-Exporte `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` sowie mit `tar_` präfigierte Funktions-Re-Exporte (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive` und Eintrags-Builder) aus `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (und Getter), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Eine Archiv-API wählen {#choosing-an-archive-api}

| Bedarf | API | Sicherheits- / Grenzhinweise |
| --- | --- | --- |
| Nicht vertrauenswürdige oder extern bereitgestellte Tar-Archive lesen | `read_archive_strict(bytes, &limits)` | Erzwingt explizite `TarReadLimits` (Eingabebytes, Einträge, Inhalt, PAX-Erweiterungen, nachfolgendes Padding), bevor Einträge zurückgegeben werden |
| Vertrauenswürdige interne Tar-Puffer lesen | `read_archive(bytes)` | Komfort-Dekodierer ohne benutzerdefinierte Ressourcenbudget-Abstimmung |
| Portable Tar-Archive schreiben (einschließlich langer Pfade) | `write_archive(&entries)` | Gibt USTAR-Header mit zwei abschließenden Nullblöcken aus; stellt automatisch PAX-Header voran, wenn Pfade 155 + 100 Bytes überschreiten |
| `.tar.gz`- / `.tar.zst`-Bündel erzeugen oder entpacken | `core.archive.tar` + [`core.compress`](/de/docs/stdlib/compress) (`Gzip` / `Zstd`) | Begrenzen Sie stets zuerst die Dekomprimierungsausgabe (`Gzip.decode_single` / `Zstd.decode`) und übergeben Sie dann die dekomprimierten Bytes an `read_archive_strict` |
| Formatunabhängige Archivierungspipelines schreiben | `Archive`-Protokoll + `TarFormat` / `adapter_for` | Verwendet universelle Abstraktionen `ArchiveEntry`, `ArchiveEntryKind` und `ArchiveAlgorithm` |

## Schnellstart: Tar-Archiv erstellen und strikt verifizieren {#quick-start}

Dieses vollständige Programm erzeugt ein Tar-Archiv mit einem Binäreintrag und
validiert es mit expliziten `TarReadLimits` (Ausführung über
`verum run --tier interpret`):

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

## `core.archive` mit `core.compress` kombinieren (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` hält die Komprimierung bewusst orthogonal. Um ein
`.tar.gz`-Bündel zu erzeugen und sicher zu entpacken, kodieren Sie die
Tar-Bytes beim Schreiben mit `core.compress.mod_gzip.Gzip.encode` und
dekodieren Sie beim Lesen mit einem begrenzten `Gzip.decode_single`, bevor Sie
die dekomprimierten Bytes an `read_archive_strict` übergeben:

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

Ersetzen Sie `Gzip.encode` / `Gzip.decode_single` durch
`core.compress.mod_zstd.Zstd.encode` / `Zstd.decode`, um `.tar.zst`-Bündel mit
derselben zweistufigen Begrenzungsdisziplin zu erzeugen und zu prüfen.

## `core.archive.tar` — Tar-Einträge, Typen und Schreiben {#core-archive-tar-tar-entries-types-and-writing}

### `TarEntry`-Felder und entliehene Sichten {#tarentry-borrowed-views}

Alle zehn Felder von `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) sind `public`, und `TarEntry` stellt außerdem entliehene Sichtmethoden bereit, sodass Aufrufer Pfade, Arten und binäre Nutzlasten per Referenz ohne Kopieren inspizieren können:

| Methode | Rückgabetyp | Bedeutung |
| --- | --- | --- |
| `path()` | `&Text` | Archivpfad mit `/`-Trennzeichen (nicht validiert; Aufrufer müssen vor dem Entpacken auf die Festplatte normalisieren/prüfen). |
| `entry_type()` | `&EntryType` | Reguläre Datei, Verzeichnis, Symlink/Hardlink (mit Ziel-`&Text`) oder spezieller Tar-Typ. |
| `content()` | `&List<Byte>` | Exakte binäre Nutzlast (nur bei regulären Dateien nicht leer). |
| `mode()` | `Int` | POSIX-Modusbits (z. B. `0o644` oder `0o755`). |
| `mtime()` | `Int` | Änderungszeit in Unix-Sekunden. |

### `EntryType` und Konstruktoren {#entrytype-and-constructors}

`EntryType` besitzt neun Varianten (`RegularFile`, `Directory`, `Symlink(Text)`,
`Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`,
`PaxGlobalHeader`), die über `entry_type_byte(&EntryType) -> Byte` auf die
kanonischen USTAR-Typeflag-ASCII-Bytes (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`,
`'6'`, `'x'`, `'g'`) abgebildet werden.

| Konstruktor (`core.archive.tar`) | Signatur | Hinweise |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Reguläre Datei; setzt `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Verzeichniseintrag mit leerem Inhalt. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Symlink mit konventionellem Modus `0o777`. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Symlink unter Beibehaltung eines expliziten POSIX-Modus. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Hardlink, der `target` ohne Dateisystemzugriff speichert. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` gibt
USTAR-Header mit zwei abschließenden 512-Byte-Nullblöcken aus. Pfade, die sich
nicht an einer `/`-Grenze in ein 155-Byte-Präfix und einen 100-Byte-Namen
aufteilen lassen, erhalten automatisch einen vorangehenden lokalen erweiterten
PAX-Header mit `path`.

`TarError` (9 Varianten, implementiert `Display`, `Debug`, `Clone`, `PartialEq` und `Eq`):
`TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`,
`UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`,
`InvalidUtf8`, `UnexpectedEof`.

## Striktes vollständiges Stream-Lesen {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>`
validiert einen gesamten unkomprimierten Tar-Puffer gegen ein explizites
Profil und Ressourcenbudget, bevor irgendwelche Einträge zurückgegeben werden.

**Akzeptiertes Profil:**

- Exakte USTAR- (`"ustar\000"`) und GNU- (`"ustar  \0"`) 512-Byte-Header mit
  geprüften Prüfsummen und nichtnegativen oktalen oder binären GNU-Zahlenfeldern.
- Reguläre Dateien (`'0'` / NUL), Verzeichnisse (`'5'`), Hardlinks (`'1'`) und
  symbolische Links (`'2'`).
- GNU-Erweiterungen für lange Pfade (`'L'`) und lange Linkziele (`'K'`) (müssen
  mit einem einzigen NUL enden und dürfen kein eingebettetes NUL enthalten).
- Höchstens ein lokaler PAX-Header (`'x'`) pro Eintrag, beschränkt auf `path`,
  `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` und ganzzahliges `mtime`.
  PAX `size` bestimmt Nutzlast und Padding des Eintrags, niemals den Rumpf eines
  Erweiterungsheaders selbst.

**Zurückgewiesene Eingaben:**

- Globale PAX-Header (`'g'`), Sparse-Dateien, Zeichen-/Blockgeräte, FIFOs,
  unbekannte Typeflags und unbekannte PAX-Schlüssel.
- Ungültiger UTF-8-Text, eingebettetes NUL in Erweiterungen, doppelte oder
  konkurrierende GNU-/PAX-Überschreibungen, verwaiste Erweiterungen,
  Nicht-Dateieinträge mit Nutzlast ungleich null, negative oder gebrochene
  Zahlen sowie binäre GNU-Felder mit gesetztem Vorzeichenbit.
- Nutzlast-Padding ungleich null, fehlende oder isolierte
  Null-Terminator-Blöcke sowie nachgestellte Daten ungleich null oder ohne
  Blockausrichtung.

### `TarReadLimits`, `TarReadLimit` und `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

Jedes Feld von `TarReadLimits` ist öffentlich und muss nichtnegativ sein (`0`
verbietet die betreffende Ressource; selbst ein leeres gültiges Archiv
benötigt `max_input_bytes >= 1024` für die beiden Null-Terminator-Blöcke).
`TarReadLimits` implementiert `Default` (64 MiB Eingabe-/Gesamtinhalt,
10.000 Einträge/Erweiterungen, 16 MiB pro Eintrag, 1 MiB Erweiterungsbytes,
4 KiB Text, 10 KiB nachgestelltes Padding), `Clone`, `PartialEq`, `Eq` und
`Debug`:

| Feld in `TarReadLimits` | Passende `TarReadLimit`-Variante | Kontrolliertes Budget |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Gesamtlänge des unkomprimierten Eingabepuffers. |
| `max_entries` | `EntryCount` | Zurückgegebene Einträge (ohne Erweiterungsheader). |
| `max_entry_bytes` | `EntryBytes` | Nutzlastgröße eines einzelnen zurückgegebenen Eintrags. |
| `max_total_content_bytes` | `TotalContentBytes` | Kombinierte Nutzlastbytes über alle zurückgegebenen Einträge. |
| `max_extensions` | `ExtensionCount` | Anzahl von PAX-/GNU-Erweiterungsheadern. |
| `max_extension_bytes` | `ExtensionBytes` | Kombinierte Nutzlastbytes über alle Erweiterungsheader. |
| `max_text_bytes` | `TextBytes` | Bytelänge jedes dekodierten Pfads, Linkziels oder Eigentümerstrings. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Ganze Nullblöcke, die nach den beiden erforderlichen Endblöcken zulässig sind. |

`TarReadLimit` implementiert `Clone`, `PartialEq` und `Eq`. `TarReadError`
(11 Varianten, implementiert `Display`, `Debug`, `Clone`, `PartialEq` und `Eq`):
`Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`,
`InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`,
`InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`,
`UnsupportedPaxKey(Text)`.

### Anwendungszulassung und der tolerante Reader {#application-admission-and-the-permissive-reader}

:::caution{title="Strikte Formatvalidierung ist keine Entpacksicherheit"}
`read_archive_strict` validiert ausschließlich das Wire-Framing und die
Ressourcenobergrenzen. Vor dem Entpacken eines nicht vertrauenswürdigen
Archivs auf die Festplatte müssen Anwendungen unabhängig davon absolute Pfade,
`..`-Pfadtraversierungskomponenten, doppelte oder kollidierende Datei-/
Verzeichnispfade sowie unerwünschte Symlinks oder Hardlinks zurückweisen und
die Dekompression vor dem Tar-Parsing begrenzen. Siehe
[Quellarchive](/de/docs/tooling/cog-packages#source-archive) für
Cog-Veröffentlichungsprüfungen.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` behält das
bisherige tolerante Framing-Verhalten bei (toleriert fehlende Endblöcke und
globale PAX-Header ohne Ressourcengrenzen). `TarFormat.unpack` delegiert an
`read_archive`; rufen Sie `read_archive_strict` direkt auf, wann immer eine
strikte Zulassungsvalidierung erforderlich ist.

## Universelles `Archive`-Protokoll und `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` definiert eine formatneutrale Schicht über `ArchiveEntry` und
das `Archive`-Protokoll:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### Zugriffe und Konstruktoren für `ArchiveEntry` {#archiveentry-accessors-and-constructors}

`ArchiveEntry` speichert seine Felder privat und stellt fünf nur-lesende
Zugriffsmethoden bereit:

| Methode | Rückgabetyp | Bedeutung |
| --- | --- | --- |
| `path()` | `&Text` | Eintragspfad innerhalb des Archivs. |
| `mode()` | `Int` | POSIX-Modusbits (z. B. `0o644`). |
| `mtime()` | `Int` | Änderungszeit in Unix-Sekunden (`0` für nicht gesetzt). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` oder `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Dateinutzlast-Bytes (bei regulären Dateien nicht leer). |

Konstruieren Sie universelle Einträge mit
`core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` (die
Wurzel re-exportiert die tar-spezifischen Konstruktoren zudem als
`tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`,
`tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`,
`tar_read_archive` und `tar_write_archive`).

### Ausgearbeitetes Beispiel für universelles `Archive` {#universal-archive-worked-example}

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

### Konvertierung `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-conversion}

| Funktion | Signatur | Hinweise |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Bewahrt Pfad, Modus, mtime, Inhalt und unterstützte Linkziele. Lehnt Geräte-, FIFO- und PAX-Arten mit `ArchiveError.InvalidEntry` ab. Lässt `uid`, `gid`, `uname` und `gname` weg. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Rekonstruiert ein `TarEntry` mit Standard-Eigentümermetadaten (`uid/gid = Some(0)`, leere `uname`/`gname`). |

### Algorithmus-Dispatch {#algorithm-dispatch}

`tar_format() -> TarFormat` konstruiert den konkreten Tar-Adapter, der
`Archive` implementiert. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>`
gibt `ArchiveError.UnsupportedAlgorithm` für nicht implementierte Formate
zurück; beachten Sie, dass eine dynamische `Heap<dyn Archive>`-Umwandlung bei
strikter Quellprüfung fehlschlagen kann, bevorzugen Sie daher direkt
`tar_format()`.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Konkreter Adapter |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Nicht implementiert (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Nicht implementiert (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Nicht implementiert (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm` und `ArchiveError`
implementieren alle `Clone`, `PartialEq` und `Eq`; `TarFormat` implementiert
`Default`, `Clone` und `Debug`. `ArchiveError` implementiert außerdem
`Display` und `Debug`: `Format(Text)`,
`UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Status {#status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — universelles `Archive`-Protokoll, `TarFormat`, `ArchiveEntry`, Konvertierungen, `TarReadLimits.default()` und `.tar.gz`-Komposition unter dem Interpreter abgedeckt. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — USTAR-/GNU-/PAX-Writer, strikter begrenzter Reader, Eintragssichten und Fehlertaxonomie unter dem Interpreter abgedeckt. |

## Siehe auch {#see-also}

- [`core.compress`](/de/docs/stdlib/compress) — Gzip-, Brotli-, Zstd- und LZ4-Codecs um Archiv-Streams herum.
- [`core.encoding`](/de/docs/stdlib/encoding) — Serialisierungsformate für strukturierte Daten.
- [`core.io`](/de/docs/stdlib/io) — Byte-Stream-E/A-Primitive.
- [Cog-Quellarchive](/de/docs/tooling/cog-packages#source-archive) — Paketarchiv-Layout und Manifestprüfungen.
