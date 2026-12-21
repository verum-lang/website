---
sidebar_position: 9
title: Cog
description: "Verum-Bibliotheks-APIs für Manifeste, Inspektion kompilierter Archive, Signaturen und Abhängigkeitsauflösung."
status: regression-only
locale: "de"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/de/docs/stdlib/cog"
---

# `core.cog` — Cog-Tooling-Subsystem {#core-cog-cog-tooling-subsystem}

`core.cog` stellt Verum-Bibliotheks-APIs für das Parsen von Manifesten, die
Inspektion kompilierter `.vbca`-Archive, das Signieren von Manifest- und
Quellbytes sowie die Auflösung von Abhängigkeiten bereit.

Die Host-Paket-CLI verwendet Rust-Implementierungen in
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
Sie veröffentlicht Quell-Tarballs über den
[Paket-Workflow](/de/docs/tooling/cog-packages). Diese Bibliotheks-APIs besitzen
eigene Schemata und Integrationsgrenzen; ihr Vorhandensein belegt nicht, dass
ein CLI-Befehl oder ein Registry-Dienst sie verwendet.

## Aufbau {#layout}

| Datei | Inhalt |
|---|---|
| `mod.vr` | Re-Exporte |
| `manifest.vr` | `CogManifest`-Parser und -Formatierer |
| `archive.vr` | `.vbca`-Header, Modulindex und Payload-Inspektion |
| `sign.vr` | Ed25519-Signaturen über Manifest- und Quell-Hashes |
| `resolve.vr` | Abhängigkeitsauflösung im Pubgrub-Stil |

## Manifest {#manifest}

Die Identitätstabelle heißt `[cog]`, nicht `[package]`, und Abhängigkeiten sind
eine MAP vom Namen auf die Spezifikation statt einer Liste, die ihren eigenen
Namen mitführt. Es gibt kein Feld `build`, `publish` oder `workspace`.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // die Tabelle `[cog]`
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // freies `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // SPDX-Ausdruck
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // z. B. "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// Der Name ist der MAP-SCHLÜSSEL, daher wiederholt ihn die Spezifikation nicht, und
// die Versionseinschränkung ist optional, da eine Pfad-/Git-/Workspace-Quelle
// ihre Version implizit mitführt.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` parst TOML in `Result<CogManifest, ManifestError>`;
`parse_value(&value)` akzeptiert einen vorhandenen `ConfigValue`.
`format_text(&manifest)` gibt `Result<Text, ManifestError>` zurück, und
`format_value(&manifest)` erzeugt einen `ConfigValue`. Fehlende Pflichtfelder
geben `ManifestError.MissingField` zurück. `default_features` wird aus dem
Schlüssel `"default"` innerhalb von `[features]` befüllt, fehlende oder nicht
erkannte Werte für `[language].profile` fallen auf `LanguageProfile.Application`
zurück, und `is_valid_cog_name(&name)` prüft die `CogName`-Syntax explizit
(`parse_text` führt diese Prüfung auf geparsten Namen nicht aus).

