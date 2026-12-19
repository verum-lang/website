---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Protocole filaire HTTP/2 en pur Verum (couche de trames, SETTINGS, automate de flux) et compression d’en-têtes HPACK (tables statique/dynamique, Huffman, formes littérales). Le substrat de tout client, serveur ou mandataire HTTP/2."
status: undocumented
locale: "fr"
canonicalId: "stdlib/http2"
canonicalSha256: "b1d3c713bcadc0cb"
slug: "/fr/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implémentation en pur Verum de HTTP/2 (RFC 7540) et de son format compagnon de
compression d’en-têtes HPACK (RFC 7541). `core.net.http2` fournit les
primitives de bas niveau — encodage/décodage de trames, encodeur/décodeur HPACK,
machine à états des flux — à partir desquelles s’assemblent un client, un serveur ou un
mandataire transparent.

## Alignement sur les spécifications {#spec-alignment}

| Spécification | Titre | Couverture |
|---------------|-------|------------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Couche de trames, SETTINGS, automate de flux, GOAWAY, codes d’erreur |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Table statique (§A), table dynamique, Huffman (§B), codec d’entiers (§5.1), formes littérales (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (remplace la 7540) | Toutes les clarifications reprises ; l’arbre de priorité des flux est déprécié et non implémenté |

## Organisation du module {#module-layout}

| Sous-module | Rôle |
|-------------|------|
| `core.net.http2` (mod) | `PREFACE` (séquence magique de 24 octets), ré-exportations à plat de la surface publique ci-dessous |
| `core.net.http2.error` | Variante étiquetée par portée `Http2Error`, `ErrorCode` avec les 14 constantes de la RFC §7 |
| `core.net.http2.frame` | `FrameHeader`, type algébrique `Frame`, `FrameType`, `FrameFlags`, encodage / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, valeurs par défaut RFC §6.5.2, `apply` avec vérification des bornes |
| `core.net.http2.huffman` | Encodage de Huffman RFC 7541 Annexe B et décodage borné avec la table partagée entre HPACK et QPACK |
| `core.net.http2.static_table` | Table statique HPACK à 61 entrées (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Préface de connexion {#connection-preface}

Chaque connexion HTTP/2 s’ouvre par l’envoi par le client de ces exactement
24 octets (RFC 7540 §3.5) dès l’achèvement de la négociation TLS avec ALPN :

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

Après la préface, chaque pair envoie une trame `SETTINGS` ; les trames SETTINGS ne sont pas
optionnelles et apparaissent avant tout autre type de trame.

## Pipeline de trames {#frame-pipeline}

```mermaid
flowchart LR
    R["Lire l’en-tête de 9 octets"] --> D["FrameHeader.decode"]
    D --> B{"longueur ≤ MAX_FRAME_SIZE ?"}
    B -->|non| G["GOAWAY + FRAME_SIZE_ERROR"]
    B -->|oui| P["Lire la charge utile"]
    P --> F["Frame.decode_payload"]
    F --> M["distribuer selon la variante"]
```

Une boucle minimale :

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Décodage HPACK + étape automate de flux + distribution applicative.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Comptabilité du contrôle de flux + assemblage du corps.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM gérés par le pilote de connexion */ }
        }
    }
}
```

## Types de trames (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Type | Hex | Rôle | Identifiant de flux valide |
|------|-----|------|----------------------------|
| `DataFrame` | 0x0 | Données applicatives ; soumises au contrôle de flux | stream ≠ 0 |
| `HeadersFrame` | 0x1 | Bloc d’en-têtes requête / réponse | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Priorité consultative (dépréciée dans 9113) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Ferme un flux unique | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Paramètres de connexion / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Réservation de poussée serveur (*server-push*) | stream ≠ 0 |
| `PingFrame` | 0x6 | Maintien en vie (*keepalive*) / sonde RTT | stream = 0 |
| `GoAwayFrame` | 0x7 | Fermeture gracieuse de connexion | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Crédit de contrôle de flux | 0 ou identifiant de flux |
| `ContinuationFrame` | 0x9 | Suite de HEADERS / PUSH_PROMISE | stream ≠ 0 |

Une trame sur le mauvais identifiant de flux remonte comme une `Http2Error.ConnectionError`
avec `ErrorCode.PROTOCOL_ERROR` — .1, `stream 0` est réservé
aux trames de portée connexion et ne peut pas transporter de données de requête/réponse.

## `SettingId` et `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Valeurs par défaut et bornes {#default-values-and-bounds}

| Paramètre | Défaut RFC | Bornes |
|-----------|------------|--------|
| HEADER_TABLE_SIZE | 4096 | entier non signé 32 bits, aucune borne supérieure stricte |
| ENABLE_PUSH | 1 (vrai) | 0 ou 1 — toute autre valeur est `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | illimité | 0 désactive les nouveaux flux (légal) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1 ; tout dépassement est `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1 ; hors plage est `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | illimité | consultatif — les pairs peuvent tout de même dépasser |

`Settings.apply(id, value)` effectue ces vérifications de bornes et renvoie
une `Http2Error.ConnectionError` en cas de violation, afin qu’un pair défaillant
ne puisse pas corrompre silencieusement l’état de la connexion. Les `SettingId` inconnus sont
ignorés (§6.5.2, MUST).

## HPACK {#hpack}

HPACK encode une séquence de champs d’en-tête sous forme de *représentations* :

| Forme | Préfixe | § | Usage |
|-------|---------|---|-------|
| Champ d’en-tête indexé | `0b1xxxxxxx` | 6.1 | Référence une entrée de table statique/dynamique |
| Littéral avec indexation incrémentale | `0b01xxxxxx` | 6.2.1 | Émettre + insérer dans la table dynamique |
| Littéral sans indexation | `0b0000xxxx` | 6.2.2 | Émettre sans insérer |
| Littéral jamais indexé | `0b0001xxxx` | 6.2.3 | Émettre ; les mandataires doivent relayer en jamais indexé |
| Mise à jour de taille de table dynamique | `0b001xxxxx` | 6.3 | Réduire / agrandir la table dynamique du décodeur |

### Paire encodeur / décodeur {#encoder-decoder-pair}

Conservez un encodeur et un décodeur pour chaque sens d’une connexion. Ici, le premier littéral entre dans la table dynamique. Le second utilise la représentation jamais indexée.

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);
    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

Le décodeur renvoie les champs dans l’ordre du fil. Les méthodes `name()` et `value()` de chaque champ empruntent son texte. Les indices invalides produisent `HpackError.InvalidIndex`.

### Dimensionnement de la table dynamique {#dynamic-table-sizing}

La table dynamique démarre à `DEFAULT_HEADER_TABLE_SIZE = 4096` octets.
Lorsque les SETTINGS du pair annoncent une valeur différente pour `HEADER_TABLE_SIZE`, le
décodeur redimensionne immédiatement (§6.3). L’encodeur peut planifier un redimensionnement
via `schedule_resize(new_max)` — le prochain appel à `encode` émet une représentation
de mise à jour §6.3 avant le bloc d’en-têtes.

Chaque entrée coûte la somme des longueurs en octets de son nom et de sa valeur plus 32 octets.
Une insertion plus grande que le maximum vide la table dynamique. Le champ
surdimensionné figure tout de même dans la liste d’en-têtes décodée.

## Table statique (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` renvoie `Maybe<HpackStaticEntry>`.
Les indices 1 à 61 sélectionnent les entrées de `:authority` jusqu’à
`www-authenticate`. Tout autre indice produit `Maybe.None`. `name()` et
`value()` empruntent tous deux du texte statique. Dans une recherche combinée avec `Http2DynamicTable.lookup`,
l’indice 62 sélectionne l’entrée dynamique la plus récente.

## Machine à états des flux (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: envoi PUSH_PROMISE
    Idle --> ReservedRemote: réception PUSH_PROMISE
    Idle --> Open: envoi/réception HEADERS (sans END_STREAM)
    Idle --> HalfClosedLocal: envoi HEADERS + END_STREAM
    Idle --> HalfClosedRemote: réception HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: envoi HEADERS
    ReservedRemote --> HalfClosedLocal: réception HEADERS
    Open --> HalfClosedLocal: envoi END_STREAM
    Open --> HalfClosedRemote: réception END_STREAM
    HalfClosedLocal --> Closed: réception END_STREAM ou RST_STREAM
    HalfClosedRemote --> Closed: envoi END_STREAM ou RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // les flux clients sont impairs
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Les transitions invalides remontent sous forme de `StreamTransitionError.InvalidTransition
{ state, event }` ; le pilote de connexion les traduit soit en un
`RST_STREAM` au niveau du flux avec `PROTOCOL_ERROR`, soit en un
`GOAWAY` au niveau de la connexion selon la gravité (§5.4.1 vs §5.4.2).

### Allocation des identifiants de flux {#stream-id-allocation}

| Rôle | Parité | Utilitaire |
|------|--------|------------|
| Initié par le client | Impair | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Poussée serveur | Pair | `next_server_stream_id(current) -> Maybe<UInt32>` |

Les deux renvoient `None` une fois l’espace d’identifiants 31 bits (`0x7FFFFFFF`)
épuisé — le pilote DOIT alors envoyer `GOAWAY` et fermer la
connexion (RFC 7540 §5.1.1).

## Modèle d’erreurs {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### Constantes `ErrorCode` (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Hex | Nom | Signification |
|-----|-----|---------------|
| 0x00 | `NO_ERROR` | Fermeture propre |
| 0x01 | `PROTOCOL_ERROR` | Violation générique de la spécification |
| 0x02 | `INTERNAL_ERROR` | Erreur interne du pair |
| 0x03 | `FLOW_CONTROL_ERROR` | Comptabilité de fenêtre incohérente |
| 0x04 | `SETTINGS_TIMEOUT` | Délai dépassé pour l’ACK de SETTINGS |
| 0x05 | `STREAM_CLOSED` | Trames reçues sur un flux fermé |
| 0x06 | `FRAME_SIZE_ERROR` | Trame dépassant MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | Le serveur a refusé de traiter le flux — réessai sûr |
| 0x08 | `CANCEL` | La requête n’est plus nécessaire |
| 0x09 | `COMPRESSION_ERROR` | État HPACK corrompu — fatal pour la connexion |
| 0x0A | `CONNECT_ERROR` | Échec du tunnel par méthode CONNECT |
| 0x0B | `ENHANCE_YOUR_CALM` | Contrôle d’admission — ralentissez |
| 0x0C | `INADEQUATE_SECURITY` | Paramètres TLS trop faibles |
| 0x0D | `HTTP_1_1_REQUIRED` | Le pair ne peut pas parler HTTP/2 pour cette requête |

`connection_error(code, reason)` et `stream_error(stream_id, code, reason)`
sont les constructeurs canoniques ; ils enveloppent le code brut u32 dans
`ErrorCode.new` et clonent le texte de raison.

## Contrôle de flux {#flow-control}

`INITIAL_WINDOW_SIZE` (65535 par défaut) borne la quantité de DATA que chaque pair
peut transmettre avant de recevoir un `WINDOW_UPDATE`. Chaque trame DATA
décrémente à la fois la fenêtre du flux et la fenêtre de la connexion ; une
fenêtre qui deviendrait négative constitue une `FLOW_CONTROL_ERROR`. La couche de trames
suit les entiers bruts de crédit ; l’orchestration de plus haut niveau
(auto-réglage piloté par BDP, priorisation par flux) se situe au-dessus de ce
module et est généralement implémentée dans la couche middleware weft.

## Différé {#deferred}

- Arbre complet de priorité RFC 7540 §5.3 (déprécié dans la RFC 9113 au profit
  du schéma de priorités extensibles utilisé par HTTP/3).
- Auto-réglage automatique de fenêtre basé sur le BDP (réside dans le pilote
  de connexion, pas dans la couche filaire).
- Glue de négociation ALPN — `core.net.tls` expose l’ALPN sélectionné.

## Voir aussi {#see-also}

- [`stdlib/net/http3`](/fr/docs/stdlib/net/http3/) — HTTP/3 + QPACK ; partage
  la même philosophie d’agencement de table statique.
- [`stdlib/net/tls`](/fr/docs/stdlib/net/tls/) — Poignée de main TLS 1.3 qui
  transporte l’identifiant ALPN `h2`.
- [`stdlib/compress`](/fr/docs/stdlib/compress) — les corps optionnels de type
  `permessage-deflate` se situent au-dessus de HPACK, pas à l’intérieur.
