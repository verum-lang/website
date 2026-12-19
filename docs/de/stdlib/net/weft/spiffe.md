---
sidebar_position: 11
title: SPIFFE-Workload-Identität
description: Wefts gemeinsame Trust-Bundle-Quelle konfigurieren und HTTP-Abweisungen von Zugangsdaten interpretieren.
locale: "de"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "78932b14881289a0"
slug: "/de/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` und `SpiffeAuthLayer.mtls(provider)` umschließen
einen Weft-Handler. Beide Konstruktoren übernehmen den Besitz genau eines
`TrustBundleProvider`. Aus demselben Layer erstellte Handler teilen sich diesen
Provider, sodass sein Trust-Bundle-Cache direkt vor Ort aktualisiert werden
kann. Der Provider muss `Send` und `Sync` implementieren und `'static`
erfüllen.

## Anfrageverarbeitung {#request-handling}

Der JWT-Layer liest den Header `authorization`. Der mTLS-Layer liest den in
`x-weft-client-cert` übergebenen Zertifikatstext. Behandeln Sie diesen Text als
unverifizierte Eingabe. In beiden Modi geben Wefts Verifikationsfunktionen
`InvalidCredential` zurück, sobald ein Bundle vorhanden ist. Jede Anfrage
erhält daher eine Abweisung, und die innere Anwendung erhält keinen
authentifizierten Principal. Die beiden Verifikationsfunktionen sind in
`core/net/weft/spiffe.vr` definiert.

| Eingabe | HTTP-Status | Antwort-Body |
|---|---|---|
| Erforderliche Zugangsdaten fehlen | 401 | `missing credential` |
| JWT-Header ohne das Präfix `Bearer ` | 401 | `invalid credential` |
| Zugangsdaten vorhanden, passendes Trust-Bundle fehlt | 403 | `untrusted issuer` |
| Zugangsdaten und passende Bundle-Art vorhanden | 401 | `invalid credential` |

Eine Abweisung ist eine abgeschlossene HTTP-Antwort. Der `Error`-Typ des
umschlossenen Handlers bleibt der assoziierte Fehlertyp des inneren Handlers.

## Trust-Bundles {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

Der Layer fragt den Provider bei jeder Anfrage nach dem entsprechenden Bundle,
die Zugangsdaten in der erwarteten Form liefert. Der Provider besitzt seinen
Cache, seine Aktualisierungsrichtlinie und jegliche Hintergrundarbeit.
`JwtBundle` und `X509Bundle` sind in `core.security.spiffe.svid` deklariert.

## Principal-Daten {#principal-data}

`Principal` ist ein Record mit Zugriffsmethoden für den SPIFFE-Bezeichner, den
Ablaufzeitpunkt und die Claim-Map. `Principal.matches(pattern)` vergleicht die
URI segmentweise. Ein `*` passt auf ein vollständiges Segment. Das
Anfrage-Gate kann diesen Record erst erzeugen, wenn die Verifikation der
Zugangsdaten erfolgreich ist.

Siehe den [Weft-Handler-Vertrag](./handler) und die [Layer-Komposition](./service).
