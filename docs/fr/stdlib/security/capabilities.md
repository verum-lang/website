---
sidebar_position: 14
title: "capabilities — contrôle d’autorisations et limites"
description: "Contrôle d'autorisations à l'exécution via core.security.permission, restrictions de capacités au niveau des valeurs, limites des annotations de classification du compilateur et séparation d'avec les étiquettes à l'exécution."
status: partial
status_detail: "Anneau 5 (domaine). core-tests/security/permission réussit sous l'interpréteur ; les restrictions de capacités au niveau des valeurs et les annotations de classification du compilateur opèrent comme des mécanismes distincts, et la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/fr/docs/stdlib/security/capabilities"
---

# Capacités, contrôle d’autorisations et limites de classification {#capabilities-permission-gating-and-classification-boundaries}

**Anneau 5 (`domain`) — Contrôle d’autorisations à l’exécution `core.security.permission` et limites de capacités au niveau du langage**

Verum sépare quatre mécanismes qui sont souvent confondus lors des revues de
sécurité. Savoir quel mécanisme applique quoi évite de s’appuyer à tort sur
des annotations non prises en charge :

| Mécanisme | Module / Syntaxe | Ce qu’il fait réellement |
|---|---|---|
| **Routeur d’autorisations à l’exécution** | `core.security.permission` | Achemine des contrôles explicites d’autorisation à l’exécution `(PermissionScope, target_id)` à travers le `PermissionRouter` de l’hôte/interpréteur avec décisions mises en cache et compteurs de télémétrie |
| **Restrictions de capacités au niveau des valeurs** | `T with [Read, Write]` | Atténue au niveau du typage les opérations autorisées sur une valeur (n’accorde jamais une nouvelle autorité) |
| **Étiquettes de classification à l’exécution** | `core.security.labels` | Transporte des valeurs `Label` à l’exécution et effectue des comparaisons explicites `flows_to` / `join` |
| **Annotations de classification du compilateur** | `@classification`, `@declassify` | Vérifications statiques aux déclarations et aux frontières de contexte sous un `mls_level` élevé ; distinctes des étiquettes à l’exécution |

:::warning{title="Aucun module core.security.capabilities ni contrat @cap(...)"}
`core.security.capabilities` n’est **pas** un module de la bibliothèque
standard, et `@cap(...)` n’est **pas** un attribut d’autorisation intégré. Un
attribut non reconnu peut compiler avec un avertissement sans appliquer aucune
politique. Consultez le [registre des attributs](/fr/docs/reference/attribute-registry)
pour les attributs reconnus, et utilisez `core.security.permission` pour les
contrôles d’autorisations à l’exécution.
:::

---

## `core.security.permission` — routeur d’autorisations à l’exécution {#core-security-permission-runtime-permission-router}

`core.security.permission` expose le pont de la bibliothèque standard vers le
`PermissionRouter` d’exécution. Les opérations système contrôlées — appels
système bruts, accès au système de fichiers, liaisons/connexions réseau, contrôle
de processus, opérations mémoire brutes, appels cryptographiques RNG/HSM de
l’hôte et horloges privilégiées — acheminent des paires `(scope, target_id)` à
travers ce routeur avant de s’exécuter. Une décision `Deny` court-circuite
l’opération vers une erreur structurée `PermissionDenied`.

### Démarrage rapide — contrôler les opérations sur le système de fichiers et le réseau {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Encapsuler une opération concrète derrière un assistant renvoyant `Result` :

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

