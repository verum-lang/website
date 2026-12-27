---
sidebar_position: 10
title: Inkrementelle Kompilierung
description: "Kompilierungs-Caches, Invalidierungsgrenzen, parallele Stdlib-Prüfungen und Profiling."
locale: "de"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/de/docs/architecture/incremental-compilation"
---

# Inkrementelle Kompilierung {#incremental-compilation}

Verum verwendet in verschiedenen Kompilierungsphasen mehrere Caches. Ein
geparstes Modul, ein kompiliertes Skript und ein natives Objekt haben
unterschiedliche Eingaben und Gültigkeitsbedingungen. Ein Treffer in einem Cache
belegt nicht, dass der Rest eines Builds übersprungen werden kann.

## Schnellstart {#quick-start}

Führen Sie ein deterministisches reines Modul aus, dessen Inhalts-Fingerabdruck über wiederholte inkrementelle `verum check`- / `verum build`-Läufe hinweg stabil bleibt:

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## Cache-Grenzen {#cache-boundaries}

| Cache | Wiederverwendete Arbeit | Umfang |
|---|---|---|
| Geparste Module | Quell-Parsing | Zustand des Modul-Loaders, mit Quell-Hashes und Datei-Metadaten |
| Inkrementelle Analyse | Span-unabhängige Schnittstellen-Fingerabdrücke & Element-Hashes | Compiler- und LSP-Analyse; reine Rumpfänderungen verwenden zwischengespeicherte Konsumentenprüfungen wieder und aktualisieren Definitions-Spans, ohne unveränderte Konsumenten erneut typzuprüfen |
| Persistenter CLI-`CheckCache` | Fehlerfreie projektweite `verum check`-Urteile und Warnungsdiagnosen | `target/.verum-check-cache/v1.bin`, geschlüsselt nach BLAKE3-Projekt-Fingerabdruck (deaktivierbar über `VERUM_NO_CHECK_CACHE=1`) |
| Standardbibliotheks-Archiv & `VRMETA2`-Metadaten | Kompilierte Bibliotheksrümpfe und geshardete `CoreMetadataIndex`-Typmetadaten | Validiertes `.vbca`-Archiv plus Zero-Copy-geshardete `VRMETA2`-Metadaten, die bedarfsweise pro referenziertem Stdlib-Modul dekodiert werden |
| Skript-Bytecode | Kompilierung des gesamten Skripts | `verum run` und dessen aufgezeichneter Abhängigkeitsabschluss |
| Native Objekte | LLVM-Lowering und Objekt-Emission | Berechtigte wiederholte AOT-Kompilierungen derselben Eingaben |

Diese Mechanismen bilden keinen einheitlichen Funktions-Cache für VBC, LLVM-IR,
Objektdateien und Beweiszertifikate. Die Infrastruktur der inkrementellen
Analyse garantiert nicht, dass jeder Befehl jede unveränderte Funktion
überspringt.

## Cache-Identität {#cache-identity}

Skript-Bytecode-, persistente `CheckCache`- und Native-Objekt-Caches schließen
den Inhalts-Digest der ausführbaren Compiler-Datei ein. Ein geänderter Compiler
kann einen Eintrag nicht bloß deshalb wiederverwenden, weil seine Version,
Dateilänge und sein Zeitstempel übereinstimmen. Eine identische, an einen
anderen Pfad kopierte ausführbare Datei behält dieselbe Inhaltsidentität.
Ausführbare Dateien müssen während der Ausführung unverändert bleiben.

### Persistenter CLI-`CheckCache` {#persistent-cli-checkcache}

`verum check` speichert fehlerfreie (`0` Fehler) Projekt-Prüfurteile dauerhaft
in `target/.verum-check-cache/v1.bin`. Der BLAKE3-Cache-Schlüssel deckt ab:

