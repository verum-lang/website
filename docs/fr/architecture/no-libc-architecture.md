---
sidebar_position: 7
title: "Architecture sans libc — invariant architectural porteur"
description: "Règle d’absence de couche intermédiaire C/C++ au niveau du code source pour tous les niveaux, sans libc strict pour les programmes AOT générés, exigences de portabilité de la CLI hôte, vérifications restantes et vérification des artefacts."
locale: "fr"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/fr/docs/architecture/no-libc-architecture"
---

# Architecture sans libc {#no-libc-architecture}

**Statut : deux frontières architecturales distinctes s’appliquent — une règle
au niveau du code source interdisant toute couche intermédiaire C/C++ dans tous les niveaux, et un contrat strict
sans dépendance libc pour les programmes AOT générés. La CLI hôte obéit à une exigence
distincte de compatibilité OS et d’empaquetage.**

## Démarrage rapide {#quick-start}

Exécutez un traitement d’octets en pur Verum abaissé directement via des intrinsèques VBC, sans aucun *shim* C/C++ écrit ni appel à la libc :

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## Frontière au niveau du code source (tous niveaux) {#source-level-boundary-all-tiers}

Les primitives du langage et de la bibliothèque standard sont implémentées sous forme d’**intrinsèques VBC (Verum Bytecode)**.
Le registre des intrinsèques détient leur identité ; l’interpréteur (Niveau 0) exécute
directement leur opération VBC, et le backend natif (Niveau 1) abaisse directement cette opération VBC
vers des instructions machine cibles ou de l’IR LLVM.

**Aucune couche intermédiaire C/C++ écrite par le projet n’est autorisée pour implémenter des
opérations Verum, quel que soit le niveau.** Compiler un *shim* C/C++ en fichier objet ou en
bitcode LLVM, l’embarquer dans Rust ou le lier statiquement est également interdit.
Un exécutable statique sans import dynamique de libc ne constitue pas une preuve que cette
frontière source a été respectée. Les liaisons entre le compilateur hôte et LLVM, LLD et
TableGen, ainsi que les références de benchmarks indépendantes, constituent l’outillage hôte et
l’infrastructure de mesure — et non des implémentations d’opérations Verum. Voir
**[Contrats d’intrinsèques, de copie de valeurs et d’ABI](/fr/docs/architecture/intrinsic-and-abi-contracts)**
pour les contrats de distribution d’intrinsèques VBC, de références retournées et de tampons d’octets FFI.

## Frontières binaires et d’exécution {#binary-and-runtime-boundaries}

Les **programmes AOT** générés par Verum (Niveau 1), y compris leur runtime émis,
leurs bibliothèques et leurs fichiers objets, doivent respecter la frontière sans libc ci-dessous. Sur macOS,
l’ABI prise en charge par Apple `libSystem.B.dylib` constitue l’exception plateforme documentée.

La **CLI `verum` et l’interpréteur VBC** (Niveau 0) peuvent utiliser la libc et d’autres
bibliothèques système de base. Ils doivent s’exécuter sur une installation vierge de chaque
OS cible pris en charge documenté, sans nécessiter de bibliothèques tierces installées
séparément. Cela implique de définir et de tester un socle OS de référence,
et non de supposer que chaque bibliothèque présente sur la machine de build existe sur les systèmes des
utilisateurs. Les chemins Homebrew OpenSSL constituent un défaut d’empaquetage ; l’utilisation de la libc par
l’outil hôte n’est pas une violation de la règle sans libc pour l’AOT.

La compilation du compilateur lui-même nécessite en outre la chaîne d’outils hôte Rust/C++/LLVM
documentée. Prérequis de build, dépendances de déploiement de la CLI et
dépendances des programmes générés constituent trois vérifications distinctes. Le téléchargement d’un fichier
unique ou l’exécution réussie de `--version` sur l’hôte de build ne prouve aucune d’entre elles
pour une machine cible vierge.

Les gestionnaires de l’interpréteur et les abaissements AOT doivent implémenter les mêmes contrats
d’opérations du langage et de la plateforme. L’autorisation d’utiliser les bibliothèques OS de base
au Niveau 0 ne permet pas à des appels libc hôtes de fuiter dans le code AOT généré.

## 1. Stratégie de remplacement par plateforme {#1-per-platform-replacement-strategy}

