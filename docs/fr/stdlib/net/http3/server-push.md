---
sidebar_position: 5
title: Push serveur HTTP/3 (RFC 9114 §4.6 + §7.2.5)
description: "Émission de PUSH_PROMISE, cycle de vie de push_id, budget MAX_PUSH_ID et CANCEL_PUSH."
locale: "fr"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/fr/docs/stdlib/net/http3/server-push"
---

# Push serveur HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Le push serveur permet à l'origine d'envoyer de manière préemptive des
réponses dont le client aura besoin avant même qu'il ne les demande. HTTP/3
encadre explicitement le push serveur : les clients donnent leur accord en
annonçant un plafond `MAX_PUSH_ID`, le serveur annonce le push avec
`PUSH_PROMISE` sur un flux de requête existant, puis livre la réponse sur un
flux unidirectionnel de push dédié.

## Cycle de vie {#lifecycle}

```
Client                    Serveur
──────                    ───────
MAX_PUSH_ID(n) ────────►                          ← augmente le budget
                        ◄──── PUSH_PROMISE(id,H)   ← annonce sur le flux de requête
                        ◄──── flux push (id)     ← ouvre un flux uni (type 0x01)
                              [push_id][HEADERS][DATA...]
[facultatif]
CANCEL_PUSH(id) ───────►                          ← rejette un push en attente
                        ◄──── CANCEL_PUSH(id)    ← le serveur se rétracte
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push` (réexporté par `core.net.h3.*`) fournit `PushEmitter`,
`PushReservation`, `PushError` et `PUSH_STREAM_TYPE`.

`PushEmitter.new()` démarre sans crédit accordé par le client. Appeler
`reserve(headers)` avant toute autorisation retourne
`PushError.BudgetExhausted { requested, limit }`. `grant(0)` autorise une
seule réservation pour l'identifiant `0` ; les plafonds supérieurs incluent
l'identifiant annoncé. Répéter une autorisation ou fournir une valeur
inférieure conserve la limite la plus élevée déjà reçue.

Un appel réussi à `reserve(encoded_headers)` retourne un `PushReservation` :

- `id(&self) -> UInt64` retourne l'identifiant de push alloué.
- `into_frame(self) -> H3Frame` retourne un `H3Frame.PushPromiseFrame` portant
  cet identifiant et les en-têtes de requête encodés en QPACK passés à
  `reserve`.

Passez la trame résultante à `core.net.h3.frame.encode_frame(&frame, &mut out)`
pour sérialiser le `PUSH_PROMISE` sur le flux de requête d'origine :

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indexed :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

Lorsqu'un client annule un identifiant de push, enregistrez-le avec
`mark_cancelled(push_id)` et vérifiez `is_cancelled(push_id)` avant d'ouvrir
ou d'écrire sur le flux de push. `mark_client_goneaway(max_push_id)` mémorise
un seuil `GOAWAY` client afin que les réservations ultérieures supérieures ou
égales à `max_push_id` échouent avec `PushError.ClientGoneAway`. `PushError`
définit également `AlreadyCancelled(UInt64)` pour les appelants qui appliquent
les contrôles d'annulation dans la couche d'intégration.

`PushEmitter` gère localement le budget d'identifiants de push côté serveur,
l'ensemble des annulations et le plafond `GOAWAY` ; `H3Connection` accepte les
trames `CANCEL_PUSH` et `MAX_PUSH_ID` sur le flux de contrôle, tandis que
l'ouverture et l'écriture de bout en bout des flux unidirectionnels de push
sont pilotées par l'appelant ou la couche d'intégration serveur.

## Trame PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← section de champs QPACK
}
```

Émise sur le *flux de requête* (et non sur le flux de push). `Push ID`
identifie le flux unidirectionnel de push qui transportera la réponse.
`Encoded Field Section` est la section de champs QPACK représentant les
en-têtes de *requête* simulés par le serveur.

## Corps du flux unidirectionnel de push (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← type de flux = Push Stream
[varint push_id]                ← correspond au PUSH_PROMISE
[trame HEADERS]                 ← statut et en-têtes de réponse
[trame DATA × N]                ← corps de réponse
[TRAILERS facultatifs]
```

`core.net.h3.push.PUSH_STREAM_TYPE` définit l'octet de type de flux `0x01_u8`.
`core.net.h3.frame` fournit aussi `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` et
`decode_stream_type` pour encoder et décoder le préfixe de flux
unidirectionnel.

## Trame MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Le client relève le plafond en envoyant `H3Frame.MaxPushIdFrame(id)` sur son
flux de contrôle. Le serveur peut utiliser des identifiants de push jusqu'au
maximum annoncé inclus.

## Trame CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Chaque pair peut envoyer `H3Frame.CancelPushFrame(push_id)` : le client pour
rejeter une promesse en cours, ou le serveur pour la retirer avant d'ouvrir le
flux de push. Si le serveur a déjà ouvert le flux, il le réinitialise avec
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Configuration {#configuration}

Un client désactive le push serveur en omettant `MAX_PUSH_ID`. Un serveur peut
ignorer une erreur de réservation `PushError.BudgetExhausted` ou
`PushError.ClientGoneAway` et poursuivre le traitement de la requête d'origine
sans push.

## Références {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — encodeurs `PUSH_PROMISE` / `CANCEL_PUSH` /
  `MAX_PUSH_ID` et `UniStreamType`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — KAT exact à l'octet
  pour `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID`
