---
sidebar_position: 1
title: "Présentation de la bibliothèque standard"
description: "Une bibliothèque standard Verum cohérente — 53 modules de base organisés en une hiérarchie de dépendances à 9 anneaux, index rapide des tâches, types sémantiques et disponibilité selon les profils d’exécution."
locale: "fr"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/fr/docs/stdlib/overview"
---

# Présentation de la bibliothèque standard {#standard-library-overview}

Verum fournit **une seule** bibliothèque standard — **`core`** — écrite en Verum et compilée dans une archive VBC (Verum Bytecode) précompilée embarquée (`runtime.vbca`). Il n’existe **aucune séparation `core` vs `std`** : le vocabulaire fondamental (`Maybe`, `Result`, `List`, `Text`), les interfaces système directes avec l’OS, la concurrence structurée, le réseau, les bases de données, la cryptographie, les mathématiques en Verum pur (remplaçant la `libm` de la libc) et les primitives de vérification résident tous sous `core/`.

Plutôt que de scinder les bibliothèques selon une frontière d’allocateur, Verum organise les capacités via des profils `@cfg(runtime = "...")` (`full`, `single_thread`, `no_async`, `no_heap`, `embedded` et `no_runtime` (`"none"`)) et charge paresseusement les modules depuis `runtime.vbca` par atteignabilité à partir de votre graphe `mount`.

## Démarrage rapide {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // Le vocabulaire du langage (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // est disponible automatiquement via core.prelude ; `print` est une primitive intégrée du compilateur.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Je veux… — Index rapide des tâches {#i-want-to-quick-task-index}

