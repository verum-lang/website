---
sidebar_position: 10
title: spiffe — workload identity (SPIFFE / SPIRE)
description: SPIFFE workload identity — X.509-SVID, JWT-SVID, trust bundles, and the SPIRE workload API client.
status: partial
status_detail: "spiffe.id and spiffe.svid sit in Ring 5 (domain) and pass under the interpreter (core-tests/security/spiffe/{id, svid}); spiffe.workload_api sits in Ring 5.5 (integration-client) with socket-constant and WorkloadApiError coverage in core-tests/security/spiffe/workload_api, while live SPIRE agent UDS RPC requires a running agent socket."
---

# `core.security.spiffe` — workload identity

**Ring 5 (`id`, `svid`) / Ring 5.5 (`workload_api`) — SPIFFE URIs, X.509/JWT SVIDs, and pure-Verum SPIRE Workload API client**

:::note{title="Transport implementation and test coverage"}

`core.security.spiffe.workload_api` implements the SPIFFE Workload API
directly in pure Verum as gRPC over HTTP/2 on a Unix-domain socket
(`core.net.unix`, `core.net.http2`, `core.protobuf.wire`, and
`core.security.x509`).

The SPIFFE ID parsing, validation, SVID/bundle types, and Workload API
socket constants and error taxonomy are exercised in
`core-tests/security/spiffe/{id, svid, workload_api}` (passing under the
interpreter). End-to-end Workload API calls require a running SPIRE agent
socket and async runtime execution and require separate integration
validation.

:::


## Quick start {#quick-start}

Parse and validate a SPIFFE workload URI without needing a running SPIRE agent:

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

## What is SPIFFE and why does it matter?

The **Secure Production Identity Framework For Everyone** (SPIFFE)
is the industry-standard answer to a deceptively simple question:
"what identity is this workload?"

In cloud-native deployments, the old model — IP-address firewalls,
long-lived service accounts, mutual-TLS-with-certificates — breaks
down at scale:

- Pods are ephemeral; their IPs churn.
- Kubernetes service accounts can only be granted cluster-local scope.
- Hand-managed cert rotation is error-prone; cert expiry outages are
  famous (Microsoft Azure, Slack, GitHub, …).
- Multi-cluster, multi-cloud fleets need a unified identity namespace.

SPIFFE solves this with:

1. **SPIFFE ID** — a URI naming a workload uniformly across
   infrastructure: `spiffe://<trust-domain>/<path>`.
2. **SVID** — the cryptographic credential attesting the ID. Two
   flavours: X.509-SVID (certificates) and JWT-SVID (bearer tokens).
