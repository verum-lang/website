---
sidebar_position: 2
title: "Trames HTTP/3 (RFC 9114 §7)"
description: "Disposition binaire exacte de chaque type de trame HTTP/3 sur les flux de requête, de réponse et de contrôle."
locale: "fr"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "221f2015c3d103a5"
slug: "/fr/docs/stdlib/net/http3/frames"
---

# Trames HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Chaque trame HTTP/3 possède la forme commune :

```
Format de trame HTTP/3 {
    Type (i),              ← varint QUIC
    Length (i),            ← varint QUIC : nombre d’octets de charge utile
    Frame Payload (..),
}
```

Les trames sont transportées sur :

- **Flux de contrôle** — flux unidirectionnel initié par le serveur 0x03 ;
  SETTINGS, CANCEL_PUSH, GOAWAY, MAX_PUSH_ID.
- **Flux de requête / réponse** — flux bidirectionnels 0x00–0xFFFFFFFC ;
  DATA, HEADERS, PUSH_PROMISE.
- **Flux de poussée** — flux unidirectionnel initié par le serveur 0x01 ;
  HEADERS, DATA.

Type et Length sont tous deux des varints QUIC (§16). Les types de trames
inconnus sur les flux de requête ou de contrôle DOIVENT être ignorés (§7.2.8).
Les types de trames GREASE `0x1F × N + 0x21` de la RFC 8701 exercent cette
discipline.

## Catalogue des trames {#frame-catalogue}

| Type | Nom | Contrôle | Requête | Sémantique |
|-----:|-----|:--------:|:-------:|------------|
| 0x00 | `DATA` | — | ✓ | Flux d’octets du corps |
| 0x01 | `HEADERS` | — | ✓ | Section de champs encodée en QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Rejeter une poussée serveur (varint push_id) |
| 0x04 | `SETTINGS` | ✓ | — | Liste de paramètres par paires de varints (id, valeur) |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Annonce de poussée serveur (push_id + en-têtes) |
| 0x07 | `GOAWAY` | ✓ | — | Arrêt gracieux (stream_id ou push_id) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Augmenter le budget de poussées (max_push_id) |
| quelconque | `ReservedFrame` | les deux | les deux | Transmission directe, ignorer (.8) |

## Corps de la trame SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

```
Trame SETTINGS {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Identifiants enregistrés :

| ID | Nom | Défaut | RFC |
|---:|-----|-------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Non spécifié | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (désactivé) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (désactivé) | RFC 9297 |

`H3Settings.defaults()` omet l’identifiant 0x06. Pour annoncer une taille
maximale finie de section de champs non compressée, appelez
`with_field_section_limit(n)`. Zéro est encodé explicitement. Les valeurs
supérieures à 2⁶² − 1 renvoient `H3Error.SettingOutOfRange` car elles ne
peuvent pas tenir dans un entier de longueur variable QUIC.
`field_section_limit()` renvoie `Maybe.None` lorsque le pair a omis le
paramètre et `Maybe.Some(n)` lorsqu’il a fourni une valeur.
[RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2)

SETTINGS exact au niveau octet avec `qpack_max_table_capacity=4`,
`max_field_section_size=8` :

```
[0x04]        ← type SETTINGS
[0x04]        ← longueur = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Voir [`frame_encode_kat`](#references) et
[`settings_codepoints`](#references).

## Légalité des trames (§7.2) {#frame-legality-7-2}

| Trame | Sur contrôle | Sur requête | Sur poussée |
|-------|:---:|:---:|:---:|
| DATA | ✗ | ✓ | ✓ |
| HEADERS | ✗ | ✓ | ✓ |
| CANCEL_PUSH | ✓ | ✗ | ✗ |
| SETTINGS | en premier uniquement | ✗ | ✗ |
| PUSH_PROMISE | ✗ | ✓ (client → serveur) | ✗ |
| GOAWAY | ✓ | ✗ | ✗ |
| MAX_PUSH_ID | ✓ | ✗ | ✗ |
| ReservedFrame | ✓ | ✓ | ✓ |

Le type algébrique porte cela dans deux méthodes prédicats :

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Une trame illégale sur le mauvais flux déclenche `H3Error.FRAME_UNEXPECTED`.

## Établissement de la connexion {#connection-establishment}

Le premier octet sur le flux de contrôle doit être le préfixe de type de flux
(varint `0x00` pour contrôle), suivi immédiatement d’une trame SETTINGS :

```
[0x00]                                ← type de flux de contrôle (varint)
[0x04] [len] [settings entries...]    ← trame SETTINGS
[trames de contrôle suivantes...]
```

Autres flux unidirectionnels initiés par le serveur :

- **Flux d’encodeur QPACK** — type `0x02`
- **Flux de décodeur QPACK** — type `0x03`

Le client émet ses propres flux d’encodeur / décodeur reflétant les rôles.
Voir [QPACK](./qpack).

## Flux de poussée serveur {#server-push-flow}

Le client autorise la poussée en annonçant `MAX_PUSH_ID` ; le serveur ouvre
une trame PUSH_PROMISE sur un flux de requête en référençant un `push_id` de
ressource poussée ; le serveur ouvre ensuite un flux unidirectionnel de poussée
transportant les en-têtes + le corps de la réponse.

Format filaire de PUSH_PROMISE :

```
[0x05]                          ← type
[length]                        ← varint : push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← section de champs QPACK
```

Contrôle de flux :

- `CANCEL_PUSH(push_id)` — l’une ou l’autre partie rejette une poussée en cours.
- `MAX_PUSH_ID(id)` — le client augmente le crédit de poussées du serveur.

Voir [poussée serveur](./server-push).

## GOAWAY {#goaway}

Signal d’arrêt gracieux sur le flux de contrôle. La charge utile est un
unique varint :

- **Depuis le serveur :** le dernier `stream_id` que le serveur traitera.
- **Depuis le client :** le dernier `push_id` que le client acceptera.

Les flux supplémentaires au-delà de cet identifiant doivent être réinitialisés
avec `H3_REQUEST_CANCELLED`.

## Références {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
