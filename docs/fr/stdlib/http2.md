---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Protocole filaire HTTP/2 en pur Verum (couche de trames, SETTINGS, automate de flux) et compression d’en-têtes HPACK (tables statique/dynamique, Huffman, formes littérales). Le substrat de tout client, serveur ou mandataire HTTP/2."
status: partial
status_detail: "Les tests de conformité sous l’interpréteur réussissent sur l’ensemble des 8 sous-modules de core-tests/net/http2 : error, hpack, static_table et stream sont stables, tandis que les suites chapeau, frame, settings et huffman bénéficient d’une couverture partielle ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/fr/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implémentation en pur Verum de HTTP/2 (RFC 7540 / RFC 9113) et de son format
compagnon de compression d’en-têtes HPACK (RFC 7541), placée dans l’**Anneau 5
— domain** de `core/rings.toml`. `core.net.http2` fournit les primitives au
niveau filaire — encodage/décodage de trames, encodeur/décodeur HPACK,
validation `SETTINGS` et machine à états finis par flux — à partir desquelles
s’assemblent un client, un serveur ou un mandataire transparent HTTP/2.

## Choisir un composant HTTP/2 {#choosing-an-http2-component}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| Analyser ou sérialiser des en-têtes de 9 octets et des trames typées (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Négocier les limites de connexion et valider les bornes RFC §6.5.2 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Compresser et décompresser des blocs d’en-têtes avec les tables statique/dynamique | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Suivre les transitions de cycle de vie des flux RFC §5.1 et allouer des identifiants de flux | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Codec de Huffman partagé ou table statique d’en-têtes à 61 entrées (également réutilisés par QPACK) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Réseau de plus haut niveau, transport QUIC/HTTP/3 ou plans de contrôle de maillage de services | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3) ou [`core.mesh`](./mesh) | Modules réseau / maillage frères |

## Alignement sur les spécifications {#spec-alignment}

