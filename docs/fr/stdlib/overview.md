---
sidebar_position: 1
title: Aperçu de la bibliothèque standard
description: "Documentation Verum : Aperçu de la bibliothèque standard."
locale: "fr"
canonicalId: "stdlib/overview"
canonicalSha256: "7d6498031071e8fe"
slug: "/fr/docs/stdlib/overview"
---

# Aperçu de la bibliothèque standard {#standard-library-overview}

La bibliothèque standard de Verum — `core` — est écrite en Verum. Elle fournit
des types sémantiquement honnêtes, des primitives de concurrence, des E/S, du réseau,
des mathématiques et une bibliothèque mathématique en pur Verum (remplaçant la `libm` de la libc).

## Architecture en couches {#layered-architecture}

La stratification n’est pas qu’une description : c’est **une donnée, et elle est appliquée**.
`core/rings.toml` déclare à quel anneau appartient chaque module, et
`scripts/ci/check_core_rings.py` vérifie le graphe réel des directives `mount`
à chaque PR.

Utilisez la vérification d’anneaux pour valider une copie locale :

```sh
python3 scripts/ci/check_core_rings.py
```

Un `mount` racine est compté comme une dépendance envers l’ensemble complet réexporté dans
`core/mod.vr`. Utilisez des `mount` de modules sélectifs dans les anneaux inférieurs lorsqu’un `mount`
racine introduirait une dépendance vers le haut. Les déclarations d’anneaux ci-dessous
définissent la direction autorisée des dépendances.

```
Ring 5.5  integration-client  les parties CLIENT : sigstore, tuf, oidc,
                              spiffe.workload_api, clients de révocation x509
Ring 5    domain              net, security, database, storage, term, cli,
                              shell, mesh, redis, search, compress, money,
                              protobuf, architecture, theory_interop
Ring 4    language-services   meta, cog, proof, verify, archive, script,
                              diagnostics
Ring 3    runtime             async, runtime, concurrency, context, control,
                              tracing, metrics, signal, cache, action, eval
Ring 2    data                collections, text, encoding, math, simd, logic,
                              io, time, sync, configuration, id
Ring 1.5  byte-primitive      hash, mac, random, subtle,
                              security.{ecc, cipher, aead, kdf}
Ring 1    platform            sys, mem, target  (cohésif)
Ring 0    primitive           base, types, intrinsics,
                              collections.{list, map, set}, text.text  (cohésif)
```

**La règle :** un module de l’anneau N ne dépend que des anneaux inférieurs à N. Un anneau
marqué *cohésif* forme une couche unique dont les membres dépendent mutuellement les uns des autres par
conception — `Maybe.ok_or → Result` et `Result.ok → Maybe` sont des conversions
appariées ; une opération atomique qui bloque EST un appel système, et la couche d’appels système
ne peut pas s’initialiser sans opération atomique. Couper l’une ou l’autre arête obligerait à dupliquer
un côté sans rien améliorer ; la cohésion est donc déclarée et la vérification de cycles
ignore uniquement ces anneaux.

**Le placement suit la mesure, pas le thème.** Deux conséquences qu’un lecteur
remarquera :

* `List`, `Map`, `Set` et `Text` résident dans l’anneau 0, et non avec `collections`
  et `text`. Ils constituent le vocabulaire du LANGAGE — `base` les utilise à
  384 endroits et `collections/list.vr` dépend de `base`, une véritable
  dépendance mutuelle. Le reste de `collections` (btree, deque, lru,
  bloom) et de `text` (regex, formatter) se trouve dans l’anneau 2.
* Les condensats, MAC, sources d’entropie, opérations à temps constant ainsi que les algorithmes de chiffrement,
  AEAD, courbes et KDF résident dans l’anneau 1.5, sous `security`. Ce sont
  des calculs sur des octets : un filtre de Bloom a besoin d’un hachage, pas d’une dépendance
  envers la pile cryptographique, et TLS ne peut pas chiffrer un paquet sans AEAD.

Les sous-modules peuvent porter leur propre anneau lorsque celui du parent ne leur convient
pas — `runtime.{thread, pool}` appartiennent à l’anneau 2 parce qu’`async` est CONSTRUIT SUR
eux, tandis que `runtime.{spawn, supervisor}` appartiennent à l’anneau 3 parce qu’ils sont
construits sur `async`.

## Modules de premier niveau {#top-level-modules}

