---
sidebar_position: 13
title: "regions — calcul de régions de Tofte-Talpin"
description: "Types de données algébriques et fonctions de vérification d'échappement pour modéliser les régions de Tofte-Talpin, les environnements de durée de vie et les ensembles de régions."
status: partial
status_detail: "Anneau 5 (domaine). core-tests/security/regions réussit sous l'interpréteur ; les arènes générationnelles d'exécution résident dans core.mem.arena, et la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/fr/docs/stdlib/security/regions"
---

# `core.security.regions` — calcul de régions {#core-security-regions-region-calculus}

**Anneau 5 (`domain`) — Modèle algébrique du calcul de régions de Tofte-Talpin**

## Qu’est-ce que ce module, concrètement ? {#what-is-this-module-really}

Ce module n’est **pas** un allocateur de régions à l’exécution, et ce n’est **pas** non plus une
passe automatique du compilateur. C’est une **boîte à outils algébrique** autonome composée de
types de données Verum ordinaires et de fonctions pures qui vous permettent de *modéliser*
par programmation les durées de vie de Tofte-Talpin, les ensembles de régions, les environnements
de durée de vie et la vérification de sûreté contre l’échappement.

Le véritable allocateur à pointeur incrémental à l’exécution réside dans
**[`core.mem.arena`](/fr/docs/stdlib/mem)** (`GenerationalArena`), et
le pool d’arènes par requête de Weft réside dans
[`core.net.weft.arena_pool`](/fr/docs/stdlib/net/weft/overview)
(`ArenaPool`). `core.security.regions` est le modèle algébrique compagnon
— utile pour les analyses, les tests, les DSL et les outils de vérification personnalisés qui
raisonnent sur des ensembles de régions en tant que valeurs explicites.

### Deux choses que l’on appelle toutes deux « régions » {#two-things-that-both-get-called-regions}

| Concept | Emplacement | Ce que c’est |
|---|---|---|
| **Arène générationnelle à l’exécution** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Un allocateur actif à pointeur incrémental avec invalidation en masse en O(1) par incrémentation de génération. Utilisé à l’exécution. |
| **Modèle de calcul de régions** | `core.security.regions` (ce module) | Algèbre de Tofte-Talpin sous forme de types de données ordinaires à l’exécution : `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` et `check_no_escape`. |

Si vous écrivez du code applicatif ordinaire et souhaitez une
portée allouée sur arène, utilisez les allocateurs à l’exécution dans
[`core.mem.arena`](/fr/docs/stdlib/mem) ou
[le pool d’arènes Weft `arena_pool`](/fr/docs/stdlib/net/weft/overview).

Si vous construisez un analyseur statique, un DSL ou un harnais de test qui modélise
des valeurs typées par région et vérifie explicitement les conditions d’échappement, ce
module fournit ces structures de données.

