---
sidebar_position: 2
title: "Trames HTTP/3 (RFC 9114 §7)"
description: "Disposition filaire de chaque type de trame HTTP/3, règles de légalité des flux, identifiants SETTINGS, préfixes de flux unidirectionnels et sémantique de GOAWAY."
status: partial
status_detail: "Les codecs de trames HTTP/3 et utilitaires de types de flux sont implémentés dans core.net.h3.{frame, settings} et disposent d’une couverture partielle de conformité sous l’interpréteur dans core-tests/net/h3/frame, core-tests/net/h3/settings et core-tests/net/h3 ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/fr/docs/stdlib/net/http3/frames"
---

# Trames HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Chaque trame HTTP/3 partage le format filaire de la RFC 9114 §7.1 :

```text
HTTP/3 Frame Format {
    Type (i),              // entier à longueur variable QUIC
    Length (i),            // entier à longueur variable QUIC : longueur de la charge utile en octets
    Frame Payload (..),
}
```

Les trames circulent sur trois catégories de flux QUIC :

- **Flux de contrôle** — flux unidirectionnel préfixé par le type de flux `0x00`, ouvert une fois par chaque pair ; transporte `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` et `MAX_PUSH_ID`.
- **Flux de requête / réponse** — flux bidirectionnels initiés par le client (identifiants `4 * N`) ; transportent `DATA`, `HEADERS` et (du serveur vers le client) `PUSH_PROMISE`.
- **Flux de poussée (*push*)** — flux unidirectionnels initiés par le serveur préfixés par le type de flux `0x01` suivi de `push_id` ; transportent `HEADERS` et `DATA`.

Les types de trames inconnus sur les flux de requête ou de contrôle sont préservés en tant que `H3Frame.ReservedFrame` et ignorés conformément à la RFC 9114 §7.2.8 (y compris les types GREASE `0x1F * N + 0x21`).

## Démarrage rapide {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Préfixer un flux de contrôle avec 0x00 suivi d’une trame SETTINGS.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Décoder le préfixe de flux unidirectionnel puis la trame SETTINGS.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Catalogue des trames {#frame-catalogue}

| Type | Nom | Contrôle | Requête | Sémantique |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Oui | Flux d’octets du corps |
| `0x01` | `HEADERS` | — | Oui | Section d’en-têtes encodée en QPACK |
| `0x03` | `CANCEL_PUSH` | Oui | — | Rejette une poussée serveur (varint `push_id`) |
| `0x04` | `SETTINGS` | Oui | — | Liste de paramètres en paires varint `(id, value)` |
| `0x05` | `PUSH_PROMISE` | — | Oui | Annonce de poussée serveur (`push_id` + en-têtes) |
| `0x07` | `GOAWAY` | Oui | — | Arrêt progressif (`stream_id` ou `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Oui | — | Relève le plafond d’identifiants de poussée serveur |
| autre | `ReservedFrame` | Oui | Oui | Trame d’extension ou GREASE ignorée (RFC 9114 §7.2.8) |

`core.net.h3.frame` fournit `encode_frame(&H3Frame, &mut List<Byte>)` et `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` sur `H3Frame` (`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`). Les erreurs de décodage signalent `H3FrameError` (`Truncated`, `VarintFailure` ou `InvalidValue(Text)`).

## Trame `SETTINGS` (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Identifiants enregistrés dans `core.net.h3.frame` (les trois premiers sont réexportés depuis `core.net.h3`) :

| ID | Constante | Valeur par défaut | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Non spécifiée | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (désactivé) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (désactivé) | RFC 9297 |

`H3Settings.defaults()` omet `0x06`. Appelez `with_field_section_limit(n)` pour annoncer une limite finie de taille d’en-têtes non compressés (y compris `0`) ; les valeurs supérieures à `2⁶² − 1` renvoient `H3Error.SettingOutOfRange`. `field_section_limit()` renvoie `Maybe.None` lorsqu’elle est omise et `Maybe.Some(n)` lorsqu’elle est fournie. Les identifiants inconnus sont conservés à l’intérieur de `H3Settings` (son champ `extras` est privé) et peuvent être inspectés via `H3Settings.to_entries(&self)`.

Exemple de trame `SETTINGS` avec `qpack_max_table_capacity = 4` et `max_field_section_size = 8` :

```text
[0x04]        // type SETTINGS
[0x04]        // longueur = 4 octets
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Légalité des flux (§7.2) {#stream-legality-7-2}

| Trame | Flux de contrôle | Flux de requête | Flux de poussée |
| --- | :---: | :---: | :---: |
| `DATA` | Non | Oui | Oui |
| `HEADERS` | Non | Oui | Oui |
| `CANCEL_PUSH` | Oui | Non | Non |
| `SETTINGS` | Première trame uniquement | Non | Non |
| `PUSH_PROMISE` | Non | Oui (serveur vers client) | Non |
| `GOAWAY` | Oui | Non | Non |
| `MAX_PUSH_ID` | Oui | Non | Non |
| `ReservedFrame` | Oui | Oui | Oui |

`H3Frame` expose `is_control_stream_legal(&self) -> Bool` et `is_request_stream_legal(&self) -> Bool`. Les trames mal placées produisent `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, et les trames `SETTINGS` en double produisent `H3Error.SettingsRepeat` ; toutes deux se traduisent par le code filaire `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Préfixes de flux unidirectionnels (§6.2) {#unidirectional-stream-prefixes-6-2}

Chaque pair ouvre son flux de contrôle avec le préfixe varint `0x00` suivi immédiatement de `SETTINGS` :

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // Trame SETTINGS
[trames de contrôle suivantes...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` dans `core.net.h3.frame`) couvre :

- `0x00` — Flux de contrôle (`STREAM_TYPE_CONTROL`)
- `0x01` — Flux de poussée (`STREAM_TYPE_PUSH`, suivi du varint `push_id`)
- `0x02` — Flux d’encodeur QPACK
- `0x03` — Flux de décodeur QPACK

## `GOAWAY` (`0x07`) {#goaway-0x07}

Signal d’arrêt progressif sur le flux de contrôle transportant un varint :

- **Serveur vers client :** le dernier `stream_id` de requête initié par le client que le serveur traitera.
- **Client vers serveur :** le dernier `push_id` que le client acceptera.

Les flux au-delà de ce seuil sont rejetés avec `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Voir aussi {#see-also}

- [Vue d’ensemble de `core.net.http3`](/fr/docs/stdlib/net/http3/) — carte des modules et statut de conformité.
- [QPACK](/fr/docs/stdlib/net/http3/qpack) — encodage de section d’en-têtes dans `HEADERS` et `PUSH_PROMISE`.
- [Poussée serveur](/fr/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` et `CANCEL_PUSH`.
