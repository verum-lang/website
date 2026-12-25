---
sidebar_position: 9
title: cog
description: "API della libreria Verum per manifest, ispezione di archivi compilati, firme e risoluzione delle dipendenze."
status: regression-only
locale: "it"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/it/docs/stdlib/cog"
---

# `core.cog` — Sottosistema di strumenti per cog {#core-cog-cog-tooling-subsystem}

`core.cog` fornisce API della libreria Verum per il parsing dei manifest, l'ispezione
di archivi compilati `.vbca`, la firma dei byte di manifest e sorgenti e la risoluzione
delle dipendenze.

La CLI dei pacchetti host utilizza implementazioni Rust in
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
Pubblica tarball sorgente tramite il
[flusso di lavoro dei pacchetti](/it/docs/tooling/cog-packages). Queste API di libreria
hanno schemi e limiti di integrazione separati; la loro presenza non implica che un
comando CLI o un servizio di registro le utilizzi.

## Struttura {#layout}

| File | Contenuto |
|---|---|
| `mod.vr` | riesportazioni |
| `manifest.vr` | parser e formattatore `CogManifest` |
| `archive.vr` | ispezione di intestazione `.vbca`, indice dei moduli e payload |
| `sign.vr` | firme Ed25519 sugli hash di manifest e sorgenti |
| `resolve.vr` | risoluzione delle dipendenze in stile Pubgrub |

## Manifest {#manifest}

La tabella di identità è `[cog]`, non `[package]`, e le dipendenze sono una
MAPPA dal nome alla specifica anziché una lista che trasporta il proprio nome. Non
esiste alcun campo `build`, `publish` o `workspace`.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // la tabella `[cog]`
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // sezione libera `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // espressione SPDX
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // es. "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// Il nome è la CHIAVE DELLA MAPPA, quindi la specifica non lo ripete, e il
// vincolo di versione è facoltativo perché una sorgente path/git/workspace
// trasporta implicitamente la propria versione.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` esegue il parsing TOML in `Result<CogManifest, ManifestError>`;
`parse_value(&value)` accetta un `ConfigValue` esistente. `format_text(&manifest)`
restituisce `Result<Text, ManifestError>`, e `format_value(&manifest)` produce un
`ConfigValue`. I campi obbligatori mancanti restituiscono `ManifestError.MissingField`.
`default_features` viene popolato dalla chiave `"default"` all'interno di `[features]`,
valori `[language].profile` omessi o non riconosciuti assumono il valore predefinito
`LanguageProfile.Application`, e `is_valid_cog_name(&name)` verifica esplicitamente la
sintassi di `CogName` (`parse_text` non la esegue sui nomi analizzati).