| Tâche | Commencer ici |
| --- | --- |
| Utiliser `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, tentatives de reprise, semver ou globs | [`core.base`](/fr/docs/stdlib/base) |
| Manipuler `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, caches LRU ou graphes | [`core.collections`](/fr/docs/stdlib/collections) |
| Traiter du `Text` UTF-8, du formatage, des regex ou des nombres exacts `Decimal` / `BigInt` | [`core.text`](/fr/docs/stdlib/text), [`core.text.numeric.decimal`](/fr/docs/stdlib/decimal) |
| Lire/écrire des fichiers, manipuler des chemins, utiliser stdio ou lancer des processus enfants | [`core.io`](/fr/docs/stdlib/io) |
| Mesurer `Duration`, `Instant` monotone ou l’horloge système `SystemTime` | [`core.time`](/fr/docs/stdlib/time) |
| Écrire de la concurrence structurée (`Future`, tâches, pépinières, canaux, `select`, minuteurs, générateurs) | [`core.async`](/fr/docs/stdlib/async) |
| Synchroniser des fils d’exécution (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/fr/docs/stdlib/sync) |
| Configurer des exécuteurs, pools de threads, allocateurs sur pile/arène ou arbres de supervision OTP | [`core.runtime`](/fr/docs/stdlib/runtime) |
| Injecter des services d’exécution (`context`, `provide`, `using [...]`, portées, fournisseurs) | [`core.context`](/fr/docs/stdlib/context) |
| Construire un serveur HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket ou REST (Weft) | [`core.net`](/fr/docs/stdlib/net), [`core.net.weft`](/fr/docs/stdlib/net/weft/overview), [`core.net.http2`](/fr/docs/stdlib/http2), [`QUIC & HTTP/3`](/fr/docs/stdlib/quic-http3) |
| Analyser JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf ou une configuration TOML/YAML/INI | [`core.encoding`](/fr/docs/stdlib/encoding), [`core.configuration`](/fr/docs/stdlib/configuration), [`core.protobuf`](/fr/docs/stdlib/protobuf) |
| Interroger SQLite (moteur purement Verum), PostgreSQL ou MySQL avec des transactions affines | [`core.database`](/fr/docs/stdlib/database), [`postgres`](/fr/docs/stdlib/database-postgres), [`mysql`](/fr/docs/stdlib/database-mysql) |
| Se connecter à Redis, à un stockage objet compatible S3, à des caches ou à MeiliSearch | [`core.redis`](/fr/docs/stdlib/redis), [`core.storage`](/fr/docs/stdlib/storage), [`core.cache`](/fr/docs/stdlib/cache), [`core.search`](/fr/docs/stdlib/search) |
| Compresser des données (`gzip`, `zstd`, `brotli`, `lz4`) ou lire/écrire des archives `tar` / `zip` | [`core.compress`](/fr/docs/stdlib/compress), [`core.archive`](/fr/docs/stdlib/archive) |
| Calculer des hachages, MAC, valeurs aléatoires sécurisées/déterministes ou comparaisons en temps constant | [`core.hash`](/fr/docs/stdlib/hash), [`core.mac`](/fr/docs/stdlib/mac), [`core.random`](/fr/docs/stdlib/random), [`core.subtle`](/fr/docs/stdlib/subtle) |
| Chiffrer, signer (Ed25519/RSA), vérifier X.509/JWT/OIDC/TUF/Sigstore ou récupérer des secrets | [`core.security`](/fr/docs/stdlib/security), [`présentation sécurité`](/fr/docs/stdlib/security/overview) |
| Construire des outils CLI, pipelines shell (`sh#"..."`) ou interfaces terminal interactives | [`core.cli`](/fr/docs/stdlib/cli), [`core.shell`](/fr/docs/stdlib/shell), [`core.term`](/fr/docs/stdlib/term) |
| Émettre des traces OpenTelemetry, des métriques Prometheus, gérer les signaux Unix ou inspecter les vidages de panique | [`core.tracing`](/fr/docs/stdlib/tracing), [`core.metrics`](/fr/docs/stdlib/metrics), [`core.signal`](/fr/docs/stdlib/signal), [`core.diagnostics`](/fr/docs/stdlib/diagnostics) |
| Calculer de l’algèbre linéaire, différentiation automatique, tenseurs, SIMD portable ou arithmétique monétaire ISO 4217 exacte | [`core.math`](/fr/docs/stdlib/math), [`core.simd`](/fr/docs/stdlib/simd), [`core.money`](/fr/docs/stdlib/money) |
| Générer des identifiants UUID/ULID/NanoID/Snowflake, embarquer des scripts Verum ou inspecter des cogs `.vbca` | [`core.id`](/fr/docs/stdlib/id), [`core.script`](/fr/docs/stdlib/script), [`core.cog`](/fr/docs/stdlib/cog) |
| Écrire des métaprogrammes à la compilation, preuves formelles, API de vérification ou contrôles ATS-V | [`core.meta`](/fr/docs/stdlib/meta), [`core.proof`](/fr/docs/stdlib/proof), [`core.verify`](/fr/docs/stdlib/verify), [`core.architecture`](/fr/docs/stdlib/architecture) |

## Modules de premier niveau {#top-level-modules}

`core/` publie **53 modules de premier niveau** (51 répertoires de modules plus `core/diagnostics.vr` et `core/signal.vr`), regroupés ci-dessous en 12 domaines.

### 1. Vocabulaire fondamental et mémoire {#1-core-vocabulary-memory}