3. **Workload API** — a local Unix-domain-socket agent
   (typically [SPIRE](https://spiffe.io/docs/latest/spire-about/))
   that hands out short-lived SVIDs and rotates them automatically.
4. **Trust bundles** — the public keys used to verify SVIDs from
   peer workloads.

### The three-part promise

1. **Short-lived credentials** — SVIDs typically valid for 1 hour,
   rotated at the 30-minute mark. Lost keys become worthless fast.
2. **Zero ambient authority** — a process that wants an identity
   must attach to the local workload-API socket, proving its
   kernel-attested identity (UID, executable path, K8s pod
   metadata). The agent then issues an SVID.
3. **Cross-platform** — identities federate across K8s clusters,
   VMs, bare-metal, serverless. One protocol; `spiffe://prod/service`
   has a stable meaning regardless of whether the workload runs on
   AWS EKS, GKE, a VM, or a bare-metal rack.

## Verum's integration

Three files in `core/security/spiffe/`:

| File | Role |
|---|---|
| `id.vr` | `SpiffeId` type — parse, validate, render `spiffe://...` URIs |
| `svid.vr` | `X509Svid`, `JwtSvid`, trust bundles — typed credentials + verifier state |
| `workload_api.vr` | SPIRE Workload API client — fetches SVIDs, streams rotation updates |

Plus a higher-level Weft middleware
([`core.net.weft.spiffe`](/docs/stdlib/net/weft/spiffe) — not in this
subtree) that wraps these types in `SpiffeAuthLayer<P>` and provides Ring-5
pure-Verum cryptographic validators for both JWT-SVIDs
(`validate_jwt_svid` / `validate_jwt_svid_at`) and X.509-SVIDs
(`validate_x509_svid` / `validate_x509_svid_at`).

---

## `SpiffeId` — the identity

### Shape

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // DNS-like, e.g. "prod.example.com"
    path: Text,                 // path component, e.g. "/ns/team/sa/billing"
};
```

A SPIFFE ID URI looks like:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
         trust domain              path
```

### API

```verum
implement SpiffeId {
    // Construction
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Accessors
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true iff no path component

    // Rendering
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Queries
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Validation rules (from the SPIFFE spec)

Trust domain:

- 1–255 bytes.
- Only lowercase `a-z`, `0-9`, `-`, `.`, `_` (uppercase letters are rejected with `InvalidCharacters`; only the `spiffe://` scheme prefix is matched case-insensitively).

Path:

- Begins with `/` (or is empty for trust-domain-only IDs).
- Characters permitted by `validate_path`: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (RFC 3986 sub-delims are not accepted).
- Total URI length ≤ 2048 bytes.

Invalid input returns a typed error (`SpiffeId.parse` reports a wrong scheme as `MissingScheme`; `InvalidScheme` is reserved in the enum):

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

### Quick example

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVIDs — credentials

Two flavours, each with a matching *trust bundle* type.

### `X509Svid` — certificate-based

```verum
// svid.vr reuses the X.509 stack's certificate and key types rather
// than defining its own DER-blob variants — one parser, one audit.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID bound in the leaf cert's URI SAN.
    id: SpiffeId,
    /// Leaf cert first, followed by the intermediate chain.
    cert_chain: List<Certificate>,
    /// Private key for the leaf cert (ECDSA-P256 or Ed25519 typically).
    /// SENSITIVE — wipe before releasing.
    private_key: PrivateKey,
    /// NotAfter of the leaf cert.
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
    /// CA certs authorised to sign peer SVIDs for this trust domain.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// One entry per trust domain — federated deployments hold many;
    /// single-domain deployments hold exactly one.
    bundles: List<X509Bundle>,
};
```

Use case — **mutual TLS with SPIFFE identity in the cert SAN**.
The TLS handshake's client-cert is an `X509Svid`; the server
verifies it against its `X509BundleSet`. Peer identity = SPIFFE
URI SAN in the verified cert.

#### X.509 certificate helpers for SPIFFE verification (`core.security.x509`)

`X509Certificate` in `core.security.x509.certificate` (re-exported from `core.security.x509`) exposes two high-level accessors used during SPIFFE X.509-SVID validation alongside `is_ca()` and RFC 5280 §6.1 path verification:

| Method | Signature | Semantics |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Returns `true` when the `extendedKeyUsage` extension is absent (permissive) or includes `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Returns all `uniformResourceIdentifier` (`GeneralName.Uri`) Subject Alternative Names (RFC 5280 §4.2.1.6). SPIFFE X.509-SVID leaf certificates must carry exactly one URI SAN encoding a valid `SpiffeId`. |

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

For full trust-bundle verification — combining `allows_client_auth()`, `uri_sans()`, trust-domain binding, and RFC 5280 §6.1 `build_paths` / `validate_path` — see [`core.net.weft.spiffe`](/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — token-based

```verum
public type JwtSvid is {
    /// Subject SPIFFE ID (copy of the JWT "sub" claim).
    id: SpiffeId,
    /// Audience list — JWT "aud" claim.
    audiences: List<Text>,
    /// Compact-serialised JWT ("header.payload.signature").
    token: Text,
    /// Parsed "exp" claim.
    expires_at: Instant,
    /// Parsed "iat" claim, if present.
    issued_at: Maybe<Instant>,
    /// Remaining claims as opaque JSON passthrough.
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
    /// JWKS-format JSON of trusted signing keys (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Use case — **HTTP `Authorization: Bearer ...` for service-to-service
auth** where mTLS is inconvenient (a proxy strips client certs, a
browser client, etc.). The JWT carries the SPIFFE ID in its `sub`
claim.

### Bundle sets and responses {#bundle-sets}

`X509BundleSet` and `JwtBundleSet` hold a bundle per trust domain
(`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — workloads
typically need to verify peers from their own trust domain AND any
federated domains they interoperate with. The Workload API wraps batches
in `X509SvidResponse` (`public svids`, `public bundles`, `new(...)`),
`JwtSvidResponse` (`public svids`, `new(...)`), and `JwtBundlesResponse`
(`public bundles`, `new(...)`).

---

## Workload API client — `core.security.spiffe.workload_api`

The SPIRE workload API runs as a local agent, listening on a Unix
domain socket (default `unix:///tmp/spire-agent/public/api.sock` or
`unix:///run/spire/sockets/agent.sock`). Processes attach and receive
SVIDs + bundles, automatically rotated.

### Socket discovery

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Resolves the socket path:

1. `SPIFFE_ENDPOINT_SOCKET` env var (strips a leading `"unix://"` prefix; returns `NoEndpointConfigured` if set to `""` or `"unix://"`).
2. Otherwise falls back to `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`).

### Client

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // plus opaque internal HTTP/2-over-UDS session state
};

