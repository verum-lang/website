---
sidebar_position: 5
title: Archiv
description: "Tar-Archive erstellen, entliehene Eintragssichten inspizieren und vollständige begrenzte Archiv-Streams validieren."
status: regression-only
locale: "de"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/de/docs/stdlib/archive"
---

# `core.archive` — Paketierung von Dateiarchiven {#core-archive-file-archive-packaging}

Ein Archiv fasst benannte Einträge in einem einzigen Byte-Stream zusammen. Die
Komprimierung ist getrennt: `core.archive.tar` liest und schreibt Tar-Bytes;
`core.compress.mod_gzip.Gzip` dekodiert Gzip-Bytes, bevor diese den Tar-Reader
erreichen.

Verwenden Sie `read_archive_strict` für eine vollständige Eingabevalidierung. Die
Funktion prüft Framing und Ressourcenlimits, bevor sie Einträge zurückgibt. Der
Aufrufer muss dennoch Pfade, Eintragsarten und Anwendungsmetadaten validieren,
bevor er ein nicht vertrauenswürdiges Archiv verwendet.

## Tar-Archiv erstellen und inspizieren {#create-and-inspect-a-tar-archive}

Dieses vollständige Programm schreibt einen binären Dateieintrag und liest ihn
mit expliziten Limits wieder ein. Führen Sie es in einem Projekt mit
`verum run --tier interpret` aus.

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

Das Beispiel prüft die Interpreter-Ausführung. Es belegt keine native
AOT-Unterstützung für jede Archivoperation.

## Entliehene Eintragssichten {#borrowed-entry-views}

`TarEntry` speichert seine Felder privat. Akzessoren leihen die gespeicherten
Werte aus; das Lesen von Pfad, Art oder Payload erfordert kein Kopieren des
gesamten Eintrags.

| Methode | Rückgabetyp | Bedeutung |
|---|---|---|
| `path()` | `&Text` | Archivpfad mit `/`-Trennzeichen. |
| `entry_type()` | `&EntryType` | Reguläre Datei, Verzeichnis, Link oder eine andere Tar-Art. |
| `content()` | `&List<Byte>` | Exakte binäre Payload. |
| `mode()` | `Int` | POSIX-Modusbits. |
| `mtime()` | `Int` | Änderungszeitpunkt in Unix-Sekunden. |

Halten Sie eine entliehene Sicht innerhalb der Lebensdauer ihres Eintrags.
Erstellen Sie eine explizite Kopie, wenn der Wert diesen Eigentümer überleben
muss. Prüfen Sie `EntryType.Symlink(target)` und `EntryType.Hardlink(target)`, um
ein Linkziel auszulesen; ein Link ist keine reguläre Datei.

## Konstruktoren und Schreiben {#constructors-and-writing}

Die folgenden Funktionen liegen in `core.archive.tar` und liefern `TarEntry`:

| Konstruktor | Argumente |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`; Modus ist standardmäßig `0o777`. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` gibt `Result<List<Byte>, TarError>` mit
unkomprimierten Tar-Bytes zurück. Es schreibt keine Dateien, komprimiert das
Ergebnis nicht und erteilt keine Berechtigung zum Entpacken von Einträgen. Um
die Tar-Bytes in Gzip einzupacken, übergeben Sie sie mit einer
Komprimierungsstufe und einem Ausgabepuffer an
[`Gzip.encode`](/de/docs/stdlib/compress).

## Striktes Lesen vollständiger Streams {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` gibt
`Result<List<TarEntry>, TarReadError>` zurück. Sein unterstütztes Profil umfasst:

- Exakte USTAR- und GNU-Header, einschließlich geprüfter nichtnegativer
  Oktal- und GNU-Binärzahlen.
- Reguläre Dateien, Verzeichnisse, symbolische Links und Hardlinks.
- GNU-Erweiterungen für lange Pfade und lange Linkziele.
- Ein lokaler PAX-Header pro Eintrag mit den Feldern `path`, `linkpath`,
  `size`, `uid`, `gid`, `uname`, `gname` sowie ganzzahligem `mtime`. PAX-`size`
  steuert die physische Payload und das Padding des folgenden Eintrags.

Pfade und textuelle Metadaten müssen UTF-8 sein. Der Reader weist eingebettete
NUL-Bytes in Erweiterungswerten, doppelte oder konkurrierende Erweiterungen,
verwaiste Erweiterungen, globales PAX, Sparse-Dateien, Geräte, FIFOs,
unbekannte PAX-Schlüssel und nicht unterstützte Typ-Flags zurück. Negative oder
gebrochene numerische Metadaten werden zurückgewiesen. Mehrdeutige
GNU-Binärzahlen mit gesetztem Vorzeichenbit werden zurückgewiesen.

Jede Payload benötigt ein vollständiges Null-Padding. Das Archiv muss mit zwei
Nullblöcken enden; jede verbleibende Eingabe muss vollständig aus begrenzten
ganzen Nullblöcken bestehen. Es wird keine partielle Eintragsliste zurückgegeben,
wenn ein späterer Eintrag oder ein nachlaufendes Byte fehlschlägt.

### Ressourcenlimits {#resource-limits}

Jedes Feld von `TarReadLimits` ist öffentlich und erforderlich. Alle Limits sind
nichtnegativ; null verbietet die jeweilige Ressource. Ein gültiges leeres Archiv
benötigt weiterhin mindestens 1024 Eingabebytes für seine beiden
Abschlussblöcke.