Die Bibliothek liest `[dev-dependencies]` und `[build-dependencies]`, während
das [Manifest der Host-CLI](/de/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
Unterstriche verwendet. Die Bibliothek repräsentiert außerdem
Registry- und Workspace-Quellen pro Abhängigkeit, die der
CLI-Abhängigkeitsparser ablehnt. Behandeln Sie diese beim Bau von Werkzeugen als
getrennte Schemata; die Konvertierung zwischen ihnen erfordert eine explizite
Validierung jedes Feldes.

Quelle: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Archivformat (`.vbca`) {#archive-format-vbca}

Der 32-Byte-Little-Endian-Header enthält die `VBCA`-Magie, Major- und
Minor-Version, Flags, Modulanzahl, Index-Offset und Index-Größe. Version 1.0
speichert die Modul-Payloads zwischen Header und Index. Ältere 1.0-Writer
beließen die Index-Größe bei null. Reader können dessen Umfang aus der
Dateilänge bestimmen.

Jeder Indexeintrag enthält einen UTF-8-Namen mit vorangestellter 32-Bit-Bytelänge,
drei vorzeichenlose 64-Bit-Felder (Payload-Offset, gespeicherte Größe und
Inhalts-Hash) sowie eine 32-Bit-Abhängigkeitsanzahl gefolgt von
32-Bit-Modulindizes. Der Writer berechnet den Modul-Hash aus den ersten acht
BLAKE3-Digest-Bytes des ursprünglichen Moduls, interpretiert als Little-Endian
`UInt64`.

| Header-Flag | Wert |
| --- | --- |
| Standardbibliothek | 0x01 |
| Komprimierte Payloads | 0x02 |
| Debug-Informationen | 0x04 |
| Source-Map | 0x08 |
| Feldnamen entfernt | 0x10 |
| Variantennamen entfernt | 0x20 |
| Einschränkungen entfernt | 0x40 |
| Protokolldetails entfernt | 0x80 |

`read_header(&bytes)` gibt `Result<ArchiveHeader, ArchiveError>` zurück.
`read_archive_bytes(&bytes)` validiert den Index, einschließlich UTF-8-Namen,
doppelter Namen, Abhängigkeitsindizes und Payload-Grenzen, und gibt
`Result<CogArchive, ArchiveError>` zurück. Das resultierende `CogArchive`
stellt `header()` und `sha256()` bereit, den kleingeschriebenen Hex-SHA-256 der
gesamten Eingabe. `find_module` gibt `Maybe<&ModuleEntry>` zurück, und
`module_bytes` gibt `Maybe<&List<Byte>>` zurück, das dessen gespeicherte Bytes
ausleiht, einschließlich des Komprimierungspräfixes in einem komprimierten
Archiv. `total_payload_size` summiert die gespeicherten Größen. Die
Header-Flag-Hilfsfunktionen `is_stdlib`, `is_compressed`, `has_debug_info`,
`has_source_map` und `is_stripped` inspizieren `ArchiveHeader.flags`.

`dependency_graph` bildet Modulnamen auf die Namen ihrer Abhängigkeiten ab.
`topological_order` gibt `Result<List<Text>, Text>` in der Reihenfolge beginnend
bei den Abhängigkeiten zurück und meldet Zyklen. Das asynchrone
`read_archive(&path)` liest über `core.io.file.read_async`. Dateifehler tragen
ihren ursprünglichen `StreamError` in `ArchiveError.IoFailure`, sodass Aufrufer
dessen `kind()` untersuchen können.

[Verum-Reader](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
und [Archiv-Writer](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Ed25519-Signierung {#ed25519-signing}

Das Signaturmodul nimmt kanonische Manifest-JSON-Bytes und Quellarchiv-Bytes
getrennt entgegen:

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature` trägt `public_key`, `signature`, `manifest_sha256`,
`source_sha256` und `signed_at`. Die signierte Nachricht ist die Konkatenation
der beiden rohen SHA-256-Digests, mit dem Manifest-Digest zuerst. Der Aufrufer
stellt die kanonische JSON-Repräsentation bereit; die Signaturfunktion
kanonisiert kein JSON. Der Zeitstempel wird im Umschlag aufgezeichnet und ist
nicht Teil der signierten Nachricht.

`verify_cog` berechnet beide Digests neu, vergleicht sie mit dem Umschlag und
prüft die Signatur mithilfe ihres öffentlichen Schlüssels. Der Aufrufer muss
gesondert nachweisen, dass dieser Schlüssel einem autorisierten Herausgeber
gehört. `verify_cog_precomputed_hashes` akzeptiert zwei vorhandene
`&[Byte; 32]`-Digests und überspringt das Hashing der Eingabebytes; der Aufrufer
trägt die Verantwortung für die Herkunft dieser Digests. `signing_message`
berechnet und gibt die 64-Byte-Nutzlast der konkatenierten Digests zurück, die
von `sign_cog` signiert wird.

Diese Bibliothekssignaturen werden vom
[Quell-Veröffentlichungsprotokoll](/de/docs/tooling/cog-packages#source-archive)
nicht akzeptiert.

Quelle: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Abhängigkeitsauflösung {#dependency-resolution}

Die Auflösung arbeitet asynchron und bezieht Paketinformationen über einen
`DependencyProvider`:

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

Der Provider implementiert `list_versions` und `get_dependencies`. Er kann
außerdem Paketpriorität und Versionswahl steuern. Der Solver verwendet
Versionsbereiche, Constraint-Propagierung und Konflikterklärungen, um konkrete
Versionen auszuwählen. Er lädt keine Archivbytes herunter und authentifiziert
sie nicht.

`range_from_constraint(&requirement, available)` übernimmt den Katalog des
Providers per Wert. Es gibt ein Singleton-Intervall für jede eindeutige
Versionspräzedenz zurück, die von `matches_default` akzeptiert wird. Der
Katalog kann unsortiert sein und Duplikate enthalten. Bei einer Anforderung wie
`1.2.*` liefert ein Katalog, der nur `1.2.1` und `1.2.3` enthält, diese beiden
Punkte. Eine spätere Veröffentlichung von `1.2.2` wird auswählbar, wenn der
Aufrufer die Anforderung gegen den aktualisierten Katalog auswertet. Die
Zulassung von Vorabversionen folgt jeder Alternative in der geparsten
Anforderung.

Sein `Dependency`-Record enthält nur ein Paket und einen Versionsbereich.
Feature-Aktivierung und die Richtlinie für Entwicklungsabhängigkeiten müssen
behandelt werden, bevor diese Kanten erzeugt werden; sie sind im
zurückgegebenen `Lockfile` nicht repräsentiert. Dieser Bibliothekswert
unterscheidet sich ebenfalls vom On-Disk-Lockfile-Schema der Host-CLI.

Quelle: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Status {#status}

| Datei | Status |
|---|---|
| `mod.vr` | **undokumentiert** — Re-Exporte — noch keine Konformitäts-Suite |
| `manifest.vr` | **nur Regression** — Parsen und Formatieren von Manifesten — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **unverifiziert** — Lesen von Archiven — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **unverifiziert** — Ed25519-Signieren + -Verifizieren — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **unverifiziert** — providergesteuerte Auflösung; Feature- und Entwicklungskanten-Richtlinien liegen in der Verantwortung des Aufrufers — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Integrationsgrenzen {#integration-boundaries}

Verwenden Sie die [Host-Manifest-Referenz](/de/docs/reference/verum-toml) und
[Paketbefehle](/de/docs/tooling/cog-packages), wenn Sie mit der CLI arbeiten.
Verwenden Sie die Typen und Quelldeklarationen dieser Bibliothek, wenn Sie
Verum-Werkzeuge implementieren. Dass ein Parser, Archiv-Reader, Resolver oder
Signatur-Helfer seine eigenen Prüfungen besteht, begründet noch keinen
vollständigen Veröffentlichungs-, Installations- und Build-Workflow.
