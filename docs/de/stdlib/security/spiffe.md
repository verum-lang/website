---
sidebar_position: 10
title: "spiffe — Workload-Identität (SPIFFE / SPIRE)"
description: "SPIFFE-Workload-Identität — X.509-SVID, JWT-SVID, Trust-Bundles und der SPIRE-Workload-API-Client."
locale: "de"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "370a0107f26d36be"
slug: "/de/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — Workload-Identität {#core-security-spiffe-workload-identity}

:::caution{title="Der Workload-API-Client hat in diesem Build kein Backend"}

`core.security.spiffe.workload_api` greift über Laufzeit-Intrinsics auf die
SPIFFE-Workload-API zu, die dieser Build nicht implementiert — `connect`,
`fetch_jwt_svid`, `fetch_x509_svid` und ihre Geschwister sind jeweils ein
einzelner `@intrinsic("verum.spiffe.…")`-Aufruf, und diese Schlüssel liegen in
der eingefrorenen unimplementierten Menge. Ein Aufruf bricht dort vor dem Öffnen
eines Sockets mit einer Panic ab, die den Schlüssel benennt.

Eher lesen als ausführen: Der Client ist `async` und benötigt eine Runtime,
sodass hier die Form jedes Methodenrumpfs gemessen wurde und kein
Laufzeitprotokoll. Die Panic-Form entspricht der auf verwandten Familien
gemessenen — siehe [`pq`](/de/docs/stdlib/security/pq).

**Was heute funktioniert:** die Typen für SPIFFE-ID und Trust-Domain, ihre
Parsing- und Validierungsregeln sowie die SVID-Strukturen sind gewöhnliches
Verum und verhalten sich wie dokumentiert.

Dieser Hinweis verliert seine Gültigkeit in dem Moment, in dem ein
`verum.spiffe.*`-Intrinsic implementiert wird.

:::


## Was ist SPIFFE und warum ist es wichtig? {#what-is-spiffe-and-why-does-it-matter}

Das **Secure Production Identity Framework For Everyone** (SPIFFE)
ist die branchenübliche Antwort auf eine trügerisch einfache Frage:
„Welche Identität hat dieser Workload?“

In Cloud-nativen Deployments bricht das alte Modell — IP-Adress-Firewalls,
langlebige Service-Accounts, Mutual-TLS mit Zertifikaten — bei Skalierung
zusammen:

- Pods sind flüchtig; ihre IPs wechseln ständig.
- Kubernetes-Service-Accounts können nur mit Cluster-lokalem Geltungsbereich
  erteilt werden.
- Manuell verwaltete Zertifikatsrotation ist fehleranfällig; Ausfälle durch
  abgelaufene Zertifikate sind berüchtigt (Microsoft Azure, Slack, GitHub, …).
- Multi-Cluster- und Multi-Cloud-Flotten benötigen einen einheitlichen
  Identitäts-Namensraum.

SPIFFE löst dies mit:

1. **SPIFFE-ID** — eine URI, die einen Workload infrastrukturübergreifend
   einheitlich benennt: `spiffe://<trust-domain>/<path>`.
2. **SVID** — der kryptographische Nachweis, der die ID attestiert. Zwei
   Varianten: X.509-SVID (Zertifikate) und JWT-SVID (Bearer-Tokens).
