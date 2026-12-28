---
sidebar_position: 21
title: Architecture en anneaux de la bibliothèque standard
description: Architecture acyclique des dépendances en neuf anneaux de core/ dans Verum, anneaux cohésifs, profils d’exécution et archive précompilée .vbca.
locale: "fr"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/fr/docs/architecture/stdlib-ring-architecture"
---

# Architecture en anneaux de la bibliothèque standard {#standard-library-ring-architecture}

La bibliothèque standard de Verum réside dans une arborescence unique en couches — `core/` — régie par une loi de dépendance vérifiée mécaniquement dans `core/rings.toml` et précompilée à l’avance dans une archive de bytecode embarquée (`runtime.vbca`) accompagnée d’un fichier annexe de métadonnées chargé à la demande (`runtime.core_metadata`).

Chaque module de `core/` appartient à l’un des **neuf anneaux ordonnés**, depuis le vocabulaire primitif du langage dans l’Anneau `0` jusqu’aux clients d’intégration de services distants dans l’Anneau `5.5`. La loi directrice est simple :

> **Un module de l’anneau `N` ne peut dépendre que des anneaux `< N`, ou de façon acyclique au sein de l’anneau `N`. Les arcs ascendants n’existent jamais, et les cycles intra-anneau sont interdits en dehors des anneaux cohésifs explicitement déclarés.**