## Démarrage rapide {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // L'environnement de l'appelant commence avec les régions ρ et σ, puis entre dans la région interne τ.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // Une valeur composite dépend à la fois de ρ et de τ.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // Sûre dans inner_env (τ est encore vivante), mais rejetée comme valeur de retour vers outer_env.
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Calcul de Tofte-Talpin — rappel en 30 secondes {#tofte-talpin-calculus-30-second-refresher}

Dans un calcul de régions, chaque allocation est étiquetée par un nom de *région*
et les références ne peuvent jamais survivre à la région qui possède leur cible.
Introduit à l’origine par Tofte & Talpin (1997) pour ML, le calcul classique
s’articule autour de trois concepts :

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...utiliser x...
end   // la région ρ est désallouée ici
```

1. **Durées de vie** — des noms symboliques pour les régions (`ρ`, `σ`, …).
2. **Ensembles de régions** — les régions dont dépend un type.
3. **Vérification d’échappement** — une valeur retournée dont le type dépend de la région `ρ`
   n’est valide que lorsque l’environnement de l’appelant inclut `ρ`.

`core.security.regions` représente chacun de ces concepts sous forme de types Verum
ordinaires. Verum lui-même n’expose **pas** de syntaxe `letregion` ni de passe de régions
`@lifetime` imposée par le compilateur ; les appels à `check_no_escape` sont des appels
de bibliothèque explicites effectués par votre code d’analyse.

---

## API {#api}

Les quatre types d’enregistrement (`Lifetime`, `LifetimeSet`, `LifetimeEnv` et
`LifetimeType`) ainsi que `EscapeVerdict.Escape` exposent leurs champs en `public`,
aux côtés des constructeurs et des assistants d’opérations sur ensembles ci-dessous.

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
public type Lifetime is { public name: Text };

/// Construit une durée de vie à partir de son nom.
public fn region(name: Text) -> Lifetime;

/// Un ensemble de régions adossé à une List<Lifetime>.
/// `region_set_union` et `region_env_push` préservent l'ordre d'insertion et dédupliquent par nom.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Environnements de durée de vie — « quelles régions sont actuellement dans la portée » {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Empile une nouvelle région dans la portée — modélise l'entrée dans une portée de région.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Valeurs typées par durée de vie {#lifetime-typed-values}

```verum
/// Un type associé à l'ensemble des régions dont il dépend.
/// `payload` est une représentation affichable ("List<Int>", "Tree"),
/// conservée sous forme de Text afin que le modèle reste agnostique
/// vis-à-vis du système de types analysé.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Vérification d’échappement — la porte de sûreté {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// Retourne Ok si et seulement si chaque région dont dépend le type
/// figure dans l'environnement de l'appelant. Escape signale la région
/// incriminée et le type qui l'emporterait hors de portée.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

Combinez `region_env_push` avec `region_set_union` (comme illustré dans le [Démarrage rapide](#quick-start)) pour modéliser l’entrée et la sortie de portées imbriquées, ou calculez l’ensemble de régions d’un type produit comme l’union des ensembles de régions de ses composantes.

---

## Quand l’utiliser directement ? {#when-do-i-use-this-directly}

Le code applicatif appelle rarement `core.security.regions` directement.
Les usages directs légitimes comprennent :

- **Écrire un outil d’analyse ou de vérification** qui modélise les échappements
  de régions — calculez des valeurs `LifetimeType` et interrogez `check_no_escape`.
- **Implémenter un DSL** qui suit des portées de régions abstraites en espace
  utilisateur.
- **Travaux pédagogiques ou de méthodes formelles** — expérimenter les
  prédicats d’échappement de Tofte-Talpin en Verum.

Pour une allocation par portée adossée à une arène au quotidien, utilisez
[`core.mem.arena`](/fr/docs/stdlib/mem) (`GenerationalArena`) ou
[`core.net.weft.arena_pool`](/fr/docs/stdlib/net/weft/overview)
(`ArenaPool`).

---

## Relation avec CBGR et les arènes mémoire {#relationship-to-cbgr-and-memory-arenas}

Les disciplines actives de sûreté mémoire de Verum sont les trois niveaux de référence
de CBGR ainsi que les arènes générationnelles à l’exécution — distincts de ce module algébrique :

| Mécanisme | Coût par déréférencement | Garantie |
|---|---|---|
| [CBGR](/fr/docs/language/cbgr) par défaut (`&T`) | Budget de conception < 15 ns (généralement 1–2 ns) | Sûreté génération+époque à l’exécution pour des durées de vie arbitraires |
| `&checked T` promu | 0 ns | Non-échappement à la compilation prouvé par l’analyse d’échappement |
| `&unsafe T` brut | 0 ns | Sûreté jurée par l’appelant ; échappatoire explicite |
| `core.mem.arena.GenerationalArena` | Réinitialisation en masse en O(1) | Arène à pointeur incrémental vérifiée par génération à l’exécution |
| `core.security.regions` (ce module) | Appel explicite | Modèle de données de Tofte-Talpin au niveau bibliothèque ; non imposé implicitement par le compilateur |

Les jetons de durée de vie tels que `'a` sont analysés dans les signatures de fonctions
pour la lisibilité ou la migration, mais sont ignorés par le compilateur et ne
déclenchent pas de vérification de régions. Ne comptez pas sur la syntaxe de durée de vie
ou sur les types de `core.security.regions` pour empêcher à eux seuls les références pendantes
— appuyez-vous sur `&T`, `&checked T` et les arènes générationnelles.

---

## Angle sécurité — pourquoi les régions résident dans `core.security` {#security-angle-why-regions-live-in-core-security}

Les arènes à portée limitée et le raisonnement sur l’échappement répondent à une classe récurrente de
fuites par réutilisation mémoire :

1. **Nettoyage local à la portée.** Réinitialiser une `GenerationalArena`
   par requête fait avancer sa génération afin que les descripteurs obsolètes échouent
   aux contrôles de génération au lieu de lire la mémoire d’une autre requête.
2. **Modélisation explicite de l’échappement.** Les outils construits sur `core.security.regions`
   peuvent vérifier si une valeur étiquetée avec des régions à portée de requête
   traverserait vers un environnement à durée de vie plus longue avant d’admettre le flux.
3. **Séparation claire des préoccupations.** Les arènes à l’exécution assurent l’allocation
   et l’invalidation ; `core.security.regions` fournit le prédicat d’échappement
   abstrait aux côtés de [`core.security.labels`](/fr/docs/stdlib/security/labels).

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/regions.vr` | Modèle algébrique de Tofte-Talpin (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Modules associés {#related-modules}

- [`core.mem.arena`](/fr/docs/stdlib/mem) — l’allocateur à pointeur incrémental
  à l’exécution (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/fr/docs/stdlib/net/weft/overview) — pool d’arènes
  par requête reposant sur `GenerationalArena`.
- [`labels`](/fr/docs/stdlib/security/labels) — étiquettes de classification à
  l’exécution et comparaisons explicites de flux, distinctes des régions mémoire.
- [`language/cbgr`](/fr/docs/language/cbgr) — le modèle de sûreté des références
  à trois niveaux.

## Références {#references}

- Tofte & Talpin, « Region-based memory management » (1997) — l’article
  fondateur.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, « Region-based
  memory management in Cyclone » (2002) — le système de régions de Cyclone.
- Tofte, Birkedal, Elsman, Hallenberg, « A retrospective on
  region-based memory management » (2004).