Les portées partitionnent les espaces de noms d’identifiants de cible afin
qu’une décision dans un espace de noms ne puisse pas en aliasser ou en
empoisonner un autre (par exemple, `(PermissionScope.Syscall, 99)` et
`(PermissionScope.FileSystem, 99)` occupent des clés de cache distinctes).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Variante | Étiquette filaire | Convention typique de `target_id` |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Numéro d’appel système de la plateforme |
| `PermissionScope.FileSystem` | `1_u32` | Hachage stable du chemin résolu (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Hachage stable de `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Sorte d’opération de processus / signal |
| `PermissionScope.Memory` | `4_u32` | Sorte de région mémoire brute ou classe de taille |
| `PermissionScope.Cryptography` | `5_u32` | Algorithme cryptographique ou étiquette RNG/HSM de l’hôte |
| `PermissionScope.Time` | `6_u32` | Identifiant d’horloge privilégiée (par ex. `clock_settime`) |

Méthodes sur `PermissionScope` :

- `name(self) -> Text` — retourne le nom stable de la variante (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — associe la portée à son étiquette filaire `0..=6`.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — correspondance inverse ; retourne `Maybe.None` pour les étiquettes non reconnues.

### `PermissionDecision` et `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` garde ses champs `scope`, `target_id` et `policy` privés ; les appelants formatent les refus via `.message(self) -> Text`.

| Type | Méthode | Signature | Comportement |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` pour `Allow`, `false` pour `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` pour `Deny`, `false` pour `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Construit un refus avec `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Construit un refus en l’attribuant à une règle de politique nommée |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Formate `"permission denied: <Scope>(<target_id>)"` plus l’attribution de règle lorsqu’elle est présente |

### Routage des contrôles et assistants d’identifiant cible {#routing-checks-and-target-id-helpers}

| Fonction | Signature | Rôle |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Porte d’autorisation idiomatique compatible avec `?` |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Résultat typé `Allow` / `Deny` sans construire `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Vérification booléenne rapide lorsqu’aucun contexte d’erreur n’est nécessaire |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | Bas niveau `@intrinsic("permission_check_wire")` retournant `0_u32` (Allow) ou `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Hachage FNV-1a 64 bits déterministe non cryptographique d’une chaîne de chemin |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | Hachage FNV-1a 64 bits sans allocation de `"host:port"` |

### Observabilité du routeur — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` lit cinq compteurs d’exécution depuis le routeur sans allouer,
permettant aux tests et aux audits de production de vérifier le comportement du
cache et de confirmer si une politique de l’hôte a été exercée.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 points de base
    stats.observed_active_policy()
}
```

`PermissionStats` garde ses cinq champs de compteur privés ; les appelants externes les inspectent via `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()`, ou directement via `permission_stats_read_wire(0..=4)` :

| Élément | Signature | Notes |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Capture les cinq compteurs du routeur (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) dans un `PermissionStats` opaque |
| `permission_clear_stats` | `fn()` | Réinitialise les cinq compteurs à zéro tout en préservant le cache de décisions `(scope, target_id)` |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Retourne `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Taux de succès du cache en points de base (`0..=10000` ; retourne `0` lorsque `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true` lorsque `policy_invocations > 0` ou `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Sélecteur de compteur bas niveau `@intrinsic` (`0..=4` ; hors plage retourne `0`) et réinitialisation |

### Sémantique et pièges {#semantics-and-pitfalls}

- **Le routeur par défaut autorise tout.** À moins que l’intégrateur ou le
  runtime hôte n’installe une politique explicite, `check_permission` retourne
  `Result.Ok(())`. Ne supposez pas que `check_permission` refuse des opérations
  sans avoir configuré de politique hôte.
- **Mise en cache sur le chemin chaud.** Les contrôles répétés pour le même
  couple `(scope, target_id)` atteignent le cache rapide à une entrée ou la
  table sous-jacente. Appeler `permission_clear_stats()` ne réinitialise que
  les compteurs ; les décisions mises en cache restent actives.
- **Hachages de cibles non cryptographiques.** `stable_path_id` et
  `stable_address_id` utilisent FNV-1a sur 64 bits pour obtenir des clés de
  cache déterministes rapides. Normalisez les chemins (en résolvant `.`, `..` et
  les liens symboliques) avant le hachage afin que les chemins équivalents
  correspondent au même `target_id`.

---

## Restrictions de capacités sur les valeurs {#capability-restrictions-on-values}

Le langage dispose d’une forme distincte de type restreint par capacités,
`T with [Read, Write]`, qui décrit des restrictions sur une valeur existante
plutôt que d’accorder une autorité à une fonction. Voir
[l’atténuation des capacités](/fr/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
et [les types restreints par capacités](/fr/docs/language/types#capability-restricted-types).

Les restrictions de capacités au niveau des valeurs n’authentifient pas les
utilisateurs et ne dérivent pas de permissions à partir d’étiquettes de sécurité
à l’exécution. Le code applicatif doit valider les justificatifs d’identité et
appliquer explicitement les politiques d’autorisation avant d’exécuter des
opérations privilégiées.

## Étiquettes à l’exécution et déclassification {#runtime-labels-and-declassification}

[`core.security.labels`](/fr/docs/stdlib/security/labels) fournit des
étiquettes de classification à l’exécution. Un `Labeled<T>` contient un champ
`Label` à l’exécution plutôt qu’un paramètre d’étiquette au niveau du type, et
n’exporte ni extracteur `declassify` ni point d’accroche d’audit automatique.
Son rappel `combine` reçoit des valeurs brutes et rien ne l’empêche de les
journaliser ou de les exporter ; examinez directement les effets de bord du
rappel.

## Annotations de classification du compilateur {#compiler-classification-annotations}

Le traitement par le compilateur de `@classification` et `@declassify` est
distinct à la fois de `core.security.permission` et des étiquettes `Labeled<T>`
à l’exécution. Dans le parcours descendant de classification, `@declassify` sur
une fonction entraîne l’omission du corps de cette fonction ; il ne déballe pas
un `Labeled<T>`, n’exige pas de contrôle d’autorisation à l’exécution et ne
prouve pas que la divulgation des données est sûre.

Le pipeline de compilation ordinaire applique des vérifications aux déclarations
et aux frontières de contexte sous un `mls_level` élevé. Le parcours de
classification des appels n’est pas intégré à ce pipeline, et son module
auxiliaire de classification n’assure ni suivi lexical ni suivi des signatures
importées. Réussir les contrôles de déclaration n’établit donc pas la
non-interférence et n’empêche pas toute divulgation interprocédurale.

Le lecteur d’annotations et le parcours résident dans
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
et
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Traitez le routage d’autorisations à l’exécution (`core.security.permission`),
les types à capacités au niveau des valeurs, les comparaisons de `Label` à
l’exécution et les annotations de classification du compilateur comme des
mécanismes distincts lors des revues de sécurité.

## Voir aussi {#see-also}

- [`core.security.labels`](/fr/docs/stdlib/security/labels) — étiquettes de classification à l’exécution, `flows_to` et `join`
- [`core.security.regions`](/fr/docs/stdlib/security/regions) — modèle du calcul de régions de Tofte-Talpin
- [Guide de sécurité](/fr/docs/guides/security) — pratiques de sécurité applicative
- [Types restreints par capacités](/fr/docs/language/types#capability-restricted-types) — syntaxe de type au niveau des valeurs `T with [...]`
- [Registre des attributs](/fr/docs/reference/attribute-registry) — attributs reconnus par le compilateur
