---
sidebar_position: 10
title: Compilation incrémentale
description: Caches de compilation, frontières d'invalidation, vérifications parallèles de la bibliothèque standard et profilage.
locale: "fr"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "68f7cdd7f6b7cfa3"
slug: "/fr/docs/architecture/incremental-compilation"
---

# Compilation incrémentale {#incremental-compilation}

Verum utilise plusieurs caches à différentes étapes de compilation. Un module
analysé, un script compilé et un objet natif ont des entrées et des conditions
de validité distinctes. Un succès dans un cache n'établit pas que le reste d'une
compilation puisse être ignoré.

## Frontières des caches {#cache-boundaries}

| Cache | Travail réutilisé | Portée |
|---|---|---|
| Modules analysés | Analyse syntaxique des sources | État du chargeur de modules, avec empreintes de sources et métadonnées de fichiers |
| Analyse incrémentale | Dépendances de modules et empreintes d'éléments | Analyse du compilateur ; distingue les changements de signature des changements de corps |
| Archive de la bibliothèque standard | Corps compilés et métadonnées de la bibliothèque | Une archive validée avec des entrées source et producteur correspondantes |
| Bytecode de script | Compilation complète de script | `verum run` et sa fermeture de dépendances enregistrée |
| Objets natifs | Abaissement LLVM et émission d'objets | Compilations AOT répétées éligibles des mêmes entrées |

Ces mécanismes ne forment pas un cache uniforme par fonction de VBC, d'IR LLVM,
de fichiers objets et de certificats de preuve. L'infrastructure d'analyse
incrémentale ne garantit pas que chaque commande ignore chaque fonction
inchangée.

## Identité des caches {#cache-identity}

Les caches de bytecode de script et d'objets natifs incluent l'empreinte de
contenu de l'exécutable du compilateur. Un compilateur modifié ne peut pas
réutiliser une entrée simplement parce que sa version, la longueur du fichier et
son horodatage correspondent. Un exécutable identique copié vers un autre chemin
conserve la même identité de contenu. Les exécutables doivent rester immuables
pendant leur exécution.

Les clés de script incluent également les octets source, les drapeaux de
compilation et le schéma de bytecode. La recherche vérifie la source enregistrée
et les métadonnées de dépendances. Si l'identité du compilateur ne peut pas être
lue, la clé de script ne peut pas être créée.

La clé d'objet natif inclut le contenu source, la bibliothèque standard
sélectionnée sur disque, la cible et la configuration d'abaissement. Une
identité de compilateur indisponible désactive la réutilisation d'objets pour
cette compilation. Le cache natif est contourné lorsque sa clé ne peut pas
couvrir la compilation, notamment pour les modules de projet fusionnés ou les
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
