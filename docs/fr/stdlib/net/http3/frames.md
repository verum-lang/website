---
sidebar_position: 2
title: "Trames HTTP/3 (RFC 9114 §7)"
description: "Format binaire exact sur le réseau de chaque type de trame HTTP/3 sur les flux de requête, de réponse et de contrôle."
locale: "fr"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/fr/docs/stdlib/net/http3/frames"
---

# Trames HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Chaque trame HTTP/3 possède la structure commune suivante :

```
HTTP/3 Frame Format {
    Type (i),              ← varint QUIC
    Length (i),            ← varint QUIC : taille en octets de la charge utile
    Frame Payload (..),
}
```

Les trames sont transportées sur :

- **Flux de contrôle** — flux unidirectionnel portant le préfixe de type de flux
  `0x00`, ouvert une fois par chaque pair ; transporte `SETTINGS`,
  `CANCEL_PUSH`, `GOAWAY` et `MAX_PUSH_ID`.
- **Flux de requête / réponse** — flux QUIC bidirectionnels initiés par le
  client (identifiants de flux `4 × N`, jusqu'à `2⁶² − 4`) ; transportent
  `DATA`, `HEADERS` et (serveur → client) `PUSH_PROMISE`.
- **Flux de poussée** — flux unidirectionnel initié par le serveur portant le
  préfixe de type de flux `0x01` suivi du varint `push_id` ; transporte
  `HEADERS` et `DATA`.

Type et Length sont tous deux des entiers de longueur variable QUIC (RFC 9000
§16). Les types de trames inconnus sur les flux de requête ou de contrôle
DOIVENT être ignorés (RFC 9114 §7.2.8). Les types de trames GREASE
`0x1F × N + 0x21` issus de la RFC 8701 mettent cette discipline à l'épreuve.

## Catalogue des trames {#frame-catalogue}

| Type | Nom | Contrôle | Requête | Sémantique |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | Flux d'octets du corps |
| 0x01 | `HEADERS` | — | ✓ | Section d'en-têtes encodée en QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Rejette une poussée serveur (varint `push_id`) |
| 0x04 | `SETTINGS` | ✓ | — | Liste de paramètres en paires de varints `(id, value)` |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Annonce de poussée serveur (`push_id` + en-têtes) |
| 0x07 | `GOAWAY` | ✓ | — | Arrêt gracieux (`stream_id` ou `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Relève le budget de poussée (`max_push_id`) |
| autre | `ReservedFrame` | les deux | les deux | Transmis tel quel ; ignoré selon RFC 9114 §7.2.8 |

Dans `core.net.h3.frame`, `encode_frame(&H3Frame, &mut List<Byte>)` et
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` sérialisent
et analysent le type somme `H3Frame` (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`). Les erreurs de décodage remontent sous forme
de `H3FrameError` (`Truncated`, `VarintFailure` ou `InvalidValue(Text)`).

## Corps de la trame SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Identifiants enregistrés (`core.net.h3.frame` et `core.net.h3.settings`) :

| ID | Nom | Défaut | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Non spécifié | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (désactivé) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (désactivé) | RFC 9297 |

`H3Settings.defaults()` omet l'identifiant `0x06`. Pour annoncer une taille
maximale finie de section d'en-têtes non compressée, appelez
`with_field_section_limit(n)`. Zéro est encodé explicitement. Les valeurs
supérieures à `2⁶² − 1` (`QUIC_VARINT_MAX`) retournent
`H3Error.SettingOutOfRange` car elles ne tiennent pas dans un entier de longueur
variable QUIC. `field_section_limit()` retourne `Maybe.None` lorsque le pair a
omis le paramètre et `Maybe.Some(n)` lorsqu'il a fourni une valeur. Les
identifiants inconnus sont conservés dans `H3Settings.extras`.
Voir [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

Trame `SETTINGS` exacte à l'octet près avec `qpack_max_table_capacity=4`,
`max_field_section_size=8` :

```
[0x04]        ← type SETTINGS
[0x04]        ← longueur = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Voir [`frame_encode_kat`](#references) et [`settings_codepoints`](#references).

## Légalité des trames (§7.2) {#frame-legality-7-2}

| Trame | Sur contrôle | Sur requête | Sur poussée |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | première uniquement | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (serveur → client) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

Le type `H3Frame` expose deux méthodes prédicats :

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Une trame illégale sur le mauvais flux produit
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (et une trame
`SETTINGS` en double produit `H3Error.SettingsRepeat`) ; les deux correspondent
au code applicatif réseau `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Établissement de la connexion {#connection-establishment}

Chaque pair ouvre son flux de contrôle en écrivant le préfixe de type de flux
(varint `0x00` pour le contrôle), immédiatement suivi d'une trame `SETTINGS` :

```
[0x00]                                ← type de flux de contrôle (varint)
[0x04] [len] [settings entries...]    ← trame SETTINGS
[autres trames de contrôle...]
```

Autres types de flux unidirectionnels (`UniStreamType`, encodés/décodés par
`encode_stream_type` et `decode_stream_type`) :

- **Flux de poussée** — type `0x01` (suivi du varint `push_id`, initié par le
  serveur)
- **Flux encodeur QPACK** — type `0x02`
- **Flux décodeur QPACK** — type `0x03`

Chaque extrémité émet ses propres flux unidirectionnels de contrôle, d'encodeur
et de décodeur. Voir [QPACK](./qpack).

## Flux de poussée serveur {#server-push-flow}

Le client autorise la poussée en annonçant `MAX_PUSH_ID` ; le serveur envoie une
trame `PUSH_PROMISE` sur un flux de requête référençant le `push_id` d'une
ressource poussée, puis ouvre un flux unidirectionnel de poussée transportant
les en-têtes et le corps de la réponse.

Format réseau de `PUSH_PROMISE` :

```
[0x05]                          ← type
[length]                        ← varint : push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← section d'en-têtes QPACK
```

Contrôle de flux :

- `CANCEL_PUSH(push_id)` — l'une ou l'autre partie rejette une poussée en cours.
- `MAX_PUSH_ID(id)` — le client augmente l'allocation de poussée du serveur.

Voir [la poussée serveur](./server-push).

## GOAWAY {#goaway}

Signal d'arrêt gracieux sur le flux de contrôle. La charge utile est un unique
varint :

- **Depuis le serveur :** le dernier `stream_id` de requête initié par le client
  que le serveur traitera.
- **Depuis le client :** le dernier `push_id` que le client acceptera.

Les flux ultérieurs dépassant cet identifiant sont rejetés avec
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Références {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
