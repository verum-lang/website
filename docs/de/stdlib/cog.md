---
sidebar_position: 9
title: Cog
description: "Verum-Bibliotheks-APIs für Cog-Manifeste (verum.toml), Inspektion kompilierter .vbca-Archive, Ed25519-Signaturumschläge und PubGrub-Abhängigkeitsauflösung."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen für core.cog.{manifest,sign,resolve} (Manifest-Parsing und TOML-Roundtrips, Ed25519-Signierung/-Verifikation und CogSignature-Accessoren sowie die PubGrub-Algebra VersionRange/Term/PartialSolution mit Dependency). Vollständige .vbca-Dekodierung in read_header und die asynchrone resolve()-Schleife im Interpreter werden gesondert verfolgt, und diese Bibliotheks-APIs bleiben von den Rust-Implementierungen der Host-CLI getrennt."
locale: "de"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/de/docs/stdlib/cog"
---

# `core.cog` — Cog-Tooling-Subsystem {#core-cog-cog-tooling-subsystem}

**Schicht:** Ring 4 (`language-services`) · **Mount:** `mount core.cog.*;` oder pro Untermodul `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` stellt Bibliotheks-APIs in reinem Verum bereit zum Parsen und
Formatieren von Cog-Manifesten, zur Inspektion kompilierter
`.vbca`-Bytecode-Archive, zum Erstellen und Prüfen von
Ed25519-Signaturumschlägen über Manifeste und Quellarchive sowie zum Ausführen
eines Abhängigkeitslösers im PubGrub-Stil.

Die Host-Paket-CLI verwendet Rust-Implementierungen in
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli)
und veröffentlicht Quell-Tarballs über den
[Paket-Workflow](../tooling/cog-packages.md). Diese Bibliotheks-APIs besitzen
eigenständige Schemata und Integrationsgrenzen; ihr Vorhandensein impliziert
nicht, dass ein CLI-Befehl oder Registry-Dienst sie direkt aufruft.

## Eine Cog-API wählen {#choosing-a-cog-api}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| `verum.toml`-`[cog]`-Manifeste in reinem Verum parsen, validieren und formatieren | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Header kompilierter `.vbca`-Archive, Modultabellen und Abhängigkeitsgraphen inspizieren | `ArchiveHeader`, `ModuleEntry`, `.vbca`-Reader | `core.cog.archive` |
| Ed25519-Signaturumschläge über SHA-256-Digests von Manifest und Quellarchiv signieren oder prüfen | `CogSignature`, Signier- und Verifikationshilfen | `core.cog.sign` |
| Versionsbedingungen mit PubGrub-Bereichsalgebra und Konflikterklärungen lösen | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Pakete über die Kommandozeile bauen, testen und veröffentlichen | Host-`verum`-CLI ([Paket-Workflow](../tooling/cog-packages.md)) | Host-Toolchain (`verum_cli`) |

## Schnellstart {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## Modulaufbau {#module-layout}

| Untermodul | Zweck |
| --- | --- |
| `core.cog` (`mod.vr`) | Flache Re-Exports von `manifest`, `archive`, `sign` und `resolve` |
| `core.cog.manifest` | `CogManifest`-TOML-/`ConfigValue`-Parser, -Validator und -Formatierer |
| `core.cog.archive` | Inspektion von `.vbca`-Header, Modulindex, Nutzlast und Abhängigkeitsgraph |
| `core.cog.sign` | Ed25519-Signaturumschläge über SHA-256-Digests von Manifest und Quellarchiv |
| `core.cog.resolve` | PubGrub-Abhängigkeitslöser, Mengen-Algebra über Versionsbereiche und Konflikterklärungen |

## Manifest {#manifest}

Die Identitätstabelle heißt `[cog]` (nicht `[package]`), und Abhängigkeiten sind
Maps von Paketnamen auf `DependencySpec`. Auf oberster Ebene gibt es kein Feld
`build`, `publish` oder `workspace`.

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### Manifest-Funktionen und Fehler {#manifest-functions-and-errors}

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Parst TOML-Text über `core.configuration.toml` und delegiert an `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Dekodiert eine bestehende `ConfigValue`-Tabelle in `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Formatiert `CogManifest` als lesbares TOML (Kommentare bleiben nicht erhalten) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Serialisiert `CogManifest` nach `ConfigValue` (nutzt Kurzstringform für kanonische Registry-Specs) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Prüft `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` explizit (`parse_text` führt dies nicht automatisch aus) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Gibt `"application"`, `"systems"` oder `"research"` zurück |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Parst ein Profil-Tag (`parse_value` setzt fehlende oder unbekannte Tags standardmäßig auf `LanguageProfile.Application`) |

