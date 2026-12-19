---
sidebar_position: 5
title: Push serveur HTTP/3 (RFC 9114 §4.6 + §7.2.5)
description: "Émission de PUSH_PROMISE, cycle de vie de push_id, budget MAX_PUSH_ID et CANCEL_PUSH."
locale: "fr"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "dbebc3c33830ba5c"
slug: "/fr/docs/stdlib/net/http3/server-push"
---

# Push serveur HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Le push serveur permet à l’origine d’envoyer par anticipation des ressources
dont le client aura besoin avant même qu’il ne les demande. Contrairement au
push HTTP/2 (qui a été abandonné en pratique), le push HTTP/3 est bien
circonscrit : les clients s’y inscrivent explicitement via `MAX_PUSH_ID`, le
serveur l’annonce avec `PUSH_PROMISE` et ouvre un flux unidirectionnel push par
ressource.

## Cycle de vie {#lifecycle}

```
Client                    Serveur
──────                    ───────
MAX_PUSH_ID(n) ────────►                          ← augmente le budget
                        ◄──── PUSH_PROMISE(id,H)   ← annonce sur le flux de requête
                        ◄──── flux push id=1     ← ouvre uni (type 0x01)
                              [push_id][HEADERS][DATA...]
[facultatif]
CANCEL_PUSH(id) ───────►                          ← rejette un push en cours
                        ◄──── CANCEL_PUSH(id)    ← le serveur décline
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`PushEmitter.new()` démarre sans autorisation du client. `reserve(headers)`
renvoie `PushError.BudgetExhausted` tant que le pair n’a pas annoncé un
identifiant de push maximal. `grant(0)` autorise exactement une réservation,
pour l’ID 0. Les limites supérieures incluent l’ID annoncé. Répéter une
autorisation ou passer une valeur inférieure conserve la limite la plus élevée
reçue.

Une réservation réussie expose son ID via `id()`. Passez le résultat de
`into_frame()` à `encode_frame` pour écrire une trame PUSH_PROMISE sur le flux
de requête. La trame transporte le même ID et les octets d’en-tête QPACK
fournis à `reserve`. L’interpréteur encode ces trames. Sur macOS, un appel natif
à `encode_frame` peut terminer le programme avec le code de sortie 1, y compris
pour une trame DATA d’un seul octet.

Lorsqu’un client annule un ID, passez-le à `mark_cancelled(id)` et consultez
`is_cancelled(id)` avant d’envoyer davantage de données.
`mark_client_goneaway(cap)` rejette les réservations ultérieures supérieures ou
égales à `cap`.

## Trame PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← section de champs QPACK
}
```

Émise sur le *flux de requête* (et non sur le flux push). Le `Push ID`
identifie quel flux unidirectionnel push ultérieur transporte la réponse.
`Encoded Field Section` correspond aux données fil QPACK des en-têtes de
*requête* que le serveur simule.

## Corps du flux unidirectionnel push (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← type de flux = Push Stream
[varint push_id]                ← correspond au PUSH_PROMISE
[HEADERS frame]                 ← statut de réponse + en-têtes de réponse
[DATA frame × N]                ← corps de réponse
[TRAILERS facultatif]
```

## Trame MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Un client relève le plafond en envoyant MAX_PUSH_ID. Le serveur peut utiliser
les ID jusqu’au maximum annoncé inclus.

## Trame CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

L’un ou l’autre pair peut l’envoyer : le client pour rejeter une promesse en
cours ; le serveur pour en rétracter une avant d’ouvrir le flux push. Si le
serveur a déjà ouvert le flux, il le réinitialise avec `H3_REQUEST_CANCELLED`.

## Configuration {#configuration}

Un client peut laisser le push serveur désactivé en omettant MAX_PUSH_ID. Un
serveur peut ignorer une réservation refusée et continuer à servir la requête
d’origine.

## Références {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — encodeurs PUSH_PROMISE / CANCEL_PUSH / MAX_PUSH_ID
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — PUSH_PROMISE
  + CANCEL_PUSH + MAX_PUSH_ID exacts à l’octet près
