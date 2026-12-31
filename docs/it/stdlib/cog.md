---
sidebar_position: 9
title: cog
description: "API della libreria Verum per manifest dei cog (verum.toml), ispezione di archivi compilati .vbca, buste di firma Ed25519 e risoluzione delle dipendenze PubGrub."
status: partial
status_detail: "I test di conformità dell'interprete superano core.cog.{manifest,sign,resolve} (parsing dei manifest e round-trip TOML, firma/verifica Ed25519 e metodi di accesso di CogSignature, e algebra PubGrub VersionRange/Term/PartialSolution con Dependency). La decodifica completa di .vbca read_header e il ciclo asincrono resolve() sull'interprete restano tracciati separatamente, e queste API di libreria restano separate dalle implementazioni Rust della CLI host."
locale: "it"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/it/docs/stdlib/cog"
---

# `core.cog` — Sottosistema di strumenti per cog {#core-cog-cog-tooling-subsystem}

**Livello:** Ring 4 (`language-services`) · **Mount:** `mount core.cog.*;` oppure per singolo sottomodulo `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` fornisce API della libreria in puro Verum per analizzare e formattare i manifest dei cog, ispezionare gli archivi di bytecode `.vbca` compilati, creare e verificare buste di firma Ed25519 su manifest e archivi sorgente ed eseguire un risolutore di dipendenze in stile PubGrub.

La CLI dei pacchetti host utilizza implementazioni Rust in [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) e pubblica tarball sorgente tramite il [flusso di lavoro dei pacchetti](../tooling/cog-packages.md). Queste API di libreria hanno schemi e confini di integrazione indipendenti; la loro presenza non implica che un comando CLI o un servizio di registro le invochi direttamente.

## Scegliere un'API cog {#choosing-a-cog-api}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Analizzare, validare e formattare manifest `verum.toml` `[cog]` in puro Verum | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Ispezionare intestazioni di archivi `.vbca` compilati, tabelle dei moduli e grafi delle dipendenze | `ArchiveHeader`, `ModuleEntry`, lettori `.vbca` | `core.cog.archive` |
| Firmare o verificare buste Ed25519 sui digest SHA-256 del manifest e dell'archivio sorgente | `CogSignature`, helper di firma e verifica | `core.cog.sign` |
| Risolvere vincoli di versione con l'algebra degli intervalli PubGrub e spiegazioni dei conflitti | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Compilare, testare e pubblicare pacchetti da riga di comando | CLI `verum` host ([flusso di lavoro dei pacchetti](../tooling/cog-packages.md)) | Toolchain host (`verum_cli`) |

## Avvio rapido {#quick-start}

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

## Struttura dei moduli {#module-layout}

| Sottomodulo | Scopo |
| --- | --- |
| `core.cog` (`mod.vr`) | Riesportazioni piatte di `manifest`, `archive`, `sign` e `resolve` |
| `core.cog.manifest` | Parser, validatore e formattatore TOML/`ConfigValue` per `CogManifest` |
| `core.cog.archive` | Ispezione dell'intestazione `.vbca`, dell'indice dei moduli, del payload e del grafo delle dipendenze |
| `core.cog.sign` | Buste di firma Ed25519 sui digest SHA-256 del manifest e dell'archivio sorgente |
| `core.cog.resolve` | Risolutore di dipendenze PubGrub, algebra insiemistica degli intervalli di versioni e spiegazioni dei conflitti |

## Manifest {#manifest}

La tabella di identità è `[cog]` (non `[package]`), e le dipendenze sono mappe dal nome del pacchetto a `DependencySpec`. Non esiste alcun campo di primo livello `build`, `publish` o `workspace`.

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

