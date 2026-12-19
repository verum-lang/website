---
sidebar_position: 15
title: "Sans libc — invariant architectural structurant"
description: "Absence stricte de libc pour les programmes AOT générés, exigences de portabilité pour le CLI hôte, lacunes actuelles et vérification des artefacts."
slug: "/fr/docs/architecture/no-libc-architecture"
locale: "fr"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "984529ebf5a79cd8"
---

# Architecture sans libc {#no-libc-architecture}

**Statut : l’absence stricte de libc est une exigence architecturale pour
les programmes AOT générés ; des lacunes d’implémentation native subsistent. Le CLI hôte
est soumis à une exigence distincte de compatibilité OS et d’empaquetage.**

Les **programmes AOT** générés par Verum (Niveau 1), y compris leur runtime émis,
leurs bibliothèques et leurs fichiers objets, doivent respecter la frontière sans libc ci-dessous. Sous macOS,
l’ABI libSystem prise en charge par Apple constitue la frontière plateforme documentée.

Le **CLI `verum` et l’interpréteur VBC** (Niveau 0) peuvent utiliser la libc et d’autres
bibliothèques système de base. Ils doivent s’exécuter sur une installation vierge de chaque
OS cible documenté comme pris en charge, sans nécessiter l’installation séparée de
bibliothèques tierces. Cela implique de définir et de tester une base OS de référence,
sans présumer que chaque bibliothèque présente sur la machine de compilation existe sur les systèmes
des utilisateurs. Les chemins OpenSSL Homebrew constituent un défaut d’empaquetage ; l’utilisation de la libc par
l’outil hôte ne constitue pas une violation de l’invariant sans libc en AOT.

La compilation du compilateur lui-même nécessite en outre la chaîne d’outils hôte Rust/C++/LLVM
documentée. Les prérequis de compilation, les dépendances de déploiement du CLI et
les dépendances des programmes générés font l’objet de trois vérifications distinctes. Le téléchargement d’un seul fichier
ou l’exécution réussie de `--version` sur l’hôte de compilation ne prouve aucune de ces propriétés
pour une machine cible vierge.

Les gestionnaires de l’interpréteur et les abaissements (lowerings) AOT doivent implémenter les mêmes contrats de langage
et d’opérations plateforme. L’autorisation d’utiliser la libc au Niveau 0
n’autorise pas les appels à la libc hôte à fuir dans le code AOT généré.

## 1. Stratégie de remplacement par plateforme {#1-per-platform-replacement-strategy}

| Cible AOT | Frontière requise pour le runtime généré |
|--------|---------------------------|
| Linux | Appels système directs au noyau : `syscall` sur x86_64, `svc #0` sur aarch64 ; ni glibc ni musl. |
| macOS | ABI `libSystem.B.dylib` prise en charge par Apple, incluant ses points d’entrée OS et de threading. |
| Windows | `kernel32.dll` + `ntdll.dll` ; ni MSVC CRT ni UCRT. |
| FreeBSD | Appels système directs au noyau. |
| Embarqué | Capacités bare-metal ; aucun runtime OS. |

macOS utilise l’ABI de bibliothèque système prise en charge plutôt que de s’appuyer sur une
interface d’appels système directs instable. Windows utilise la frontière DLL déclarée.
Les frameworks GPU et les bibliothèques étrangères demandées par l’application introduisent
des dépendances supplémentaires qui doivent être déclarées et auditées séparément.
Les programmes WASM-WASI utilisent les imports WASI de leur hôte ; il s’agit d’une frontière d’exécution
distincte, et non d’une garantie d’exécutable natif autonome.

## 2. Pourquoi c’est important {#2-why-this-matters}

Le contrat AOT rend explicites les accès à l’OS et les dépendances d’exécution. Sous Linux,
le respecter supprime la dépendance à la version de la libc de la distribution ; les fonctionnalités
du noyau et l’architecture cible continuent toutefois de contraindre la compatibilité. Cela rend
également l’implémentation du runtime disponible pour inspection. Ni cette
conception ni l’absence de bibliothèque liée ne prouve à elle seule la sécurité ou les performances
d’un programme donné.

## 3. Ce que cela exclut {#3-what-this-rules-out}

Il s’agit d’exigences pour un runtime AOT généré conforme, et non d’une
description de chaque chemin d’implémentation actuel ni d’une interdiction de la libc pour le CLI hôte :

- Les opérations sur les fichiers, le réseau, le temps et les processus doivent utiliser la frontière
  cible ci-dessus. Les wrappers libc Linux tels que `open`, `socket`, `clock_gettime` et
  `__errno_location` ne doivent pas remplacer les appels système directs.
- L’allocation doit utiliser l’allocateur de Verum et les primitives de mappage de l’OS, plutôt
  que `malloc`, `calloc`, `realloc` ou `free` d’un runtime C.
