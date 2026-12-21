---
sidebar_position: 11
title: SPIFFE-Workload-Identität
description: Wefts gemeinsame Trust-Bundle-Quelle konfigurieren und HTTP-Abweisungen von Zugangsdaten interpretieren.
locale: "de"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/de/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` und `SpiffeAuthLayer.mtls(provider)` umschließen einen Weft-Handler. Beide Konstruktoren übernehmen den Besitz genau eines `TrustBundleProvider` innerhalb eines `Shared<P>`. Über `Layer.wrap` aus demselben Layer erstellte Handler teilen sich diesen Provider, sodass sein Trust-Bundle-Cache direkt vor Ort aktualisiert werden kann. Der Provider muss `TrustBundleProvider + Send + Sync + 'static` implementieren.

Alle öffentlichen Elemente aus `core.net.weft.spiffe` werden auch aus dem Dachmodul `core.net.weft` re-exportiert.

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;
```

## Anfrageverarbeitung {#request-handling}

Der JWT-Layer liest den Header `authorization` und verlangt das Präfix `Bearer `. Der mTLS-Layer liest den in `x-weft-client-cert` übergebenen Zertifikatstext; behandeln Sie diesen Text als unverifizierte Eingabe.

In beiden Modi schlagen die aktuellen Weft-Verifikationsfunktionen (`runtime_validate_jwt_svid` und `runtime_validate_x509_svid` in `core/net/weft/spiffe.vr`) sicherheitsgerichtet fehl und geben `AuthRejection.InvalidCredential` zurück, sobald ein Bundle vorhanden ist. Jede Anfrage erhält daher eine Abweisung, und die innere Anwendung erhält keinen authentifizierten Principal. Bei erfolgreicher Verifikation versieht `SpiffeAuthHandler` die Anfrage vor dem Aufruf des inneren Handlers mit dem Header `x-weft-spiffe-id` auf Basis von `principal.spiffe_id().to_uri()`.

| Eingabe | Abweisungsvariante | HTTP-Status | Antwort-Body |
|---|---|---|---|
| Erforderliche Zugangsdaten fehlen | `MissingCredential` | 401 | `missing credential` |
| JWT-Header ohne das Präfix `Bearer ` | `InvalidCredential` | 401 | `invalid credential` |
| Zugangsdaten vorhanden, passendes Trust-Bundle fehlt | `UntrustedSource` | 403 | `untrusted issuer` |
| Zugangsdaten und passende Bundle-Art vorhanden | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` wird auf HTTP-Status 401 mit dem Body `credential expired` abgebildet. `AuthRejection` stellt `http_status(&self) -> Int` und `public_message(&self) -> Text` bereit und implementiert `IntoResponse`.

Eine Abweisung ist eine abgeschlossene HTTP-Antwort. `SpiffeAuthHandler<P, H>` implementiert `Handler`, und sein assoziierter Fehlertyp `Error` bleibt der `H.Error` des inneren Handlers.

## Trust-Bundles {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

Der Layer fragt den Provider bei jeder Anfrage nach dem entsprechenden Bundle, die Zugangsdaten in der erwarteten Form liefert. Der Provider besitzt seinen Cache, seine Aktualisierungsrichtlinie und jegliche Hintergrundaktualisierung. `JwtBundle` und `X509Bundle` sind in `core.security.spiffe.svid` deklariert.

## Principal-Daten {#principal-data}

`Principal` ist ein Record für eine validierte SPIFFE-Identität mit folgenden Zugriffsmethoden:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` vergleicht die URI aus `spiffe_id.to_uri()` segmentweise anhand von `/`. Ein `*` passt auf genau ein vollständiges Segment und überschreitet kein `/`. Das Anfrage-Gate kann keinen `Principal` erzeugen, solange die Verifikation der Zugangsdaten nicht erfolgreich ist.

Siehe den [Weft-Handler-Vertrag](./handler) und die [Layer-Komposition](./service).