implement WorkloadApiClient {
    /// Connect using the env-var / default socket path.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Connect to an explicit UDS path (tests / non-standard deploys).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// One-shot X.509-SVID fetch. For rotation-aware apps use
    /// `x509_svid_stream` which yields updates on each rotation.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Streaming X.509-SVID updates. Yields on every rotation and
    /// trust-bundle change. Honour `token` for cancellation.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Fetch a signed JWT-SVID for the given audiences. `subject`
    /// is optional — when omitted, the agent picks the default
    /// identity for this workload.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Stream JWT trust-bundle updates.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Validate a JWT-SVID against the given audience using the
    /// agent's own bundle — convenient when you don't want to manage
    /// bundles yourself.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` and `JwtBundlesStream` both implement
[`Stream`](/docs/stdlib/async#stream) and
[`AsyncIterator`](/docs/stdlib/async#stream) — use either
`.poll_next(cx)` or `for await item in stream { ... }`.

### Errors

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET set to "" / "unix://" or connect_to("")
    | ConnectFailed(UnixError)          // socket connect failed
    | HandshakeFailed(Text)             // gRPC handshake / TLS error
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // bad SPIFFE ID in a returned SVID
    | NoIdentityAvailable               // agent has no SVID for this workload
    | Cancelled                          // cancellation token fired
    | Closed;                            // client already closed
```

### Quick example — fetch an SVID once

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() automatically resolves the SPIFFE_ENDPOINT_SOCKET
    // env var or falls back to the default path.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### Quick example — rotate automatically

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // The stream yields fresh SVIDs each time SPIRE rotates them.
    let mut stream = client.x509_svid_stream(&token);

    // Background task that reloads TLS config whenever a new SVID
    // arrives. Cancel `token` to tear the stream down cleanly.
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

Pair this rotation stream with a `TrustBundleProvider` implementation for
[`core.net.weft.spiffe`](/docs/stdlib/net/weft/spiffe)'s `SpiffeAuthLayer`
so incoming requests are verified against continuously refreshed JWT and
X.509 trust bundles.

---

## Deployment patterns

### mTLS with SPIFFE (service-to-service)

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │           │   │   agent    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (rotates             X509Svid
       (bundle)         every 30min)         (bundle)
                                          
       A speaks TLS to B:
         handshake:  A presents its X509Svid (client cert)
                     B verifies with its bundle
                     A verifies B's cert with its bundle
         authorise:  A checks the SPIFFE ID in B's cert SAN
                     against its allow-list; B reciprocates
```

### JWT-SVID bearer-token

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
           │                                     │ verify signature with bundle
           │                                     │ check sub match ACL
           │                                     │ check aud contains "gw"
           │                                     │ proceed
```

---

## Security considerations

### Trust-domain discipline

Workloads within one trust domain implicitly trust each other's
SPIRE-issued SVIDs. Federating across trust domains requires
exchanging *bundles* — a trust-domain administrator publishes their
bundle; peers import it to trust their SVIDs.

Do not mix trust domains casually. Creating `spiffe://staging/`
and `spiffe://prod/` with a shared bundle is equivalent to granting
staging workloads production identity.

### SVID rotation

A workload that doesn't pick up bundle rotation will outage when
its SVID expires. Always subscribe to the stream — don't just
`fetch_*` once and cache forever.

### Private-key protection

`X509Svid.private_key` is sensitive. Never:

- Log it.
- Transmit it outside the workload.
- Write to disk without encryption.

SPIRE's delivery over the local Unix-domain socket is designed to
keep the key in process memory; it never touches disk.

Wipe secret key bytes before releasing them using
[`core.subtle.zeroize.secure_zero`](/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Clock skew

SVID expiration is absolute time. A workload with a severely skewed
clock will either over-use an expired cert (attacker wins) or
reject valid SVIDs (denial of service on itself). Run NTP. Refuse
to start with a clock > 5 min off.

### What this module doesn't do

- It doesn't run SPIRE. You need a SPIRE deployment — server
  (issuing SVIDs), agent (the local socket this module talks to),
  and attestors (the mechanism by which the agent verifies what
  process is attaching).
- It doesn't manage trust-bundle distribution. Bundles come from
  the SPIRE agent (same workload-API), with bundle-federation
  handled at the server level.
- `core.security.spiffe` supplies the identity, SVID, trust-bundle, and
  Workload API client types; cryptographic SVID verification for HTTP and
  mTLS workloads lives in
  [`core.net.weft.spiffe`](/docs/stdlib/net/weft/spiffe) (`validate_jwt_svid`
  / `validate_jwt_svid_at` and `validate_x509_svid` / `validate_x509_svid_at`)
  built on `core.security.jwt` and `core.security.x509`.

---

## File layout

| File | Role |
|---|---|
| `core/security/spiffe/id.vr` | `SpiffeId` type — parse + validate |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, bundles, responses |
| `core/security/spiffe/workload_api.vr` | SPIRE Workload API client |
| `core/security/spiffe/mod.vr` | Public re-exports |

## Related modules

- [`core.net.weft.spiffe`](/docs/stdlib/net/weft/spiffe) — Weft HTTP
  middleware (`SpiffeAuthLayer`) and Ring-5 pure-Verum JWT-SVID
  (`validate_jwt_svid` / `validate_jwt_svid_at`) and X.509-SVID
  (`validate_x509_svid` / `validate_x509_svid_at`) cryptographic validators.
- [`core.net.tls`](/docs/stdlib/net/tls/) — consumes `X509Svid` as
  identity cert + `X509BundleSet` as trust roots.
- [`core.security.secrets`](/docs/stdlib/security/secrets) — if you
  need a secret in addition to an identity (e.g. a DB password),
  fetch it from a secret store.

## References

- [SPIFFE specification](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [SPIFFE-ID specification](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [X509-SVID specification](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [JWT-SVID specification](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [SPIRE project](https://spiffe.io/docs/latest/spire-about/)