### Funzioni ed errori del manifest {#manifest-functions-and-errors}

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Analizza il testo TOML tramite `core.configuration.toml` e delega a `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Decodifica una tabella `ConfigValue` esistente in `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Formatta `CogManifest` come TOML leggibile (i commenti non vengono preservati) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Serializza `CogManifest` in `ConfigValue` (usa la forma stringa breve per le specifiche canoniche di registro) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Verifica esplicitamente `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` (`parse_text` non lo esegue automaticamente) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Restituisce `"application"`, `"systems"` o `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Analizza un tag di profilo (`parse_value` imposta i tag mancanti o sconosciuti a `LanguageProfile.Application`) |

| Variante `ManifestError` | Causa |
| --- | --- |
| `InvalidToml(Text)` | Errore di sintassi o di serializzazione TOML |
| `MissingField(Text)` | Tabella o campo obbligatorio assente (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | Il valore ha il tipo `ConfigValue` errato (`ManifestError` implementa `Display` e `Debug`) |
| `InvalidName(Text)` | Nome del cog malformato |
| `InvalidVersion(Text)` | Fallimento di `SemVer.parse` su `cog.version` |
| `InvalidConstraint(Text)` | `SemVerConstraint` non valido su una dipendenza |
| `InvalidLanguageProfile(Text)` | Profilo linguistico non valido |
| `InvalidDependencySource(Text)` | Sorgente di dipendenza malformata |
| `InvalidLicense(Text)` | Espressione di licenza SPDX non valida |

Note sulla semantica di parsing:

- `default_features` viene estratto dalla chiave `"default"` dentro `[features]`.
- Nelle specifiche di dipendenza in forma tabellare, la precedenza delle sorgenti è `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`.
- La libreria legge `[dev-dependencies]` e `[build-dependencies]` (con trattino), mentre il [manifest della CLI host](../reference/verum-toml.md#dependencies-devdependencies-builddependencies) utilizza i trattini bassi e rifiuta i campi per-dipendenza di registro/workspace. Trattali come schemi distinti quando integri gli strumenti.

Sorgente: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Formato archivio (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Un archivio VBCA v1.0 è composto da un'intestazione little-endian a 32 byte, dai payload dei moduli memorizzati e da un indice dei moduli finale. Ogni voce dell'indice memorizza una lunghezza del nome UTF-8 a 32 bit e i byte del nome, tre campi unsigned a 64 bit (offset del payload, dimensione memorizzata e hash del contenuto — i primi 8 byte del digest BLAKE3 interpretati come `UInt64` little-endian) e un conteggio delle dipendenze a 32 bit seguito da indici di modulo a 32 bit. I writer v1.0 più vecchi lasciavano `index_size` a `0`, nel qual caso l'indice si estende fino a EOF.

### Costanti e flag {#constants-and-flags}

| Costante | Valore | Significato |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Versione maggiore del formato supportata |
| `ARCHIVE_VERSION_MINOR` | `0` | Versione minore del formato supportata |
| `ARCHIVE_HEADER_SIZE` | `32` | Dimensione fissa dell'intestazione in byte |
| `FLAG_IS_STDLIB` | `0x01` | Archivio della libreria standard |
| `FLAG_COMPRESSED` | `0x02` | I payload trasportano il framing di compressione |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Metadati di debug inclusi |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Source map inclusa |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Nomi dei campi dei record rimossi |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Nomi delle varianti somma rimossi |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Vincoli rimossi |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Dettagli dei protocolli rimossi |

### Tipi e varianti di errore {#types-and-error-variants}

| Tipo | Campi / Metodi |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (SHA-256 esadecimale minuscolo da 64 caratteri dell'intero archivio) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, metodo `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### Funzioni per gli archivi {#archive-functions}

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Validazione economica della sola intestazione (magic, versione, limite al conteggio dei moduli) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Convalida l'intero indice (UTF-8, nomi duplicati, limiti delle dipendenze, limiti dei payload), copia i payload memorizzati, calcola lo SHA-256 dell'archivio |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Legge il file in modo asincrono tramite `core.io.file.read_async` e decodifica; gli errori di I/O emergono in `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Ricerca lineare per nome del modulo completamente qualificato |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Prende in prestito i byte del payload memorizzati (incluso il prefisso di compressione se `FLAG_COMPRESSED` è impostato) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Somma `data_size` su tutte le voci dei moduli |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Risolve le dipendenze basate su indici nei nomi dei moduli |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Ordinamento topologico dipendenze-prima; restituisce `Result.Err` nominando eventuali cicli |
| Helper dei flag | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Controlli bitmask su `ArchiveHeader.flags` |

Sorgente: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) e [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Firma Ed25519 (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign` lega insieme un manifest e un archivio sorgente con una singola firma Ed25519 sulla concatenazione di 64 byte `SHA-256(manifest_canonical_json) || SHA-256(source_archive)`. I chiamanti forniscono la rappresentazione JSON canonica; `sign_cog` non canonicalizza il JSON. Il timestamp `signed_at` è un metadato memorizzato nella busta e non fa parte del messaggio firmato.

### Tipi {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // privata; chiave pubblica Ed25519 (hex)
    signature:       Text { self.len() == 128 },  // privata; firma Ed25519 (hex)
    manifest_sha256: Text { self.len() == 64 },   // privata; SHA-256 del JSON canonico del manifest
    source_sha256:   Text { self.len() == 64 },   // privata; SHA-256 dell'archivio sorgente
    signed_at:       Rfc3339Time,                 // privata
};
```

`CogSignature` implementa anche `Clone` ed espone metodi di accesso in sola lettura `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text` e `signed_at(&self) -> &Rfc3339Time`. `CogSignatureError` implementa `Display` e `Debug`.

| Variante `CogSignatureError` | Significato |
| --- | --- |
| `InvalidPublicKey(Text)` | Chiave esadecimale di lunghezza errata o esadecimale non valido |
| `InvalidSignature(Text)` | Firma esadecimale di lunghezza errata o esadecimale non valido |
| `InvalidManifestHash(Text)` | Digest del manifest malformato |
| `InvalidSourceHash(Text)` | Digest del sorgente malformato |
| `HashMismatch { public expected, public computed }` | Il digest ricalcolato o fornito non corrisponde alla busta |
| `SignatureFailed(Ed25519Error)` | Errore di firma Ed25519 sottostante |
| `VerificationFailed` | Verifica crittografica Ed25519 fallita |
| `EncodingError(Text)` | Errore di codifica della busta |

### Funzioni {#functions}

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Calcola entrambi i digest SHA-256, firma la loro concatenazione a 64 byte e applica il timestamp `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Ricalcola indipendentemente entrambi i digest, verifica `HashMismatch`, decodifica chiave/firma esadecimali ed esegue la verifica rigorosa Ed25519 |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Verifica la busta rispetto a digest a 32 byte forniti dal chiamante senza rieseguire l'hash dei byte in ingresso |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Restituisce l'esatto payload concatenato dei digest a 64 byte firmato da `sign_cog` |