- die Inhaltsidentität der ausführbaren Compiler-Datei,
- die aufgelöste Identität der Standardbibliothek sowie Umgebungsvariablen-Überschreibungen (`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- Build-Modus, Verifikationsmodus, Target-Triple/CPU/Features, `cfg`-Flags und Sprachfeatures,
- die Bytes des `Verum.toml`-Manifests sowie
- jeden sortierten Eintrag `(module_path, physical_path, content_blake3)` über alle Projektmodule und lokalen Pfadabhängigkeits-Cogs hinweg.

Fehlgeschlagene Läufe werden niemals zwischengespeichert. Fehlerfreie Läufe, die
Warnungen erzeugt haben, serialisieren diese `Diagnostic`-Einträge und geben sie
bei Cache-Treffern originalgetreu wieder aus. Festplatten-I/O-Fehler fallen
stillschweigend zurück, und das Setzen von `VERUM_NO_CHECK_CACHE=1` umgeht den
Cache vollständig.

### Span-unabhängige Schnittstellen-Fingerabdrücke und geshardete `VRMETA2`-Metadaten {#interface-fingerprinting-and-vrmeta2}

Während der inkrementellen IDE- und Compiler-Analyse werden exportierte
Modulschnittstellen unabhängig von Quell-Byte-Offsets und Funktionsrümpfen
gefingerprinted. Landet eine reine Rumpfänderung in einer Abhängigkeit, verwenden
Konsumenten, deren beobachteter Schnittstellen-Fingerabdruck unverändert bleibt,
ihre zwischengespeicherten Typprüfungsergebnisse wieder, während Definitions-Spans
an Ort und Stelle aktualisiert werden. Änderungen an exportierten Signaturen,
Typdefinitionen oder Re-Exporten invalidieren den Schnittstellen-Fingerabdruck
und lösen eine erneute Prüfung abhängiger Konsumenten aus.

Typmetadaten der Standardbibliothek werden im geshardeten Binärformat `VRMETA2`
ausgeliefert und über `CoreMetadataIndex` geöffnet. Beim Öffnen eines
eingebetteten oder Sidecar-`VRMETA2`-Index wird vorab nur das kompakte
Modulverzeichnis auf oberster Ebene dekodiert (Zero-Copy beim eingebetteten
Release-Sidecar); einzelne Modul-Shards werden erst beim ersten Import verzögert
geladen, sodass eine vollständige Stdlib-Deserialisierung beim Kaltstart von
`verum check` oder LSP vermieden wird.

Skript-Schlüssel enthalten außerdem Quell-Bytes, Kompilierungs-Flags und das
Bytecode-Schema. Das Nachschlagen prüft die aufgezeichneten Quell- und
Abhängigkeits-Metadaten. Kann die Compiler-Identität nicht gelesen werden, kann
der Skript-Schlüssel nicht erzeugt werden.

Der Native-Objekt-Schlüssel umfasst die Eingabe-Quellbytes, den Digest der
ausführbaren Compiler-Datei, den Digest des ausgewählten eingebetteten
Standardbibliotheksarchivs samt zugehörigen Deklarations-Metadaten sowie
Zielplattform und Lowering-Konfiguration — sodass eigenständige SDK-Binaries
zwischengespeicherte AOT-Objekte wiederverwenden, ohne einen angrenzenden
`core/`-Quellbaum zu benötigen. Eine nicht verfügbare Compiler-Identität
deaktiviert die Wiederverwendung von Objekten für diese Kompilierung. Der
Native-Cache wird umgangen, wenn sein Schlüssel die Kompilierung nicht abdecken
kann, einschließlich expliziter Quellüberschreibungen der Standardbibliothek,
injizierter Deklarationen, zusammengeführter Projektmodule oder externer Cogs,
Builds ohne eingebettetes Bibliotheksarchiv sowie Modi, die Live-LLVM-Ausgabe
erfordern, wie LTO oder IR-Emission.

Die Akzeptanz eines Cache-Eintrags ersetzt nicht die Verifikationspflichten des
Programms. Siehe
[Verifikations-Caching](/de/docs/architecture/verification-pipeline#5-6-caching)
für den separaten Verifikationspfad.

## Kompilierung der Standardbibliothek {#standard-library-compilation}

Der Standardbibliotheks-Precompiler erstellt einen Schnappschuss seiner
Quelleingaben, bevor er prüft und ein Archiv ausgibt. Seine Erzeugeridentität
umfasst den lokalen Cargo-Abhängigkeitsabschluss und unterstützte
Build-Eingaben. Cargo-Manifeste, das Lockfile, lokale Abhängigkeitsquellen und
die Compiler-Konfiguration nehmen an der Invalidierung teil. Dies ist kein
Anspruch auf hermetische Ausführung für beliebige Build-Skript-Umgebungsvariablen
oder externe native Werkzeuge.

Unabhängige Originalquell-Prüfungen verwenden einen isolierten
Typprüfungszustand und einen begrenzten Worker-Pool. Alle ausgewählten Module
müssen bestehen, bevor das Lowering fortfährt. Unabhängige Fehlschläge werden
gemeinsam gesammelt; abschließende Diagnosen behalten die Quellreihenfolge bei.
Ein fehlgeschlagener Lauf veröffentlicht sein gestagetes Archiv nicht als
erfolgreiches Ergebnis.

Aus einem Verum-Quell-Checkout kann das Worker-Budget explizit gewählt werden:

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` wählt serielle Zulassung. Das Weglassen der Option nutzt den
Verfügbare-Parallelität-Standardwert des Compilers. Das Worker-Budget steuert
unabhängige Quellprüfungen; es macht nicht jede Codegenerierungs- oder
Linkphase parallel. Automatische Compiler-Builds akzeptieren dasselbe Budget
über `VERUM_PRECOMPILE_THREADS`.

Das Archiv wird mit passenden Metadaten und einer Erzeugerquittung
veröffentlicht. Ein zwischengespeichertes Archiv muss zu diesen Eingaben passen;
ein veralteter erfolgreicher Build qualifiziert keinen anderen Quellbaum oder
Compiler. Siehe [die CLI-Referenz](/de/docs/tooling/cli) zur Archiverzeugung und
-installation.

## Inspektionswerkzeuge {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` verwaltet den Skript-Bytecode-Cache, normalerweise unter
`~/.verum/script-cache`. Es meldet keine funktionsbezogenen
Compiler-Trefferraten und verwaltet nicht den Native-Objekt-Cache. Native
Objekte verwenden das Verzeichnis `target/aot-object-cache` des Projekts.

Für Compiler-Untersuchungen legt `RUST_LOG=verum_compiler::profile=info`
aufgezeichnete Intervalle der Kompilierungsphasen offen. Das Hinzufügen von
`verum_compiler::phases::semantic_analysis=debug` identifiziert
Quellprüfungen der Standardbibliothek und deren Worker. Bewahren Sie bei einer
Messung genau den Erzeuger, den Quellschnappschuss, das Ziel, die Worker-Anzahl
und das Prozessergebnis auf.

## Interpretation der Leistung {#interpreting-performance}

Messen Sie saubere Builds, Rebuilds mit warmem Cache und fehlgeschlagene
Diagnosedurchläufe getrennt. Ein fehlgeschlagener Zulassungsdurchlauf ist keine
vollständige Kompilierungszeit. Ein nicht optimierter Compiler-Build ist
ebenfalls eine andere Messung als eine optimierte verteilte ausführbare Datei.

Die Worker-Anzahl kann den Durchsatz verbessern, wo Prüfungen unabhängig sind,
während gleichzeitig der Speicherverbrauch steigt. Vergleichen Sie vollständige
Arbeitslasten unter denselben Bedingungen; weder ein Cache-Treffer noch ein
kleines paralleles Beispiel belegt eine universelle Beschleunigung oder
Byte-für-Byte-Determinismus für jeden nativen Build.

## Siehe auch {#see-also}

- [Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)
- [Leistung](/de/docs/guides/performance)
- [Module und Importe](/de/docs/language/modules)
