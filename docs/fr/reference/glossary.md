---
sidebar_position: 7
title: Glossaire
description: "Documentation Verum : Glossaire."
locale: "fr"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/fr/docs/reference/glossary"
---

# Glossaire {#glossary}

Termes qui reviennent tout au long de la documentation Verum, avec leur
signification précise.

## Démarrage rapide {#quick-start}

Retrouvez quatre notions fondamentales de Verum réunies dans un même extrait
exécutable : un type de raffinement (`Score`), un type somme (`Outcome`), un
test de motif (`is`) et un évaluateur pur :

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**Type affine** (*Affine type*) — Type dont les valeurs peuvent être utilisées au plus une fois ; le
compilateur interdit la duplication mais autorise l’abandon. Déclaré avec
`type affine T is ...`.

**AOT** — Compilation *Ahead-of-Time* (anticipée). Le backend LLVM de Verum qui produit
des binaires natifs. Niveau 1 du modèle d’exécution à deux niveaux.

**Aliasing** — Plusieurs références vers la même valeur. Règles de Verum :
un nombre quelconque de références immuables (`&T`), ou exactement une référence mutable (`&mut T`).

**Attribut** (*Attribute*) — Annotation au moment de la compilation écrite avec le préfixe `@`, telle
que `@derive(Clone)` ou `@verify(formal)`.

## C {#c}

**Capacité** (*Capability*) — (1) Dans le système de contextes, une dépendance
d’exécution ou une permission déclarée (telle que `Database` ou
`Database with [Read]`) fournie via `provide` et demandée via `using [...]`.
(2) Dans CBGR, l’un des huit bits indiquant les opérations autorisées sur une
référence (`READ`, `WRITE`, `EXECUTE`, `DELEGATE`, `REVOKE`, `BORROWED`,
`MUTABLE`, `NO_ESCAPE`), soumis à une atténuation monotone.

**CBGR** — *Capability-Based Generational References* (références générationnelles
à capacités). Le mécanisme par défaut de sûreté mémoire de Verum, visant un
surcoût de vérification à l’exécution `< 15 ns` par déréférencement.

**Cog** — Un paquet Verum. Archive distribuable contenant du VBC (Verum Bytecode),
des métadonnées et des certificats de preuve optionnels.

**Propriété computationnelle** (*Computational property*) — Classification à la
compilation des effets de bord inférée par le vérificateur de types (`Pure`,
`IO`, `Async`, `Fallible`, `Mutates`, `Divergent`) sans aucun surcoût à
l’exécution. Distincte des contextes d’exécution (`using [...]`) ; Verum n’a
pas d’effets algébriques.

**Contexte** (*Context*) — Interface de dépendance d’exécution déclarée demandée
via `using [...]` et fournie via `provide`. Remplace les variables globales et
les variables locales au fil d’exécution.

**Contrat** (*Contract*) — Une spécification de fonction ou de boucle :
`requires`, `ensures` (ou `where ensures`), `invariant` de boucle et `decreases`.

**Cubique** (*Cubical*) — Théorie des types cubique. Le fondement de Verum pour les types chemins
et les types inductifs supérieurs avec univalence computationnelle.

## D {#d}

**Type dépendant** (*Dependent type*) — Un type qui dépend d’une valeur. Types Π (types de
fonctions dont le retour dépend d’un argument), types Σ (paires dont le
second élément dépend du premier), types chemins.

**Dérivation** (*Derive*) — Génération automatique d’implémentations de protocoles via
`@derive(P)`.

## E {#e}

**Époque** (*Epoch*) — Version supplémentaire vérifiée par rapport aux métadonnées d’allocation dans
les instantanés de référence CBGR. Les époques avancent via des opérations explicites, et non selon une
horloge périodique. L’épuisement des générations d’allocation est géré séparément. Voir
[Gestion de la mémoire](/fr/docs/stdlib/mem).

**Analyse d’échappement** (*Escape analysis*) — Inférence au moment de la compilation déterminant si une référence peut
survivre à la portée qui l’a produite. Utilisée pour promouvoir `&T` en `&checked T`.

**Mode d’exécution** (*Execution mode*) — Interpréteur (interprétation directe du VBC,
démarrage instantané) ou AOT (VBC abaissé via LLVM pour CPU, ou
MLIR pour le code `@device(gpu)`). Verum n’a pas de niveau JIT.
Voir **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)**.

**Niveau d’exécution** (*Execution tier*) — L’un des deux niveaux de compilation et
d’exécution de Verum : **Niveau 0** (interpréteur direct de bytecode VBC) et
**Niveau 1** (compilation LLVM AOT en binaire natif). Indépendant du niveau de
référence. Voir **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)**.

## F {#f}

**FatRef** — Référence de 32 octets pour les types sans taille fixe (*unsized*, tranches, `dyn`).

**FFI** — *Foreign Function Interface* (interface de fonctions étrangères). Blocs
`ffi Name { ... }` porteurs de contrats et déclarations `@extern(...)` prenant
en charge les conventions d’appel `"C"`, `"stdcall"`, `"fastcall"`, `"sysv64"`,
`"system"`, `"interrupt"` et `"naked"`. Voir **[Langage → FFI](/fr/docs/language/ffi)**.

## G {#g}

**Génération** (*Generation*) — Compteur de 32 bits dans l’en-tête CBGR d’une allocation,
incrémenté à la libération. Une référence portant une génération obsolète est rejetée.

**Générique** (*Generic*) — Type ou fonction paramétré par des types, des valeurs constantes,
des durées de vie, des sortes (*kinds*) ou des contextes.

## H {#h}

