---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: "Interroger la disponibilité d’un service Weft, distribuer une requête avec un permis et composer des couches par emprunt."
locale: "fr"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/fr/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

Un `Service<Req, Resp>` traite des requêtes de type `Req` et renvoie `Result<Resp, Self.Error>`. Les implémentations fournissent `poll_ready` et `call`. Le code applicatif peut utiliser `ready` et `Permit.dispatch` pour attendre qu’une capacité soit disponible avant chaque appel.

## Attendre la disponibilité et distribuer la requête {#wait-for-readiness-and-dispatch}

| Résultat de `poll_ready` | Comportement de `ready` |
| --- | --- |
| `Poll.Pending` | Attend le réveilleur et interroge de nouveau le service. |
| `Poll.Ready(Result.Ok(()))` | Renvoie un permis pour une requête. |
| `Poll.Ready(Result.Err(error))` | Renvoie cette erreur et termine la future. |

Un service qui renvoie `Poll.Pending` planifie un réveil lorsqu’une nouvelle interrogation peut progresser. Cet exemple programme une nouvelle tentative immédiate lors de sa première interrogation. Un service adossé à une file d’attente peut conserver le réveilleur jusqu’à ce que de l’espace se libère.

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Counter is { polls: Int, total: Int };

implement Service<Int, Int> for Counter {
    type Error = Int;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Int>> {
        self.polls = self.polls + 1;
        if self.polls == 1 {
            cx.waker().wake_by_ref();
            return Poll.Pending;
        }
        Poll.Ready(Result.Ok(()))
    }

    async fn call(&mut self, amount: Int) -> Result<Int, Int> {
        self.total = self.total + amount;
        Result.Ok(self.total)
    }
}

async fn add(counter: &mut Counter, amount: Int) -> Result<Int, Int> {
    let permit: Permit<Counter, Int, Int> = ready<Counter, Int, Int>(counter).await?;
    permit.dispatch(amount).await
}
```

`Permit` et `PollReadyFuture` sont des types `affine`, et `dispatch` consomme son permis. Terminez d’utiliser ce permis avant d’en demander un autre au même service. Le compilateur rejette un second envoi via un permis déplacé. Les appelants doivent également préserver l’accès exclusif à travers des expressions `await` distinctes. Interroger de nouveau une future de disponibilité déjà terminée provoque une panique.

## Envelopper un service avec une couche {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` prend possession de la valeur interne. Sa méthode `layer` prend `self` ainsi qu’un argument de couche de type `&L`, où `L: Layer<S>`. Elle appelle `layer.wrap(inner)` et renvoie un `ServiceBuilder<L.Wrapped>`. Chaque appel successif enveloppe le résultat précédent. `build()` renvoie la valeur finale.

Une couche peut renvoyer une référence vers son propre état. L’appelant doit maintenir cette couche en vie tant que le résultat est utilisé.

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

`Identity.new()` fournit une couche dont la méthode `wrap` renvoie la valeur interne inchangée.

## Définir une échéance de requête {#set-a-request-deadline}

Utilisez `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)` ou `TimeoutLayer.new(duration)` de `core.net.weft.timeout` avec un `Handler`. Passez la couche par référence à `ServiceBuilder.layer` et appelez `build()` pour obtenir le `TimeoutHandler` (qui enveloppe le gestionnaire interne dans `Shared<H>`). Chaque requête reçoit une nouvelle échéance. Un budget nul ou négatif renvoie `WeftError.Timeout` avant la distribution. Une durée positive est arrondie à la milliseconde entière supérieure si nécessaire.

Une réponse réussie du gestionnaire conserve son statut et son corps. Un gestionnaire qui renvoie `WeftError.BadRequest` conserve son message parce que `IntoResponse.into_route_result` sur `WeftError` préserve les erreurs du framework sous forme de `Result.Err`. Une erreur personnalisée utilise son implémentation `IntoResponse`, de sorte qu’une réponse avec le statut 422 conserve ce statut. Une requête expirée renvoie `WeftError.Timeout`, ce qui correspond au code HTTP 504.

L’interpréteur attend que la tâche de requête et ses tâches enfants se terminent. Les points de suspension peuvent interrompre un gestionnaire en attente. Du code bloquant, ou un gestionnaire qui intercepte l’interruption, peut prolonger l’attente. L’abaissement natif de la tâche de requête générique n’est pas disponible.

## Documentation associée {#related-documentation}

- Traitement des requêtes et extracteurs Weft. [Handler](./handler)
- Correspondance de routes et distribution. [Router](./router)