- Les opérations sur les octets et les chaînes doivent utiliser des implémentations internes ou des intrinsèques
  LLVM adaptés. LLVM peut abaisser un intrinsèque vers un appel de bibliothèque, si bien que
  l’objet final et l’édition de liens nécessitent tout de même une inspection.
- Le formatage et l’analyse des nombres doivent utiliser des implémentations internes plutôt
  que `printf`, `snprintf`, `strtol` ou `strtod` de la libc.
- Le threading doit respecter la frontière de la plateforme. Linux ne doit pas dépendre de
  `pthread` ; les points d’entrée pthread de macOS font partie de la frontière libSystem
  autorisée. Windows utilise ses API OS.
- La gestion des erreurs doit suivre l’ABI cible : par exemple, les résultats d’appels système Linux
  portent des valeurs errno négatives ; macOS peut utiliser `__error` de libSystem.

## 4. La discipline du triplet cible {#4-the-target-triple-discipline}

Les décisions par plateforme dans le code généré — numéros d’appels système, dispositions de
structures, points d’entrée errno et conventions d’appel — doivent lire le
triplet **cible**. Les décisions hôtes `#[cfg(target_os = "...")]` ne peuvent pas se substituer
à la cible demandée.

`crates/verum_codegen/src/llvm/target_triple.rs` fournit les prédicats canoniques
Linux / Darwin / Windows et d’architecture. La configuration de liaison, les points
d’entrée et les bibliothèques cibles doivent s’accorder sur cette même cible.

## 5. Procédure de vérification {#5-verification-procedure}

Auditez l’archive CLI exacte téléchargée et le programme généré exact selon
**des critères distincts**. Consignez leur cible, leur configuration de compilation et leur
somme de contrôle. Par exemple :