| Cible AOT | Frontière requise pour le runtime généré |
|--------|---------------------------|
| Linux | Appels système noyau directs : `syscall` sur x86_64, `svc #0` sur aarch64 ; ni glibc ni musl. |
| macOS | ABI prise en charge par Apple `libSystem.B.dylib`, incluant ses points d’entrée OS et de threading. |
| Windows | `kernel32.dll` + `ntdll.dll` ; ni MSVC CRT ni UCRT. |
| FreeBSD | Appels système noyau directs. |
| Embarqué | Fonctions *bare-metal* ; aucun runtime OS. |

macOS utilise l’ABI de bibliothèque système prise en charge plutôt que de s’appuyer sur une
interface d’appels système directs instable. Windows utilise la frontière DLL déclarée.
Les frameworks GPU et les bibliothèques étrangères demandées par l’application introduisent des
dépendances supplémentaires qui doivent être déclarées et auditées séparément.
Les programmes WASM-WASI utilisent les imports WASI de leur hôte ; il s’agit d’une frontière d’exécution
distincte, et non d’une revendication d’exécutable natif autonome.

## 2. Pourquoi c’est important {#2-why-this-matters}

Le contrat AOT rend explicites les accès au système d’exploitation et les dépendances d’exécution. Sur Linux,
le respecter supprime la dépendance à la version de libc de la distribution ; les fonctionnalités du noyau
et l’architecture cible continuent toutefois de contraindre la compatibilité. Il rend également
l’implémentation du runtime inspectable. Ni cette
conception ni l’absence d’une bibliothèque liée ne prouvent à elles seules la sécurité ou les performances
d’un programme particulier.

## 3. Ce que cela exclut {#3-what-this-rules-out}

Il s’agit d’exigences pour un runtime AOT généré conforme, et non d’une
description de chaque chemin d’implémentation actuel ni d’une interdiction de la libc dans la CLI hôte :

- Les opérations sur les fichiers, le réseau, le temps et les processus doivent utiliser la frontière cible
  ci-dessus. Les enveloppes libc Linux telles que `open`, `socket`, `clock_gettime` et
  `__errno_location` ne doivent pas remplacer les appels système directs.
- L’allocation doit utiliser l’allocateur de Verum et les primitives de projection mémoire du système d’exploitation, plutôt
  que `malloc`, `calloc`, `realloc` ou `free` d’un runtime C.
- Les opérations sur les octets et les chaînes doivent utiliser des implémentations internes ou des
  intrinsèques LLVM adaptés. LLVM pouvant abaisser un intrinsèque vers un appel de bibliothèque,
  l’objet final et l’édition de liens nécessitent tout de même une inspection.
- Le formatage et l’analyse syntaxique des nombres doivent utiliser des implémentations internes plutôt
  que `printf`, `snprintf`, `strtol` ou `strtod` de la libc.
- Le threading doit suivre la frontière de la plateforme. Linux ne doit pas dépendre de
  `pthread` ; sur macOS, les points d’entrée pthread font partie de la frontière `libSystem`
  autorisée. Windows utilise ses propres API système.
- La gestion des erreurs doit suivre l’ABI cible : par exemple, les résultats d’appels système Linux
  portent des valeurs `errno` négatives ; macOS peut utiliser `__error` de `libSystem`.

## 4. La discipline du triplet cible {#4-the-target-triple-discipline}

Les décisions propres à chaque plateforme dans le code généré — numéros d’appels système, dispositions de
structures, points d’entrée `errno` et conventions d’appel — doivent lire le
triplet **cible**. Les décisions basées sur l’hôte via `#[cfg(target_os = "...")]` ne peuvent pas se substituer
à la cible demandée.

`crates/verum_codegen/src/llvm/target_triple.rs` fournit les prédicats canoniques
Linux / Darwin / Windows et d’architecture. La configuration de l’édition de liens,
les points d’entrée et les bibliothèques cibles doivent concorder avec cette même cible.

## 5. Procédure de vérification {#5-verification-procedure}

Auditez le téléchargement exact de la CLI et le programme généré exact selon des
**critères différents**. Consignez leur cible, leur configuration de build et leur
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

Pour un **programme AOT Linux généré**, rejetez glibc/musl et les bibliothèques d’exécution
non prévues. Une revendication de **ELF entièrement statique** exige en outre de
vérifier qu’il n’y a ni interpréteur de programme ni dépendance à une bibliothèque dynamique ;
l’édition de liens statique seule n’exclut pas une libc liée statiquement.
Inspectez également les symboles et les entrées de l’éditeur de liens. Pour les programmes macOS et
Windows générés, comparez les imports avec la frontière de la plateforme AOT et toute
bibliothèque de fonctionnalité explicitement demandée.

