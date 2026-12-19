---
sidebar_position: 13
title: "regions — calcul de régions de Tofte-Talpin"
description: "Interface utilisateur de l'analyse par calcul de régions de Verum — modélisez et raisonnez sur les valeurs typées par région, les environnements de durée de vie et les vérifications d'échappement."
locale: "fr"
canonicalId: "stdlib/security/regions"
canonicalSha256: "0bb3e12e80012899"
slug: "/fr/docs/stdlib/security/regions"
---

# `core.security.regions` — calcul de régions {#core-security-regions-region-calculus}

## Qu’est-ce que ce module, concrètement ? {#what-is-this-module-really}

Ce module n’est PAS un allocateur de régions à l’exécution. Il s’agit de **l’interface utilisateur de l’analyse par calcul de régions de Verum** — une petite boîte à outils de types et de fonctions permettant de *modéliser* les durées de vie, les ensembles de régions et la porte de sûreté contre l’échappement que le compilateur utilise en interne.

Le véritable allocateur à l’exécution (pointeur incrémental, arène générationnelle) réside dans **[`core.mem.arena`](/fr/docs/stdlib/mem)**, et le pool d’arènes par requête de Weft dans [`core.net.weft.arena_pool`](/fr/docs/stdlib/net/weft/overview). Ce fichier constitue la formalisation en théorie des régions qui accompagne ces composants — afin que les analyses, les tests et les passes de vérification personnalisées puissent manipuler les régions par programmation.

### Deux choses que l’on appelle toutes deux « régions » {#two-things-that-both-get-called-regions}

