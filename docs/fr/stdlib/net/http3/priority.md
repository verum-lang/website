---
sidebar_position: 4
title: "Priorité HTTP (RFC 9218)"
description: "Valeur Priority en en-tête structuré, trames PRIORITY_UPDATE et intégration à l’ordonnanceur."
locale: "fr"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "72733f257e60a329"
slug: "/fr/docs/stdlib/net/http3/priority"
---

# Priorité HTTP — RFC 9218 {#http-priority-rfc-9218}

La RFC 9218 définit un schéma de priorité léger et inter-versions qui
remplace l’arbre de dépendances de flux HTTP/2. Le même schéma s’applique à
HTTP/2 (RFC 9113 §5.3.2) et HTTP/3 (ce module).

## Priorité typée {#typed-priority}

`H3Priority.default()` renvoie l’urgence 3 avec la livraison incrémentale
désactivée. `H3Priority.new(urgency, incremental)` borne l’urgence à 7, 0 étant
la priorité la plus élevée. Utilisez `urgency()` et `is_incremental()` pour
lire les valeurs.

## En-tête Priority (§4) {#priority-header-4}

La forme sur le fil est un dictionnaire Structured Field émis dans les
en-têtes de requête ou de réponse :

```
priority: u=3, i
priority: u=0               ← urgence la plus élevée, non incrémental
priority: u=6, i=?0         ← « non incrémental » explicite
```

Analyseur :

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

let p = parse_header("u=0, i".as_bytes()).unwrap();
assert(p.urgency() == 0_u8);
assert(p.is_incremental());

let hdr_value = encode_header(&p);       // octets d’en-tête encodés
```

Règles de tolérance silencieuse (§4.2) :

- Les clés de dictionnaire inconnues sont ignorées.
- `parse_header` rejette une urgence hors plage. `PrioritySlot` de Weft utilise
  sa valeur par défaut lorsque l’analyse échoue. Utilisez `is_explicit()` pour
  vérifier si une valeur analysée a été utilisée et `into_h3_priority()` pour
  obtenir cette valeur.
- Les clés manquantes retombent sur les valeurs par défaut.

Voir [`priority_rfc9218`](#references).

## Trame PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Les clients et les serveurs peuvent mettre à jour à tout moment la priorité
d’un flux ou d’une poussée en cours via une trame sur le flux de contrôle :

```
PRIORITY_UPDATE (flux de requête) — type de trame 0xF0700
PRIORITY_UPDATE (IDs de poussée)  — type de trame 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id ou push_id
    Priority Field Value (..)       ← octets Structured-Header
}
```

Les types de trames sont des varints de taille « greased » (≥ 4 octets sur le
fil) signalant « extension, peut être absente » (.8).

Type algébrique :

```verum
public type PriorityUpdate is {
    target: PriorityUpdateTarget,   // Request(stream_id) | Push(push_id)
    field_value: List<Byte>,        // la valeur brute du champ Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701;
```

## Interaction avec SETTINGS {#settings-interaction}

Les serveurs annoncent `SETTINGS_NO_RFC7540_PRIORITIES = 0x09` (valeur 1) pour
indiquer qu’ils ont désactivé l’ancien arbre de dépendances de flux HTTP/2 et
s’appuient uniquement sur la RFC 9218. Les clients PEUVENT omettre d’émettre
`HEADERS.stream_dependency` lorsque ce paramètre est positionné.

## Intégration à l’ordonnanceur {#scheduler-integration}

La couche de priorité effectue *uniquement l’analyse* — elle n’implémente PAS
l’ordonnancement d’envoi. L’ordonnanceur réel réside dans `core.net.h3.server`
/ `client`. Ce module transmet des valeurs typées `H3Priority` à la file
d’envoi, qui les consomme via un comparateur :

```
1. Une urgence plus faible est envoyée en premier.
2. À urgence égale, non incrémental est envoyé avant incrémental.
3. À urgence et caractère incrémental égaux, tourniquet (round-robin).
```

## Références {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