3. **Workload-API** — ein lokaler Agent über Unix-Domain-Socket
   (typischerweise [SPIRE](https://spiffe.io/docs/latest/spire-about/)),
   der kurzlebige SVIDs ausgibt und automatisch rotiert.
4. **Trust-Bundles** — die öffentlichen Schlüssel, mit denen SVIDs von
   Peer-Workloads verifiziert werden.

### Das dreiteilige Versprechen {#the-three-part-promise}

1. **Kurzlebige Zugangsdaten** — SVIDs sind typischerweise 1 Stunde gültig und
   werden nach 30 Minuten rotiert. Verlorene Schlüssel werden schnell wertlos.
2. **Keine implizite Autorität (Zero Ambient Authority)** — ein Prozess, der
   eine Identität möchte, muss sich mit dem lokalen Workload-API-Socket
   verbinden und seine vom Kernel attestierte Identität nachweisen (UID,
   Pfad der ausführbaren Datei, K8s-Pod-Metadaten). Der Agent stellt dann ein
   SVID aus.
3. **Plattformübergreifend** — Identitäten föderieren über K8s-Cluster,
   VMs, Bare-Metal und Serverless hinweg. Ein Protokoll; `spiffe://prod/service`
   hat eine stabile Bedeutung unabhängig davon, ob der Workload auf
   AWS EKS, GKE, einer VM oder einem Bare-Metal-Rack läuft.

## Integration in Verum {#verum-s-integration}

Drei Dateien in `core/security/spiffe/`:

| Datei | Rolle |
|---|---|
| `id.vr` | Typ `SpiffeId` — `spiffe://...`-URIs parsen, validieren, rendern |
| `svid.vr` | `X509Svid`, `JwtSvid`, Trust-Bundles — typisierte Credentials + Verifiziererzustand |
| `workload_api.vr` | SPIRE-Workload-API-Client — ruft SVIDs ab, streamt Rotationsaktualisierungen |

Dazu kommt eine übergeordnete Weft-Middleware
([`net/weft/spiffe.vr`](/de/docs/stdlib/net/weft/overview) — nicht in diesem
Teilbaum), die diese Bausteine in eine HTTP-Authentifizierungsschicht einbettet.

---

## `SpiffeId` — die Identität {#spiffeid-the-identity}

### Form {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // DNS-ähnlich, z. B. "prod.example.com"
    path: Text,                 // Pfadkomponente, z. B. "/ns/team/sa/billing"
};
```

Eine SPIFFE-ID-URI sieht folgendermaßen aus:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
         Trust-Domain               Pfad
```

### API {#api}

```verum
implement SpiffeId {
    // Konstruktion
    pub fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Zugriffe
    pub fn trust_domain(&self) -> &Text;
    pub fn path(&self) -> &Text;
    pub fn is_trust_domain_id(&self) -> Bool;   // true gdw. keine Pfadkomponente

    // Darstellung
    pub fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Abfragen
    pub fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Validierungsregeln (aus der SPIFFE-Spezifikation) {#validation-rules-from-the-spiffe-spec}

Trust-Domain:

- 1–255 Bytes.
- Nur `a-z`, `0-9`, `-`, `.`, `_`.
- Groß-/Kleinschreibung-unabhängig, aber kanonisch kleingeschrieben.
- Keine führenden / abschließenden Punkte; keine zwei aufeinanderfolgenden Punkte.

Pfad:

- Beginnt mit `/` (oder ist leer bei reinen Trust-Domain-IDs).
- Jedes Segment ist URL-sicher: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`,
  Sub-Delims, `:`, `@`, `%`.
- Gesamtlänge ≤ 2048 Bytes.

Ungültige Eingaben liefern einen typisierten Fehler:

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

### Kurzes Beispiel {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVIDs — Zugangsdaten {#svids-credentials}

Zwei Varianten, jeweils mit passendem *Trust-Bundle*-Typ.

### `X509Svid` — zertifikatbasiert {#x509svid-certificate-based}

```verum
// svid.vr nutzt die Zertifikats- und Schlüsseltypen des TLS-Stacks wieder,
// statt eigene DER-Blob-Varianten zu definieren — ein Parser, ein Audit.
mount core.net.tls.{Certificate, PrivateKey};

public type X509Svid is {
    /// Im URI-SAN des Blattzertifikats gebundene SPIFFE-ID.
    id: SpiffeId,
    /// Zuerst das Blattzertifikat, gefolgt von der Zwischenzertifikatskette.
    cert_chain: List<Certificate>,
    /// Privater Schlüssel für das Blattzertifikat (typischerweise ECDSA-P256 oder Ed25519).
    /// SENSIBEL — beim Drop überschreiben.
    private_key: PrivateKey,
    /// NotAfter des Blattzertifikats.
    expires_at: Instant,
};

implement X509Svid {
    pub fn new(id: SpiffeId, cert_chain: List<Certificate>,
               private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    pub fn id(&self) -> &SpiffeId;
    pub fn cert_chain(&self) -> &List<Certificate>;
    pub fn private_key(&self) -> &PrivateKey;
    pub fn expires_at(&self) -> Instant;
    pub fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// CA-Zertifikate, die Peer-SVIDs für diese Trust-Domain signieren dürfen.
    cas: List<Certificate>,
};

implement X509Bundle {
    pub fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Ein Eintrag pro Trust-Domain — föderierte Deployments halten viele;
    /// Single-Domain-Deployments halten genau einen.
    bundles: List<X509Bundle>,
};
```

Anwendungsfall — **Mutual TLS mit SPIFFE-Identität im Zertifikat-SAN**.
Das Client-Zertifikat des TLS-Handshakes ist ein `X509Svid`; der Server
verifiziert es gegen sein `X509BundleSet`. Die Peer-Identität entspricht der
SPIFFE-URI-SAN im verifizierten Zertifikat.

### `JwtSvid` — tokenbasiert {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// Subjekt-SPIFFE-ID (Kopie des JWT-"sub"-Claims).
    id: SpiffeId,
    /// Audience-Liste — JWT-"aud"-Claim.
    audiences: List<Text>,
    /// Kompakt serialisiertes JWT ("header.payload.signature").
    token: Text,
    /// Geparster "exp"-Claim.
    expires_at: Instant,
    /// Geparster "iat"-Claim, falls vorhanden.
    issued_at: Maybe<Instant>,
    /// Verbleibende Claims als opaker JSON-Durchreichwert.
    extra_claims: Text,
};