Pour la **CLI hôte**, comparez les imports et les versions de symboles avec une installation
vierge d’un OS pris en charge, puis exécutez des tests de compatibilité sur ce socle de référence.
Les exigences de symboles glibc sous Linux sont des contraintes de compatibilité, et non une violation
sans libc de la CLI. OpenSSL, les bibliothèques d’exécution C++ et les composants CRT Windows
ne doivent pas être supposés présents sur chaque installation ; vérifiez leur disponibilité sur
le socle déclaré et empaquetez ou supprimez les dépendances absentes.
La vérification rapide sans libc de l’AOT ne remplace pas ce test sur hôte vierge.

`scripts/ci/check_no_libc_link.sh` compile un
**programme témoin AOT généré** dans un espace de travail temporaire unique, ou inspecte
un exécutable existant avec `--artifact PATH`. L’inspecteur sélectionne ELF,
Mach-O ou PE à partir de l’artefact, indépendamment de l’hôte. Les imports inconnus,
les outils manquants, les échecs d’inspection, les sorties malformées et les formats non pris en charge
produisent un résultat en échec. Les contrôles Linux n’autorisent aucun runtime dynamique ni
chargeur en espace utilisateur ; les contrôles macOS autorisent exactement `libSystem` ; les contrôles Windows
autorisent `kernel32`/`ntdll` et inspectent également les imports différés. Les bibliothèques FFI ou
de capacités explicitement demandées par l’application nécessitent un audit distinct.

Des tests de non-régression couvrent les décisions de dépendance et l’isolation des tests témoins. Les vérifications
d’artefacts réels ELF, PE et Mach-O de la CLI hôte ont rejeté leurs dépendances au titre de
la politique AOT ; les contrôles Darwin générés ont réussi. L’inspection des dépendances
n’exécute pas l’artefact. Ces
vérifications n’établissent ni l’absence de libc statique, ni une couverture complète du runtime, ni
l’exécution sous Linux/Windows. La compatibilité de la CLI hôte demeure une exigence de publication
distincte.

## 6. Implémentation et vérifications restantes {#6-implementation-and-remaining-checks}

La génération de code AOT sous Linux élimine plusieurs fuites historiques vers la libc
en abaissant directement les opérations via de l’IR LLVM sensible à la cible et des
appels système Linux :

- **Errno et identité de processus/thread** : l’AOT Linux évite les symboles glibc
  `__errno_location`, `getpid` et `gettid`, en dérivant `errno` directement des
  valeurs de retour négatives des appels système Linux et en émettant directement
  `SYS_getpid` / `SYS_gettid`.
- **Primitives mathématiques et mémoire** : le reste flottant (`fmod`) et les routines
  mémoire/chaînes en bloc (`memcpy`, `strlen`) utilisent des abaissements en ligne
  autonomes ou des intrinsèques LLVM sûres pour la cible plutôt que d’importer des
  symboles libc.
- **Discipline du triplet cible** : les décisions d’abaissement par plateforme dans
  `verum_codegen` lisent `module.get_triple()` via
  `crates/verum_codegen/src/llvm/target_triple.rs`, éliminant les fuites liées à
  `#[cfg(target_os = "...")]` de l’hôte lors de la compilation croisée.
- **Formatage numérique** : l’affichage ordinaire des entiers et des `Float` utilise un
  formatage autonome et un rédacteur commun sensible à la cible. Des vérifications
  ciblées du code généré couvrent l’ordre des sorties mixtes, les valeurs `f64`
  minuscules et très grandes finies, le zéro signé, les écritures partielles et les
  imports cibles.

Ces vérifications couvrent l’abaissement depuis les sources, l’exécution LLVM/JIT et
les objets émis ; l’exécution complète via la CLI et l’acceptation sur le système cible
restent distinctes.

Les éléments suivants requièrent encore une acceptation AOT générée :