La libreria legge `[dev-dependencies]` e `[build-dependencies]`, mentre il
[manifest della CLI host](/it/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
utilizza i trattini bassi. La libreria rappresenta inoltre sorgenti di registro e di
workspace per singola dipendenza che il parser delle dipendenze della CLI rifiuta.
Trattali come schemi separati quando costruisci strumenti; convertire tra essi richiede
la validazione esplicita di ogni campo.

Sorgente: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Formato archivio (`.vbca`) {#archive-format-vbca}

L'intestazione little-endian a 32 byte contiene il magic `VBCA`, versione maggiore
e minore, flag, conteggio dei moduli, offset dell'indice e dimensione dell'indice. La
versione 1.0 memorizza i payload dei moduli tra l'intestazione e l'indice. I writer
1.0 più vecchi lasciavano la dimensione dell'indice a zero. I lettori possono determinarne
l'estensione dalla lunghezza del file.

Ogni voce dell'indice contiene un nome UTF-8 preceduto dalla propria lunghezza in byte a 32 bit,
tre campi unsigned a 64 bit (offset del payload, dimensione memorizzata e hash del contenuto)
e un conteggio delle dipendenze a 32 bit seguito da indici di modulo a 32 bit.
Il writer calcola l'hash del modulo dai primi otto byte del digest BLAKE3
del modulo originale, interpretati come `UInt64` little-endian.

| Flag dell'intestazione | Valore |
| --- | --- |
| Libreria standard | 0x01 |
| Payload compressi | 0x02 |
| Informazioni di debug | 0x04 |
| Source map | 0x08 |
| Nomi dei campi rimossi | 0x10 |
| Nomi delle varianti rimossi | 0x20 |
| Vincoli rimossi | 0x40 |
| Dettagli dei protocolli rimossi | 0x80 |

`read_header(&bytes)` restituisce `Result<ArchiveHeader, ArchiveError>`.
`read_archive_bytes(&bytes)` valida l'indice, inclusi nomi UTF-8,
nomi duplicati, indici di dipendenza e limiti del payload, restituendo
`Result<CogArchive, ArchiveError>`. Il `CogArchive` risultante espone
`header()` e `sha256()`, l'SHA-256 esadecimale minuscolo dell'intero input.
`find_module` restituisce `Maybe<&ModuleEntry>`, e `module_bytes` restituisce
`Maybe<&List<Byte>>` prendendo in prestito i byte memorizzati, incluso il prefisso di
compressione in un archivio compresso. `total_payload_size` somma le dimensioni memorizzate.
Gli helper dei flag di intestazione `is_stdlib`, `is_compressed`, `has_debug_info`,
`has_source_map` e `is_stripped` ispezionano `ArchiveHeader.flags`.

`dependency_graph` mappa i nomi dei moduli sui nomi delle rispettive dipendenze.
`topological_order` restituisce `Result<List<Text>, Text>` in ordine dipendenze-prima
e segnala eventuali cicli. La funzione asincrona `read_archive(&path)` legge tramite
`core.io.file.read_async`. Gli errori sui file trasportano il `StreamError` originale in
`ArchiveError.IoFailure`, così i chiamanti possono ispezionarne `kind()`.

[Lettore Verum](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
e [writer dell'archivio](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Firma Ed25519 {#ed25519-signing}

Il modulo di firma accetta separatamente i byte JSON canonici del manifest e i byte
dell'archivio sorgente:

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

`CogSignature` trasporta `public_key`, `signature`, `manifest_sha256`,
`source_sha256` e `signed_at`. Il messaggio firmato è la concatenazione dei
due digest SHA-256 grezzi, con il digest del manifest per primo. Il chiamante fornisce la
rappresentazione JSON canonica; la funzione di firma non canonicalizza il JSON.
Il timestamp è registrato nella busta e non fa parte del messaggio firmato.

`verify_cog` ricalcola entrambi i digest, li confronta con la busta e verifica
la firma usando la relativa chiave pubblica. Il chiamante deve stabilire separatamente
che tale chiave appartenga a un editore autorizzato.
`verify_cog_precomputed_hashes` accetta due digest `&[Byte; 32]` esistenti e
salta l'hashing dei byte di input; il chiamante è responsabile della provenienza di tali digest.
`signing_message` calcola e restituisce il payload del digest concatenato a 64 byte
firmato da `sign_cog`.

Queste firme della libreria non sono accettate dal
[protocollo di pubblicazione dei sorgenti](/it/docs/tooling/cog-packages#source-archive).

Sorgente: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Risoluzione delle dipendenze {#dependency-resolution}

La risoluzione è asincrona e ottiene le informazioni sui pacchetti da un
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

Il provider implementa `list_versions` e `get_dependencies`. Può anche
controllare la priorità dei pacchetti e la scelta delle versioni. Il risolutore utilizza
intervalli di versioni, propagazione dei vincoli e spiegazioni dei conflitti per selezionare
versioni concrete. Non scarica né autentica i byte dell'archivio.

`range_from_constraint(&requirement, available)` accetta per valore il catalogo del provider. Restituisce un intervallo singleton per ciascuna precedenza di versione distinta accettata da `matches_default`. Il catalogo può essere non ordinato e contenere duplicati. Per un requisito come `1.2.*`, un catalogo contenente soltanto `1.2.1` e `1.2.3` produce quei due punti. Una release successiva di `1.2.2` diventa selezionabile quando il chiamante valuta il requisito rispetto al catalogo aggiornato. L'ammissione delle prerelease segue ciascuna alternativa nel requisito analizzato.

Il suo record `Dependency` contiene solo un pacchetto e un intervallo di versioni. L'attivazione
delle feature e la politica delle dipendenze di sviluppo devono essere gestite prima di produrre
tali archi; non sono rappresentate nel `Lockfile` restituito. Questo valore della libreria
differisce inoltre dallo schema del lockfile su disco della CLI host.

Sorgente: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Stato {#status}

| File | Stato |
|---|---|
| `mod.vr` | **non documentato** — riesportazioni — nessuna suite di conformità ancora |
| `manifest.vr` | **solo regressione** — parsing e formattazione dei manifest — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **non verificato** — lettura degli archivi — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **non verificato** — firma + verifica Ed25519 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **non verificato** — risoluzione guidata dal provider; la politica di feature e archi di sviluppo è responsabilità del chiamante — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Confini di integrazione {#integration-boundaries}

Usa il [riferimento al manifest host](/it/docs/reference/verum-toml) e i
[comandi dei pacchetti](/it/docs/tooling/cog-packages) quando lavori con la CLI.
Usa i tipi e le dichiarazioni sorgente di questa libreria quando implementi strumenti Verum.
Un parser, lettore di archivi, risolutore o helper di firma che superi i propri controlli
non dimostra un flusso di lavoro completo di pubblicazione, installazione e compilazione.