implement JwtSvid {
    pub fn id(&self) -> &SpiffeId;
    pub fn token(&self) -> &Text;
    pub fn audiences(&self) -> &List<Text>;
    pub fn expires_at(&self) -> Instant;
    pub fn issued_at(&self) -> &Maybe<Instant>;
    pub fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// JSON im JWKS-Format mit vertrauenswürdigen Signierschlüsseln (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    pub fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn jwks(&self) -> &Text;
}
```

Anwendungsfall — **HTTP `Authorization: Bearer ...` für Service-to-Service-Auth**,
wo mTLS unpraktisch ist (ein Proxy entfernt Client-Zertifikate, ein
Browser-Client usw.). Das JWT trägt die SPIFFE-ID in seinem `sub`-Claim.

### Bundle-Sets {#bundle-sets}

`X509BundleSet` und `JwtBundleSet` halten ein Bundle pro Trust-Domain —
Workloads müssen typischerweise Peers aus ihrer eigenen Trust-Domain UND aus
allen föderierten Domains verifizieren, mit denen sie zusammenarbeiten.

---

## Workload-API-Client — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

Die SPIRE-Workload-API läuft als lokaler Agent und lauscht auf einem
Unix-Domain-Socket (Standard: `unix:/tmp/spire-agent/public/api.sock` oder
`unix:/run/spire/sockets/agent.sock`). Prozesse verbinden sich und erhalten
SVIDs + Bundles, die automatisch rotiert werden.

### Socket-Ermittlung {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Löst den Socket-Pfad gemäß der SPIFFE-Spezifikation auf:

1. Umgebungsvariable `SPIFFE_ENDPOINT_SOCKET` (höchste Priorität).
2. Standard-Betriebssystempfad (`/tmp/spire-agent/public/api.sock`).
3. Fehler, wenn keines von beiden gesetzt ist.

### Client {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    handle: UInt64,
};

implement WorkloadApiClient {
    /// Verbindung über Umgebungsvariable / Standard-Socket-Pfad herstellen.
    pub async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Verbindung zu einem expliziten UDS-Pfad herstellen (Tests / nicht standardmäßige Deployments).
    pub async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    pub fn socket_path(&self) -> &Text;

    /// Einmaliger Abruf eines X.509-SVID. Für rotationsbewusste Anwendungen
    /// `x509_svid_stream` verwenden, das bei jeder Rotation Updates liefert.
    pub async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Streamende X.509-SVID-Updates. Liefert bei jeder Rotation und
    /// Trust-Bundle-Änderung. Berücksichtigt `token` für den Abbruch.
    pub fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Signiertes JWT-SVID für die angegebenen Audiences abrufen. `subject`
    /// ist optional — falls weggelassen, wählt der Agent die Standardidentität
    /// für diesen Workload.
    pub async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// JWT-Trust-Bundle-Updates streamen.
    pub fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Ein JWT-SVID gegen die angegebene Audience mit dem eigenen Bundle des
    /// Agents validieren — praktisch, wenn Bundles nicht selbst verwaltet
    /// werden sollen.
    pub async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    pub async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` und `JwtBundlesStream` implementieren beide
