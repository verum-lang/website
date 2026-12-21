---
sidebar_position: 4
title: "Priorité HTTP (RFC 9218)"
description: "Valeur d'en-tête structuré Priority, trames PRIORITY_UPDATE et intégration avec l'ordonnanceur."
locale: "fr"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/fr/docs/stdlib/net/http3/priority"
---

# Priorité HTTP — RFC 9218 {#http-priority-rfc-9218}

La RFC 9218 définit un schéma de priorité compact et indépendant de la version
qui remplace l'arbre de dépendance de flux de HTTP/2. Ce même schéma s'applique
à HTTP/2 (RFC 9113 §5.3.2) et à HTTP/3 (`core.net.h3.priority`).

## Priorité typée {#typed-priority}

`DEFAULT_URGENCY` vaut `3_u8` et `MAX_URGENCY` vaut `7_u8`.
`H3Priority.default()` retourne l'urgence `3_u8` avec la livraison incrémentale
désactivée (`false`). `H3Priority.new(urgency, incremental)` plafonne toute
urgence supérieure à `7_u8` à `7_u8`, `0_u8` représentant la priorité la plus
élevée et `7_u8` le trafic d'arrière-plan. Utilisez `urgency()` et
`is_incremental()` pour lire ces valeurs, et `beats(&other)` pour comparer deux
priorités (l'urgence la plus faible l'emporte ; les égalités favorisent le
trafic non incrémental).

## En-tête Priority (§4) {#priority-header-4}

La forme réseau est un dictionnaire Structured Field émis dans les en-têtes de
requête ou de réponse :

```
priority: u=3, i
priority: u=0               ← urgence maximale, non incrémental
priority: u=6, i=?0         ← « non incrémental » explicite
```

Analyseur et encodeur :

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // octets de l'en-tête encodé
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Règles d'analyse dans `core.net.h3.priority.parse_header` :

- Les clés `u` ou `i` absentes reprennent les valeurs par défaut de la RFC 9218
  (`urgency = 3_u8`, `incremental = false`).
- Les valeurs d'urgence à un chiffre en dehors de `0..=7` (`u=8`, `u=9`)
  retournent `PriorityParseError.UrgencyOutOfRange(Int)`.
- L'analyseur implémente le sous-ensemble minimal de la RFC 9218 (`u=<chiffre>`,
  `i`, `i=?1`, `i=?0`, et virgules séparées par des espaces) ; les clés de
  dictionnaire inconnues ou les jetons mal formés retournent
  `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority.PrioritySlot` dans Weft (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) revient à `PrioritySlot.default()`
  chaque fois que l'en-tête est absent ou que `parse_header` échoue. Utilisez
  `is_explicit()` pour vérifier si un en-tête analysé a été utilisé,
  `into_h3_priority()` pour obtenir le `H3Priority`, et `before(&other)` pour
  comparer deux emplacements.

Voir [`priority_rfc9218`](#references).

## Trame PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Les clients et les serveurs peuvent mettre à jour à tout moment la priorité d'un
flux ou d'une poussée en cours au moyen d'une trame sur le flux de contrôle :

```
PRIORITY_UPDATE (flux de requête)      — type de trame 0xF0700
PRIORITY_UPDATE (identifiants poussée) — type de trame 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id ou push_id
    Priority Field Value (..)       ← octets Structured-Header
}
```

Les types de trame sont des entiers de longueur variable QUIC sur 4 octets
signalant une trame d'extension que les pairs peuvent ignorer lorsqu'elle n'est
pas prise en charge (RFC 9114 §7.2.8).

Types et constantes dans `core.net.h3.priority` :

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // octets bruts de la valeur du champ Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## Interaction avec SETTINGS {#settings-interaction}

La RFC 9218 §5.1 définit `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, valeur `1`)
afin que les pairs HTTP/2 signalent que l'ancien arbre de dépendance de flux de
la RFC 7540 est désactivé au profit de la RFC 9218. HTTP/3 ne possède pas
d'arbre de dépendance de flux RFC 7540 ; `core.net.h3.frame` ne définit donc pas
de constante dédiée pour `0x09`, et toute entrée `0x09` annoncée par un pair est
transmise telle quelle dans `H3Settings.extras`.

## Intégration avec l'ordonnanceur {#scheduler-integration}

`core.net.h3.priority` est un codec réseau et un modèle de priorité — il
n'effectue pas lui-même l'ordonnancement de la file d'envoi. L'ordre est exprimé
par `H3Priority.beats(&other)` (et encapsulé pour les gestionnaires Weft par
`PrioritySlot.before(&other)`) :

```
1. L'urgence la plus faible est envoyée en premier.
2. À urgence égale, le trafic non incrémental est envoyé avant le trafic incrémental.
3. Les égalités à urgence et indicateur incrémental identiques sont laissées à l'ordonnanceur (par exemple en tourniquet).
```

`core.net.h3.server` et `core.net.h3.client` émettent actuellement les réponses
dans l'ordre d'achèvement et ne réordonnent pas automatiquement les flux
sortants selon `H3Priority` ; les ordonnanceurs et les couches Weft consomment
`H3Priority` / `PrioritySlot` explicitement.

## Références {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
