---
sidebar_position: 5
title: Push serveur HTTP/3 (RFC 9114 §4.6 + §7.2.5)
description: "Suivi du budget PushEmitter, émission de PUSH_PROMISE, cadrage des flux de push, MAX_PUSH_ID et CANCEL_PUSH."
status: partial
status_detail: "PushEmitter, PushReservation et les codecs de trames de push dans core.net.h3.{push, frame} disposent d'une couverture partielle de conformité sous l'interpréteur dans core-tests/net/h3/push et core-tests/net/h3/frame ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/fr/docs/stdlib/net/http3/server-push"
---

# Push serveur HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Le push serveur HTTP/3 est strictement sur accord explicite : un client annonce
un budget de push via `MAX_PUSH_ID`, le serveur réserve et annonce un push via
`PUSH_PROMISE` sur un flux de requête existant, et le serveur livre la réponse
poussée sur un flux unidirectionnel de push dédié (`0x01`).

## Démarrage rapide {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // :method GET indexé QPACK

    // Avant une autorisation client MAX_PUSH_ID, les réservations échouent avec BudgetExhausted.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // Autoriser les identifiants de push 0..=1 (inclus), réserver l’ID 0 et encoder sa trame PUSH_PROMISE.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // Suivre les annulations CANCEL_PUSH et les plafonds GOAWAY du client.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Cycle de vie {#lifecycle}

```text
Client                    Serveur
------                    -------
MAX_PUSH_ID(n) --------->                           // relève le budget inclusif
                        <----- PUSH_PROMISE(id, H)  // annoncé sur le flux de requête
                        <----- flux uni push (id)   // type 0x01 + push_id + HEADERS + DATA
[optionnellement]
CANCEL_PUSH(id) -------->                           // rejette un push en cours
                        <----- CANCEL_PUSH(id)      // le serveur rétracte le push
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push` (réexporté par `core.net.h3`) fournit `PushEmitter`,
`PushReservation`, `PushError` et `PUSH_STREAM_TYPE` (`0x01_u8`).

### Résumé de l’API {#api-summary}

| Symbole | Signature / Rôle | Comportement |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Octet préfixe de flux unidirectionnel de push (RFC 9114 §6.2.2 ; `Byte` est un alias de `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Crée un émetteur sans budget de push jusqu’à l’appel à `grant(...)`. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Relève le plafond inclusif `MAX_PUSH_ID` (n’abaisse jamais une autorisation existante). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Alloue le prochain identifiant de push dans le budget ou renvoie `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Suit les trames `CANCEL_PUSH` avant d’ouvrir des flux de push. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Plafonne les futures réservations à la limite d’identifiant de push `GOAWAY` du pair. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Lit l’identifiant de push réservé ou convertit en `H3Frame.PushPromiseFrame`. |

- `PushEmitter.new()` démarre sans autorisation client ; appeler
  `reserve(headers)` avant une autorisation renvoie
  `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` fixe un plafond inclusif (`grant(0_u64)` autorise
  l'identifiant de push `0`). Les autorisations inférieures ou dupliquées
  conservent la limite la plus élevée reçue.
- `reserve(encoded_headers)` renvoie `Result<PushReservation, PushError>`,
  exposant `id(&self) -> UInt64` et `into_frame(self) -> H3Frame` (produisant
  `H3Frame.PushPromiseFrame` ; voir [Démarrage rapide](#quick-start)).
- Enregistrez les annulations client avec `mark_cancelled(push_id)` et testez
  avec `is_cancelled(push_id)` avant d'ouvrir un flux de push.
- Enregistrez les limites `GOAWAY` du client avec
  `mark_client_goneaway(max_push_id)` afin que les réservations ultérieures
  supérieures ou égales à `max_push_id` renvoient `PushError.ClientGoneAway`.
  `PushError.AlreadyCancelled(UInt64)` est disponible pour l'application des
  annulations dans la couche d'intégration.
- `PushEmitter` suit localement les budgets de push, les annulations et les
  plafonds `GOAWAY` ; `H3Connection.on_control_frame` accepte actuellement
  `MAX_PUSH_ID` et `CANCEL_PUSH` sans effet (no-ops) sans mettre à jour l'état
  de push, de sorte que le raccordement de `PushEmitter` ainsi que l'ouverture
  et l'écriture des flux unidirectionnels de push de bout en bout sont gérés
  par la couche d'intégration serveur.

## Cadrage sur le fil {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // en-têtes de requête simulés encodés QPACK
}
```

### Flux unidirectionnel de push (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // correspond à PUSH_PROMISE
[trame HEADERS]                   // statut et en-têtes de la réponse poussée
[trame DATA * N]                  // corps de la réponse poussée
[HEADERS de queue optionnels]
```

`core.net.h3.frame` fournit `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` et
`decode_stream_type`.

### `MAX_PUSH_ID` (`0x0D`) et `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`** : envoyé par le client sur son flux de
  contrôle pour autoriser les identifiants de push jusqu'à `id` inclus. Omettre
  `MAX_PUSH_ID` laisse le push serveur désactivé.
- **`H3Frame.CancelPushFrame(push_id)`** : envoyé par l'un ou l'autre pair pour
  annuler un push en cours. Si le serveur a déjà ouvert le flux de push, il
  réinitialise ce flux avec `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Voir aussi {#see-also}

- [Vue d'ensemble de `core.net.h3`](/fr/docs/stdlib/net/http3/) — carte des modules et état de conformité.
- [Trames HTTP/3](/fr/docs/stdlib/net/http3/frames) — types de flux de contrôle et de flux unidirectionnels.
- [QPACK](/fr/docs/stdlib/net/http3/qpack) — encodage des en-têtes de requête simulés pour `PUSH_PROMISE`.