| Feld | Budget |
|---|---|
| `max_input_bytes` | Gesamte unkomprimierte Tar-Eingabe. |
| `max_entries` | Zurückgegebene Einträge ohne Erweiterungs-Header. |
| `max_entry_bytes` | Payload-Bytes eines einzelnen zurückgegebenen Eintrags. |
| `max_total_content_bytes` | Kombinierte Payload-Bytes der zurückgegebenen Einträge. |
| `max_extensions` | Anzahl der Erweiterungs-Header. |
| `max_extension_bytes` | Kombinierte Erweiterungs-Payload-Bytes. |
| `max_text_bytes` | Länge eines dekodierten Textfelds. |
| `max_trailing_padding_bytes` | Null-Padding nach den erforderlichen Endblöcken. |

Limit-Überschreitungen geben `TarReadError.LimitExceeded(TarReadLimit)` mit
Angabe des Budgets zurück. Andere Fehler unterscheiden zwischen fehlerhaften
Headern, Padding, Terminatoren, nachlaufenden Daten und Erweiterungsdatensätzen.
`TarReadError.Format(TarError)` bewahrt den zugrunde liegenden Header- oder
Zahlenfehler; `TarReadError.InvalidLimits` weist ein negatives Budget zurück.

### Anwendungsseitige Zulassung {#application-admission}

Strikte Formatvalidierung macht Archivpfade nicht automatisch sicher für die
Extraktion. Anwendungen müssen unabhängig absolute Pfade, Pfad-Traversal,
doppelte Namen sowie widersprüchliche Datei-/Verzeichnispfade ablehnen und
festlegen, ob Links erlaubt sind. Komprimierte Eingaben benötigen vor dem
Parsen ein separates Expansionslimit. Die Cog-Veröffentlichung erfordert zudem
Prüfsummen- und Manifest-Übereinstimmung; siehe
[Quellarchive](/de/docs/tooling/cog-packages#source-archive).

### Permissiver Reader {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` behält sein
bisheriges permissives Verhalten bei. Er ist kein Zulassungsvalidator: Er
erfordert kein striktes Framing der gesamten Eingabe und implementiert nicht das
strikte GNU-Profil. `TarFormat.unpack` verwendet diesen Reader; verwenden Sie
direkt `read_archive_strict`, wenn der strikte Vertrag benötigt wird.

## Universelles Archivprotokoll {#universal-archive-protocol}

`core.archive.Archive` definiert `algorithm()`, `pack(&List<ArchiveEntry>)` und
`unpack(&[Byte])`. Packen liefert Archivbytes; Entpacken liefert Einträge; beide
Operationen geben `Result<…, ArchiveError>` zurück.

`ArchiveEntry` speichert privat einen Pfad, POSIX-Modus, Änderungszeitpunkt,
Art und binäre Payload. `ArchiveEntryKind` repräsentiert reguläre Dateien,
Verzeichnisse, symbolische Links und Hardlinks. Im Elternmodul erzeugen
`entry_for_file`, `entry_for_directory` und `entry_for_symlink` universelle
Einträge. Ihre Gegenstücke in `core.archive.tar` erzeugen formatspezifische
Einträge; das Elternmodul re-exportiert diese Konstruktoren außerdem mit dem
Präfix `tar_`.

### Adapter zwischen `TarEntry` und `ArchiveEntry` {#tarentry-archiveentry-adapters}

| Funktion | Ergebnis |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

Konvertierungen nutzen öffentliche entliehene Sichten und Konstruktoren. Sie
bewahren Pfad, Modus, Änderungszeitpunkt, binären Inhalt und unterstützte
Linkziele. Nicht unterstützte Tar-Arten geben `ArchiveError.InvalidEntry`
zurück; sie werden niemals in reguläre Dateien umetikettiert. `TarFormat.unpack`
reicht diesen Fehler durch, ohne eine partielle universelle Eintragsliste
zurückzugeben.

Das universelle Modell besitzt keine Felder für UID, GID oder Eigentümernamen.
Diese Felder gehen bei der Konvertierung verloren; die Rückkonvertierung
verwendet die Standard-Eigentümerwerte der Tar-Konstruktoren. Verwenden Sie
direkt `TarEntry`, wenn formatspezifische Eigentümer-Metadaten wichtig sind.

### Algorithmus-Dispatch {#algorithm-dispatch}

`tar_format() -> TarFormat` konstruiert den konkreten Tar-Adapter. Die
deklarierte Funktion `adapter_for(ArchiveAlgorithm)` liefert
`Result<Heap<dyn Archive>, ArchiveError>`; ihre generische
Heap-zu-Protokoll-Koerzierung ist durch die Beispiele mit konkretem Adapter
nicht belegt und kann bei strikter Quellcode-Prüfung fehlschlagen. Verwenden
Sie den konkreten Adapter, wenn diese Factory abgelehnt wird.

| Algorithmus | Tag | Erweiterungen | Adapter |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | Nicht implementiert. |
| `Ar` | `ar` | `a`, `ar` | Nicht implementiert. |
| `Cpio` | `cpio` | `cpio` | Nicht implementiert. |

`archive_algorithm_tag` und `archive_algorithm_extensions` nehmen
`&ArchiveAlgorithm`; sie identifizieren ein gewähltes Format, ohne Bytes zu
inspizieren. Nicht verfügbare Adapter geben
`ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)` zurück. Formatfehler
nutzen `ArchiveError.Format(Text)`; nicht unterstützte Einträge nutzen
`ArchiveError.InvalidEntry(Text)`.

## Implementierungsreferenzen {#implementation-references}

- [Tar-Quellcode und öffentliche API](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [Universelle Archivadapter](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [Ausführbare Archiv-Kontrollen](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