```bash
# Linux : inspecter sans exécuter le binaire.
readelf -l ./verum          # interpréteur de programme, si présent
readelf -d ./verum          # bibliothèques partagées NEEDED, si présentes
readelf --version-info ./verum
nm -u ./verum               # symboles non définis ; inspecter aussi les objets émis

# Répéter pour le programme produit par verum build.
readelf -l ./program
readelf -d ./program

# macOS : bibliothèques et frameworks importés.
otool -L ./verum
otool -L ./program

# Windows : DLL importées.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

Pour un **programme AOT Linux généré**, rejetez glibc/musl et les bibliothèques
d’exécution non intentionnelles. Une revendication d’**ELF entièrement statique** exige en plus de
vérifier l’absence d’interpréteur de programme et de dépendance à des bibliothèques dynamiques ;
la liaison statique seule n’exclut pas une libc liée statiquement. Inspectez également les symboles et les entrées de liaison. Pour les programmes macOS et
Windows générés, comparez les imports avec la frontière plateforme AOT et toute
bibliothèque de fonctionnalité explicitement demandée.

Pour le **CLI hôte**, comparez les imports et les versions de symboles avec une installation
vierge d’un OS pris en charge, puis exécutez les tests de compatibilité sur cette base de référence.
Les exigences de symboles glibc sous Linux sont des contraintes de compatibilité, et non une violation
du sans libc pour le CLI. OpenSSL, les bibliothèques d’exécution C++ et les composants CRT Windows
ne doivent pas être supposés présents sur chaque installation ; vérifiez leur disponibilité sur
la base de référence déclarée et empaquetez ou supprimez les dépendances absentes.
La vérification smoke AOT sans libc ne remplace pas ce test sur hôte vierge.

`scripts/ci/check_no_libc_link.sh` compile un
**programme smoke AOT généré** dans un espace de travail temporaire unique, ou inspecte
un exécutable existant avec `--artifact PATH`. L’inspecteur sélectionne ELF,
Mach-O ou PE à partir de l’artefact, indépendamment de l’hôte. Les imports inconnus,
les outils manquants, les échecs d’inspection, les sorties malformées et les formats non pris en charge
produisent un résultat en échec. Les contrôles Linux n’autorisent aucun runtime dynamique ni
chargeur en espace utilisateur ; les contrôles macOS autorisent exactement libSystem ; les contrôles Windows
autorisent kernel32/ntdll et inspectent également les imports différés. Les bibliothèques FFI
applicatives explicites ou de capacités nécessitent un audit distinct.

Des tests de régression couvrent les décisions de dépendances et l’isolation du smoke. Les vérifications d’artefacts
réels de CLI hôte ELF, PE et Mach-O ont rejeté leurs dépendances au titre de la
politique AOT ; les contrôles Darwin générés ont réussi. L’inspection des dépendances
n’exécute pas l’artefact. Ces vérifications n’établissent pas l’absence de libc statique, une couverture complète du runtime ni
l’exécution sous Linux/Windows. La compatibilité du CLI hôte reste une exigence
de publication distincte.

## 6. Implémentation et vérifications restantes {#6-implementation-and-remaining-checks}

L’affichage ordinaire des entiers et des `Float` utilise désormais
un formatage détenu en propre et un écrivain commun sensible à la cible. Des vérifications ciblées sur le code
généré couvrent l’ordre de sorties mixtes, les valeurs f64 finies minuscules et grandes, le zéro
signé, les écritures partielles et les imports cibles. Ces vérifications couvrent l’abaissement source,
l’exécution LLVM/JIT et les objets émis ; l’exécution complète du CLI
et l’acceptation sur système cible restent distinctes.

Les éléments suivants nécessitent encore une acceptation AOT générée :

| Surface | Limitation actuelle |
|---------|--------------------|
| Support terminal | `core/term/raw/termios.vr` déclare `@ffi("libc")` pour les opérations terminal/E-S ; `core/term/event/source.vr` déclare aussi `poll` de la libc. L’abaissement AOT doit respecter la frontière cible : appels système directs sous Linux, points d’entrée libSystem autorisés sous macOS. |
| Formatage numérique | L’affichage f64 par défaut et la conversion flottant-vers-texte utilisent le formateur partagé détenu en propre. La précision explicite, la conversion source-uniquement et les modes de présentation restants nécessitent des vérifications sémantiques distinctes. Un test de formatage réussi ne certifie pas tous les chemins de sortie ni d’édition de liens. |
| Repli de l’éditeur de liens | `NoLibcConfig::nostdlib_cc_driver_enabled` dans `crates/verum_codegen/src/link.rs` est désactivé par défaut. Le repli sur le pilote du compilateur peut donc ajouter des bibliothèques d’exécution par défaut aux programmes générés. L’existence d’une configuration sans libc dans les sources ne prouve pas que chaque édition de liens finale l’utilise. |

Les surfaces hôtes ci-dessous sont soumises à une **exigence de portabilité distincte**, et non
à une interdiction générale de la libc :

| Surface hôte | Ce qui doit être vérifié |
|--------------|----------------------|
| CLI distribué | Le workflow de compilation teste `--version` en smoke test et vérifie l’absence de dépendances Git/OpenSSL externes dans l’exécutable empaqueté. Cette vérification ne certifie ni les versions de symboles Linux, ni la disponibilité des runtimes Windows, ni l’exécution sur un OS vierge. [Installation](../getting-started/installation.md#what-the-verum-binary-itself-links-against) renvoie vers les preuves d’inspection d’artefacts et explique les vérifications de compatibilité requises. |
| Réseau de l’interpréteur | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` utilise `std::net` et les opérations socket de la libc. Ce sont des choix d’implémentation hôte autorisés, sous réserve de la base OS prise en charge et de la parité d’API avec l’AOT. |
| FFI de l’interpréteur | `crates/verum_vbc/src/ffi/platform/linux.rs` utilise les fonctions de chargement dynamique et de mappage de la libc. Ses dépendances hôtes et les bibliothèques étrangères explicitement demandées nécessitent leurs propres vérifications de déploiement ; elles ne doivent pas devenir des dépendances d’exécution AOT implicites. |

L’abaissement des exceptions sous Linux utilise désormais les intrinsèques SJLJ de LLVM ; Darwin utilise
`_setjmp` / `longjmp` de libSystem. Cela supprime l’ancienne affirmation selon laquelle le corps Linux
appelle nécessairement la libc, mais l’artefact résultant nécessite toujours ses
propres vérifications d’édition de liens et d’exécution.

Un programme smoke AOT réussi n’établit que la frontière mesurée de ce programme.
Les autres chemins émis nécessitent encore des vérifications d’inspection et d’exécution.
La conformité complète sans libc en AOT reste inachevée ; la portabilité du CLI est
validée séparément.

## 7. Responsables et mécanisme {#7-owner-and-mechanism}

Les mainteneurs du codegen et du runtime sont responsables de la frontière stricte de l’AOT généré.
Les mainteneurs de l’interpréteur doivent préserver la sémantique du langage et des opérations plateforme
entre niveaux. Les mainteneurs des publications sont responsables de la compatibilité du CLI avec une
base OS prise en charge vierge. Les revues doivent indiquer quel artefact est affecté
et appliquer les vérifications correspondantes ; les violations AOT et les défauts d’empaquetage hôte
doivent rester visibles sans confondre les deux exigences.

## 8. Références croisées {#8-cross-references}

- [Installation et dépendances du binaire distribué](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Architecture → Pipeline de compilation](./compilation-pipeline.md)
- [Architecture → Codegen](./codegen.md)
- [Architecture → Niveaux d’exécution](./runtime-tiers.md)
- [Vérification → Attestation du codegen](../verification/codegen-attestation.md)
