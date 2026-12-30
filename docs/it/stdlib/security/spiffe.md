---
sidebar_position: 10
title: "spiffe — identità del workload (SPIFFE / SPIRE)"
description: "Identità del workload SPIFFE — X.509-SVID, JWT-SVID, trust bundle e client dell'API workload SPIRE."
status: partial
status_detail: "spiffe.id e spiffe.svid si trovano nell'Anello 5 (domain) e passano sotto l'interprete (core-tests/security/spiffe/{id, svid}); spiffe.workload_api si trova nell'Anello 5.5 (integration-client) con copertura delle costanti di socket e di WorkloadApiError in core-tests/security/spiffe/workload_api, mentre l'RPC UDS live dell'agente SPIRE richiede un socket dell'agente in esecuzione."
locale: "it"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/it/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — identità del workload {#core-security-spiffe-workload-identity}

**Anello 5 (`id`, `svid`) / Anello 5.5 (`workload_api`) — URI SPIFFE, SVID X.509/JWT e client in puro Verum per la Workload API di SPIRE**

:::note{title="Implementazione del trasporto e copertura dei test"}

`core.security.spiffe.workload_api` implementa la SPIFFE Workload API
direttamente in puro Verum come gRPC su HTTP/2 tramite un socket di dominio Unix
(`core.net.unix`, `core.net.http2`, `core.protobuf.wire` e
`core.security.x509`).

Il parsing e la validazione di SPIFFE ID, i tipi SVID/bundle nonché le
costanti di socket e la tassonomia degli errori della Workload API sono verificati in
`core-tests/security/spiffe/{id, svid, workload_api}` (superati sotto
l'interprete). Le chiamate end-to-end alla Workload API richiedono un socket
attivo di un agente SPIRE e l'esecuzione nel runtime asincrono, e richiedono
una validazione di integrazione separata.

:::


## Avvio rapido {#quick-start}

Analizza e valida un URI di workload SPIFFE senza necessità di un agente SPIRE in esecuzione:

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

## Cos'è SPIFFE e perché è importante? {#what-is-spiffe-and-why-does-it-matter}

Il **Secure Production Identity Framework For Everyone** (SPIFFE)
è la risposta standard del settore a una domanda solo in apparenza semplice:
«quale identità possiede questo workload?»

Nei deployment cloud-native, il vecchio modello — firewall basati su indirizzi
IP, service account a lunga durata, mutual-TLS con certificati statici — cede
su larga scala:

- I pod sono effimeri; i loro IP cambiano continuamente.
- I service account di Kubernetes possono avere solo ambito locale al cluster.
- La rotazione manuale dei certificati è soggetta a errori; le interruzioni
  dovute a certificati scaduti sono ben note (Microsoft Azure, Slack, GitHub, …).
- Flotte multi-cluster e multi-cloud necessitano di uno spazio dei nomi di
  identità unificato.

SPIFFE risolve questo problema con:

1. **SPIFFE ID** — un URI che nomina un workload in modo uniforme attraverso
   l'infrastruttura: `spiffe://<trust-domain>/<path>`.
2. **SVID** — la credenziale crittografica che attesta l'ID. Due varianti:
   X.509-SVID (certificati) e JWT-SVID (bearer token).
3. **Workload API** — un agente locale su socket di dominio Unix
   (tipicamente [SPIRE](https://spiffe.io/docs/latest/spire-about/))
   che rilascia SVID a breve durata e li ruota automaticamente.
4. **Trust bundle** — le chiavi pubbliche usate per verificare gli SVID di
   workload peer.

### La promessa in tre punti {#the-three-part-promise}

1. **Credenziali a breve durata** — gli SVID hanno tipicamente validità di
   1 ora, con rotazione alla soglia dei 30 minuti. Le chiavi perse diventano
   inutili rapidamente.
2. **Zero autorità ambientale** — un processo che desidera un'identità deve
   collegarsi al socket locale della Workload API, dimostrando la propria
   identità attestata dal kernel (UID, percorso dell'eseguibile, metadati
   del pod K8s). L'agente emette quindi uno SVID.
3. **Multipiattaforma** — le identità si federano tra cluster K8s, VM,
   bare-metal e serverless. Un solo protocollo; `spiffe://prod/service`
   mantiene un significato stabile indipendentemente dal fatto che il workload
   giri su AWS EKS, GKE, una VM o un rack bare-metal.

## L'integrazione di Verum {#verum-s-integration}

Tre file in `core/security/spiffe/`:

| File | Ruolo |
|---|---|
| `id.vr` | Tipo `SpiffeId` — parsing, validazione e rendering di URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, trust bundle — credenziali tipizzate + stato del verificatore |
| `workload_api.vr` | Client della SPIRE Workload API — recupera SVID e trasmette gli aggiornamenti di rotazione |

Inoltre, un middleware Weft di livello superiore
([`core.net.weft.spiffe`](/it/docs/stdlib/net/weft/spiffe) — non presente in
questo sottoalbero) incapsula questi tipi in `SpiffeAuthLayer<P>` e fornisce
validatori crittografici Anello 5 in puro Verum sia per JWT-SVID
(`validate_jwt_svid` / `validate_jwt_svid_at`) sia per X.509-SVID
(`validate_x509_svid` / `validate_x509_svid_at`).

---

## `SpiffeId` — l'identità {#spiffeid-the-identity}

### Forma {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // simile a DNS, es. "prod.example.com"
    path: Text,                 // componente percorso, es. "/ns/team/sa/billing"
};
```

Un URI SPIFFE ID ha questo aspetto:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
         trust domain              path
```

### API {#api}

```verum
implement SpiffeId {
    // Costruzione
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Accessor
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true sse assente la componente path

    // Rendering
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Query
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Regole di validazione (dalla specifica SPIFFE) {#validation-rules-from-the-spiffe-spec}

Trust domain:

- 1–255 byte.
- Solo lettere minuscole `a-z`, `0-9`, `-`, `.`, `_` (le lettere maiuscole vengono rifiutate con `InvalidCharacters`; solo il prefisso dello schema `spiffe://` viene confrontato senza distinzione tra maiuscole e minuscole).

Percorso:

- Inizia con `/` (oppure è vuoto per ID di solo trust domain).
- Caratteri consentiti da `validate_path`: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (i sub-delim RFC 3986 non sono accettati).
- Lunghezza totale dell'URI ≤ 2048 byte.

Un input non valido restituisce un errore tipizzato (`SpiffeId.parse` segnala uno schema errato come `MissingScheme`; `InvalidScheme` è riservato nell'enum):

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

### Esempio rapido {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — credenziali {#svids-credentials}

Due varianti, ciascuna con un corrispondente tipo di *trust bundle*.

### `X509Svid` — basato su certificati {#x509svid-certificate-based}

```verum
// svid.vr riutilizza i tipi di certificato e chiave dello stack X.509 anziché
// definire varianti proprie di blob DER — un solo parser, un solo audit.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID associato nell'URI SAN del certificato foglia.
    id: SpiffeId,
    /// Prima il certificato foglia, seguito dalla catena intermedia.
    cert_chain: List<Certificate>,
    /// Chiave privata per il certificato foglia (tipicamente ECDSA-P256 o Ed25519).
    /// SENSIBILE — azzerare prima del rilascio.
    private_key: PrivateKey,
    /// NotAfter del certificato foglia.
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
    /// Certificati CA autorizzati a firmare gli SVID dei peer per questo trust domain.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Una voce per trust domain — i deployment federati ne contengono molti;
    /// i deployment a singolo dominio ne contengono esattamente uno.
    bundles: List<X509Bundle>,
};
```

Caso d'uso — **mutual TLS con identità SPIFFE nel SAN del certificato**.
Il certificato client dell'handshake TLS è un `X509Svid`; il server lo verifica
rispetto al proprio `X509BundleSet`. Identità del peer = SPIFFE URI SAN nel
certificato verificato.

#### Helper per certificati X.509 nella verifica SPIFFE (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`X509Certificate` in `core.security.x509.certificate` (riesportato da
`core.security.x509`) espone due accessor di alto livello utilizzati durante la
validazione di X.509-SVID SPIFFE insieme a `is_ca()` e alla verifica del percorso
RFC 5280 §6.1:

| Metodo | Firma | Semantica |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Restituisce `true` quando l'estensione `extendedKeyUsage` è assente (permissiva) oppure include `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Restituisce tutti i Subject Alternative Name `uniformResourceIdentifier` (`GeneralName.Uri`) (RFC 5280 §4.2.1.6). I certificati foglia X.509-SVID SPIFFE devono contenere esattamente un URI SAN che codifica uno `SpiffeId` valido. |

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

Per la verifica completa del trust bundle — combinando `allows_client_auth()`,
`uri_sans()`, associazione al trust domain e `build_paths` / `validate_path`
RFC 5280 §6.1 — consulta [`core.net.weft.spiffe`](/it/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — basato su token {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// SPIFFE ID del soggetto (copia del claim "sub" del JWT).
    id: SpiffeId,
    /// Lista dei destinatari — claim "aud" del JWT.
    audiences: List<Text>,
    /// JWT serializzato in formato compatto ("header.payload.signature").
    token: Text,
    /// Claim "exp" analizzato.
    expires_at: Instant,
    /// Claim "iat" analizzato, se presente.
    issued_at: Maybe<Instant>,
    /// Claim rimanenti come passthrough JSON opaco.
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
    /// JSON in formato JWKS delle chiavi di firma fidate (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Caso d'uso — **HTTP `Authorization: Bearer ...` per l'autenticazione
service-to-service** dove mTLS risulta scomodo (un proxy rimuove i certificati
client, un client browser, ecc.). Il JWT trasporta lo SPIFFE ID nel proprio
claim `sub`.

### Insiemi di bundle e risposte {#bundle-sets}

`X509BundleSet` e `JwtBundleSet` contengono un bundle per trust domain
(`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — i
workload hanno tipicamente bisogno di verificare peer provenienti sia dal
proprio trust domain SIA da qualsiasi dominio federato con cui interagiscono.
La Workload API racchiude i batch in `X509SvidResponse` (`public svids`,
`public bundles`, `new(...)`), `JwtSvidResponse` (`public svids`, `new(...)`)
e `JwtBundlesResponse` (`public bundles`, `new(...)`).

---

## Client della Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

La Workload API di SPIRE viene eseguita come agente locale, in ascolto su un
socket di dominio Unix (predefinito `unix:///tmp/spire-agent/public/api.sock`
oppure `unix:///run/spire/sockets/agent.sock`). I processi si collegano e
ricevono SVID + bundle, ruotati automaticamente.

### Rilevamento del socket {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Risolve il percorso del socket:

1. Variabile d'ambiente `SPIFFE_ENDPOINT_SOCKET` (rimuove un eventuale prefisso iniziale `"unix://"`; restituisce `NoEndpointConfigured` se impostata a `""` o `"unix://"`).
2. Altrimenti ripiega su `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`).

### Client {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // più stato interno opaco della sessione HTTP/2 su UDS
};

implement WorkloadApiClient {
    /// Connessione tramite variabile d'ambiente / percorso socket predefinito.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Connessione a un percorso UDS esplicito (test / deployment non standard).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Recupero singolo di X.509-SVID. Per applicazioni sensibili alla rotazione usare
    /// `x509_svid_stream` che produce aggiornamenti a ogni rotazione.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Aggiornamenti X.509-SVID in streaming. Produce un elemento a ogni rotazione e
    /// cambio del trust bundle. Rispetta `token` per la cancellazione.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Recupera un JWT-SVID firmato per le audience indicate. `subject`
    /// è opzionale — se omesso, l'agente sceglie l'identità predefinita
    /// per questo workload.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Streaming degli aggiornamenti dei trust bundle JWT.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Valida un JWT-SVID rispetto all'audience indicata usando il bundle
    /// dell'agente stesso — comodo quando non si vogliono gestire i bundle
    /// manualmente.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

Sia `X509SvidStream` sia `JwtBundlesStream` implementano
[`Stream`](/it/docs/stdlib/async#stream) e
[`AsyncIterator`](/it/docs/stdlib/async#stream) — usare indifferentemente
`.poll_next(cx)` oppure `for await item in stream { ... }`.

### Errori {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET impostata a "" / "unix://" oppure connect_to("")
    | ConnectFailed(UnixError)          // connessione al socket fallita
    | HandshakeFailed(Text)             // errore handshake gRPC / TLS
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // SPIFFE ID non valido in uno SVID restituito
    | NoIdentityAvailable               // l'agente non ha alcuno SVID per questo workload
    | Cancelled                          // token di cancellazione attivato
    | Closed;                            // client già chiuso
```

### Esempio rapido — recuperare uno SVID una sola volta {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() risolve automaticamente la variabile d'ambiente SPIFFE_ENDPOINT_SOCKET
    // o ripiega sul percorso predefinito.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### Esempio rapido — rotazione automatica {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // Lo stream produce nuovi SVID ogni volta che SPIRE li ruota.
    let mut stream = client.x509_svid_stream(&token);

    // Task in background che ricarica la configurazione TLS ogni volta che arriva
    // un nuovo SVID. Annullare `token` per chiudere lo stream in modo pulito.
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

Abbina questo stream di rotazione a un'implementazione di `TrustBundleProvider`
per `SpiffeAuthLayer` di [`core.net.weft.spiffe`](/it/docs/stdlib/net/weft/spiffe)
così che le richieste in ingresso vengano verificate rispetto a trust bundle JWT
e X.509 aggiornati continuamente.

---

## Pattern di deployment {#deployment-patterns}

### mTLS con SPIFFE (service-to-service) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │           │   │   agent    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (ruota ogni          X509Svid
       (bundle)          30 min)            (bundle)
                                          
       A comunica in TLS con B:
         handshake:  A presenta il proprio X509Svid (cert client)
                     B verifica con il proprio bundle
                     A verifica il cert di B con il proprio bundle
         autorizza:  A controlla lo SPIFFE ID nel SAN del cert di B
                     rispetto alla propria allow-list; B ricambia
```

### Bearer token JWT-SVID {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Service A │      │   SPIRE    │    │  API GW  │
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
           │                                     │ verifica firma con bundle
           │                                     │ controlla sub rispetto ACL
           │                                     │ controlla aud contiene "gw"
           │                                     │ procedi
```

---

## Considerazioni sulla sicurezza {#security-considerations}

### Disciplina del trust domain {#trust-domain-discipline}

I workload all'interno di uno stesso trust domain si fidano implicitamente
degli SVID emessi da SPIRE per ciascuno di essi. Federare tra trust domain
richiede lo scambio dei *bundle* — l'amministratore di un trust domain pubblica
il proprio bundle; i peer lo importano per fidarsi dei relativi SVID.

Non mescolare i trust domain con leggerezza. Creare `spiffe://staging/` e
`spiffe://prod/` con un bundle condiviso equivale a concedere ai workload di
staging un'identità di produzione.

### Rotazione degli SVID {#svid-rotation}

Un workload che non recepisce la rotazione dei bundle subirà un'interruzione
quando il suo SVID scadrà. Sottoscriversi sempre allo stream — non limitarsi a
chiamare `fetch_*` una sola volta tenendo il risultato in cache per sempre.

### Protezione della chiave privata {#private-key-protection}

`X509Svid.private_key` è sensibile. Non bisogna mai:

- Registrarla nei log.
- Trasmetterla al di fuori del workload.
- Scriverla su disco senza cifratura.

La consegna da parte di SPIRE tramite socket locale di dominio Unix è progettata
per mantenere la chiave nella memoria del processo; essa non tocca mai il disco.

Azzerare i byte della chiave segreta prima di rilasciarli utilizzando
[`core.subtle.zeroize.secure_zero`](/it/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Disallineamento dell'orologio {#clock-skew}

La scadenza dello SVID è espressa in tempo assoluto. Un workload con un
orologio fortemente disallineato continuerà a usare un certificato scaduto
(a vantaggio dell'attaccante) oppure rifiuterà SVID validi (auto-provocando un
denial of service). Eseguire NTP. Rifiutare l'avvio se lo scarto dell'orologio
supera i 5 minuti.

### Cosa non fa questo modulo {#what-this-module-doesn-t-do}

- Non esegue SPIRE. Occorre un deployment SPIRE — server (che emette gli
  SVID), agente (il socket locale con cui parla questo modulo) e attestor
  (il meccanismo con cui l'agente verifica quale processo si sta collegando).
- Non gestisce la distribuzione dei trust bundle. I bundle provengono
  dall'agente SPIRE (stessa Workload API), con la federazione dei bundle
  gestita a livello di server.
- `core.security.spiffe` fornisce i tipi per identità, SVID, trust bundle e
  client della Workload API; la verifica crittografica degli SVID per workload
  HTTP e mTLS risiede in [`core.net.weft.spiffe`](/it/docs/stdlib/net/weft/spiffe)
  (`validate_jwt_svid` / `validate_jwt_svid_at` e `validate_x509_svid` /
  `validate_x509_svid_at`), costruito su `core.security.jwt` e
  `core.security.x509`.

---

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/security/spiffe/id.vr` | Tipo `SpiffeId` — parsing + validazione |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, bundle, risposte |
| `core/security/spiffe/workload_api.vr` | Client della SPIRE Workload API |
| `core/security/spiffe/mod.vr` | Riesportazioni pubbliche |

## Moduli correlati {#related-modules}

- [`core.net.weft.spiffe`](/it/docs/stdlib/net/weft/spiffe) — middleware HTTP Weft
  (`SpiffeAuthLayer`) e validatori crittografici Anello 5 in puro Verum per
  JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) e X.509-SVID
  (`validate_x509_svid` / `validate_x509_svid_at`).
- [`core.net.tls`](/it/docs/stdlib/net/tls/) — consuma `X509Svid` come
  certificato di identità + `X509BundleSet` come radici di fiducia.
- [`core.security.secrets`](/it/docs/stdlib/security/secrets) — se occorre
  un segreto in aggiunta a un'identità (es. una password DB), recuperarlo da
  un secret store.

## Riferimenti {#references}

- [Specifica SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Specifica SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Specifica X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Specifica JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Progetto SPIRE](https://spiffe.io/docs/latest/spire-about/)
