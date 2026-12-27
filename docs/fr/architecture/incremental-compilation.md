---
sidebar_position: 10
title: Compilation incrémentale
description: Caches de compilation, frontières d'invalidation, vérifications parallèles de la bibliothèque standard et profilage.
locale: "fr"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/fr/docs/architecture/incremental-compilation"
---

# Compilation incrémentale {#incremental-compilation}

Verum utilise plusieurs caches à différentes étapes de compilation. Un module
analysé, un script compilé et un objet natif ont des entrées et des conditions
de validité distinctes. Un succès dans un cache n'établit pas que le reste d'une
compilation puisse être ignoré.

## Démarrage rapide {#quick-start}

Exécutez un module pur déterministe dont l'empreinte de contenu reste stable au fil d'exécutions incrémentales répétées de `verum check` / `verum build` :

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

## Frontières des caches {#cache-boundaries}

| Cache | Travail réutilisé | Portée |
|---|---|---|
| Modules analysés | Analyse syntaxique des sources | État du chargeur de modules, avec empreintes de sources et métadonnées de fichiers |
| Analyse incrémentale | Empreintes d'interface insensibles aux positions et empreintes d'éléments | Analyse du compilateur et du LSP ; les modifications limitées au corps réutilisent les vérifications mises en cache des consommateurs et rafraîchissent les emplacements de définition sans re-vérifier le typage des consommateurs inchangés |
| `CheckCache` CLI persistant | Verdicts propres de `verum check` à l'échelle du projet et diagnostics d'avertissement | `target/.verum-check-cache/v1.bin`, indexé par une empreinte BLAKE3 du projet (désactivable via `VERUM_NO_CHECK_CACHE=1`) |
| Archive de la bibliothèque standard et métadonnées `VRMETA2` | Corps compilés de la bibliothèque et métadonnées de types partitionnées `CoreMetadataIndex` | Archive `.vbca` validée accompagnée de métadonnées `VRMETA2` partitionnées sans copie, décodées à la demande pour chaque module référencé de la stdlib |
| Bytecode de script | Compilation complète de script | `verum run` et sa fermeture de dépendances enregistrée |
| Objets natifs | Abaissement LLVM et émission d'objets | Compilations AOT répétées éligibles des mêmes entrées |

Ces mécanismes ne forment pas un cache uniforme par fonction de VBC, d'IR LLVM,
de fichiers objets et de certificats de preuve. L'infrastructure d'analyse
incrémentale ne garantit pas que chaque commande ignore chaque fonction
inchangée.

## Identité des caches {#cache-identity}

Les caches de bytecode de script, le `CheckCache` persistant et les caches
d'objets natifs incluent l'empreinte de contenu de l'exécutable du compilateur.
Un compilateur modifié ne peut pas réutiliser une entrée simplement parce que
sa version, la longueur du fichier et son horodatage correspondent. Un
exécutable identique copié vers un autre chemin conserve la même identité de
contenu. Les exécutables doivent rester immuables pendant leur exécution.

### `CheckCache` CLI persistant {#persistent-cli-checkcache}

`verum check` persiste les verdicts propres (`0` erreur) de vérification de
projet dans `target/.verum-check-cache/v1.bin`. La clé de cache BLAKE3 couvre :

