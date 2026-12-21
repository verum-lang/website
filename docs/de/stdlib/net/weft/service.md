---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: Einen Weft-Service auf Bereitschaft prüfen, eine Anfrage mit einer Genehmigung (Permit) absenden und ausleihende Layer zusammensetzen.
locale: "de"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/de/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

Ein `Service<Req, Resp>` verarbeitet Anfragen vom Typ `Req` und gibt
`Result<Resp, Self.Error>` zurück. Implementierer stellen `poll_ready` und
`call` bereit. Anwendungscode kann `ready` und `Permit.dispatch` verwenden, um
vor jedem Aufruf auf Kapazität zu warten.

## Auf Bereitschaft warten und absenden {#wait-for-readiness-and-dispatch}

| Ergebnis von `poll_ready` | Verhalten von `ready` |
| --- | --- |
| `Poll.Pending` | Wartet auf den Waker und fragt den Service erneut ab (`poll`). |
| `Poll.Ready(Result.Ok(()))` | Gibt ein Permit für eine Anfrage zurück. |
| `Poll.Ready(Result.Err(error))` | Gibt diesen Fehler zurück und schließt das Future ab. |

Ein Service, der `Poll.Pending` zurückgibt, veranlasst ein Aufwecken, sobald ein
weiterer Poll Fortschritt erzielen kann. Dieses Beispiel plant bei seinem
ersten Poll einen sofortigen Neuversuch ein. Ein Queue-gestützter Service kann
den Waker behalten, bis Platz verfügbar wird.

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

`Permit` und `PollReadyFuture` sind `affine`-Typen, und `dispatch` konsumiert sein Permit. Schließen Sie die Verwendung dieses Permits
ab, bevor Sie ein weiteres von demselben Service anfordern. Der Compiler weist
eine zweite Absendung über ein verschobenes Permit zurück. Aufrufer müssen
zudem exklusiven Zugriff über getrennte `await`-Ausdrücke hinweg wahren. Ein
erneutes Pollen eines abgeschlossenen Bereitschafts-Futures löst eine Panic aus.

## Einen Service mit einem Layer umschließen {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` übernimmt den Besitz des inneren Werts. Seine
Methode `layer` nimmt `self` und ein Layer-Argument vom Typ `&L`, wobei
`L: Layer<S>`. Sie ruft `layer.wrap(inner)` auf und gibt einen
`ServiceBuilder<L.Wrapped>` zurück. Jeder nachfolgende Aufruf umschließt das
vorherige Ergebnis. `build()` gibt den endgültigen Wert zurück.

Ein Layer kann eine Referenz auf seinen eigenen Zustand zurückgeben. Der
Aufrufer muss diesen Layer so lange am Leben halten, wie das Ergebnis in
Verwendung ist.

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

`Identity.new()` liefert einen Layer, dessen `wrap` den inneren Wert
unverändert zurückgibt.

## Eine Anfrage-Frist festlegen {#set-a-request-deadline}

Verwenden Sie `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)` oder
`TimeoutLayer.new(duration)` aus `core.net.weft.timeout` mit einem `Handler`.
Übergeben Sie den Layer per Referenz an `ServiceBuilder.layer` und rufen Sie
`build()` auf, um den `TimeoutHandler` zu erhalten (der den inneren Handler in
`Shared<H>` einbettet). Jede Anfrage erhält eine frische Frist. Ein
nicht-positives Budget gibt noch vor dem Dispatching `WeftError.Timeout` zurück.
Eine positive Dauer wird bei Bedarf auf die nächste volle Millisekunde aufgerundet.

Eine erfolgreiche Handler-Antwort behält ihren Status und Body. Ein Handler,
der `WeftError.BadRequest` zurückgibt, behält seine Meldung, weil die
`IntoResponse.into_route_result`-Implementierung von `WeftError` Framework-Fehler
als `Result.Err` erhält. Ein benutzerdefinierter Fehler nutzt seine
`IntoResponse`-Implementierung, sodass eine Antwort mit Status 422 diesen Status
behält. Eine abgelaufene Anfrage gibt `WeftError.Timeout` zurück, was auf HTTP
504 abgebildet wird.

Der Interpreter wartet auf den Abschluss des Anfrage-Tasks und seiner Kinder.
Unterbrechungspunkte können einen ausstehenden Handler unterbrechen.
Blockierender Code oder ein Handler, der eine Unterbrechung abfängt, kann die
Wartezeit verlängern. Natives Lowering des generischen Anfrage-Tasks ist nicht
verfügbar.

## Weiterführende Dokumentation {#related-documentation}

- Weft-Anfrageverarbeitung und Extraktoren. [Handler](./handler)
- Routenabgleich und Dispatching. [Router](./router)