| Concept | Emplacement | Ce que c’est |
|---|---|---|
| **Arène typée par région** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool` | Un allocateur actif à pointeur incrémental avec invalidation en masse en O(1). Utilisé à l’exécution. |
| **Calcul de régions** | `core.security.regions` (ce fichier) | Algèbre de Tofte-Talpin : `Lifetime`, `LifetimeSet`, `LifetimeEnv`, vérification d’échappement. Utilisé par le système de types, les passes de vérification et la métaprogrammation. |

Si vous écrivez du code applicatif ordinaire et souhaitez une portée allouée sur arène, c’est le premier mécanisme qu’il vous faut — consultez la documentation de [`mem`](/fr/docs/stdlib/mem) et du [pool d’arènes Weft](/fr/docs/stdlib/net/weft/overview).

Si vous construisez une extension du compilateur, un analyseur statique ou une passe de vérification qui doit raisonner sur des valeurs typées par région, ce module est votre boîte à outils.

## Calcul de Tofte-Talpin — rappel en 30 secondes {#tofte-talpin-calculus-30-second-refresher}

Un calcul de régions attribue à chaque allocation un *nom* — une région — et garantit que les références ne survivent jamais à leur région. Introduit à l’origine par Tofte et Talpin (1997) pour ML, il constitue le fondement théorique du suivi des durées de vie dans Verum.

```
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...utiliser x...
end   // la région ρ est désallouée ici
```

Le système de types requiert trois concepts :

1. **Durées de vie** — des noms symboliques pour les régions (`ρ`, `σ`, …).
2. **Ensembles de régions** — les régions dont dépend un type.
3. **Vérification d’échappement** — une fonction retournant une valeur associée à la région `ρ` doit être appelée depuis un appelant dont la portée inclut `ρ`.

Ce module vous fournit chacun de ces concepts sous forme de types de données Verum.

---

## API {#api}

### Durées de vie et ensembles de régions {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Une région abstraite — une durée de vie nommée.
public type Lifetime is { name: Text };

/// Construit une durée de vie à partir de son nom.
public fn region(name: Text) -> Lifetime;

/// Un ensemble de régions — un ordre déterministe rend le hachage
/// et la comparaison prévisibles.
public type LifetimeSet is { regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Environnements de durée de vie — « quelles régions sont actuellement dans la portée » {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Empile une nouvelle région dans la portée — modélise l'entrée dans `letregion`.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Valeurs typées par durée de vie {#lifetime-typed-values}

```verum
/// Un type associé à l'ensemble des régions dont il dépend.
/// `payload` est une représentation affichable ("List<Int>", "Tree"),
/// conservée sous forme de Text car ce module est agnostique vis-à-vis
/// du système de types spécifique analysé.
public type LifetimeType is {
    payload: Text,
    regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Vérification d’échappement — la porte de sûreté {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { region: Lifetime, returned_type: Text };

/// Retourne Ok si et seulement si chaque région dont dépend le type
/// figure dans l'environnement de l'appelant. Escape signale la région
/// incriminée et le type qui l'emporterait hors de portée.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

## Exemple rapide — modéliser une vérification d’échappement `letregion` {#quick-example-modelling-a-letregion-escape-check}

```verum
mount core.security.regions.{
    region, region_set, region_env, region_type,
    check_no_escape, EscapeVerdict,
};

// L'environnement de l'appelant contient les régions ρ et σ.
let env = region_env([
    region("ρ".into()),
    region("σ".into()),
]);

// La valeur retournée dépend de la région τ — qui N'EST PAS
// dans l'environnement de l'appelant.
let returned = region_type(
    "List<Int>".into(),
    region_set([region("τ".into())]),
);

match check_no_escape(returned, env) {
    EscapeVerdict.Ok =>
        print("safe: no escape"),
    EscapeVerdict.Escape { region: r, returned_type: t } =>
        print(f"ERROR: {t} would carry region {r.name} out of scope"),
}
// → ERROR: List<Int> would carry region τ out of scope
```

Combinez `region_env_push` avec `region_set_union` pour modéliser l’entrée et la sortie des portées `letregion`, l’ensemble de régions d’un type produit (union des régions de chaque composante), etc.

---

## Quand l’utiliser directement ? {#when-do-i-use-this-directly}

**Rarement.** Le code applicatif ne touche pas à ce module — vous utilisez les régions via les constructions de niveau langage `letregion` / `@lifetime`, et le compilateur appelle `check_no_escape` en interne.

Usages directs légitimes :

- **Écrire une passe de vérification** qui raisonne sur les échappements de régions — votre passe calcule des `LifetimeType` et interroge `check_no_escape`.
- **Implémenter un DSL** qui intègre le suivi des régions dans des constructeurs de types personnalisés.
- **Travaux académiques** — reproduire des preuves de sûreté de Tofte-Talpin en Verum.

Pour une allocation par portée adossée à une arène au quotidien, tournez-vous vers [`core.mem.arena`](/fr/docs/stdlib/mem) (le véritable allocateur à pointeur incrémental) ou [`core.net.weft.arena_pool`](/fr/docs/stdlib/net/weft/overview) (pool d’arènes par requête).

---

## Relation avec CBGR et `@lifetime` {#relationship-to-cbgr-and-lifetime}

Verum dispose de trois disciplines mémoire complémentaires :

| Discipline | Coût par déréférencement | Garantie |
|---|---|---|
| [CBGR](/fr/docs/language/cbgr) (références générationnelles à capacités) par défaut | 1,2–1,7 ns (objectif de conception ≤ 15 ns) | Sûreté des références générationnelles ; gère des durées de vie hétérogènes |
| `@lifetime('r)` + régions (ce calcul) | 0 ns | Non-échappement à la compilation ; durées de vie homogènes |
| `&unsafe T` brut | 0 ns | Sûreté jurée par l’appelant ; trappe d’évacuation |

Le runtime ne voit jamais la région — la génération de code efface le calcul après l’exécution de la vérification d’échappement. Les régions vous offrent les performances des pointeurs bruts **avec** la sûreté à la compilation, à condition que la durée de vie de vos données tienne dans une seule portée.

En pratique, les chemins par requête de Weft utilisent les régions ; les objets métier à longue durée de vie utilisent CBGR. Les deux interopèrent.

---

## Angle sécurité — pourquoi les régions résident dans `core.security` {#security-angle-why-regions-live-in-core-security}

Le calcul sous-tend la garantie à la compilation que des données sensibles ne peuvent pas fuir *par réutilisation mémoire* :

1. **Nettoyage local à la portée.** L’arène de requête de Weft est réinitialisée à l’achèvement de la requête ; le calcul de régions prouve qu’aucune référence vers cette arène ne survit au-delà de la requête.
2. **Isolation.** Les références typées par région sont *non transférables au niveau des types* — un gestionnaire ne peut pas transmettre un `&'req Token` à une tâche d’arrière-plan.
3. **Audit.** Chaque paramètre typé par région dans une signature de fonction constitue un contrat à la compilation précisant quelle frontière mémoire la fonction respecte.

Voyez le calcul de régions comme « la manifestation typée d’une portée de requête » — les arènes à l’exécution *implémentent* les portées, le calcul les *décrit*.

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/regions.vr` | Interface du calcul de Tofte-Talpin |

## Modules associés {#related-modules}

- [`core.mem.arena`](/fr/docs/stdlib/mem) — l’allocateur à pointeur incrémental à l’exécution qui implémente les régions en mémoire.
- [`core.net.weft.arena_pool`](/fr/docs/stdlib/net/weft/overview) — pool d’arènes par requête reposant sur `GenerationalArena`.
- [`labels`](/fr/docs/stdlib/security/labels) — étiquettes de classification à l’exécution et comparaisons explicites de flux, distinctes des régions mémoire.
- [`language/cbgr`](/fr/docs/language/cbgr) — le modèle mémoire par défaut que les régions complètent.

## Références {#references}

- Tofte & Talpin, « Region-based memory management » (1997) — l’article fondateur.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, « Region-based memory management in Cyclone » (2002) — le système de régions de Cyclone qui a fortement influencé la conception de Verum.
- Tofte, Birkedal, Elsman, Hallenberg, « A retrospective on region-based memory management » (2004) — bilan sur 30 ans.