```verum
// Des montages sélectifs explicites garantissent la rigueur des dépendances de bas niveau :
// monter le sous-module de définition cible l'Anneau 0 plutôt que le module faîtier de l'Anneau 2.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Démarrage rapide {#quick-start}

Combinez des primitives de l’Anneau 0 (`core.base`, `core.collections.list`,
`core.text.text`) issues de l’archive précompilée `core/` dans un seul script
exécutable (l’Anneau 1 contient la couche `platform` — `sys`, `mem`, `target`,
`sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — et
l’Anneau 2 fournit les modules faîtiers `core.collections` et `core.text`) :

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Pourquoi une bibliothèque `core/` unique en couches {#single-layered-core}

### Modèle mental {#mental-model}

Plutôt que de scinder la bibliothèque standard en crates distinctes `core`, `alloc` et `std` — où des protocoles et adaptateurs identiques doivent être dupliqués entre frontières de crates — Verum organise l’ensemble de la bibliothèque comme **un unique cog `core/` unifié** compilé dans `runtime.vbca`. Les sous-ensembles de capacités propres à chaque cible sont sélectionnés au moment de la compilation via des profils `@cfg(runtime = ...)` au lieu de changer de crate de bibliothèque.

### Profils d’exécution (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Profil | Sélecteur `@cfg` | Configuration d’exécution (`core.runtime`) | Capacités et cas d’usage ciblé |
|---|---|---|---|
| Complet | `@cfg(runtime = "full")` | `FullRuntime` | Exécuteur asynchrone à vol de travail, allocateur de tas CBGR (références générationnelles à capacités), threads du système d’exploitation, pilote d’E/S natif (`io_uring` / `kqueue` / `IOCP`) |
| Monothread | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Boucle d’événements asynchrone monothread pour WASM et les environnements contraints |
| Sans asynchrone | `@cfg(runtime = "no_async")` | `SyncRuntime` | E/S bloquantes synchrones et threads sans ordonnanceur asynchrone |
| Sans tas | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Allocateurs sur pile, arène et pool fixe (`core.runtime.stack_alloc`) sans tas dynamique |
| Embarqué | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Intrinsèques centraux minimaux, tampons circulaires statiques et gestionnaire de panique bare-metal pour microcontrôleurs |
| Sans runtime | `@cfg(runtime = "none")` (également mode `no_runtime`) | `core.sys.no_runtime` | Bouchons synchrones (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) sans aucun amorçage de runtime |

Lors de la précompilation par défaut de l’archive, `crates/verum_compiler/src/module_utils.rs` exclut les sous-modules fichiers conditionnés à des runtimes réduits (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — en particulier `core/sys/embedded.vr` et `core/sys/no_runtime.vr`) afin que les bouchons de runtime réduit n’entrent jamais en collision avec les types du runtime complet dans `runtime.vbca`. Les gardes de système d’exploitation cible et d’architecture cible (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) restent dans le graphe de modules pour que la compilation croisée voie toujours chaque déclaration de plateforme.

### Discipline d’un prélude rigoureusement sélectionné {#curated-prelude-discipline}

`core/mod.vr` applique une loi d’inclusion stricte pour `core.prelude` : **un nom n’entre dans le prélude que si la grammaire du langage, le vérificateur de types ou `@derive` exige qu’il soit en portée partout**.

- Le prélude réexporte explicitement une sélection de sous-modules de `base` (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, les protocoles de base d’`iterator` et les constructeurs de plages, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, les formateurs de débogage ciblés par le compilateur (`text.format.{format_debug, format_debug_text}`), ainsi que `List`, `Map` et `Set` montés directement depuis leurs sous-modules de définition de l’Anneau `0` (`collections.{list,map,set}`).
- Les utilitaires métier, primitives de synchronisation, fonctions mathématiques et services standard de `context` (`Database`, `Logger`, `Clock`, `FileSystem`) ne sont jamais exportés de manière ambiante — le code les monte explicitement, conformément au principe de dépendance explicite de Verum.

---

## 2. La loi de dépendance en neuf anneaux (`core/rings.toml`) {#nine-ring-dependency-law}

La stratification de `core/` est déclarée sous forme de données dans `core/rings.toml`. Les anneaux utilisent des indices numériques — y compris des indices fractionnaires (`0.5`, `1.5`, `5.5`) — car la loi de dépendance ne compare que l’ordre numérique (`ring(src) < ring(dst)`). L’insertion d’une frontière sémantique intermédiaire ne coûte qu’une section TOML sans renuméroter les anneaux existants.

```mermaid
flowchart BT
    R0["Anneau 0 · primitive (cohésif)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Anneau 0.5 · contract<br/>context.random, base.serde"]
    R1["Anneau 1 · platform (cohésif)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Anneau 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Anneau 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Anneau 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Anneau 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Anneau 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Anneau 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Répertoire complet des anneaux {#complete-ring-roster}

Chaque module de la bibliothèque standard et chaque dérogation de sous-module déclarés dans `core/rings.toml` :

| Anneau | Nom | Cohésif | Modules déclarés (`core/rings.toml`) | Rôle architectural |
|---|---|---|---|---|
| `0` | `primitive` | Oui (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Vocabulaire du langage nommé par la grammaire, le vérificateur de types, `@derive` et le prélude |
| `0.5` | `contract` | Non | `context.random`, `base.serde` | Contrats purs de protocoles et de `context` dépendant uniquement de l’Anneau `0`, sans implémentation de plateforme ni d’E/S |
| `1` | `platform` | Oui | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Frontière matérielle, métadonnées cible, primitives SIMD, appels système, allocateur CBGR, ordonnancement mémoire, environnement de processus et valeurs d’adresse |
| `1.5` | `byte-primitive` | Non | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Calcul pur sur des octets : empreintes, MAC à clé, entropie, opérations en temps constant, courbes elliptiques, KDF, chiffrements et AEAD |
| `2` | `data` | Non | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Conteneurs, formatage, sérialisation, mathématiques algébriques, assistants SIMD au niveau octet, analyse d’URL, assistants d’interruption, E/S synchrones, horloges murale/monotone, verrous et algorithmes sur valeurs |
| `3` | `runtime` | Non | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Services d’exécution : exécuteurs asynchrones, tâches, canaux, supervision structurée, portées de `context` d’injection de dépendances, surveillances de signaux, observabilité et mathématiques adossées au runtime |
| `4` | `language-services` | Non | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Métaprogrammation à la compilation, manifestes et signature de paquets, ponts vers le noyau de preuve, API de vérification, scripts embarqués et diagnostics |
| `5` | `domain` | Non | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Sous-systèmes applicatifs complets : clients SQLite/Postgres/MySQL, réseau HTTP/TLS/QUIC, sécurité X.509/politiques, TUI, DSL CLI/shell, adaptateurs |
| `5.5` | `integration-client` | Non | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Clients d’intégration effectuant des appels réseau, situés strictement au-dessus de `net` (Anneau `5`) |

:::tip{title="Le placement suit la garantie, pas le thème"}
Les noms de répertoires reflètent des thématiques destinées aux utilisateurs, tandis que le placement en anneaux reflète des **garanties de dépendance**. Par exemple, `security.cipher`, `security.aead`, `security.ecc` et `security.kdf.{hkdf,pbkdf2}` résident sous `core/security/` parce qu’il s’agit d’algorithmes cryptographiques, mais siègent dans l’Anneau `1.5` afin que TLS et QUIC dans `net` (Anneau `5`) puissent chiffrer les paquets sans créer de cycle `net <-> security`. Inversement, `security.x509.crl_client` et `ocsp_client` effectuent des allers-retours HTTP et siègent dans l’Anneau `5.5` au-dessus de `net`, tandis que l’analyse hors ligne de certificats reste dans l’Anneau `5`.
:::

---

## 3. Anneaux cohésifs, `inherited_budget` et exceptions déclarées {#cohesive-rings-and-enforcement}

### Application mécanique en CI {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py` (invoqué via `make check-rings`) analyse chaque instruction `mount` dans `core/**/*.vr` et applique quatre invariants :

```bash
# Applique la loi des anneaux (code de sortie non nul si un module n'est pas placé, ou en cas d'arc ascendant, de cycle ou de dépassement de budget)
python3 scripts/ci/check_core_rings.py

# Affiche le recensement complet des dépendances inter-modules
python3 scripts/ci/check_core_rings.py --census
```

1. **Complétude** : chaque fichier `.vr` sous `core/` doit être résolu vers un anneau via le plus long préfixe déclaré dans `core/rings.toml`. Ajouter un nouveau module de premier niveau sans lui assigner d’anneau fait échouer la vérification.
2. **Interdiction des arcs ascendants** : tout `mount` depuis un anneau `rs` vers un anneau `rd` avec `rd > rs` échoue, sauf s’il est explicitement listé sous `[exceptions]`.
3. **Acyclicité intra-anneau** : les arcs entre deux modules différents du *même* anneau (`text -> collections`, `io -> time`) constituent une structure latérale légale, mais tout cycle entre deux unités placées séparément dans un anneau non cohésif fait échouer la vérification.
4. **Visibilité complète des montages** :
   - **Montages racine (`mount core.*;` / `mount core.{...};`)** : ils sont développés vers les sous-modules de définition exacts réexportés par `core/mod.vr`, empêchant une réexportation racine d’introduire clandestinement un arc ascendant dans des centaines de fichiers.
   - **Montages relatifs `super.`** : ils sont résolus par rapport au système de fichiers afin que les remontées inter-modules (telles que `mount super.super.mem.allocator.{...};`) soient vérifiées à l’identique des montages absolus.
   - **Correspondance des chemins sensible à la casse** : elle garantit que macOS et Linux calculent des arcs de modules identiques lorsqu’un nom de symbole ne diffère d’un nom de fichier que par la casse (par exemple, `collections.List` contre `collections/list.vr`).

### Pourquoi l’Anneau `0` et l’Anneau `1` sont cohésifs {#why-ring-0-and-ring-1-are-cohesive}

Un anneau définit `cohesive = true` uniquement lorsque ses membres sont mutuellement dépendants par nécessité mathématique ou système, de sorte que couper le cycle imposerait une duplication artificielle du code :

- **Anneau `0` (`primitive`)** : `Maybe.ok_or` convertit vers `Result` tandis que `Result.ok` reconvertit vers `Maybe` ; `base` et `intrinsics` s’appuient mutuellement l’un sur l’autre ; `base` utilise `List`, `Map`, `Set` et `Text` dans ses signatures fondamentales tandis que `collections.list` s’appuie sur `base.{coercion,memory,ordering}`.
- **Anneau `1` (`platform`)** : les opérations atomiques bloquantes dans `sync.atomic` invoquent les appels système futex du système d’exploitation dans `sys.{linux,darwin,windows}.thread`, tandis que `sys.windows.winsock2` nécessite `AtomicInt` pour protéger l’initialisation de Winsock ; `intrinsics.lowlevel` lit `sys.linux.auxv` pour sonder les capacités du processeur tandis que `sys` s’appuie sur les intrinsèques de bas niveau ; `mem` invoque directement les appels système de mémoire virtuelle de `sys`.

La vérification des cycles n’ignore *que* les anneaux explicitement marqués `cohesive = true`. Tous les autres anneaux (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) imposent un ordonnancement strict en DAG entre leurs unités placées.

### Résolution par plus long préfixe et dérogations fines de sous-modules {#longest-prefix-resolution-narrow-submodule-overrides}

L’anneau d’un fichier est résolu par le **plus long préfixe déclaré** dans `core/rings.toml`. Cela permet à un même répertoire destiné aux utilisateurs de couvrir proprement plusieurs anneaux :

- **Dérogations abaissées** : `collections.{list,map,set,slice}` et `text.{text,char,binary64}` descendent dans l’Anneau `0` tandis que les conteneurs spécialisés (`deque`, `btree`, `bloom`) et les expressions régulières/le formatage restent dans l’Anneau `2` ; `sync.atomic` et `net.addr` descendent dans l’Anneau `1` tandis que les mutex restent dans l’Anneau `2` et la résolution DNS (`net.resolve`) reste dans l’Anneau `5` ; `net.url` descend dans l’Anneau `2`.
- **Dérogations relevées** : `base.serde` monte dans l’Anneau `0.5` (protocoles de sérialisation inutilisés par l’Anneau `0`), `base.env` monte dans l’Anneau `1` (requêtes sur l’environnement du système d’exploitation), `simd.bytes`, `sys.interrupt` et les algorithmes sur valeurs (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) montent dans l’Anneau `2`, et `sys.signal` monte dans l’Anneau `3` aux côtés de `signal`.

Parce que la résolution par préfixe voit les modules faîtiers à leur propre anneau, les fichiers de l’Anneau `0` doivent importer les sous-modules de définition (`mount core.collections.list.List;`) plutôt que le module faîtier de l’Anneau `2` (`mount core.collections.List;`), ce qui introduirait une dépendance ascendante.

### Le cliquet `inherited_budget` de l’Anneau `0` {#the-ring-0-inheritedbudget-ratchet}

L’héritage par plus long préfixe signifie qu’un nouveau fichier créé dans `core/base/` ou `core/intrinsics/` entre silencieusement dans l’Anneau `0` s’il ne reçoit pas une dérogation explicite. Pour éviter le gonflement des fondations sans exiger d’entrées répétitives pour chaque fichier primitif, `[ring.0]` déclare :

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` compte chaque module qui aboutit dans l’Anneau `0` uniquement par héritage d’un préfixe parent (à l’exclusion des entrées listées explicitement dans `ring.0.modules`). Ce décompte peut diminuer librement (et le vérificateur invite à abaisser le budget pour verrouiller les réductions) ; dépasser `inherited_budget` fait échouer la CI et impose soit de placer le nouveau fichier dans son véritable anneau, soit de justifier une augmentation du budget dans `core/rings.toml`.

### Exceptions déclarées (`[exceptions]`) {#declared-exceptions-exceptions}

Lorsque déplacer un arc dans un sens ou dans l’autre dégraderait l’architecture, `core/rings.toml` autorise une entrée étroitement circonscrite sous `[exceptions]`. Chaque exception est **affichée de manière visible à chaque exécution du vérificateur** (jamais masquée) et doit documenter à la fois pourquoi les alternatives sont pires et quel changement architectural la retirera :

| Exception déclarée | Raison | Trajectoire de retrait |
|---|---|---|
| `base.memory -> mem` | Les vérifications de références CBGR dans l’Anneau `0` ont besoin de `AllocationHeader`, `HEADER_SIZE` et `cbgr_alloc`/`cbgr_dealloc`, tandis que `mem` dépend des appels système `mmap` du système d’exploitation dans l’Anneau `1`. | Scinder `mem/header.vr` sans appel système dans l’Anneau `0` et lier l’allocation directement via des intrinsèques CBGR (ou séparer la validation pure des références des assistants d’allocation). |
| `random.deterministic -> math.constants` | L’échantillonnage normal de Box-Muller dans l’Anneau `1.5` requiert `PI` ; relever `random.deterministic` casse `math.{tensor,simple}` dans l’Anneau `2`, tandis qu’abaisser `math.constants` élargit l’Anneau `1` pour un seul consommateur. | Extraire les échantillonneurs transcendants ou fournir une constante autonome si l’Anneau `1.5` est un jour restreint aux seuls PRNG uniformes. |
| `random.deterministic -> math.elementary` | Les distributions transcendantes (`normal_01`, `exponential`, `gamma`) requièrent les fonctions scalaires `sqrt`, `log`, `cos`, `sin`, `exp`, `abs` et `floor`. | Associée à `math.constants` ci-dessus. |

---

## 4. Archive précompilée (`.vbca` v1.2) et métadonnées (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Compiler depuis les sources l’ensemble des 53 modules de premier niveau de `core/` à chaque `verum check` ou `verum build` ajouterait une latence de démarrage à froid prohibitive. À la place, Verum précompile `core/` une seule fois lors de la construction de la chaîne d’outils via le binaire autonome `verum_stdlib_precompiler` (`crates/verum_stdlib_precompiler/src/main.rs`) et embarque les sorties vérifiées directement dans le binaire du compilateur.

### Pipeline de construction et politique de publication stricte {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` ne transporte délibérément aucune archive embarquée (brisant le cycle de dépendance circulaire de l’amorçage). S’exécutant sur une pile de travail ordinaire du système d’exploitation sous `verum_common::memory_budget::BudgetedAllocator`, `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) exécute cinq étapes atomiques :

1. **Instantané des sources et vérification de la requête** : prend un instantané de `core/` dans un répertoire de transit isolé afin que des modifications concurrentes de l’espace de travail ne puissent pas corrompre la cuisson.
2. **Compilation VBC d’amorçage** : exécute `CompilationPipeline::compile_core` sur l’ensemble des 53 modules de premier niveau (plus le `prelude` en ligne), en utilisant un cache par module `.vbcm` persistant optionnel indexé par l’empreinte du compilateur, la cible, le mode de validation et l’AST du module. Toute erreur de compilation interrompt la publication (`!result.errors.is_empty()` fait échouer la cuisson).
3. **Relecture de l’archive et génération des fichiers annexes** : relit et valide le fichier `runtime.vbca` en transit, puis émet `runtime.core_metadata` (`VRMETA2\0` v51) et `runtime.symbol_graph` (index pré-analysé des fonctions et symboles pour des recherches paresseuses rapides dans l’archive).
4. **Signature du reçu et publication atomique** : enregistre une empreinte de contenu BLAKE3 dans le reçu de cuisson, renomme atomiquement toutes les sorties en transit à leur emplacement final et vérifie l’archive publiée par rapport au reçu.
5. **Intégration dans le compilateur** : `crates/verum_compiler/build.rs` embarque `runtime.vbca`, `runtime.core_metadata` et `runtime.symbol_graph` dans le segment de données en lecture seule (`.rodata`) de l’exécutable `verum`.

### Disposition binaire : `runtime.vbca` (VBCA v1.2) et `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — Archive VBC v1.2 (crates/verum_vbc/src/archive.rs)       │
├─────────────────────────────────────────────────────────────────────────┤
│ EN-TÊTE (32 octets)                                                     │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ TRAMES DE MODULES & PAGES PARTAGÉES (ArchiveFlags::SHARED_BASE)         │
│   FRAME    (tag 0): VbcModule de base indépendant compressé en zstd     │
│   PAGE     (tag 1): anchor_id + table + patchs zstd + BLAKE3 (32B)      │
│                     (VBCA 1.2 ajoute prédicteur delta 8B réversible)    │
│   FOLLOWER (tag 2): index de page propriétaire 4B (non récursif)        │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (à index_offset)                                                  │
│   Par module : name, data_offset, data_size, content_hash, dep indices  │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ EN-TÊTE (64 octets, zéro copie dans .rodata)                            │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (lisible en O(1) sans décodage)                │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ RÉPERTOIRE COMPACT (MetadataDirectory compressé zstd, décodé < 2 ms)    │
│   TOC fragments (offset, tailles, BLAKE3) + index types/protocoles/fn   │
│   + marqueurs coercition + ctors variantes + const pub + décl contexte  │
├─────────────────────────────────────────────────────────────────────────┤
│ FRAGMENTS PAR MODULE (trames zstd ModuleMetadataShard contiguës)        │
│   Vérifiés BLAKE3, décompression bornée, cache sans verrou (OnceLock)   │
└─────────────────────────────────────────────────────────────────────────┘
```

Propriétés d’efficacité clés des deux formats :

- **Pages partagées VBCA v1.2 (`crates/verum_vbc/src/archive/compact.rs`)** : plusieurs modules sérialisés de la bibliothèque standard partagent de longues plages de pools de constantes, de descripteurs de types et de tables corrélées `(FunctionId, StringId)`. Une trame `PAGE` emprunte des plages d’octets inchangées à une seule trame d’ancrage `FRAME` normale (les références ne sont jamais récursives), vérifie l’intégrité avec une empreinte de page BLAKE3 de 32 octets en queue et applique un prédicteur delta réversible à pas de 8 octets sur les longues séquences littérales corrélées sans avoir à analyser les tables VBC. Un `PageCache` thread-safe par archive met en cache les bases et pages décodées afin que le parcours de l’archive ne décompresse jamais deux fois la même page.
- **Schéma `VRMETA2\0` v51 chargé à la demande (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)** : le démarrage ouvre le fichier annexe embarqué sans copie depuis `.rodata`, lit le `content_hash` de 32 octets en temps constant et décode **uniquement** `MetadataDirectory` (budget inférieur à 2 ms, zéro fragment de module matérialisé). La vérification de types décode des trames `ModuleMetadataShard` individuelles à la demande — en vérifiant l’empreinte BLAKE3 de chaque fragment et en bornant la sortie zstd (plafond de 32 Mio par fragment, plafond de 16 Mio pour le répertoire) — éliminant ainsi l’analyse redondante de `core/` à chaque invocation du compilateur.

---

## 5. Frontières des sous-arbres de plateforme et d’exécution {#platform-and-runtime-boundaries}

Les interfaces du système d’exploitation propres à chaque plateforme, les intrinsèques `@llvm_only` spécifiques à une architecture et les bouchons de runtime réduit sont isolés derrière des gardes de module `@cfg` explicites afin que les anneaux supérieurs portables ne laissent jamais fuiter de dépendances spécifiques à un système d’exploitation :

| Sous-arbre | Garde `@cfg` | Responsabilité de frontière |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Surveillances de signaux asynchrones détenues par le processus, adossées à `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | ABI directe du noyau par `syscall` / `svc #0`, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | ABI prise en charge `libSystem.B.dylib`, `kqueue`, `errno` Darwin, threading Mach / `ulock` |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, primitives de synchronisation Windows |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Allocateur sur pile bare-metal, tampon circulaire statique, gestionnaire de panique abort/halt |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` et `@cfg(runtime = "embedded")` | Bouchons synchrones sans runtime (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, E/S par port, registres privilégiés (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, registres système, barrières mémoire, opérations sur le cache (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Mode terminal brut POSIX `termios` (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Modes d’entrée/sortie de l’API Console Windows et attentes sur handles |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Files de tâches partagées à vol de travail / locales pour les exécuteurs asynchrones |

Des façades portables se placent directement au-dessus de ces sous-arbres gardés afin que les appelants sélectionnent les capacités matérielles ou du système d’exploitation via une API uniforme :

```verum
// Schéma utilisé dans core/intrinsics/lowlevel/mod.vr et core/term/raw/mod.vr :
// les sous-arbres de plateforme sont conditionnés par @cfg, tandis que les points d'entrée portables répartissent proprement.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

Notez que `core.runtime.stack_alloc` (allocateurs sur pile, arène et pool fixe) n’est délibérément **pas** conditionné par `@cfg` : ses allocateurs à tampon fixe n’emportent aucune dépendance au système d’exploitation et restent tout aussi utilisables dans des portées à latence déterministe sous le profil d’exécution `full` que sur les cibles `no_heap` et `embedded`.

---

## Voir aussi {#see-also}

- [Aperçu de la bibliothèque standard](/fr/docs/stdlib/overview) — répertoire des modules destiné aux utilisateurs, aide-mémoire des types sémantiques et conventions de nommage.
- [Convention de statut des modules stdlib](/fr/docs/stdlib/status-convention) — étiquettes de conformité (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) et règles de preuve d’audit.
- [Contrats des intrinsèques, de la copie de valeurs et de l’ABI](/fr/docs/architecture/intrinsic-and-abi-contracts) — répartition des intrinsèques VBC, références retournées, copie de valeurs, tampons d’octets FFI et abaissement selon le triplet cible.
- [Architecture sans libc](/fr/docs/architecture/no-libc-architecture) — frontières strictes de plateforme du code AOT généré et inspection des artefacts.
- [Bytecode VBC](/fr/docs/architecture/vbc-bytecode) — familles d’opcodes VBC et encodage des instructions.
- [Système de modules](/fr/docs/architecture/module-system) — résolution de `mount`, modificateurs de visibilité et structure des cogs.