| Surface | Limitation actuelle |
|---------|---------------------|
| Formatage numérique | L’affichage `f64` par défaut et la conversion flottant-vers-texte utilisent le formateur autonome partagé. La précision explicite, la conversion uniquement depuis les sources et les autres modes de présentation nécessitent des vérifications sémantiques distinctes. Une vérification de formatage réussie ne certifie pas tous les chemins de sortie ni tous les chemins d’édition de liens. |
| Repli de l’éditeur de liens | `NoLibcConfig::nostdlib_cc_driver_enabled` dans `crates/verum_codegen/src/link.rs` est désactivé par défaut (activable explicitement via `VERUM_NOSTDLIB_CC_DRIVER`). Le repli vers le pilote du compilateur peut donc ajouter des bibliothèques d’exécution par défaut aux programmes générés. L’existence d’une configuration sans libc dans les sources ne prouve pas que chaque édition de liens finale l’utilise. |

Les chemins de terminal de la bibliothèque standard (`core/term/raw/termios.vr` et
`core/term/event/source.vr`) ne contiennent aucune déclaration `@ffi("libc")` : le contrôle
du terminal sous Linux utilise des appels système `ioctl` directs (`core.sys.linux.syscall`),
macOS utilise la frontière documentée `libSystem` (`core.sys.darwin.libsystem`),
et la scrutation de disponibilité passe par `core.sys.common` et
`kernel32.dll` sous Windows.

Les surfaces hôtes ci-dessous ont une **exigence de portabilité distincte**, et non
une interdiction générale de la libc :

| Surface hôte | Ce qui doit être vérifié |
|--------------|--------------------------|
| CLI distribuée | Le workflow de build effectue un test rapide sur `--version` et vérifie l’exécutable empaqueté pour détecter les dépendances externes Git/OpenSSL. Cette vérification ne certifie ni les versions de symboles Linux, ni la disponibilité du runtime Windows, ni l’exécution sur un OS vierge. [Installation](../getting-started/installation.md#what-the-verum-binary-itself-links-against) fournit le lien vers les preuves d’inspection d’artefacts et explique les vérifications de compatibilité requises. |
| Réseau de l’interpréteur | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` utilise `std::net` et les opérations socket de la libc. Ce sont des choix d’implémentation hôte autorisés, soumis au socle OS pris en charge et à la parité d’API avec l’AOT. |
| FFI de l’interpréteur | `crates/verum_vbc/src/ffi/platform/linux.rs` utilise les fonctions libc de chargement dynamique et de projection mémoire. Ses dépendances hôtes et les bibliothèques étrangères explicitement demandées nécessitent leurs propres vérifications de déploiement ; elles ne doivent pas devenir des dépendances implicites du runtime AOT. |

L’abaissement des exceptions sous Linux utilise désormais les intrinsèques SJLJ de LLVM ; Darwin utilise
`_setjmp` / `longjmp` de `libSystem`. Cela supprime l’ancienne affirmation selon laquelle le corps Linux
appelle nécessairement la libc, mais l’artefact résultant nécessite tout de même ses propres
vérifications d’édition de liens et d’exécution.

Un programme témoin AOT qui réussit n’établit que la frontière inspectée pour ce
programme précis. D’autres chemins émis nécessitent encore des vérifications d’inspection et d’exécution.
La conformité complète sans libc de l’AOT demeure inachevée ; la portabilité de la CLI est
validée séparément.

## 7. Responsable et mécanisme {#7-owner-and-mechanism}

Les mainteneurs de la génération de code et du runtime sont responsables de la frontière stricte de l’AOT généré et de
l’invariant au niveau source d’absence de couche intermédiaire C/C++.
Les mainteneurs de l’interpréteur doivent préserver la sémantique des opérations du langage et de la plateforme
entre les niveaux. Les mainteneurs des publications sont responsables de la compatibilité de la CLI avec un
socle OS vierge pris en charge. Les revues doivent préciser quel artefact est concerné
et appliquer les vérifications correspondantes ; les violations AOT et les défauts d’empaquetage
hôte doivent rester visibles sans confondre les deux exigences.

## 8. Références croisées {#8-cross-references}

- [Contrats d’intrinsèques, de copie de valeurs et d’ABI](/fr/docs/architecture/intrinsic-and-abi-contracts) — autorité de distribution des intrinsèques VBC, références retournées, copie de valeurs, tampons d’octets FFI et abaissement multi-cibles
- [Stdlib → Intrinsèques](/fr/docs/stdlib/intrinsics) — surface des intrinsèques VBC fournis par le compilateur
- [Installation et dépendances du binaire distribué](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Architecture → Pipeline de compilation](./compilation-pipeline.md)
- [Architecture → Génération de code](./codegen.md)
- [Architecture → Niveaux d’exécution](./runtime-tiers.md)
- [Vérification → Attestation de génération de code](../verification/codegen-attestation.md)
