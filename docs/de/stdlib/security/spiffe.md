---
sidebar_position: 10
title: spiffe — Workload-Identität (SPIFFE / SPIRE)
description: SPIFFE-Workload-Identität – X.509-SVID, JWT-SVID, Trust-Bundles und der SPIRE-Workload-API-Client.
status: partial
status_detail: "spiffe.id und spiffe.svid liegen in Ring 5 (domain) und bestehen im Interpreter (core-tests/security/spiffe/{id, svid}); spiffe.workload_api liegt in Ring 5.5 (integration-client) mit Abdeckung der Socket-Konstanten und von WorkloadApiError in core-tests/security/spiffe/workload_api, während Live-UDS-RPC zum SPIRE-Agenten einen laufenden Agent-Socket erfordert."
locale: "de"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/de/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — Workload-Identität {#core-security-spiffe-workload-identity}

**Ring 5 (`id`, `svid`) / Ring 5.5 (`workload_api`) — SPIFFE-URIs, X.509-/JWT-SVIDs und SPIRE-Workload-API-Client in reinem Verum**

:::note{title="Transportimplementierung und Testabdeckung"}

`core.security.spiffe.workload_api` implementiert die SPIFFE Workload API
direkt in reinem Verum als gRPC über HTTP/2 auf einem Unix-Domain-Socket
(`core.net.unix`, `core.net.http2`, `core.protobuf.wire` und
`core.security.x509`).

Die Typen zum Parsen und Validieren von SPIFFE-IDs, die SVID-/Bundle-Typen
sowie die Socket-Konstanten und die Fehlertaxonomie der Workload API werden
in `core-tests/security/spiffe/{id, svid, workload_api}` getestet (bestehen
im Interpreter). End-to-End-Aufrufe der Workload API erfordern einen
laufenden SPIRE-Agent-Socket sowie asynchrone Laufzeitausführung und
erfordern eine separate Integrationsvalidierung.

:::


## Schnellstart {#quick-start}

Parsen und validieren Sie eine SPIFFE-Workload-URI, ohne einen laufenden SPIRE-Agenten zu benötigen:

```verum
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/payments/sa/checkout").unwrap();
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    assert_eq(id.path(), "/ns/payments/sa/checkout");
    assert(SpiffeId.parse(&"https://prod.example.org/wrong").is_err());
    print(f"spiffe ok: {id.to_uri()}\n");
}
```

## Was ist SPIFFE und warum ist es wichtig? {#what-is-spiffe-and-why-does-it-matter}

Das **Secure Production Identity Framework For Everyone** (SPIFFE)
ist die branchenübliche Antwort auf eine trügerisch einfache Frage:
„Welche Identität hat dieser Workload?“

In Cloud-nativen Bereitstellungen bricht das alte Modell — IP-Adress-Firewalls,
langlebige Service-Accounts, Mutual-TLS mit manuell verwalteten Zertifikaten —
bei Skalierung zusammen:

- Pods sind flüchtig; ihre IP-Adressen wechseln ständig.
- Kubernetes-Service-Accounts können nur auf Cluster-Ebene gewährt werden.
- Manuell verwaltete Zertifikatsrotation ist fehleranfällig; Ausfälle durch
  abgelaufene Zertifikate sind berüchtigt (Microsoft Azure, Slack, GitHub, …).
- Multi-Cluster- und Multi-Cloud-Flotten benötigen einen einheitlichen
  Identitätsnamensraum.

SPIFFE löst dies mit:

1. **SPIFFE-ID** — eine URI, die einen Workload infrastrukturübergreifend
   einheitlich benennt: `spiffe://<trust-domain>/<path>`.
2. **SVID** — das kryptografische Credential, das die ID attestiert. Zwei
   Ausprägungen: X.509-SVID (Zertifikate) und JWT-SVID (Bearer-Tokens).
3. **Workload API** — ein lokaler Unix-Domain-Socket-Agent
   (typischerweise [SPIRE](https://spiffe.io/docs/latest/spire-about/)),
   der kurzlebige SVIDs ausgibt und sie automatisch rotiert.
4. **Trust-Bundles** — die öffentlichen Schlüssel, mit denen SVIDs von
   Peer-Workloads verifiziert werden.

### Das dreiteilige Versprechen {#the-three-part-promise}

1. **Kurzlebige Zugangsdaten** — SVIDs sind typischerweise 1 Stunde gültig und
   werden nach 30 Minuten rotiert. Verlorene Schlüssel werden schnell wertlos.
2. **Keine implizite Autorität (Zero Ambient Authority)** — ein Prozess, der
   eine Identität benötigt, muss sich mit dem lokalen Workload-API-Socket
   verbinden und seine vom Kernel attestierte Identität nachweisen (UID,
   Pfad der ausführbaren Datei, K8s-Pod-Metadaten). Der Agent stellt
   daraufhin ein SVID aus.
3. **Plattformübergreifend** — Identitäten föderieren über K8s-Cluster,
   VMs, Bare-Metal und Serverless hinweg. Ein Protokoll; `spiffe://prod/service`
   hat eine stabile Bedeutung, unabhängig davon, ob der Workload auf AWS EKS,
   GKE, einer VM oder einem Bare-Metal-Rack läuft.

## Verums Integration {#verum-s-integration}

Drei Dateien in `core/security/spiffe/`:

| Datei | Rolle |
|---|---|
| `id.vr` | `SpiffeId`-Typ — `spiffe://...`-URIs parsen, validieren, rendern |
| `svid.vr` | `X509Svid`, `JwtSvid`, Trust-Bundles — typisierte Credentials + Verifizierungszustand |
| `workload_api.vr` | SPIRE-Workload-API-Client — ruft SVIDs ab, streamt Rotationsaktualisierungen |

Zusätzlich eine übergeordnete Weft-Middleware
([`core.net.weft.spiffe`](/de/docs/stdlib/net/weft/spiffe) — nicht in diesem
Teilbaum), die diese Typen in `SpiffeAuthLayer<P>` einbettet und
kryptografische Ring-5-Validatoren in reinem Verum sowohl für JWT-SVIDs
(`validate_jwt_svid` / `validate_jwt_svid_at`) als auch für X.509-SVIDs
(`validate_x509_svid` / `validate_x509_svid_at`) bereitstellt.

---

## `SpiffeId` — die Identität {#spiffeid-the-identity}

### Aufbau {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // DNS-ähnlich, z. B. "prod.example.com"
    path: Text,                 // Pfadkomponente, z. B. "/ns/team/sa/billing"
};
```

Eine SPIFFE-ID-URI sieht so aus:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
         Trust-Domäne               Pfad
```

### API {#api}

```verum
implement SpiffeId {
    // Konstruktion
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Zugriffsmethoden
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // genau dann true, wenn keine Pfadkomponente vorhanden

    // Darstellung
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Abfragen
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Validierungsregeln (aus der SPIFFE-Spezifikation) {#validation-rules-from-the-spiffe-spec}

Trust-Domäne:

- 1–255 Bytes.
- Nur Kleinbuchstaben `a-z`, `0-9`, `-`, `.`, `_` (Großbuchstaben werden mit `InvalidCharacters` abgewiesen; nur das `spiffe://`-Schema-Präfix wird unabhängig von der Groß-/Kleinschreibung erkannt).

Pfad:

- Beginnt mit `/` (oder ist leer bei reinen Trust-Domänen-IDs).
- Von `validate_path` zulässige Zeichen: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (RFC-3986-Sub-Delims werden nicht akzeptiert).
- Gesamte URI-Länge ≤ 2048 Bytes.

Ungültige Eingaben liefern einen typisierten Fehler (`SpiffeId.parse` meldet ein falsches Schema als `MissingScheme`; `InvalidScheme` ist im Enum reserviert):

```verum
public type SpiffeIdError is
    | Empty
    | MissingScheme
    | InvalidScheme(Text)
    | EmptyTrustDomain
    | InvalidTrustDomain { reason: Text }
    | PathTooLong { len: Int }
    | InvalidCharacters { at: Int, character: Byte };
```

### Kurzbeispiel {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVIDs — Zugangsdaten {#svids-credentials}

Zwei Ausprägungen, jeweils mit einem passenden *Trust-Bundle*-Typ.

### `X509Svid` — zertifikatsbasiert {#x509svid-certificate-based}

```verum
// svid.vr nutzt die Zertifikats- und Schlüsseltypen des X.509-Stacks wieder,
// statt eigene DER-Blob-Varianten zu definieren — ein Parser, ein Audit.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE-ID, gebunden im URI-SAN des Leaf-Zertifikats.
    id: SpiffeId,
    /// Leaf-Zertifikat zuerst, gefolgt von der Zwischenzertifikatskette.
    cert_chain: List<Certificate>,
    /// Privater Schlüssel für das Leaf-Zertifikat (typischerweise ECDSA-P256 oder Ed25519).
    /// SENSIBEL — vor Freigabe löschen.
    private_key: PrivateKey,
    /// NotAfter des Leaf-Zertifikats.
    expires_at: Instant,
};

implement X509Svid {
    public fn new(id: SpiffeId, cert_chain: List<Certificate>,
                  private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    public fn id(&self) -> &SpiffeId;
    public fn cert_chain(&self) -> &List<Certificate>;
    public fn private_key(&self) -> &PrivateKey;
    public fn expires_at(&self) -> Instant;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// CA-Zertifikate, die berechtigt sind, Peer-SVIDs für diese Trust-Domäne zu signieren.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Ein Eintrag pro Trust-Domäne — föderierte Deployments halten viele;
    /// Single-Domain-Deployments halten genau einen.
    bundles: List<X509Bundle>,
};
```

Anwendungsfall — **Mutual-TLS mit SPIFFE-Identität im Zertifikats-SAN**.
Das Client-Zertifikat des TLS-Handshakes ist ein `X509Svid`; der Server
verifiziert es anhand seines `X509BundleSet`. Peer-Identität = SPIFFE-URI-SAN
im verifizierten Zertifikat.

#### X.509-Zertifikatshilfen für die SPIFFE-Verifikation (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`X509Certificate` in `core.security.x509.certificate` (re-exportiert aus
`core.security.x509`) stellt zwei High-Level-Zugriffsmethoden bereit, die bei
der SPIFFE-X.509-SVID-Validierung neben `is_ca()` und der Pfadprüfung nach
RFC 5280 §6.1 genutzt werden:

| Methode | Signatur | Semantik |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Liefert `true`, wenn die `extendedKeyUsage`-Erweiterung fehlt (permissiv) oder `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose` enthält. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Liefert alle `uniformResourceIdentifier`-Einträge (`GeneralName.Uri`) der Subject Alternative Names (RFC 5280 §4.2.1.6). SPIFFE-X.509-SVID-Leaf-Zertifikate müssen genau einen URI-SAN mit einer gültigen `SpiffeId` tragen. |

```verum
mount core.security.x509.{parse_certificate};
mount core.security.spiffe.id.{SpiffeId};

fn inspect_svid_leaf(leaf_der: &[Byte]) -> Result<SpiffeId, Text> {
    let cert = match parse_certificate(leaf_der) {
        Result.Ok(c)  => c,
        Result.Err(e) => return Result.Err(f"bad certificate DER: {e}"),
    };
    if cert.is_ca() || !cert.allows_client_auth() {
        return Result.Err("leaf certificate is not eligible for SPIFFE clientAuth");
    }
    let uris = cert.uri_sans();
    if uris.len() != 1 {
        return Result.Err("X.509-SVID leaf must contain exactly one URI SAN");
    }
    match SpiffeId.parse(&uris[0]) {
        Result.Ok(id) => Result.Ok(id),
        Result.Err(e) => Result.Err(f"invalid SPIFFE URI SAN: {e}"),
    }
}
```

Für eine vollständige Trust-Bundle-Verifikation — bestehend aus
`allows_client_auth()`, `uri_sans()`, Trust-Domänen-Bindung und
`build_paths` / `validate_path` gemäß RFC 5280 §6.1 — siehe
[`core.net.weft.spiffe`](/de/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — tokenbasiert {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// Subject-SPIFFE-ID (Kopie des JWT-"sub"-Claims).
    id: SpiffeId,
    /// Audience-Liste — JWT-"aud"-Claim.
    audiences: List<Text>,
    /// Kompakt serialisiertes JWT ("header.payload.signature").
    token: Text,
    /// Geparster "exp"-Claim.
    expires_at: Instant,
    /// Geparster "iat"-Claim, falls vorhanden.
    issued_at: Maybe<Instant>,
    /// Übrige Claims als opaker JSON-Passthrough.
    extra_claims: Text,
};

implement JwtSvid {
    public fn new(
        id: SpiffeId,
        audiences: List<Text>,
        token: Text,
        expires_at: Instant,
        issued_at: Maybe<Instant>,
        extra_claims: Text,
    ) -> JwtSvid;
    public fn id(&self) -> &SpiffeId;
    public fn token(&self) -> &Text;
    public fn audiences(&self) -> &List<Text>;
    public fn expires_at(&self) -> Instant;
    public fn issued_at(&self) -> &Maybe<Instant>;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// JWKS-formatiges JSON vertrauenswürdiger Signaturschlüssel (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Anwendungsfall — **HTTP `Authorization: Bearer ...` für Service-to-Service-Authentifizierung**,
wenn mTLS unpraktisch ist (ein Proxy entfernt Client-Zertifikate, ein
Browser-Client usw.). Das JWT trägt die SPIFFE-ID in seinem `sub`-Claim.

### Bundle-Sets und Antworten {#bundle-sets}

`X509BundleSet` und `JwtBundleSet` halten ein Bundle pro Trust-Domäne
(`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — Workloads
müssen typischerweise Peers aus ihrer eigenen Trust-Domäne UND aus allen
föderierten Domänen verifizieren, mit denen sie interagieren. Die Workload API
verpackt Batches in `X509SvidResponse` (`public svids`, `public bundles`, `new(...)`),
`JwtSvidResponse` (`public svids`, `new(...)`) und `JwtBundlesResponse`
(`public bundles`, `new(...)`).

---

## Workload-API-Client — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

Die SPIRE Workload API läuft als lokaler Agent und lauscht auf einem
Unix-Domain-Socket (Standard `unix:///tmp/spire-agent/public/api.sock` oder
`unix:///run/spire/sockets/agent.sock`). Prozesse verbinden sich und erhalten
SVIDs + Bundles, automatisch rotiert.

### Socket-Erkennung {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Ermittelt den Socket-Pfad:

1. Umgebungsvariable `SPIFFE_ENDPOINT_SOCKET` (entfernt ein führendes `"unix://"`-Präfix; liefert `NoEndpointConfigured`, wenn auf `""` oder `"unix://"` gesetzt).
2. Fällt andernfalls auf `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`) zurück.

### Client {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // plus opaker interner HTTP/2-über-UDS-Sitzungszustand
};

implement WorkloadApiClient {
    /// Verbindet über die Umgebungsvariable / den Standard-Socket-Pfad.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Verbindet mit einem expliziten UDS-Pfad (Tests / nicht standardmäßige Deployments).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Einmaliger Abruf eines X.509-SVID. Für rotationsbewusste Anwendungen verwenden
    /// Sie `x509_svid_stream`, der bei jeder Rotation Aktualisierungen liefert.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Streamende X.509-SVID-Aktualisierungen. Liefert bei jeder Rotation und
    /// Trust-Bundle-Änderung. Beachten Sie `token` für den Abbruch.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Ruft ein signiertes JWT-SVID für die angegebenen Audiences ab. `subject`
    /// ist optional — wenn weggelassen, wählt der Agent die Standardidentität
    /// für diesen Workload.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Streamt Aktualisierungen von JWT-Trust-Bundles.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Validiert ein JWT-SVID gegen die angegebene Audience mithilfe des
    /// eigenen Bundles des Agents — praktisch, wenn Sie Bundles nicht selbst
    /// verwalten möchten.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` und `JwtBundlesStream` implementieren beide
[`Stream`](/de/docs/stdlib/async#stream) und
[`AsyncIterator`](/de/docs/stdlib/async#stream) — verwenden Sie entweder
`.poll_next(cx)` oder `for await item in stream { ... }`.

### Fehler {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET auf "" / "unix://" gesetzt oder connect_to("")
    | ConnectFailed(UnixError)          // Socket-Verbindung fehlgeschlagen
    | HandshakeFailed(Text)             // gRPC-Handshake- / TLS-Fehler
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // ungültige SPIFFE-ID in einem zurückgegebenen SVID
    | NoIdentityAvailable               // Agent hat kein SVID für diesen Workload
    | Cancelled                          // Abbruch-Token ausgelöst
    | Closed;                            // Client bereits geschlossen
```

### Kurzbeispiel — ein SVID einmalig abrufen {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() löst automatisch die Umgebungsvariable SPIFFE_ENDPOINT_SOCKET
    // auf oder fällt auf den Standardpfad zurück.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### Kurzbeispiel — automatisch rotieren {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // Der Stream liefert frische SVIDs, sobald SPIRE sie rotiert.
    let mut stream = client.x509_svid_stream(&token);

    // Hintergrund-Task, der die TLS-Konfiguration neu lädt, sobald ein neues
    // SVID eintrifft. Brechen Sie `token` ab, um den Stream sauber zu beenden.
    task.spawn(async {
        for await update in stream {
            match update {
                Result.Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Result.Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    Result.Ok(())
}
```

Kombinieren Sie diesen Rotationsstream mit einer `TrustBundleProvider`-Implementierung
für `SpiffeAuthLayer` aus [`core.net.weft.spiffe`](/de/docs/stdlib/net/weft/spiffe),
sodass eingehende Anfragen gegen fortlaufend aktualisierte JWT- und
X.509-Trust-Bundles verifiziert werden.

---

## Bereitstellungsmuster {#deployment-patterns}

### mTLS mit SPIFFE (Service-to-Service) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Dienst A  │   │   SPIRE-   │   │ Dienst B  │
     │           │   │   Agent    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid       (rotiert alle      X509Svid
       (Bundle)         30 Min.)         (Bundle)

       A spricht TLS mit B:
         Handshake:     A legt sein X509Svid vor (Client-Zertifikat)
                        B verifiziert mit seinem Bundle
                        A verifiziert B's Zertifikat mit seinem Bundle
         Autorisierung: A prüft die SPIFFE-ID im SAN von B's Zertifikat
                        gegen seine Allow-List; B erwidert dies
```

### JWT-SVID-Bearer-Token {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Dienst A  │      │   SPIRE-   │    │  API GW  │
     │           │      │   Agent    │    │          │
     └─────┬─────┘      └─────┬──────┘    └────┬─────┘
           │ fetch_jwt_svid    │                 │
           │  (audience=gw)    ▼                 │
           │◀──── jwt ────┐                      │
           │              ▼                      │
           │       jwt:{sub:"spiffe://prod/A",   │
           │            aud:["gw"],              │
           │            exp:Instant+1h}          │
           │                                     │
           │ GET /api  Authorization: Bearer <jwt>
           │─────────────────────────────────────▶
           │                                     │ Signatur mit Bundle verifizieren
           │                                     │ sub-Abgleich mit ACL prüfen
           │                                     │ prüfen, ob aud "gw" enthält
           │                                     │ fortfahren
```

---

## Sicherheitsüberlegungen {#security-considerations}

### Disziplin bei Trust-Domänen {#trust-domain-discipline}

Workloads innerhalb einer Trust-Domäne vertrauen den von SPIRE ausgestellten
SVIDs des jeweils anderen implizit. Föderation über Trust-Domänen hinweg
erfordert den Austausch von *Bundles* — ein Trust-Domänen-Administrator
veröffentlicht sein Bundle; Peers importieren es, um dessen SVIDs zu vertrauen.

Vermischen Sie Trust-Domänen nicht leichtfertig. `spiffe://staging/` und
`spiffe://prod/` mit einem gemeinsamen Bundle anzulegen, entspricht der Vergabe
von Produktionsidentitäten an Staging-Workloads.

### SVID-Rotation {#svid-rotation}

Ein Workload, der Bundle-Rotationen nicht aufnimmt, fällt aus, sobald sein SVID
abläuft. Abonnieren Sie immer den Stream — rufen Sie nicht einfach einmalig
`fetch_*` auf und cachen das Ergebnis für immer.

### Schutz privater Schlüssel {#private-key-protection}

`X509Svid.private_key` ist sensibel. Niemals:

- Protokollieren.
- Außerhalb des Workloads übertragen.
- Unverschlüsselt auf Festplatte schreiben.

Die Auslieferung durch SPIRE über den lokalen Unix-Domain-Socket ist darauf
ausgelegt, den Schlüssel im Prozessspeicher zu halten; er berührt niemals die
Festplatte.

Löschen Sie geheime Schlüsselbytes vor der Freigabe mit
[`core.subtle.zeroize.secure_zero`](/de/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Uhrzeitabweichung (Clock Skew) {#clock-skew}

Der Ablauf eines SVID ist eine absolute Zeitangabe. Ein Workload mit stark
abweichender Systemuhr verwendet entweder abgelaufene Zertifikate zu lange weiter
(der Angreifer gewinnt) oder lehnt gültige SVIDs ab (Selbst-Denial-of-Service).
Betreiben Sie NTP. Verweigern Sie den Start bei einer Uhrabweichung von > 5 Min.

### Was dieses Modul nicht leistet {#what-this-module-doesn-t-do}

- Es betreibt kein SPIRE. Sie benötigen ein SPIRE-Deployment — Server
  (stellt SVIDs aus), Agent (der lokale Socket, mit dem dieses Modul spricht)
  und Attestoren (der Mechanismus, mit dem der Agent prüft, welcher Prozess
  sich verbindet).
- Es verwaltet nicht die Verteilung von Trust-Bundles. Bundles stammen vom
  SPIRE-Agent (dieselbe Workload API), wobei die Bundle-Föderation auf
  Server-Ebene gehandhabt wird.
- `core.security.spiffe` liefert die Typen für Identitäten, SVIDs,
  Trust-Bundles sowie den Workload-API-Client; die kryptografische
  SVID-Verifikation für HTTP- und mTLS-Workloads liegt in
  [`core.net.weft.spiffe`](/de/docs/stdlib/net/weft/spiffe)
  (`validate_jwt_svid` / `validate_jwt_svid_at` sowie `validate_x509_svid` /
  `validate_x509_svid_at`) auf Basis von `core.security.jwt` und
  `core.security.x509`.

---

## Dateiaufbau {#file-layout}

| Datei | Rolle |
|---|---|
| `core/security/spiffe/id.vr` | `SpiffeId`-Typ — parsen + validieren |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, Bundles, Antworten |
| `core/security/spiffe/workload_api.vr` | SPIRE-Workload-API-Client |
| `core/security/spiffe/mod.vr` | Öffentliche Re-Exports |

## Verwandte Module {#related-modules}

- [`core.net.weft.spiffe`](/de/docs/stdlib/net/weft/spiffe) — Weft-HTTP-Middleware
  (`SpiffeAuthLayer`) sowie kryptografische Ring-5-Validatoren in reinem Verum
  für JWT-SVIDs (`validate_jwt_svid` / `validate_jwt_svid_at`) und X.509-SVIDs
  (`validate_x509_svid` / `validate_x509_svid_at`).
- [`core.net.tls`](/de/docs/stdlib/net/tls/) — nutzt `X509Svid` als
  Identitätszertifikat + `X509BundleSet` als Vertrauenswurzeln.
- [`core.security.secrets`](/de/docs/stdlib/security/secrets) — wenn Sie
  zusätzlich zu einer Identität ein Geheimnis benötigen (z. B. ein DB-Passwort),
  rufen Sie es aus einem Secret Store ab.

## Referenzen {#references}

- [SPIFFE-Spezifikation](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [SPIFFE-ID-Spezifikation](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [X509-SVID-Spezifikation](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [JWT-SVID-Spezifikation](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [SPIRE-Projekt](https://spiffe.io/docs/latest/spire-about/)