**HIT** — *Higher-Inductive Type* (type inductif supérieur). Un type somme doté de constructeurs de chemins —
c.-à-d. des constructeurs qui produisent des égalités, et pas seulement des valeurs.

**HoTT** — *Homotopy Type Theory* (théorie des types homotopique). La famille de théories des types dans laquelle
les types chemins et l’univalence sont de première classe. Verum en implémente un fragment
cubique.

## I {#i}

**Compilation incrémentale** (*Incremental compilation*) — Recompilation uniquement des fonctions dont
le code source ou les dépendances ont changé. Mode par défaut de Verum.

**Invariant** — Propriété qui est vérifiée à chaque itération d’une boucle,
énoncée avec la clause `invariant`.

**`is`** — Mot-clé réservé. Utilisé dans `type T is ...` et comme opérateur de motif /
test de type.

## L {#l}

**Type linéaire** (*Linear type*) — Type dont les valeurs doivent être utilisées exactement une fois.
Plus strict que le type affine.

**LSP** — *Language Server Protocol*. `verum lsp` implémente LSP 3.17.

## M {#m}

**Méta-fonction** (*Meta function*) — `meta fn` — une fonction qui s’exécute au moment de la compilation.

**Module** — Un fichier `.vr` ou un répertoire contenant `mod.vr`. Importé avec
`mount`.

## N {#n}

**Nurserie** (*Nursery*) — Portée de concurrence structurée. Possède un ensemble de tâches ; ne
retourne pas tant qu’elles n’ont pas toutes été jointes ou annulées.

## O {#o}

**Obligation** — Exigence de preuve générée par le vérificateur, telle
que « prouver que `xs[i]` est dans les bornes » ou « prouver que la postcondition est satisfaite ».

**Règle d’orphelin** (*Orphan rule*) — Cohérence d’implémentation de protocole inter-cogs : une implémentation
`implement P for T` n’est valide que si `P` ou `T` provient du cog
qui la définit.

## P {#p}

**Type chemin** (*Path type*) — `Path<A>(a, b)` — une preuve que `a` et `b` sont égaux
dans le type `A`, traitée comme une donnée pouvant être transportée.

**Portefeuille (vérification)** (*Portfolio*) — Exécution en parallèle de plusieurs adaptateurs de solveurs sur
la même obligation avec validation croisée.

**Protocole** (*Protocol*) — Nom donné par Verum à ce que d’autres langages appellent un trait
ou une interface. Déclaré par `type P is protocol { ... };`.

## R {#r}

**Niveau de référence** (*Reference tier*) — L’un des trois niveaux de sûreté
des références CBGR de Verum : **Niveau 0** (`&T` / `&mut T`, référence CBGR
gérée par défaut avec un objectif de validation `< 15 ns`), **Niveau 1**
(`&checked T` / `&checked mut T`, référence à échappement prouvé sûr par le
compilateur avec `0 ns` de vérification à l’exécution) et **Niveau 2**
(`&unsafe T` / `&unsafe mut T`, référence non vérifiée à surcoût `0 ns`
nécessitant une preuve de sûreté manuelle). Indépendant du niveau d’exécution.

**Type de raffinement** (*Refinement type*) — Un type accompagné d’un prédicat que chaque valeur doit
satisfaire : `Int { self > 0 }`.

**Réflexion de raffinement** (*Refinement reflection*) — Extension du vocabulaire de raffinement en
rendant des prédicats utilisateur purs disponibles comme définitions SMT.

## S {#s}

**Honnêteté sémantique** (*Semantic honesty*) — Règle de Verum selon laquelle les noms de types décrivent le sens,
et non l’implémentation : `List` (et non `Vec`), `Text` (et non `String`).

**SMT** — *Satisfiability Modulo Theories*. La classe de solveurs à laquelle le backend
de vérification de Verum délègue les obligations. Au niveau du langage, Verum ne se lie
à aucun solveur SMT particulier ; l’implémentation répartit les obligations vers
des adaptateurs de solveurs derrière le routeur de capacités.

**SSA** — *Static single assignment form* (forme à assignation unique statique). Utilisée par l’analyse CBGR.

**Concurrence structurée** (*Structured concurrency*) — Concurrence organisée en portées lexicales
(nurseries) qui possèdent la durée de vie de leurs tâches.

## T {#t}

**Tâche** (*Task*) — Unité d’exécution asynchrone. Lancée avec `spawn` ; jointe via
un `JoinHandle`.

**Théorème** (*Theorem*) — Énoncé prouvé déclaré avec le mot-clé `theorem`.

**Interopérabilité des théories** (*Theory interop*) — `core.theory_interop`, le
module de la bibliothèque standard orienté recherche qui organise des théories
représentées formellement comme des objets dans un ∞-topos, traduit entre elles
via des extensions de Kan et vérifie la cohérence via des conditions de
descente.

**ThinRef** — Référence de 16 octets pour les types de taille connue (*sized*).

**Niveau** (*Tier*) — Voir « Niveau d’exécution » et « Niveau de référence ».

**Transport** — Déplacement d’une valeur le long d’un chemin au niveau des types. Opération clé
en théorie des types cubique.

## U {#u}

**Univalence** — L’axiome « l’équivalence de types est l’égalité de types ». Verum
l’implémente de manière computationnelle dans son fragment cubique.

## V {#v}

**V-LLSI** — *Verum Low-Level System Interface*. Couche noyau sans FFI (*zero-FFI*).

**VBC** — *Verum ByteCode* (bytecode Verum). La représentation intermédiaire unifiée du compilateur.
Chaque niveau s’exécute sur VBC.

**VCS** — *Verum Conformance Suite*. La suite complète de tests de conformité du langage
dans `vcs/`.