- l'identité de contenu de l'exécutable du compilateur,
- l'identité résolue de la bibliothèque standard et les surcharges par variables d'environnement (`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- le mode de compilation, le mode de vérification, le triplet cible / CPU / fonctionnalités, les drapeaux `cfg` et les fonctionnalités du langage,
- les octets du manifeste `Verum.toml`, et
- chaque entrée triée `(module_path, physical_path, content_blake3)` couvrant les modules du projet et les cogs locaux en dépendance de chemin.

Les exécutions en échec ne sont jamais mises en cache. Les exécutions propres
qui produisent des avertissements sérialisent ces enregistrements `Diagnostic`
et les rejouent fidèlement lors des accès en cache. Les erreurs d'E/S disque
se dégradent silencieusement, et définir `VERUM_NO_CHECK_CACHE=1` contourne
complètement le cache.

### Empreintes d'interface insensibles aux positions et métadonnées `VRMETA2` partitionnées {#interface-fingerprinting-and-vrmeta2}

Lors de l'analyse incrémentale dans l'IDE et le compilateur, les interfaces de
module exportées reçoivent une empreinte indépendante des décalages d'octets
source et des corps de fonctions. Lorsqu'une modification limitée au corps
survient dans une dépendance, les consommateurs dont l'empreinte d'interface
observée reste inchangée réutilisent leurs résultats de vérification de types
mis en cache tandis que les plages de définition sont rafraîchies sur place.
Les modifications touchant les signatures exportées, les définitions de types
ou les réexportations invalident l'empreinte d'interface et déclenchent la
re-vérification des consommateurs dépendants.

Les métadonnées de types de la bibliothèque standard sont distribuées au format
binaire partitionné `VRMETA2` ouvert via `CoreMetadataIndex`. L'ouverture d'un
index `VRMETA2` embarqué ou en fichier annexe ne décode d'emblée que le
répertoire compact de premier niveau des modules (sans copie pour le fichier
annexe embarqué de release) et charge chaque fragment de module paresseusement
au premier import, évitant ainsi une désérialisation complète de la stdlib au
démarrage à froid de `check` ou du serveur LSP.

Les clés de script incluent également les octets source, les drapeaux de
compilation et le schéma de bytecode. La recherche vérifie la source enregistrée
et les métadonnées de dépendances. Si l'identité du compilateur ne peut pas être
lue, la clé de script ne peut pas être créée.

La clé d'objet natif inclut les octets source en entrée, l'empreinte de
l'exécutable du compilateur, l'empreinte de l'archive embarquée de la
bibliothèque standard sélectionnée et les métadonnées de déclarations associées,
ainsi que la cible et la configuration d'abaissement — permettant aux binaires
autonomes du SDK de réutiliser les objets AOT mis en cache sans nécessiter
d'arborescence source `core/` adjacente. Une identité de compilateur
indisponible désactive la réutilisation d'objets pour cette compilation. Le
cache natif est contourné lorsque sa clé ne peut pas couvrir la compilation,
notamment pour les remplacements explicites des sources de la bibliothèque
standard, les déclarations injectées, les modules de projet fusionnés ou les
cogs externes, les compilations sans archive de bibliothèque embarquée et les
modes nécessitant une sortie LLVM en direct tels que la LTO ou l'émission d'IR.

L'acceptation du cache ne remplace pas les obligations de vérification du
programme. Voir [mise en cache de la vérification](/fr/docs/architecture/verification-pipeline#5-6-caching)
pour le chemin de vérification distinct.

## Compilation de la bibliothèque standard {#standard-library-compilation}

Le précompilateur de la bibliothèque standard prend un instantané de ses
entrées source avant la vérification et l'émission d'une archive. Son identité
de producteur couvre la fermeture de dépendances Cargo locale et les entrées de
compilation prises en charge. Les manifestes Cargo, le fichier de verrouillage,
les sources de dépendances locales et la configuration du compilateur
participent à l'invalidation. Cela ne constitue pas une garantie d'exécution
hermétique pour des variables d'environnement de script de build arbitraires ni
pour des outils natifs externes.

Les vérifications indépendantes des sources d'origine utilisent un état de
vérification de types isolé et un pool de travailleurs borné. Tous les modules
sélectionnés doivent réussir avant que l'abaissement ne commence. Les échecs
indépendants sont collectés ensemble ; les diagnostics finaux conservent l'ordre
des sources. Une exécution en échec ne publie pas son archive intermédiaire
comme un résultat réussi.

Depuis une copie locale des sources Verum, le budget de travailleurs peut être
sélectionné explicitement :

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` sélectionne l'admission séquentielle. Omettre l'option utilise la
valeur par défaut de parallélisme disponible du compilateur. Le budget de
travailleurs contrôle les vérifications indépendantes des sources ; il ne rend
pas parallèles toutes les phases de génération de code ou d'édition de liens. Les
compilations automatiques du compilateur acceptent le même budget via
`VERUM_PRECOMPILE_THREADS`.

L'archive est publiée avec les métadonnées correspondantes et un reçu de
producteur. Une archive en cache doit correspondre à ces entrées ; une
compilation réussie obsolète ne qualifie pas un autre arbre source ni un autre
compilateur. Voir [la référence CLI](/fr/docs/tooling/cli) pour la production et
l'installation d'archives.

## Outils d'inspection {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` gère le cache de bytecode de script, normalement situé sous
`~/.verum/script-cache`. Il ne rapporte pas les taux de succès par fonction du
compilateur ni ne gère le cache d'objets natifs. Les objets natifs utilisent le
répertoire `target/aot-object-cache` du projet.

Pour les investigations sur le compilateur,
`RUST_LOG=verum_compiler::profile=info` expose les intervalles enregistrés des
phases de compilation. L'ajout de
`verum_compiler::phases::semantic_analysis=debug` identifie les vérifications de
sources de la bibliothèque standard et leurs travailleurs. Conservez le
producteur exact, l'instantané des sources, la cible, le nombre de travailleurs
et l'issue du processus avec toute mesure.

## Interprétation des performances {#interpreting-performance}

Mesurez séparément les compilations à froid, les recompilations avec cache chaud
et les passes de diagnostic en échec. Une passe d'admission en échec ne
représente pas un temps de compilation complet. Une compilation non optimisée du
compilateur constitue également une mesure différente d'un exécutable distribué
optimisé.

Le nombre de travailleurs peut améliorer le débit lorsque les vérifications sont
indépendantes, tout en augmentant l'utilisation simultanée de la mémoire.
Comparez des charges de travail complètes dans les mêmes conditions ; ni un
succès de cache ni un petit banc d'essai parallèle n'établit une accélération
universelle ou un déterminisme octet pour octet pour chaque compilation native.

## Voir aussi {#see-also}

- [Pipeline de compilation](/fr/docs/architecture/compilation-pipeline)
- [Performances](/fr/docs/guides/performance)
- [Modules et importations](/fr/docs/language/modules)
