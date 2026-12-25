---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Esegue il polling di un servizio Weft per verificarne la disponibilità, invia una richiesta con un permesso e compone layer che prendono riferimenti in prestito."
locale: "it"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/it/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

Un `Service<Req, Resp>` gestisce richieste di tipo `Req` e restituisce `Result<Resp, Self.Error>`. Chi lo implementa fornisce `poll_ready` e `call`. Il codice applicativo può utilizzare `ready` e `Permit.dispatch` per attendere la capacità disponibile prima di ogni chiamata.

## Attesa della disponibilità e dispatch {#wait-for-readiness-and-dispatch}

| Risultato di `poll_ready` | Cosa fa `ready` |
| --- | --- |
| `Poll.Pending` | Attende il waker ed esegue nuovamente il polling del servizio. |
| `Poll.Ready(Result.Ok(()))` | Restituisce un permesso per una richiesta. |
| `Poll.Ready(Result.Err(error))` | Restituisce quell'errore e completa il future. |

Un servizio che restituisce `Poll.Pending` predispone un risveglio quando un altro poll può progredire. Questo esempio pianifica un nuovo tentativo immediato al suo primo poll. Un servizio basato su coda può trattenere il waker finché non si libera spazio.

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

`Permit` e `PollReadyFuture` sono tipi `affine`, e `dispatch` consuma il proprio permesso. Completa l'uso di quel permesso prima di richiederne un altro allo stesso servizio. Il compilatore rifiuta un secondo dispatch tramite un permesso già spostato. I chiamanti devono inoltre preservare l'accesso esclusivo attraverso espressioni `await` separate. Eseguire nuovamente il polling di un future di disponibilità già completato provoca un panic.

## Avvolgere un servizio con un layer {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` assume la proprietà del valore interno. Il suo metodo `layer` accetta `self` e un argomento layer di tipo `&L`, dove `L: Layer<S>`. Chiama `layer.wrap(inner)` e restituisce un `ServiceBuilder<L.Wrapped>`. Ogni chiamata successiva avvolge il risultato precedente. `build()` restituisce il valore finale.

Un layer può restituire un riferimento al proprio stato. Il chiamante deve mantenere vivo quel layer finché il risultato è in uso.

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

`Identity.new()` fornisce un layer il cui `wrap` restituisce il valore interno invariato.

## Impostare una scadenza della richiesta {#set-a-request-deadline}

Usa `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)` o `TimeoutLayer.new(duration)` da `core.net.weft.timeout` con un `Handler`. Passa il layer per riferimento a `ServiceBuilder.layer` e chiama `build()` per ottenere il `TimeoutHandler` (che avvolge l'handler interno in `Shared<H>`). Ciascuna richiesta riceve una nuova scadenza. Un budget non positivo restituisce `WeftError.Timeout` prima del dispatch. Una durata positiva viene arrotondata per eccesso al millisecondo intero successivo quando necessario.

Una risposta riuscita dell'handler mantiene il proprio stato e il proprio corpo. Un handler che restituisce `WeftError.BadRequest` conserva il proprio messaggio perché `IntoResponse.into_route_result` di `WeftError` preserva gli errori del framework come `Result.Err`. Un errore personalizzato usa la propria implementazione di `IntoResponse`, quindi una risposta con stato 422 mantiene tale stato. Una richiesta scaduta restituisce `WeftError.Timeout`, che mappa su HTTP 504.

L'interprete attende che il task della richiesta e i suoi figli terminino. I punti di sospensione possono interrompere un handler in sospeso. Codice bloccante, o un handler che intercetta l'interruzione, può estendere l'attesa. Il lowering nativo del task generico di richiesta non è disponibile.

## Documentazione correlata {#related-documentation}

- Gestione delle richieste Weft ed estrattori. [Handler](./handler)
- Corrispondenza delle rotte e dispatch. [Router](./router)
