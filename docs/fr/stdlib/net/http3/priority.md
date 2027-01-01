---
sidebar_position: 4
title: "Priorité HTTP (RFC 9218)"
description: "Valeurs typées H3Priority, analyse Structured-Header Priority, trames PRIORITY_UPDATE et ordonnancement pour l'ordonnanceur."
status: partial
status_detail: "L'analyse et l'encodage de priorité RFC 9218 ainsi que les types PRIORITY_UPDATE dans core.net.h3.priority disposent d'une couverture partielle de conformité sous l'interpréteur dans core-tests/net/h3/priority ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/fr/docs/stdlib/net/http3/priority"
---

# Priorité HTTP — RFC 9218 {#http-priority-rfc-9218}

La RFC 9218 définit un schéma de priorisation HTTP indépendant de la version
remplaçant l’arbre de dépendances obsolète de HTTP/2. `core.net.h3.priority`
fournit l’analyseur filaire, l’encodeur, le modèle typé `H3Priority` et les
structures de données des trames `PRIORITY_UPDATE`.

## Démarrage rapide {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Analyser un en-tête Structured Field Priority et le comparer à la valeur par défaut RFC (u=3, i=false).
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // L’encodage filaire canonique effectue un aller-retour sans perte.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Une urgence hors limites est plafonnée à MAX_URGENCY (7) ; PRIORITY_UPDATE embarque les octets de l’en-tête.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` vaut `3_u8` et `MAX_URGENCY` vaut `7_u8`.

- `H3Priority.default()` retourne l’urgence `3_u8` avec livraison incrémentale
  `false`.
- `H3Priority.new(urgency: UInt8, incremental: Bool)` plafonne `urgency > 7_u8`
  à `7_u8` (`0_u8` est l’urgence la plus élevée ; `7_u8` est l’arrière-plan).
- `p.urgency() -> UInt8` et `p.is_incremental() -> Bool` lisent les champs
  privés.
- `p.beats(&other) -> Bool` définit l’ordre de préférence de l’ordonnanceur :
  l’urgence la plus faible l’emporte ; à urgence égale, le flux non incrémental
  (`false`) bat le flux incrémental (`true`).

### Résumé de l’API {#api-summary}

| Symbole | Signature / Rôle | Comportement |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Renvoie l’urgence par défaut RFC 9218 `3_u8`, `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Plafonne l’urgence au-dessus de `7_u8` (`MAX_URGENCY`) à `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Accesseurs en lecture seule sur les champs privés de priorité. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Préférence stricte de l’ordonnanceur (`u` le plus faible d’abord, puis non incrémental). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Analyse le dictionnaire Structured Field RFC 9218 (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Encode les octets canoniques de valeur d’en-tête `Priority` (`u=<d>`, plus `, i` si incrémental). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Construit une charge utile `PRIORITY_UPDATE` ciblant un flux de requête ou un identifiant de push. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Décode le `field_value` embarqué en `H3Priority`. |

## En-tête `Priority` (§4) {#priority-header-4}

L’en-tête filaire est un dictionnaire Structured Field :

```text
priority: u=3, i
priority: u=0               // urgence maximale, non incrémental
priority: u=6, i=?0         // explicitement non incrémental
```

Utilisez `parse_header` et `encode_header` pour effectuer un aller-retour sur les valeurs d’en-tête (voir [Démarrage rapide](#quick-start)).

### Règles d’analyse (`parse_header`) {#parsing-rules-parseheader}

- Les clés `u` ou `i` omises prennent par défaut `urgency = 3_u8` et
  `incremental = false`.
- Les valeurs d’urgence à un chiffre hors de `0..=7` (`u=8`, `u=9`)
  retournent `PriorityParseError.UrgencyOutOfRange(Int)`.
- Prend en charge le sous-ensemble compact RFC 9218 (`u=<chiffre>`, `i`,
  `i=?1`, `i=?0`, séparateurs virgule/espaces) ; les clés inconnues ou jetons
  mal formés retournent `PriorityParseError.Malformed`.
- Le module `core.net.weft.h3_priority` de Weft expose la fonction libre
  `extract(&req)` aux côtés de `PrioritySlot.from_header_value(bytes)`, en se
  repliant sur `PrioritySlot.default()` chaque fois que l’en-tête est absent
  ou échoue à l’analyse, avec `is_explicit()`, `into_h3_priority()` et
  `before(&other)`.

## Trame `PRIORITY_UPDATE` (§7) {#priorityupdate-frame-7}

Les clients et serveurs peuvent reprioriser un flux actif ou un push sur le
flux de contrôle via les types de trames d’extension RFC 9218 `0xF0700` (flux
de requêtes) et `0xF0701` (identifiants de push) :

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

HTTP/3 n’a pas d’arbre de dépendances RFC 7540, donc `core.net.h3.frame` ne
réserve pas de constante dédiée pour `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`)
de HTTP/2 ; toute entrée `0x09` fournie par le pair est conservée dans
`H3Settings` (observable via `to_entries(&self)` ; le champ sous-jacent
`extras` est privé).

## Intégration avec l’ordonnanceur {#scheduler-integration}

`core.net.h3.priority` modélise et analyse les signaux de priorité sans
effectuer lui-même le réordonnancement de la file d’envoi. `core.net.h3.server`
et `core.net.h3.client` émettent actuellement les réponses dans l’ordre
d’achèvement ; les ordonnanceurs et les middlewares Weft consomment
explicitement `H3Priority.beats(&other)` ou `PrioritySlot.before(&other)` :

1. L’urgence la plus faible transmet en premier.
2. À urgence égale, les flux non incrémentaux transmettent avant les flux incrémentaux.
3. Les égalités entre urgence et drapeau incrémental identiques sont tranchées par la politique de l’ordonnanceur appelant (par exemple, tourniquet).

## Voir aussi {#see-also}

- [Vue d'ensemble de `core.net.h3`](/fr/docs/stdlib/net/http3/) — carte des modules et statut de conformité.
- [Trames HTTP/3](/fr/docs/stdlib/net/http3/frames) — trames d’extension du flux de contrôle.
- [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) — intégration de `core.net.weft.h3_priority.PrioritySlot`.