| Module | Rôle |
|--------|------|
| [`base`](/fr/docs/stdlib/base) | `Maybe`, `Result`, `Iterator`, protocoles d’opérateurs, panic, environnement |
| [`collections`](/fr/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| [`text`](/fr/docs/stdlib/text) | `Text`, `Char`, formatage, expressions régulières, littéraux étiquetés |
| [`mem`](/fr/docs/stdlib/mem) | allocateur CBGR (références générationnelles à capacités), `Heap`, `Shared`, primitives de référence |
| [`intrinsics`](/fr/docs/stdlib/intrinsics) | intrinsèques du compilateur (SIMD, atomique, mémoire, CPU) |
| [`hash`](/fr/docs/stdlib/hash) | condensats groupés par GARANTIE : `checksum` / `fast` / `crypto` / `legacy` |
| [`mac`](/fr/docs/stdlib/mac) | authentification par clé — HMAC, Poly1305 |
| [`random`](/fr/docs/stdlib/random) | `secure` (CSPRNG de la plateforme) vs `deterministic` (reproductible) |
| [`subtle`](/fr/docs/stdlib/subtle) | comparaison en temps constant, mise à zéro qui survit aux optimisations |
| [`id`](/fr/docs/stdlib/id) | identifiants uniques — UUID, ULID, NanoID, Snowflake |
| [`io`](/fr/docs/stdlib/io) | fichiers, chemins, stdio, processus, protocoles `Read`/`Write` |
| [`time`](/fr/docs/stdlib/time) | `Duration`, `Instant`, `SystemTime`, temporisateurs |
| [`sys`](/fr/docs/stdlib/sys) | amorçage du noyau V-LLSI (appels système directs) |
| [`term`](/fr/docs/stdlib/term) | cadre TUI en 7 couches |
| [`async`](/fr/docs/stdlib/async) | `Future`, `Task`, `Channel`, exécuteurs, générateurs |
| [`sync`](/fr/docs/stdlib/sync) | atomiques, mutex, rwlock, condvar, barrières |
| [`runtime`](/fr/docs/stdlib/runtime) | configurations d’exécution, arbres de supervision |
| [`net`](/fr/docs/stdlib/net) | TCP, UDP, HTTP, TLS, DNS |
| [`math`](/fr/docs/stdlib/math) | mathématiques en pur Verum (remplacement de libm), algèbre linéaire, différentiation automatique, tenseurs, réseaux de neurones |
| [`simd`](/fr/docs/stdlib/simd) | types et opérations SIMD portables |
| [`meta`](/fr/docs/stdlib/meta) | programmation à la compilation (jetons, AST, quote, réflexion) |
| [`proof`](/fr/docs/stdlib/proof) | code porteur de preuve, protocole de réflexion |
| [`theory_interop`](/fr/docs/stdlib/theory-interop) | registre de théories, traduction, audit de cohérence, protocole d’échange JSON-RPC |
| [`context`](/fr/docs/stdlib/context) | portée, fournisseurs, couches de contexte |
| [`security`](/fr/docs/stdlib/security) | étiquettes de sécurité, régions |
| [`database`](/fr/docs/stdlib/database) | adaptateurs SQLite (« loom » — réimplémentation en pur Verum), Postgres, MySQL ; `Transaction` affine, sauvegarde en ligne, hooks, pragmas typés, E/S BLOB, `LISTEN/NOTIFY`, COPY |
| [`action`](/fr/docs/stdlib/action) | dualité AC/OC — articulations, réalisations, primitives ε, monades, ludique |
| [`architecture`](/fr/docs/stdlib/architecture) | système de types architecturaux ATS-V — types canoniques, anti-patrons, MTAC |
| [`archive`](/fr/docs/stdlib/archive) | tar / zip / ar / cpio sous un même foncteur d’empaquetage ; se compose avec `compress` |
| [`cache`](/fr/docs/stdlib/cache) | protocole `CacheBackend` + adaptateurs (Redis aujourd’hui) |
| [`cli`](/fr/docs/stdlib/cli) | protocoles d’arguments typés, `AppBuilder`, analyseur par combinateurs, codes sysexits |
| [`cog`](/fr/docs/stdlib/cog) | analyse de manifestes, lecture de `.vbca`, signature Ed25519, résolution de dépendances |
| [`compress`](/fr/docs/stdlib/compress) | un unique `Codec` pour gzip / deflate / zlib / brotli / zstd / lz4 |
| [`concurrency`](/fr/docs/stdlib/concurrency) | processus du π-calcul et types de session |
| [`configuration`](/fr/docs/stdlib/configuration) | analyser / valider / convertir / fusionner entre TOML, YAML, JSON, INI, env |
| [`control`](/fr/docs/stdlib/control) | continuations délimitées — `shift` / `reset` |
| [`encoding`](/fr/docs/stdlib/encoding) | JSON, CBOR, MessagePack, Base64, hex, PEM, JCS, varint, DER |
| [`eval`](/fr/docs/stdlib/eval) | algèbre de termes call-by-push-value |
| [`logic`](/fr/docs/stdlib/logic) | logique modale (Kripke) et linéaire — la métathéorie derrière les types de session |
| [`mesh`](/fr/docs/stdlib/mesh) | maillage de services — Envoy xDS, API Gateway Kubernetes |
| [`metrics`](/fr/docs/stdlib/metrics) | compteurs / jauges / histogrammes sans verrou, format texte Prometheus |
| [`money`](/fr/docs/stdlib/money) | sous-unités ISO 4217, arithmétique conforme aux devises, partage équitable |
| [`protobuf`](/fr/docs/stdlib/protobuf) | format filaire canonique Protocol Buffers, lecteur en flux |
| [`redis`](/fr/docs/stdlib/redis) | client RESP3, commandes, pub/sub, flux, transactions, scripts |
| [`script`](/fr/docs/stdlib/script) | un programme hôte compile et exécute des scripts Verum dans le même processus |
| [`search`](/fr/docs/stdlib/search) | protocole `SearchIndex` + adaptateurs (MeiliSearch aujourd’hui) |
| [`shell`](/fr/docs/stdlib/shell) | littéraux `sh#"…"`, pipelines typés, DSL de commandes Git / Docker |
| [`storage`](/fr/docs/stdlib/storage) | protocole `ObjectStore` + adaptateurs (compatible S3 aujourd’hui) |
| [`tracing`](/fr/docs/stdlib/tracing) | spans, échantillonneurs, processeurs, exportateurs, W3C Trace Context |
| [`types`](/fr/docs/stdlib/types) | sortes polymorphes, QTT, 2LTT — le vocabulaire sur lequel s’appuie le vérificateur |
| [`verify`](/fr/docs/stdlib/verify) | la vérification comme API de première classe pour le code utilisateur |


Le tableau relie les modules de la bibliothèque à leurs références d’API. `core/target`
contient des artefacts de compilation plutôt qu’un module de bibliothèque.

## Types sémantiquement honnêtes — aide-mémoire {#semantic-honest-types-the-cheat-sheet}

| Utiliser ceci | Pas ceci (dans d’autres langages) |
|---------------|-----------------------------------|
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K,V>` | `HashMap<K,V>`, `dict`, `std.map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K,V>` | `TreeMap<K,V>`, `std.map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (comptage de références atomique ; suivi par CBGR) |
| `Cow<T>` | `Cow<T>` (emprunt copie-sur-écriture, possession à la mutation) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Conventions de nommage {#naming-conventions}

- Types : `UpperCamelCase` (`List`, `MutexGuard`).
- Protocoles : `UpperCamelCase`, de forme verbale (`Clone`, `Display`, `Iterator`).
- Fonctions : `snake_case`.
- Constantes : `UPPER_SNAKE_CASE`.
- Modules : `lower_snake_case`.

## Dépendances d’exécution et étrangères {#zero-ffi}

Le source de la bibliothèque standard est écrit en Verum, mais ses intrinsèques nécessitent toujours
des implémentations dans l’interpréteur ou en natif. Les programmes AOT générés doivent utiliser
des appels système directs sous Linux/FreeBSD, libSystem sous macOS et kernel32/ntdll sous
Windows. Certains chemins d’exécution émis enfreignent encore cette frontière sans libc.
La CLI hôte et l’interpréteur peuvent utiliser la libc et d’autres bibliothèques système de
base, mais doivent s’exécuter sur un système d’exploitation pris en charge propre sans dépendances
tierces installées séparément. Écrire une API en Verum n’établit pas à lui seul
les dépendances de l’un ou l’autre artefact.

Voir le [statut sans libc AOT et l’exigence de compatibilité hôte](/fr/docs/architecture/no-libc-architecture)
et les [exigences de compilation croisée](/fr/docs/tooling/build-system#cross-compilation).
Les outils de compilation du compilateur, les dépendances de déploiement hôte, les entrées d’édition de liens AOT et
les bibliothèques étrangères explicitement demandées doivent être comptabilisés séparément.

## `core` vs `std` — la frontière de l’allocateur {#core-vs-std-the-allocator-boundary}

La bibliothèque standard se scinde en deux à la **ligne de l’allocateur** :

- **`core`** (c’est le `cog` *racine*) est **sans allocateur**. Il ne contient ni
  `Heap<T>`, ni `Shared<T>`, ni `List<T>` dynamique, ni `Text` alloué sur le tas.
  Tout vit sur la pile ou en stockage statique. `core`
  est la bibliothèque que vous pouvez lier dans une cible bare-metal avec un budget
  d’image de 16 Kio.
- **`std`** (également écrit `core.*` dans les imports) correspond à tout le reste —
  l’allocateur CBGR, `List`, `Map`, `Set`, `Text`, l’exécuteur asynchrone, les E/S,
  le réseau, la TUI, les tenseurs. `std` dépend de `core` ; `core` ne dépend de
  rien d’autre que des intrinsèques du compilateur.

| Fonctionnalité | Dans `core` | Dans `std` |
|----------------|-------------|------------|
| Primitives (`Int`, `Float`, …) | ✓ | — |
| `Maybe<T>`, `Result<T, E>`, `Ordering` | ✓ | — |
| `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Drop`, `Send`, `Sync`, `Sized` | ✓ | — |
| Protocoles d’opérateurs (`Add`, `Sub`, …, `Try`) | ✓ | — |
| `MaybeUninit<T>`, `@intrinsic("...")` | ✓ | — |
| Gestion de panique (par arrêt brutal) | ✓ | — |
| `Heap<T>`, `Shared<T>`, `Weak<T>` | — | ✓ |
| `List<T>`, `Text`, `Map<K,V>`, `Set<T>` | — | ✓ |
| Exécuteur asynchrone, canaux, temporisateurs | — | ✓ |
| E/S, réseau, TLS, DNS | — | ✓ |
| `math`, `simd`, `tensor`, `gpu` | — | ✓ |

Les cibles embarquées et `no_heap` compilent automatiquement avec `core`
uniquement ; tenter d’effectuer un `mount` d’un module réservé à `std` déclenche une
erreur de compilation qui nomme l’incompatibilité de profil plutôt que de
produire une erreur d’édition de liens cryptique.

## Disponibilité selon le niveau d’exécution {#tier-specific-availability}

Certaines fonctionnalités de la stdlib exigent un environnement d’exécution qui les prenne en charge :

| Type d’exécution | Async | Tas | Threads |
|------------------|-------|-----|---------|
| `full` | ✓ | ✓ | ✓ |
| `single_thread` | ✓ | ✓ | 1 |
| `no_async` | compilé en synchrone | ✓ | optionnel |
| `embedded` | non | pile uniquement | 1 |
| `no_runtime` | bouchons | non | 1 |

À configurer via `verum.toml` :

```toml
[runtime]
kind = "full"
```

## Parcourir la bibliothèque standard {#browsing-the-stdlib}

```bash
$ verum doc --open core                # générer + ouvrir la doc
$ verum doc --format json              # sortie lisible par machine
$ verum doc --search "Iterator"        # NON IMPLÉMENTÉ — voir la note ci-dessous
$ verum api --signature "fn map"       # NON IMPLÉMENTÉ — voir la note ci-dessous
```

:::warning{title="`verum api` n’existe pas"}
Vérifié : `verum api --help` répond `error: unrecognized
subcommand`, et `verum doc --search` répond `error: unexpected
argument '--search' found`. Il n’existe aucune recherche
d’aucune sorte. `verum doc` génère la documentation — `--open`,
`--format`, `--no-deps`, `--document-private-items` — et c’est ce qui s’en rapproche le plus
parmi ce qui est livré.
:::

Les sources se trouvent dans `core/`.

## Système de badges de statut de la stdlib {#stdlib-status-badge-system}

Le panneau de statut d’un module résume sa couverture de conformité. Lisez le
statut conjointement avec les détails de l’API et des backends ainsi qu’avec les limitations connues.
Un résultat sous interpréteur n’établit pas la parité en mode natif, et un constructeur réussi
n’établit pas la correction du nettoyage ni du cycle de vie.

### Mots-clés de statut {#status-keywords}

La [convention de statut](/fr/docs/stdlib/status-convention#status-keywords)
définit chaque étiquette. `unaudited` signifie qu’aucune évaluation de conformité n’est publiée
pour la surface ; l’inventaire de conformité l’appelle `undocumented`.
`unverified` signifie qu’aucun résultat de réussite ou d’échec n’est affirmé.

### Détails de couverture {#coverage-details}

Un panneau peut décrire les API couvertes et lister des limitations spécifiques par
domaine. Le corps du module et l’audit de conformité lié fournissent le périmètre de reproduction
et d’exécution. Les tableaux de modules distinguent les déclarations de cycle de vie,
la couverture des backends et la présence d’une suite de tests ; ce sont des faits distincts.

### Mise à jour du statut {#updating-status}

Un changement de couverture nécessite des preuves dans l’audit de conformité du module, suivi
par l’inventaire et cette référence. Une étiquette seule n’établit pas un nouveau
comportement. Voir la [procédure de mise à jour](/fr/docs/stdlib/status-convention#update-procedure).