I chiamanti devono verificare indipendentemente l'affidabilità dell'editore confrontando `sig.public_key()` con una chiave dell'editore fissata o attendibile insieme alla verifica crittografica. Queste buste della libreria sono distinte dal [protocollo di pubblicazione dei sorgenti](../tooling/cog-packages.md#source-archive).

Sorgente: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Risoluzione delle dipendenze (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` implementa un risolutore asincrono di vincoli PubGrub: algebra insiemistica canonica degli intervalli di versioni, termini positivi/negativi, derivazione delle incompatibilità guidata dai conflitti con backjumping e spiegazioni strutturate dei conflitti.

### Tipi fondamentali e protocollo {#core-types-and-protocol}

| Tipo | Forma / Varianti | Ruolo |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Identificatore opaco di pacchetto (semplice o `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Estremo di intervallo |
| `Interval` | `{ lo: Bound, hi: Bound }` | Singolo intervallo contiguo di versioni |
| `VersionRange` | `{ public intervals: List<Interval> }` | Lista canonica ordinata di intervalli disgiunti e non adiacenti |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(campi privati)* | Vincolo positivo (deve stare in `range`) o negativo (deve stare fuori da `range`) |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(campi delle varianti privati)* | Nodo dell'albero di derivazione per spiegazioni leggibili dei conflitti |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(campi privati)* | Clausola di conflitto (congiunzione di termini che non possono valere simultaneamente) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(campi delle varianti privati)* | Voce nello stack della soluzione parziale |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(campi privati)* | Registro corrente delle decisioni del risolutore e delle derivazioni propagate per unità |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, costruttore `Dependency.new(package, constraint)`) | Singolo arco di dipendenza restituito da un provider |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Risposta del provider per `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | Fallimento del provider esposto dentro `ResolveError.Provider` |
| `DependencyProvider` | Protocollo: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, predefinito `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), predefinito `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (massima consentita) | Confine tra la logica pura del risolutore e gli indici/cache dei pacchetti |
| `Lockfile` | Metodi di accesso `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | Mappa transitiva risolta pacchetto-versione (esclusa la radice) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Grafo delle dipendenze insoddisfacibile o fallimento del provider |

### Funzioni di algebra e del risolutore {#algebra-and-solver-functions}

| Gruppo | Funzioni |
| --- | --- |
| Costruttori di intervalli | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Predicati e op su intervalli | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Termini | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Incompatibilità | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Soluzioni parziali | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Risolutore principale | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` accetta per valore il catalogo del provider (le liste non ordinate e i duplicati vengono normalizzati) e produce un intervallo singleton per ciascuna precedenza distinta accettata da `matches_default`, preservando le regole delle prerelease per ciascun ramo.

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

`Dependency` trasporta solo un nome di pacchetto e un `VersionRange`: l'unificazione delle feature e il filtraggio delle dipendenze di sviluppo devono essere applicati dal chiamante prima di generare gli archi, e `Lockfile` non scarica né verifica i byte dell'archivio.

Sorgente: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (riesportazioni di sintesi dei sottomoduli verificati) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) e [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — costanti del formato binario, flag e `IoFailure`/`io_error_kind` coperti; decodifica completa di `.vbca` `read_header` sotto l'interprete tracciata separatamente |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution` e `Dependency` coperti; ciclo asincrono `resolve()` sotto l'interprete tracciato separatamente |

## Confini di integrazione {#integration-boundaries}

Usa il [riferimento al manifest host](../reference/verum-toml.md) e i [comandi dei pacchetti](../tooling/cog-packages.md) quando operi con la CLI `verum`. Usa `core.cog` quando costruisci strumenti nativi in Verum, registri o validatori. Il superamento dei controlli unitari su un singolo parser, lettore di archivi, helper di firma o risolutore non dimostra un flusso di lavoro completo end-to-end di pubblicazione, installazione e compilazione.

## Vedi anche {#see-also}

- [Riferimento al manifest cog (`verum.toml`)](../reference/verum-toml.md) — schema del manifest della CLI host.
- [Pacchetti cog](../tooling/cog-packages.md) — flusso di lavoro di pubblicazione e installazione tramite CLI.
- [`core.configuration`](./configuration.md) — `ConfigValue` e adattatore TOML usati da `core.cog.manifest`.
- [`core.security`](./security.md) — primitive Ed25519 usate da `core.cog.sign`.
- [`core.hash`](./hash.md) — hashing SHA-256 usato da `core.cog.archive` e `core.cog.sign`.