[`Stream`](/de/docs/stdlib/async#stream) und
[`AsyncIterator`](/de/docs/stdlib/async#stream) — verwenden Sie entweder
`.poll_next(cx)` oder `for await item in stream { ... }`.

### Fehler {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET nicht gesetzt/leer + kein Standard
    | ConnectFailed(UnixError)          // Socket-Verbindung fehlgeschlagen
    | HandshakeFailed(Text)             // gRPC-Handshake- / TLS-Fehler
    | RpcError { code: Int, message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // ungültige SPIFFE-ID in einem zurückgegebenen SVID
    | NoIdentityAvailable               // Agent hat kein SVID für diesen Workload
    | Cancelled                          // CancellationToken ausgelöst
    | Closed;                            // Client bereits geschlossen
```

### Kurzes Beispiel — ein SVID einmalig abrufen {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient};

async fn get_my_identity() -> Result<(), Error> {
    // connect() löst automatisch die Umgebungsvariable SPIFFE_ENDPOINT_SOCKET
    // auf oder fällt auf den Standardpfad zurück.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"Ich bin: {me.id().to_uri()}");
    print(f"Mein Zertifikat läuft ab am: {me.expires_at()}");
    Ok(())
}
```

### Kurzes Beispiel — automatisch rotieren {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};

async fn run_with_rotation(mut app_tls_config: TlsConfig) {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await.unwrap();

    // Der Stream liefert jedes Mal frische SVIDs, wenn SPIRE sie rotiert.
    let mut stream = client.x509_svid_stream(&token);

    // Hintergrund-Task, der die TLS-Konfiguration neu lädt, sobald ein neues
    // SVID eintrifft. `token` abbrechen, um den Stream sauber zu beenden.
    task.spawn(async move {
        for await update in stream {
            match update {
                Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Err(e)   => log_error(&f"SVID-Stream-Fehler: {e}"),
            }
        }
    });

    // Ihre Anwendung läuft...
}
```

Dies ist das Muster hinter `SpiffeAuthLayer` und `SpiffeClientTransport` in
[`net/weft/spiffe.vr`](/de/docs/stdlib/net/weft/overview) — sie verwalten den
SVID-Stream im Hintergrund und reichen frische Zugangsdaten an den TLS-Stack
weiter.

---

## Deployment-Muster {#deployment-patterns}

### mTLS mit SPIFFE (Service-to-Service) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE-   │   │ Service B │
     │           │   │   Agent    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (rotiert             X509Svid
       (Bundle)         alle 30 Min.)        (Bundle)
                                          
       A spricht TLS mit B:
         Handshake:     A legt sein X509Svid vor (Client-Zertifikat)
                        B verifiziert mit seinem Bundle
                        A verifiziert B's Zertifikat mit seinem Bundle
         Autorisierung: A prüft die SPIFFE-ID im Zertifikat-SAN von B
                        gegen seine Allow-List; B verfährt umgekehrt
```

### JWT-SVID-Bearer-Token {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Service A │      │   SPIRE-   │    │  API-GW  │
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
           │                                     │ Signatur mit Bundle prüfen
           │                                     │ sub gegen ACL prüfen
           │                                     │ prüfen, ob aud "gw" enthält
           │                                     │ fortfahren
```

---

## Sicherheitsüberlegungen {#security-considerations}

### Disziplin bei Trust-Domains {#trust-domain-discipline}

Workloads innerhalb einer Trust-Domain vertrauen implizit den von SPIRE
ausgestellten SVIDs des jeweils anderen. Eine Föderation über Trust-Domains
hinweg erfordert den Austausch von *Bundles* — ein Trust-Domain-Administrator
veröffentlicht sein Bundle; Peers importieren es, um dessen SVIDs zu vertrauen.

Mischen Sie Trust-Domains nicht leichtfertig. `spiffe://staging/` und
`spiffe://prod/` mit einem gemeinsamen Bundle zu betreiben ist gleichbedeutend
damit, Staging-Workloads Produktionsidentitäten zu verleihen.

### SVID-Rotation {#svid-rotation}

Ein Workload, der Bundle-Rotationen nicht übernimmt, fällt aus, sobald sein
SVID abläuft. Abonnieren Sie immer den Stream — rufen Sie nicht nur einmal
`fetch_*` auf und cachen Sie das Ergebnis für immer.

### Schutz privater Schlüssel {#private-key-protection}

`X509Svid.private_key` ist sensibel. Niemals:

- Protokollieren.
- Außerhalb des Workloads übertragen.
- Unverschlüsselt auf die Festplatte schreiben.

Die Zustellung durch SPIRE über den lokalen Unix-Domain-Socket ist so
ausgelegt, dass der Schlüssel im Prozessspeicher bleibt; er berührt niemals
die Festplatte.

Überschreiben Sie den Speicher beim Drop mittels
[`zeroise`](/de/docs/stdlib/subtle) (geplant P1).

### Uhrzeitabweichung (Clock Skew) {#clock-skew}

Der Ablauf eines SVID ist ein absoluter Zeitpunkt. Ein Workload mit stark
abweichender Uhrzeit wird entweder ein abgelaufenes Zertifikat zu lange
verwenden (Angreifer gewinnt) oder gültige SVIDs ablehnen (Denial of Service an
sich selbst). Betreiben Sie NTP. Verweigern Sie den Start bei einer Uhrzeitabweichung
von mehr als 5 Minuten.

### Was dieses Modul nicht leistet {#what-this-module-doesn-t-do}

- Es betreibt kein SPIRE. Sie benötigen ein SPIRE-Deployment — Server
  (stellt SVIDs aus), Agent (der lokale Socket, mit dem dieses Modul spricht)
  und Attestors (der Mechanismus, mit dem der Agent prüft, welcher Prozess sich
  verbindet).
- Es verwaltet keine Trust-Bundle-Verteilung. Bundles stammen vom SPIRE-Agent
  (dieselbe Workload-API), wobei Bundle-Föderation auf Server-Ebene gehandhabt
  wird.
- Es ist kein Ersatz für die reguläre TLS-Zertifikatsvalidierung in
  höheren Code-Schichten — verwenden Sie es als Materialquelle für `TlsConfig`,
  nicht als separaten Verifizierer.

---

## Dateilayout {#file-layout}

| Datei | Rolle |
|---|---|
| `core/security/spiffe/id.vr` | Typ `SpiffeId` — parsen + validieren |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, Bundles, Antworten |
| `core/security/spiffe/workload_api.vr` | SPIRE-Workload-API-Client |
| `core/security/spiffe/mod.vr` | Öffentliche Re-Exporte |

## Verwandte Module {#related-modules}

- [`net.weft.spiffe`](/de/docs/stdlib/net/weft/spiffe) — HTTP-Middleware,
  die diese Typen für pro-Anfrage-SPIFFE-Authentifizierung verpackt.
- [`core.net.tls`](/de/docs/stdlib/net/tls/) — verwendet `X509Svid` als
  Identitätszertifikat + `X509BundleSet` als Vertrauensanker.
- [`core.security.secrets`](/de/docs/stdlib/security/secrets) — falls Sie
  zusätzlich zu einer Identität ein Geheimnis benötigen (z. B. ein DB-Passwort),
  rufen Sie es aus einem Secret Store ab.

## Referenzen {#references}

- [SPIFFE-Spezifikation](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [SPIFFE-ID-Spezifikation](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [X509-SVID-Spezifikation](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [JWT-SVID-Spezifikation](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [SPIRE-Projekt](https://spiffe.io/docs/latest/spire-about/)