| `ManifestError`-Variante | Auslöser |
| --- | --- |
| `InvalidToml(Text)` | TOML-Syntax- oder Serialisierungsfehler |
| `MissingField(Text)` | Erforderliche Tabelle oder Feld fehlt (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | Wert besitzt falschen `ConfigValue`-Typ (`ManifestError` implementiert `Display` und `Debug`) |
| `InvalidName(Text)` | Fehlerhafter Cog-Name |
| `InvalidVersion(Text)` | `SemVer.parse`-Fehler bei `cog.version` |
| `InvalidConstraint(Text)` | Ungültiges `SemVerConstraint` bei einer Abhängigkeit |
| `InvalidLanguageProfile(Text)` | Ungültiges Sprachprofil |
| `InvalidDependencySource(Text)` | Fehlerhafte Abhängigkeitsquelle |
| `InvalidLicense(Text)` | Ungültiger SPDX-Lizenzausdruck |

Hinweise zur Parsing-Semantik:

- `default_features` wird aus dem Schlüssel `"default"` innerhalb von `[features]` extrahiert.
- In tabellenförmigen Abhängigkeits-Specs lautet die Quellen-Rangfolge `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`.
- Die Bibliothek liest `[dev-dependencies]` und `[build-dependencies]` (mit Bindestrich), während das [Host-CLI-Manifest](../reference/verum-toml.md#dependencies-devdependencies-builddependencies) Unterstriche verwendet und Registry-/Workspace-Felder pro Abhängigkeit abweist. Behandeln Sie diese bei der Brückenbildung zwischen Werkzeugen als getrennte Schemata.

Quelle: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Archivformat (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Ein VBCA-v1.0-Archiv besteht aus einem 32-Byte-Little-Endian-Header,
gespeicherten Modul-Nutzlasten und einem nachgestellten Modulindex. Jeder
Indexeintrag speichert eine 32-Bit-UTF-8-Namenslänge und Namensbytes, drei
vorzeichenlose 64-Bit-Felder (Nutzlast-Offset, gespeicherte Größe,
Inhaltshash — die ersten 8 BLAKE3-Digest-Bytes als Little-Endian `UInt64`
interpretiert) sowie einen 32-Bit-Abhängigkeitszähler gefolgt von
32-Bit-Modulindizes. Ältere v1.0-Schreiber ließen `index_size` auf `0`; in
diesem Fall reicht der Index bis EOF.

### Konstanten und Flags {#constants-and-flags}

| Konstante | Wert | Bedeutung |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Unterstützte Hauptformatversion |
| `ARCHIVE_VERSION_MINOR` | `0` | Unterstützte Nebenformatversion |
| `ARCHIVE_HEADER_SIZE` | `32` | Feste Header-Größe in Bytes |
| `FLAG_IS_STDLIB` | `0x01` | Standardbibliotheksarchiv |
| `FLAG_COMPRESSED` | `0x02` | Nutzlasten tragen Komprimierungs-Framing |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Debug-Metadaten enthalten |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Source-Map enthalten |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Record-Feldnamen entfernt |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Summenvariantennamen entfernt |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Constraints entfernt |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Protokolldetails entfernt |

### Typen und Fehlervarianten {#types-and-error-variants}

| Typ | Felder / Methoden |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (64-stelliges kleingeschriebenes Hex-SHA-256 des gesamten Archivs) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, Methode `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### Archivfunktionen {#archive-functions}

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Günstige reine Header-Validierung (Magic, Version, Modulanzahl-Obergrenze) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Validiert den vollständigen Index (UTF-8, doppelte Namen, Abhängigkeitsgrenzen, Nutzlastgrenzen), kopiert gespeicherte Nutzlasten, berechnet Archiv-SHA-256 |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Liest die Datei asynchron über `core.io.file.read_async` und dekodiert sie; E/A-Fehler erscheinen als `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Lineare Suche nach vollqualifiziertem Modulnamen |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Leiht gespeicherte Nutzlastbytes aus (inklusive Komprimierungspräfix, falls `FLAG_COMPRESSED` gesetzt ist) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Summiert `data_size` über alle Moduleinträge |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Löst indexbasierte Abhängigkeiten in Modulnamen auf |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Topologische Sortierung „Abhängigkeiten zuerst“; gibt bei einem Zyklus `Result.Err` mit Benennung des Zyklus zurück |
| Flag-Helfer | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Bitmaskenprüfungen auf `ArchiveHeader.flags` |

Quelle: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) und [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Ed25519-Signierung (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign` bindet ein Manifest und ein Quellarchiv mit einer einzigen
Ed25519-Signatur über die 64-Byte-Konkatenation
`SHA-256(manifest_canonical_json) || SHA-256(source_archive)` aneinander.
Aufrufer liefern die kanonische JSON-Darstellung; `sign_cog` kanonisiert JSON
nicht selbst. Der Zeitstempel `signed_at` ist im Umschlag gespeicherte
Metadaten-Information und nicht Teil der signierten Nachricht.

### Typen {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // privat; öffentlicher Ed25519-Schlüssel (Hex)
    signature:       Text { self.len() == 128 },  // privat; Ed25519-Signatur (Hex)
    manifest_sha256: Text { self.len() == 64 },   // privat; SHA-256 des kanonischen Manifest-JSON
    source_sha256:   Text { self.len() == 64 },   // privat; SHA-256 des Quellarchivs
    signed_at:       Rfc3339Time,                 // privat
};
```

`CogSignature` implementiert außerdem `Clone` und stellt schreibgeschützte Accessoren `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text` und `signed_at(&self) -> &Rfc3339Time` bereit. `CogSignatureError` implementiert `Display` und `Debug`.

| `CogSignatureError`-Variante | Bedeutung |
| --- | --- |
| `InvalidPublicKey(Text)` | Hex-Schlüssel mit falscher Länge oder ungültigem Hex |
| `InvalidSignature(Text)` | Hex-Signatur mit falscher Länge oder ungültigem Hex |
| `InvalidManifestHash(Text)` | Fehlerhafter Manifest-Digest |
| `InvalidSourceHash(Text)` | Fehlerhafter Quell-Digest |
| `HashMismatch { public expected, public computed }` | Neu berechneter oder übergebener Digest stimmt nicht mit Umschlag überein |
| `SignatureFailed(Ed25519Error)` | Zugrunde liegender Ed25519-Signierfehler |
| `VerificationFailed` | Kryptografische Ed25519-Verifikation fehlgeschlagen |
| `EncodingError(Text)` | Umschlag-Kodierungsfehler |

### Funktionen {#functions}

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Berechnet beide SHA-256-Digests, signiert ihre 64-Byte-Konkatenation und stempelt `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Berechnet beide Digests unabhängig neu, prüft `HashMismatch`, dekodiert Hex-Schlüssel/-Signatur und führt strikte Ed25519-Verifikation aus |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Prüft den Umschlag gegen vom Aufrufer gelieferte 32-Byte-Digests ohne erneutes Hashen der Eingabebytes |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Liefert genau die 64-Byte-konkatenierte Digest-Nutzlast, die von `sign_cog` signiert wird |

Aufrufer müssen die Vertrauenswürdigkeit des Herausgebers unabhängig prüfen,
indem sie `sig.public_key()` neben der kryptografischen Verifikation mit einem
festgepinnten oder vertrauenswürdigen Herausgeberschlüssel vergleichen. Diese
Bibliotheksumschläge sind vom
[Quell-Veröffentlichungsprotokoll](../tooling/cog-packages.md#source-archive)
getrennt.

Quelle: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Abhängigkeitsauflösung (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` implementiert einen asynchronen PubGrub-Constraint-Löser:
kanonische Mengen-Algebra über Versionsbereiche, positive/negative Terme,
konfliktgesteuerte Inkompatibilitäts-Herleitung mit Backjumping sowie
strukturierte Konflikterklärungen.

### Kerntypen und Protokoll {#core-types-and-protocol}

| Typ | Form / Varianten | Rolle |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Opaker Paketbezeichner (einfach oder `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Intervall-Endpunkt |
| `Interval` | `{ lo: Bound, hi: Bound }` | Einzelnes zusammenhängendes Versionsintervall |
| `VersionRange` | `{ public intervals: List<Interval> }` | Kanonische sortierte Liste disjunkter, nicht benachbarter Intervalle |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(private Felder)* | Positive (muss in `range` liegen) oder negative (muss außerhalb `range` liegen) Einschränkung |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(private Variantenfelder)* | Herleitungsbaumknoten für menschenlesbare Konflikterklärungen |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(private Felder)* | Konfliktklausel (Konjunktion von Termen, die nicht gleichzeitig gelten können) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(private Variantenfelder)* | Eintrag im partiellen Lösungs-Stack |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(private Felder)* | Laufendes Protokoll von Solver-Entscheidungen und unit-propagierten Herleitungen |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, Konstruktor `Dependency.new(package, constraint)`) | Einzelne von einem Provider gelieferte Abhängigkeitskante |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Provider-Antwort für `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | Provider-Fehler innerhalb von `ResolveError.Provider` |
| `DependencyProvider` | Protokoll: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, Standard `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), Standard `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (höchste zulässige) | Grenze zwischen reiner Solver-Logik und Paketindizes/-Caches |
| `Lockfile` | Accessoren `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | Aufgelöste transitive Paket-zu-Version-Zuordnung (ohne Wurzelpaket) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Unerfüllbarer Abhängigkeitsgraph oder Provider-Fehler |

### Algebra- und Solver-Funktionen {#algebra-and-solver-functions}

| Gruppe | Funktionen |
| --- | --- |
| Bereichskonstruktoren | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Bereichsprädikate & -Ops | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Terme | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Inkompatibilitäten | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Partielle Lösungen | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Top-Level-Löser | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` übernimmt den Katalog des
Providers per Wert (unsortierte Listen und Duplikate werden normalisiert) und
erzeugt ein Singleton-Intervall für jede eindeutige Präzedenz, die von
`matches_default` akzeptiert wird, unter Beibehaltung der
Vorabversions-(Prerelease-)Regeln pro Zweig.

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency` trägt nur einen Paketnamen und eine `VersionRange`:
Feature-Unifikation und Dev-Dependency-Filterung müssen vom Aufrufer vor der
Erzeugung der Kanten angewendet werden, und `Lockfile` ruft keine Archivbytes
ab und verifiziert sie nicht.

Quelle: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Status {#status}

| Untermodul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (Dach-Re-Exporte verifizierter Untermodule) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) und [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — Wire-Konstanten, Flags und `IoFailure`/`io_error_kind` abgedeckt; vollständige `.vbca`-`read_header`-Dekodierung im Interpreter wird gesondert verfolgt |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution` und `Dependency` abgedeckt; asynchrone `resolve()`-Schleife im Interpreter wird gesondert verfolgt |

## Integrationsgrenzen {#integration-boundaries}

Verwenden Sie die [Host-Manifest-Referenz](../reference/verum-toml.md) und die
[Paketbefehle](../tooling/cog-packages.md), wenn Sie die `verum`-CLI bedienen.
Verwenden Sie `core.cog`, wenn Sie Verum-native Werkzeuge, Registries oder
Validatoren bauen. Bestandene Unit-Prüfungen auf einem einzelnen Parser,
Archivleser, Signaturhelfer oder Löser begründen keinen durchgängigen
Publish-, Install- und Build-Workflow.

## Siehe auch {#see-also}

- [Cog-Manifest-Referenz (`verum.toml`)](../reference/verum-toml.md) — Host-CLI-Manifestschema.
- [Cog-Pakete](../tooling/cog-packages.md) — CLI-Publish- und -Install-Workflow.
- [`core.configuration`](./configuration.md) — `ConfigValue` und TOML-Adapter, die von `core.cog.manifest` verwendet werden.
- [`core.security`](./security.md) — Ed25519-Primitive, die von `core.cog.sign` verwendet werden.
- [`core.hash`](./hash.md) — SHA-256-Hashing, das von `core.cog.archive` und `core.cog.sign` verwendet wird.