| Spécification | Titre | Couverture |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Couche de trames, SETTINGS, automate de flux, GOAWAY, codes d’erreur |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Table statique (§A), table dynamique, Huffman (§B), codec d’entiers (§5.1), formes littérales (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (remplace 7540) | Clarifications reprises ; l’arbre de priorité des flux déprécié n’est pas implémenté |

## Organisation du module {#module-layout}

| Sous-module | Rôle |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (séquence magique de 24 octets) et réexportations des types principaux de trames, SETTINGS, encodeur/décodeur HPACK, automate de flux et d’erreurs (importez directement les sous-modules pour `StreamEvent`, `PriorityData`, les constantes de paramètres, `Http2DynamicTable`, `huffman` et `static_table`) |
| `core.net.http2.error` | Variante étiquetée par portée `Http2Error`, `ErrorCode` avec les 14 constantes RFC §7, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, type algébrique `Http2Frame`, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, valeurs par défaut RFC §6.5.2, `apply` avec vérification des bornes |
| `core.net.http2.huffman` | Encodage de Huffman RFC 7541 Annexe B et décodage borné partagés par HPACK et QPACK |
| `core.net.http2.static_table` | Table statique HPACK à 61 entrées (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, allocateurs d’ID de flux |

## Démarrage rapide {#quick-start}

Encodez et décodez un bloc d’en-têtes HTTP/2 HPACK et faites avancer la machine à états d’un flux client de `Idle` à `Closed` :

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## Préface de connexion {#connection-preface}

Toute connexion HTTP/2 s’ouvre par l’envoi par le client de ces 24 octets exacts
(RFC 9113 §3.4) dès la fin de la négociation TLS avec ALPN (`h2`) :

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE : [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// Sur TcpStream, utilisez write_all_bytes(&PREFACE).await (TlsStream expose async write_all).
// L'assistant read_exact_24 lit 24 octets depuis le transport et convertit les erreurs d'E/S en Http2Error.IoFailure.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

Après la préface, chaque pair envoie une trame `SETTINGS` ; les trames
`SETTINGS` sont obligatoires et apparaissent avant tout autre type de trame.

## Pipeline de trames {#frame-pipeline}

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

Une boucle de trames minimale (où `read_exact_9`, `read_exact_owned` et `send_settings_ack` sont des assistants de transport convertissant les erreurs d’E/S en `Http2Error.IoFailure`) :

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Décodage HPACK + étape StreamFsm + répartition applicative.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Comptabilité du contrôle de flux + assemblage du corps.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## Types de trames (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| Variante `Http2Frame` | Octet filaire `FrameType` | Rôle | ID de flux valide |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Charge utile applicative ; soumise au contrôle de flux | flux ≠ 0 |
| `HeadersFrame` | `0x1` | Fragment de bloc d’en-têtes requête / réponse | flux ≠ 0 |
| `PriorityFrame` | `0x2` | Priorité consultative (dépréciée dans la RFC 9113) | flux ≠ 0 |
| `RstStreamFrame` | `0x3` | Termine un flux unique | flux ≠ 0 |
| `SettingsFrame` | `0x4` | Paramètres de connexion ou ACK | flux = 0 |
| `PushPromiseFrame` | `0x5` | Réservation de poussée serveur | flux ≠ 0 |
| `PingFrame` | `0x6` | Maintien en vie / sonde RTT (8 octets opaques) | flux = 0 |
| `GoAwayFrame` | `0x7` | Arrêt gracieux de la connexion | flux = 0 |
| `WindowUpdateFrame` | `0x8` | Incrément de crédit de contrôle de flux | 0 ou ID de flux |
| `ContinuationFrame` | `0x9` | Fragment de continuation de `HEADERS` / `PUSH_PROMISE` | flux ≠ 0 |
| `UnknownFrame` | `> 0x9` | Trame d’extension non reconnue conservée brute | tout ID 31 bits valide |

Une trame arrivant sur un mauvais ID de flux remonte sous forme de
`Http2Error.ConnectionError` avec `ErrorCode.PROTOCOL_ERROR` — selon la
RFC 9113 §5.1, le flux `0` est réservé aux trames de portée connexion et ne
peut pas transporter de données de requête ou de réponse.
`Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` valide les ID de flux, les
bornes de charge utile et les dépendances de priorité avant d’ajouter le moindre
octet à `out`.

## `SettingId` et `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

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

| Paramètre | Défaut RFC | Bornes imposées par `Settings.apply` |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | Entier non signé 32 bits, pas de borne supérieure stricte |
| `ENABLE_PUSH` | `1` (`true`) | `0` ou `1` — toute autre valeur renvoie `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (illimité) | `0` désactive les nouveaux flux (légal) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`) ; un dépassement renvoie `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) à `16777215` (`2²⁴ − 1`) ; hors plage renvoie `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (illimité) | Consultatif — les pairs peuvent tout de même envoyer des listes plus grandes |

`Settings.apply(id, value)` effectue ces vérifications de bornes et renvoie
`Http2Error.ConnectionError` en cas de violation afin qu’un pair fautif ne
puisse pas corrompre silencieusement l’état de connexion. Les valeurs
`SettingId` inconnues sont ignorées conformément à la RFC 9113 §6.5.2.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK encode une séquence de champs d’en-tête sous forme de représentations
filaires :

| Forme | Préfixe | Section RFC 7541 | Usage |
| --- | --- | --- | --- |
| Champ d’en-tête indexé | `0b1xxxxxxx` | §6.1 | Référence une entrée de la table statique ou dynamique |
| Littéral avec indexation incrémentale | `0b01xxxxxx` | §6.2.1 | Émet et insère dans la table dynamique |
| Littéral sans indexation | `0b0000xxxx` | §6.2.2 | Émet sans insérer |
| Littéral jamais indexé | `0b0001xxxx` | §6.2.3 | Émet ; les mandataires doivent préserver l’encodage jamais indexé (pour les secrets) |
| Mise à jour de taille de table dynamique | `0b001xxxxx` | §6.3 | Réduit ou agrandit la table dynamique du décodeur |

### Paire encodeur / décodeur {#encoder-decoder-pair}

Conservez un `HpackEncoder` et un `HpackDecoder` par direction d’une connexion.
Dans l’exemple ci-dessous, le premier en-tête entre dans la table dynamique
tandis que le second utilise la représentation jamais indexée :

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

Le décodeur renvoie les champs dans l’ordre filaire. Les méthodes `name()` et
`value()` de chaque champ empruntent son texte. Les indices invalides
produisent `HpackError.InvalidIndex`.

### Dimensionnement de la table dynamique {#dynamic-table-sizing}

La table dynamique démarre à `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` octets. L’appel à `decoder.set_max_table_size(size)` met à jour le plafond autorisé et réduit immédiatement la table lorsque `size` est inférieur à la limite courante de la table ; l’augmentation de la taille active de la table intervient lorsque le pair émet une instruction de mise à jour de taille de table dynamique §6.3 dans un bloc d’en-têtes. L’encodeur planifie un redimensionnement via `schedule_resize(new_max)`, émettant une mise à jour de taille §6.3 avant le prochain bloc d’en-têtes encodé.

Chaque entrée coûte `name.len() + value.len() + 32` octets. Insérer une entrée
plus grande que la taille maximale courante vide la table dynamique tout en
émettant tout de même le champ d’en-tête décodé.

### Codec de Huffman (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` expose l’encodage de chaînes de Huffman RFC 7541 §5.2 / Annexe B et le décodage borné (partagé avec QPACK dans `core.net.h3`) :

| Fonction / Type | Signature / Variantes | Sémantique |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Ajoute à `out` une chaîne encodée en Huffman avec remplissage EOS |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Longueur encodée exacte en octets, y compris le remplissage final par préfixe EOS |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Ajoute jusqu’à `max_output` octets décodés et renvoie le nombre d’octets ajoutés ; laisse `out` inchangé en cas d’erreur |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Rejette un remplissage non EOS ou de `> 7` bits, les symboles EOS explicites et les sorties dépassant `max_output` (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Table statique (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` renvoie `Maybe<HpackStaticEntry>`.
Les indices `1` à `61` sélectionnent les entrées de l’Annexe A de la RFC 7541,
de `:authority` à `www-authenticate` ; tout autre indice produit `Maybe.None`.
`name()` et `value()` empruntent tous deux du texte statique. Dans une
recherche combinée avec `Http2DynamicTable.lookup`, l’indice `62` sélectionne
l’entrée dynamique la plus récente.

## Machine à états des flux (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // les flux clients sont impairs
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

Les transitions invalides remontent sous forme de
`StreamTransitionError.InvalidTransition { state, event }` ; le pilote de
connexion les traduit soit en un `RST_STREAM` au niveau du flux avec
`PROTOCOL_ERROR`, soit en un `GOAWAY` au niveau de la connexion selon la
gravité (RFC 9113 §5.4).

### Allocation des ID de flux {#stream-id-allocation}

| Rôle | Parité | Assistant |
| --- | --- | --- |
| Initié par le client | Impair | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Poussée serveur | Pair | `next_server_stream_id(current) -> Maybe<UInt32>` |

Les deux renvoient `Maybe.None` une fois l’espace d’ID sur 31 bits
(`0x7FFFFFFF`) épuisé — le pilote DOIT alors envoyer `GOAWAY` et fermer la
connexion (RFC 9113 §5.1.1).

## Modèle d’erreurs (`core.net.http2.error`) {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### Constantes `ErrorCode` (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Hex | Constante | Signification |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Fermeture propre |
| `0x01` | `PROTOCOL_ERROR` | Violation générique du protocole |
| `0x02` | `INTERNAL_ERROR` | Erreur interne du pair |
| `0x03` | `FLOW_CONTROL_ERROR` | Comptabilité de fenêtre incohérente |
| `0x04` | `SETTINGS_TIMEOUT` | ACK de `SETTINGS` trop tardif |
| `0x05` | `STREAM_CLOSED` | Trame reçue sur un flux fermé |
| `0x06` | `FRAME_SIZE_ERROR` | Trame dépassant `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | Le serveur a refusé de traiter le flux — réessai sûr |
| `0x08` | `CANCEL` | La requête n’est plus nécessaire |
| `0x09` | `COMPRESSION_ERROR` | État HPACK corrompu — fatal pour la connexion |
| `0x0A` | `CONNECT_ERROR` | Échec du tunnel `CONNECT` |
| `0x0B` | `ENHANCE_YOUR_CALM` | Contrôle d’admission — ralentir (également associé à `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | Paramètres TLS trop faibles |
| `0x0D` | `HTTP_1_1_REQUIRED` | Le pair ne peut pas parler HTTP/2 pour cette requête |

`connection_error(code, reason)` et `stream_error(stream_id, code, reason)`
construisent des valeurs `ConnectionError` et `StreamError` en encapsulant le
code brut `UInt32` dans `ErrorCode.new` et en clonant `reason`.

## Contrôle de flux {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) borne la quantité de `DATA` que chaque
pair peut transmettre avant de recevoir un `WINDOW_UPDATE`. Chaque trame `DATA`
décrémente à la fois la fenêtre au niveau du flux et celle au niveau de la
connexion ; une fenêtre négative constitue une `FLOW_CONTROL_ERROR`. La couche
filaire suit et valide les primitives de trames ; l’auto-réglage de fenêtre
guidé par le BDP et l’ordonnancement par flux relèvent de la couche pilote de
connexion (telle que `core.net.weft.http2`).

## Limitations connues {#known-limitations}

- L’arbre de dépendance de priorité de la RFC 7540 §5.3 n’est pas implémenté
  (déprécié dans la RFC 9113 au profit des priorités extensibles).
- L’auto-réglage automatique de fenêtre par BDP et le multiplexage complet de
  connexion résident au-dessus de ce module de couche filaire.
- La négociation ALPN (`h2`) est gérée par `core.net.tls` et transmise au
  pilote HTTP/2.

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.net.http2` (chapeau) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## Voir aussi {#see-also}

- [`core.net.http3` / `core.net.h3`](/fr/docs/stdlib/net/http3/) — HTTP/3 + QPACK partageant la table de Huffman et le modèle de table statique.
- [`core.net.tls13`](/fr/docs/stdlib/net/tls/) — poignée de main TLS 1.3 qui négocie l’identifiant ALPN `h2`.
- [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) — framework de serveur HTTP intégrant les connexions HTTP/2.
- [`core.compress`](/fr/docs/stdlib/compress) — la compression de charge utile se situe au-dessus du cadrage HTTP/2, et non dans HPACK.