| Module | Rôle |
| --- | --- |
| [`core.base`](/fr/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, protocoles d’opérateurs et de capacités, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/fr/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/fr/docs/stdlib/text) | `Text` UTF-8, `Char`, `TextBuilder`, formatage, `Regex` purement Verum, littéraux étiquetés, pliage de casse, numériques exacts ([`Decimal`](/fr/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/fr/docs/stdlib/mem) | Allocateur CBGR (références générationnelles à capacités), `AllocationHeader` de 32 octets, `ThinRef`/`FatRef`, capacités, époques, pointeurs de danger (*hazard pointers*), arènes |
| [`core.intrinsics`](/fr/docs/stdlib/intrinsics) | Intrinsèques du compilateur : arithmétique, opérations bit à bit, flottants, mémoire, atomiques, SIMD, exécution et opérations bas niveau spécifiques à l’architecture `@llvm_only` |

### 2. Système, E/S et temps {#2-system-i-o-time}

| Module | Rôle |
| --- | --- |
| [`core.sys`](/fr/docs/stdlib/sys) | Amorçage noyau V-LLSI : appels système directs de l’OS (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, interruptions, `embedded`/`no_runtime` |
| [`core.io`](/fr/docs/stdlib/io) | Protocoles `Read`/`Write`/`BufRead`, `File`, `Path`, opérations sur le système de fichiers, stdio, processus enfants |
| [`core.time`](/fr/docs/stdlib/time) | `Duration`, `Instant` monotone, horloge système `SystemTime` |
| [`core.signal`](/fr/docs/stdlib/signal) | Abonnements asynchrones aux signaux Unix (`linux` / `macos`) (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Concurrence, environnement d’exécution et contextes {#3-concurrency-runtime-contexts}

| Module | Rôle |
| --- | --- |
| [`core.sync`](/fr/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/fr/docs/stdlib/async) | `Future`, `Task`, pépinières structurées, canaux, `select`, `join`, intervalles/minuteurs asynchrones, générateurs, annulation |
| [`core.runtime`](/fr/docs/stdlib/runtime) | Profils d’exécution modulaires, exécuteur à vol de travail, threads OS et pool de threads, `ExecutionEnv`, stratégies de reprise, arbres de supervision OTP, allocateurs sur pile/arène |
| [`core.context`](/fr/docs/stdlib/context) | Injection de dépendances à l’exécution soutenant `context`, `provide` et `using [...]` : portées, fournisseurs, erreurs de contexte, contrats de services standard |

### 4. Réseau et maillage de services {#4-networking-service-mesh}

| Module | Rôle |
| --- | --- |
| [`core.net`](/fr/docs/stdlib/net) | Adresses IP/CIDR, DNS, sockets TCP/UDP/Unix, TLS 1.3, HTTP/1.1, [HTTP/2](/fr/docs/stdlib/http2), [QUIC & HTTP/3](/fr/docs/stdlib/quic-http3), WebSocket, [proxy](/fr/docs/stdlib/proxy), framework serveur [Weft](/fr/docs/stdlib/net/weft/overview) |
| [`core.mesh`](/fr/docs/stdlib/mesh) | Intégration de maillage de services sans proxy : client Envoy xDS v3 (ADS) et client/CRD Kubernetes Gateway API v1 |

### 5. Formats de données, compression et configuration {#5-data-formats-compression-configuration}

| Module | Rôle |
| --- | --- |
| [`core.encoding`](/fr/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/fr/docs/stdlib/protobuf) | Codec de format filaire Protocol Buffers et lecteur en flux continu |
| [`core.compress`](/fr/docs/stdlib/compress) | `Codec` unifié sur gzip, deflate, zlib, brotli, zstd et lz4 |
| [`core.archive`](/fr/docs/stdlib/archive) | Formats de conteneurs (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`) composables au-dessus de `core.compress` |
| [`core.configuration`](/fr/docs/stdlib/configuration) | Arbre `ConfigValue` universel à travers TOML, YAML, JSON, INI et sources d’environnement avec conversion inter-formats et `LossPolicy` |

### 6. Bases de données, mise en cache et stockage {#6-databases-caching-storage}

| Module | Rôle |
| --- | --- |
| [`core.database`](/fr/docs/stdlib/database) | Framework client Spindle DB : moteur SQLite purement Verum, adaptateurs [PostgreSQL](/fr/docs/stdlib/database-postgres) et [MySQL](/fr/docs/stdlib/database-mysql) avec `Transaction` affine, sauvegarde en ligne, hooks, E/S BLOB, `LISTEN/NOTIFY` et `COPY` |
| [`core.redis`](/fr/docs/stdlib/redis) | Client RESP3, commandes typées, pub/sub, flux, transactions et scripts Lua |
| [`core.cache`](/fr/docs/stdlib/cache) | Protocole abstrait `CacheBackend` avec adaptateurs mémoire, Redis et multi-niveaux |
| [`core.storage`](/fr/docs/stdlib/storage) | Protocole abstrait `ObjectStore` avec `MemoryObjectStore` thread-safe et adaptateur compatible S3 (SigV4) |
| [`core.search`](/fr/docs/stdlib/search) | Protocole abstrait `SearchIndex` avec algèbre de requêtes à facettes, `MemorySearchIndex` thread-safe et adaptateur Meilisearch |
| [`core.money`](/fr/docs/stdlib/money) | Descripteurs `Currency` ISO 4217, arithmétique `Money` exacte en unités mineures et répartition équitable |

### 7. Cryptographie, sécurité et identité {#7-cryptography-security-identity}

| Module | Rôle |
| --- | --- |
| [`core.hash`](/fr/docs/stdlib/hash) | Empreintes regroupées par garantie : `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/fr/docs/stdlib/mac) | Authentification de messages à clé : HMAC-SHA-1/256/384/512 et Poly1305 avec vérification en temps constant |
| [`core.random`](/fr/docs/stdlib/random) | `secure` (CSPRNG de la plateforme) vs `deterministic` (PRNG et distributions reproductibles) |
| [`core.subtle`](/fr/docs/stdlib/subtle) | Comparaison en temps constant et mise à zéro résistante aux optimisations |
| [`core.id`](/fr/docs/stdlib/id) | Identifiants uniques : UUID, ULID, NanoID, Snowflake |
| [`core.security`](/fr/docs/stdlib/security) | Suite de sécurité consolidée ([présentation](/fr/docs/stdlib/security/overview)) : KDF (HKDF, PBKDF2), chiffrements symétriques (AES, ChaCha20), AEAD (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, post-quantique (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/journaux de transparence, identité de charge de travail SPIFFE, gestionnaires de secrets (Vault, AWS, GCP), étiquettes de flux d’information, régions mémoire et capacités d’exécution |

### 8. Observabilité et diagnostics {#8-observability-diagnostics}

| Module | Rôle |
| --- | --- |
| [`core.tracing`](/fr/docs/stdlib/tracing) | `TraceId`/`SpanId` compatibles OpenTelemetry, `Span`, échantillonneurs, processeurs, exportateurs et propagation W3C Trace Context |
| [`core.metrics`](/fr/docs/stdlib/metrics) | `Counter`, `UpDownCounter`, `Gauge`, `Histogram` sans verrou, `Registry` à cardinalité bornée, compteurs EWMA et format texte Prometheus |
| [`core.diagnostics`](/fr/docs/stdlib/diagnostics) | Façade d’introspection en lecture seule à l’exécution : `PanicReport`, `MemHeaderView`, `CallFrame`, anneau d’audit des capacités CBGR (`CapEvent`) et `TaskInfo` asynchrone |

### 9. CLI, shell et interface terminal {#9-cli-shell-terminal-ui}

| Module | Rôle |
| --- | --- |
| [`core.cli`](/fr/docs/stdlib/cli) | Analyse déclarative d’argv, arguments à types de raffinement, `AppBuilder`, aide adaptative, complétions shell/pages de manuel, codes `sysexits` |
| [`core.shell`](/fr/docs/stdlib/shell) | Littéraux étiquetés `sh#"..."`, échappement sûr, pipelines en flux continu typés, DSL de commandes Git et Docker, gestion gardée des signaux |
| [`core.term`](/fr/docs/stdlib/term) | Framework TUI à 7 couches : E/S brutes (`termios`/`wincon`), événements, styles, rendu par cellules, moteur de mise en page, widgets, applications en architecture Elm |

### 10. Mathématiques et calcul vectoriel {#10-math-vector-compute}

| Module | Rôle |
| --- | --- |
| [`core.math`](/fr/docs/stdlib/math) | Mathématiques purement Verum (remplacement de `libm`), fonctions élémentaires/spéciales, algèbre linéaire, différentiation automatique, EDO, optimisation, tenseurs, réseaux de neurones, HoTT/théorie des types cubique et cadres formels |
| [`core.simd`](/fr/docs/stdlib/simd) | Types et opérations SIMD portables : `Vec<T, N>`, `Mask<N>`, gather/scatter, réductions, permutations |

### 11. Métaprogrammation, outillage et vérification {#11-metaprogramming-tooling-verification}

| Module | Rôle |
| --- | --- |
| [`core.meta`](/fr/docs/stdlib/meta) | Programmation à la compilation : `TokenStream`, réflexion AST, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/fr/docs/stdlib/cog) | Outillage de paquets : `CogManifest` typé, lecteur d’archives `.vbca`, enveloppes de signature Ed25519, résolveur de dépendances |
| [`core.script`](/fr/docs/stdlib/script) | Scripts embarqués : compiler et exécuter des scripts Verum en processus sur l’interpréteur VBC |
| [`core.proof`](/fr/docs/stdlib/proof) | Code porteur de preuve, pont vers le noyau, protocole de réflexion et briques de tactiques |
| [`core.verify`](/fr/docs/stdlib/verify) | API de vérification de première classe : niveaux de vérification, tentatives de preuve, certificats, contrôles de cohérence |
| [`core.architecture`](/fr/docs/stdlib/architecture) | Système de types architecturaux (ATS-V) : vocabulaire `@arch_module` (`Foundation`, `MsfsStratum`, `Lifecycle`), types canoniques, catalogue d’anti-modèles, MTAC |

### 12. Sémantique formelle et fondations en théorie des types {#12-formal-semantics-type-theory-foundations}

| Module | Rôle |
| --- | --- |
| [`core.types`](/fr/docs/stdlib/types) | Sortes polymorphes, théorie des types quantitative (QTT) et théorie des types à deux niveaux (2LTT) |
| [`core.logic`](/fr/docs/stdlib/logic) | Noyaux de logique modale (Kripke), de logique linéaire et de logique de séparation |
| [`core.concurrency`](/fr/docs/stdlib/concurrency) | Modèles de concurrence typés : processus π-calcul et types de session |
| [`core.control`](/fr/docs/stdlib/control) | Continuations délimitées (`shift` / `reset`) |
| [`core.eval`](/fr/docs/stdlib/eval) | Algèbre de termes Call-by-Push-Value (CBPV) |
| [`core.action`](/fr/docs/stdlib/action) | Dualité actique/ontique : articulations, énonciations (*enactments*), ε-primitives, monades computationnelles, desseins ludiques, cohérence de jauge |
| [`core.theory_interop`](/fr/docs/stdlib/theory-interop) | Registre de théories, traduction par extension de Kan, audit de cohérence de descente et protocole d’échange JSON-RPC |

:::info{title="À propos de core.prelude et core/target"}
- **`core.prelude`** est défini en ligne dans `core/mod.vr` et importé automatiquement dans chaque module Verum (sauf suppression avec `@no_implicit_prelude`). Il obéit à une **loi stricte d’inclusion du langage** : il ne réexporte que ce dont la grammaire, le vérificateur de types et `@derive(...)` ont besoin (`Maybe`, `Result`, `Ordering`, protocoles/opérateurs/erreurs fondamentaux, le modèle `Iterator` et les constructeurs d’intervalles, les assistants `panic`/`assert`, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, méthodes primitives, coercitions, `Text`, `format_debug`/`format_debug_text`, ainsi que `List`/`Map`/`Set` directement depuis leurs modules de définition de l’Anneau 0). `print` est une primitive intégrée du compilateur plutôt qu’une réexportation du prélude, et les bibliothèques telles que `io`, `sync`, `time`, `math` et les services `context` standard sont toujours montées explicitement.
- **`target`** est assigné à l’Anneau 1 dans `core/rings.toml` pour les descripteurs de cibles de plateforme, tandis que le répertoire sur disque `core/target/` contient des artefacts locaux de compilation et d’audit plutôt qu’un module de premier niveau publié de la bibliothèque standard.
:::

## Architecture en couches {#layered-architecture}

La hiérarchie de dépendances de la bibliothèque standard est constituée de **données déclaratives, appliquées à chaque pull request**. `core/rings.toml` assigne chaque module (et sous-module raffiné) à l’un des **9 anneaux** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`), et `scripts/ci/check_core_rings.py` vérifie le graphe `mount` réel par rapport à ce fichier :

```sh
python3 scripts/ci/check_core_rings.py
```

Un montage racine (`mount core.*;`) compte comme dépendant de toute la surface réexportée dans `core/mod.vr`. Les anneaux inférieurs utilisent des montages sélectifs vers les modules de définition afin de ne jamais créer d’arêtes ascendantes.

| Anneau | Nom de couche | Membres (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(cohésif)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(cohésif)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (y compris `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**La loi des anneaux :** un module de l’anneau *N* ne peut dépendre que d’anneaux strictement inférieurs à *N*. Deux anneaux sont marqués *cohésifs* car les dépendances mutuelles en leur sein sont intrinsèques et non accidentelles : dans l’Anneau 0, `Maybe` ↔ `Result` et `base` ↔ `intrinsics` / `collections.list` forment un unique vocabulaire de langage indissociable ; dans l’Anneau 1, `sync.atomic` basé sur futex appelle `sys` tandis que l’initialisation de `sys` utilise des atomiques, et `intrinsics.lowlevel` lit les tables de capacités CPU de `sys` tandis que `sys` s’appuie sur les intrinsèques.

**Le placement suit les arêtes de dépendance réelles, et non le thème :**

- **Vocabulaire du langage dans l’Anneau 0 :** `collections.{list, map, set, slice}` et `text.{text, char, binary64}` siègent dans l’Anneau 0 parce que `base` et le prélude dépendent directement d’eux, tandis que le reste de `collections` (arbres B, deques, caches LRU, filtres de Bloom) et `text` (regex, formateurs) restent dans l’Anneau 2.
- **Contrats sans dépendances dans l’Anneau 0.5 :** `context.random` et `base.serde` déclarent des protocoles et des signatures `context` sur des types de l’Anneau 0 uniquement, permettant aux modules de mathématiques et d’encodage de l’Anneau 2 de les référencer sans dépendre vers le haut des services de l’Anneau 3.
- **Frontière de plateforme dans l’Anneau 1 :** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, le `simd` portable, `net.addr` au niveau valeur et `base.env` forment la frontière de l’OS et du matériel ; les modules de plus haut niveau `simd.bytes` (balayage d’octets), `net.url` et `sys.interrupt` siègent dans l’Anneau 2, et `sys.signal` siège dans l’Anneau 3.
- **Primitives d’octets dans l’Anneau 1.5 :** empreintes, MAC, entropie, opérations en temps constant, courbes, KDF (`hkdf`, `pbkdf2`), chiffrements et AEAD siègent sous l’Anneau 2 et l’Anneau 5 afin que `collections`, `encoding`, `cog` et TLS/QUIC ne dépendent jamais vers le haut de toute la pile `security`.
- **Services d’exécution dans l’Anneau 3 :** `runtime.thread`, `runtime.pool`, `signal` et `sys.signal` siègent dans l’Anneau 3 aux côtés de `async` et `runtime`, tandis que les moitiés clientes réseau (`sigstore`, `tuf`, `oidc`, `secrets`, clients de révocation `x509`, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) siègent dans l’Anneau 5.5 au-dessus de `net`.

Pour la loi complète des anneaux, les exceptions déclarées et les règles d’application en CI, consultez l’[architecture en anneaux de la bibliothèque standard](/fr/docs/architecture/stdlib-ring-architecture).

## Types sémantiquement honnêtes — l’aide-mémoire {#semantic-honest-types-the-cheat-sheet}

| Utilisez ceci | Pas cela (dans d’autres langages) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (comptage de références atomique ; suivi par CBGR) |
| `Cow<T>` | `Cow<T>` (emprunt copy-on-write, possédé à la mutation) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Conventions de nommage {#naming-conventions}

- **Types :** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Protocoles :** `UpperCamelCase`, à forme de verbe ou de capacité (`Clone`, `Display`, `Iterator`, `Read`).
- **Fonctions et méthodes :** `snake_case`.
- **Constantes :** `UPPER_SNAKE_CASE`.
- **Modules :** `lower_snake_case`.

## Environnement d’exécution et dépendances étrangères {#zero-ffi}

La bibliothèque standard est écrite en Verum, et ses intrinsèques VBC (Verum Bytecode) s’abaissent vers des gestionnaires de l’interpréteur (Niveau 0) ou vers du code natif cible (Niveau 1). Les programmes AOT générés ciblent directement les interfaces de l’OS sans dépendance à la libc en dehors de l’ABI documentée `libSystem` de macOS : appels système directs sous Linux et FreeBSD, `libSystem.B.dylib` sous macOS, et `kernel32.dll` + `ntdll.dll` sous Windows. Certains chemins d’exécution émis présentent encore des violations enregistrées de cette frontière. La CLI et l’interpréteur hôtes peuvent lier les bibliothèques de base de l’OS tout en restant autonomes sur un OS pris en charge propre sans installations tierces supplémentaires.

Consultez l’[architecture sans libc en AOT](/fr/docs/architecture/no-libc-architecture) et les [exigences de compilation croisée](/fr/docs/tooling/build-system#cross-compilation) pour le contrat complet de frontière.

## Disponibilité à l’exécution et réserves par plateforme {#tier-specific-availability}

L’ensemble des **53 modules de premier niveau** se compile proprement dans l’archive `runtime.vbca` embarquée. La disponibilité de chaque sous-module à l’exécution dépend des portes OS/architecture cibles, des profils d’exécution et de la couverture actuelle des liaisons d’exécution.

### Profils d’exécution (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

La bibliothèque standard est organisée autour de six profils d’exécution :

| Profil | Exécuteur asynchrone | Tas | Threads | Cible typique |
| --- | --- | --- | --- | --- |
| `full` | Vol de travail | Allocateur système | Threads OS | Serveurs, CLI, applications de bureau |
| `single_thread` | Coopératif | Allocateur système | Fil unique | WASM, hôtes monocœurs |
| `no_async` | Aucun (E/S bloquantes) | Allocateur système | Threads OS | Outils batch synchrones |
| `no_heap` | Coopératif | Pile / arènes fixes | Fil unique | Temps réel, critique pour la sûreté |
| `embedded` | Aucun | Pile / arènes fixes | Fil unique | Microcontrôleurs, *bare metal* |
| `no_runtime` (`"none"`) | Bouchons (*stubs*) | Aucun | Fil unique | Autonome / sans exécution OS |

:::note{title="Comportement actuel de sélection de profil"}
La préparation par défaut de l’archive `runtime.vbca` exclut les modules `embedded` et `none` (`no_runtime`) (`core/sys/embedded.vr` et `core/sys/no_runtime.vr`) tout en compilant ensemble les autres profils. La sélection de profils personnalisés `@cfg(runtime = "...")` depuis `verum.toml` ou des options CLI n’est pas encore câblée dans `verum build` ; consultez les [profils d’exécution](/fr/docs/architecture/runtime-tiers#axis-3-runtime-profiles) pour plus de détails.
:::

### Sous-arborescences conditionnées par la plateforme (`@cfg`) {#platform-gated-cfg-subtrees}

| Sous-arborescence | Porte | Notes |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Flux de signaux Unix uniquement. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | Liaisons d’appels système / ABI spécifiques à l’OS. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Allocateur sur pile autonome et bouchons *no-runtime*. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Intrinsèques spécifiques à l’architecture ; les éléments `@llvm_only` requièrent l’AOT de Niveau 1. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Backends de terminal brut par plateforme. |

### Implémentations de domaine en Verum pur et abaissements partiels restants {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Les implémentations de domaine en Verum pur compilées directement dans `runtime.vbca` comprennent :

- **`core.security`** : accouplements BLS12-381 et signatures à seuil en Verum pur, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, API SPIFFE Workload (gRPC/HTTP/2 sur sockets de domaine Unix) et clients de gestion de secrets.
- **`core.net`** : piles de transport QUIC (`core.net.quic`) et HTTP/3 (`core.net.h3`, `core.net.http3`) en Verum pur, trames, QPACK et couches d’enregistrement/poignée de main TLS 1.3.
- **`core.mesh`** : client Envoy xDS v3 ADS en Verum pur (`core.mesh.xds.client` sur `core.net.http2` + `core.protobuf.wire`) et client REST Kubernetes / Gateway API v1 (`core.mesh.k8s` sur `core.net.http1_client` + `core.net.tls` + `core.encoding.json`).

Abaissements d’exécution encore partiels :

| Module | Sous-arborescence partielle | Statut actuel |
| --- | --- | --- |
| [`core.math`](/fr/docs/stdlib/math) | [`core.math.cubical`](/fr/docs/reference/meta-functions#empty-face-glue) | Sur la face vide, `@builtin_glue_empty` conserve la valeur de base globale et `@builtin_unglue` la renvoie. La construction sur une face non vide n’est pas prise en charge. |
| [`core.net`](/fr/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Les intrinsèques optionnelles d’accélération UDP par lots (`sendmmsg`/`recvmmsg`) restent partielles ; les E/S QUIC standard par datagramme unique s’exécutent en Verum pur. |

Consultez la [convention de statut](/fr/docs/stdlib/status-convention) et le panneau de statut de chaque module avant de dépendre d’un chemin de backend particulier.

## Parcourir la bibliothèque standard {#browsing-the-stdlib}

```bash
verum doc --open                   # générer et ouvrir la documentation HTML du projet courant
verum doc --format json            # sortie exploitable par machine
```

:::warning{title="Options prises en charge par verum doc"}
`verum doc` documente le projet courant (`verum.toml` + `src/`) à partir des commentaires de documentation, n’accepte aucun argument positionnel de module et prend en charge `--open`, `--format`, `--no-deps` et `--document-private-items`. Il n’existe pas de sous-commande `verum api` ni d’option `--search` sur `verum doc`. Les sources de la bibliothèque standard résident dans `core/`.
:::

## Système de badges de statut de la bibliothèque standard {#stdlib-status-badge-system}

Le panneau de statut d’un module résume sa couverture de conformité. Lisez le statut conjointement avec les détails d’API et de backend ainsi qu’avec les limitations connues. Un résultat d’interpréteur n’établit pas la parité native, et un constructeur qui réussit n’établit pas l’exactitude du nettoyage ni du cycle de vie.

### Mots-clés de statut {#status-keywords}

La [convention de statut](/fr/docs/stdlib/status-convention#status-keywords) définit chaque libellé. `unaudited` signifie qu’aucune évaluation de conformité n’est publiée pour la surface ; l’inventaire de conformité désigne cela par `undocumented`. `unverified` signifie qu’aucun résultat de succès ou d’échec n’est affirmé.

### Détails de couverture {#coverage-details}

Un panneau peut décrire les API couvertes et énumérer des limitations spécifiques par domaine. Le corps du module et l’audit de conformité lié fournissent la portée de reproduction et d’exécution. Les tableaux des modules distinguent les déclarations de cycle de vie, la couverture des backends et la présence d’une suite de tests ; il s’agit de faits distincts.

### Mettre à jour le statut {#updating-status}

Un changement de couverture nécessite des preuves dans l’audit de conformité du module, suivies de la mise à jour de l’inventaire et de la présente référence. Un libellé seul n’établit pas un nouveau comportement. Consultez la [procédure de mise à jour](/fr/docs/stdlib/status-convention#update-procedure).
