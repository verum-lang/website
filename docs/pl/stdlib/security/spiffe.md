---
sidebar_position: 10
title: "spiffe — tożsamość obciążeń (SPIFFE / SPIRE)"
description: "Tożsamość obciążeń SPIFFE — X.509-SVID, JWT-SVID, pakiety zaufania oraz klient SPIRE Workload API."
status: partial
status_detail: "spiffe.id i spiffe.svid znajdują się w Pierścieniu 5 (domain) i przechodzą w interpreterze (core-tests/security/spiffe/{id, svid}); spiffe.workload_api znajduje się w Pierścieniu 5.5 (integration-client) z pokryciem stałych gniazda oraz WorkloadApiError w core-tests/security/spiffe/workload_api, natomiast wywołania UDS RPC działającego agenta SPIRE wymagają uruchomionego gniazda agenta."
locale: "pl"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/pl/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — tożsamość obciążeń {#core-security-spiffe-workload-identity}

**Pierścień 5 (`id`, `svid`) / Pierścień 5.5 (`workload_api`) — identyfikatory URI SPIFFE, poświadczenia X.509/JWT SVID oraz klient SPIRE Workload API w czystym Verum**

:::note{title="Implementacja transportu i pokrycie testami"}

`core.security.spiffe.workload_api` implementuje SPIFFE Workload API
bezpośrednio w czystym Verum jako gRPC nad HTTP/2 na gnieździe domeny Unix
(`core.net.unix`, `core.net.http2`, `core.protobuf.wire` oraz
`core.security.x509`).

Parsowanie i walidacja identyfikatorów SPIFFE ID, typy SVID/pakietów oraz
stałe gniazda i taksonomia błędów Workload API są sprawdzane w
`core-tests/security/spiffe/{id, svid, workload_api}` (przechodzą w
interpreterze). Wywołania Workload API end-to-end wymagają działającego gniazda
agenta SPIRE oraz wykonania asynchronicznego środowiska uruchomieniowego i
wymagają osobnej walidacji integracyjnej.

:::


## Szybki start {#quick-start}

Sparsuj i zwaliduj identyfikator URI obciążenia SPIFFE bez konieczności uruchamiania agenta SPIRE:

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

## Czym jest SPIFFE i dlaczego ma znaczenie? {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone** (SPIFFE)
to standard branżowy odpowiadający na pozornie proste pytanie:
„jaką tożsamość ma to obciążenie (workload)?”

We wdrożeniach chmurowych (cloud-native) stary model — zapory oparte na adresach IP,
długowieczne konta usług, wzajemny TLS z certyfikatami — załamuje się
w dużej skali:

- Pody są efemeryczne; ich adresy IP ciągle się zmieniają.
- Konta usług Kubernetes mogą mieć zakres ograniczony jedynie do jednego klastra.
- Ręcznie zarządzana rotacja certyfikatów jest podatna na błędy; awarie wynikające z wygaśnięcia certyfikatów są
  powszechnie znane (Microsoft Azure, Slack, GitHub, …).
- Floty wieloklastrowe i wielochmurowe potrzebują ujednoliconej przestrzeni nazw tożsamości.

SPIFFE rozwiązuje ten problem za pomocą:

1. **SPIFFE ID** — identyfikatora URI nazywającego obciążenie jednolicie w całej
   infrastrukturze: `spiffe://<domena-zaufania>/<ścieżka>`.
2. **SVID** — poświadczenia kryptograficznego potwierdzającego identyfikator. Dwa
   warianty: X.509-SVID (certyfikaty) oraz JWT-SVID (tokeny typu bearer).
3. **Workload API** — lokalnego agenta na gnieździe domeny Unix
   (zazwyczaj [SPIRE](https://spiffe.io/docs/latest/spire-about/)),
   który wydaje krótkotrwałe dokumenty SVID i automatycznie je rotuje.
4. **Pakiety zaufania (trust bundles)** — kluczy publicznych służących do weryfikacji SVID
   pochodzących od sąsiednich obciążeń.

### Trzyczęściowa obietnica {#the-three-part-promise}

1. **Krótkotrwałe poświadczenia** — SVID są zazwyczaj ważne przez 1 godzinę i
   rotowane po 30 minutach. Utracone klucze szybko stają się bezużyteczne.
2. **Brak domyślnych uprawnień (zero ambient authority)** — proces chcący uzyskać tożsamość
   musi połączyć się z lokalnym gniazdem Workload API, udowadniając swoją
   tożsamość poświadczoną przez jądro (UID, ścieżka pliku wykonywalnego, metadane
   poda K8s). Następnie agent wydaje SVID.
3. **Wieloplatformowość** — tożsamości tworzą federacje między klastrami K8s,
   maszynami wirtualnymi, serwerami bare-metal i środowiskami serverless. Jeden protokół; `spiffe://prod/service`
   ma stabilne znaczenie niezależnie od tego, czy obciążenie działa na
   AWS EKS, GKE, maszynie wirtualnej czy fizycznym serwerze w szafie.

## Integracja w Verum {#verum-s-integration}

Trzy pliki w `core/security/spiffe/`:

| Plik | Rola |
|---|---|
| `id.vr` | Typ `SpiffeId` — parsowanie, walidacja, renderowanie URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, pakiety zaufania — typowane poświadczenia + stan weryfikatora |
| `workload_api.vr` | Klient SPIRE Workload API — pobiera SVID, strumieniuje aktualizacje rotacji |

Dodatkowo wyższopoziomowe oprogramowanie pośredniczące Weft
([`core.net.weft.spiffe`](/pl/docs/stdlib/net/weft/spiffe) — poza tym
poddrzewem), które opakowuje te typy w `SpiffeAuthLayer<P>` oraz dostarcza
kryptograficzne walidatory w czystym Verum (Pierścień 5) zarówno dla JWT-SVID
(`validate_jwt_svid` / `validate_jwt_svid_at`), jak i dla X.509-SVID
(`validate_x509_svid` / `validate_x509_svid_at`).

---

## `SpiffeId` — tożsamość {#spiffeid-the-identity}

### Kształt {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // w stylu DNS, np. "prod.example.com"
    path: Text,                 // składnik ścieżki, np. "/ns/team/sa/billing"
};
```

URI SPIFFE ID wygląda następująco:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
         domena zaufania          ścieżka
```

### API {#api}

```verum
implement SpiffeId {
    // Konstrukcja
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Akcesory
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true wtw brak składnika ścieżki

    // Renderowanie
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Zapytania
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Reguły walidacji (ze specyfikacji SPIFFE) {#validation-rules-from-the-spiffe-spec}

Domena zaufania (trust domain):

- 1–255 bajtów.
- Wyłącznie małe litery `a-z`, `0-9`, `-`, `.`, `_` (wielkie litery są odrzucane błędem `InvalidCharacters`; bez uwzględniania wielkości liter dopasowywany jest jedynie prefiks schematu `spiffe://`).

Ścieżka:

- Zaczyna się od `/` (lub jest pusta dla identyfikatorów samej domeny zaufania).
- Znaki dozwolone przez `validate_path`: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (znaki sub-delims ze specyfikacji RFC 3986 nie są akceptowane).
- Łączna długość URI ≤ 2048 bajtów.

Nieprawidłowe dane wejściowe zwracają typowany błąd (`SpiffeId.parse` zgłasza błędny schemat jako `MissingScheme`; wariant `InvalidScheme` jest zarezerwowany w wyliczeniu):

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

### Szybki przykład {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## Dokumenty SVID — poświadczenia {#svids-credentials}

Dwa warianty, każdy z odpowiadającym mu typem *pakietu zaufania* (trust bundle).

### `X509Svid` — oparte na certyfikatach {#x509svid-certificate-based}

```verum
// svid.vr ponownie wykorzystuje typy certyfikatów i kluczy ze stosu X.509,
// zamiast definiować własne warianty blobów DER — jeden parser, jeden audyt.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID powiązane w URI SAN certyfikatu końcowego (leaf).
    id: SpiffeId,
    /// Najpierw certyfikat końcowy, a następnie łańcuch pośredni.
    cert_chain: List<Certificate>,
    /// Klucz prywatny dla certyfikatu końcowego (zazwyczaj ECDSA-P256 lub Ed25519).
    /// WRAŻLIWE — wyzerować przed zwolnieniem.
    private_key: PrivateKey,
    /// Pole NotAfter certyfikatu końcowego.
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
    /// Certyfikaty CA upoważnione do podpisywania SVID partnerów dla tej domeny zaufania.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Jeden wpis na domenę zaufania — wdrożenia sfederowane przechowują wiele;
    /// wdrożenia jednodomenowe przechowują dokładnie jeden.
    bundles: List<X509Bundle>,
};
```

Przypadek użycia — **wzajemny TLS (mTLS) z tożsamością SPIFFE w SAN certyfikatu**.
Certyfikat klienta w uzgadnianiu TLS to `X509Svid`; serwer
weryfikuje go względem swojego `X509BundleSet`. Tożsamość partnera = URI SPIFFE
w SAN zweryfikowanego certyfikatu.

#### Pomocniki certyfikatów X.509 do weryfikacji SPIFFE (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`X509Certificate` w `core.security.x509.certificate` (reeksportowany z
`core.security.x509`) udostępnia dwa wysokopoziomowe akcesory używane podczas
walidacji SPIFFE X.509-SVID obok `is_ca()` i weryfikacji ścieżki RFC 5280 §6.1:

| Metoda | Sygnatura | Semantyka |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Zwraca `true`, gdy rozszerzenie `extendedKeyUsage` jest nieobecne (permisywne) lub zawiera `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Zwraca wszystkie Subject Alternative Names typu `uniformResourceIdentifier` (`GeneralName.Uri`, RFC 5280 §4.2.1.6). Certyfikaty końcowe SPIFFE X.509-SVID muszą zawierać dokładnie jedno URI SAN kodujące prawidłowy `SpiffeId`. |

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

Pełną weryfikację pakietu zaufania — łączącą `allows_client_auth()`, `uri_sans()`,
powiązanie z domeną zaufania oraz `build_paths` / `validate_path` z RFC 5280 §6.1 —
opisano w [`core.net.weft.spiffe`](/pl/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — oparte na tokenach {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// Podmiotowe SPIFFE ID (kopia roszczenia "sub" w JWT).
    id: SpiffeId,
    /// Lista odbiorców — roszczenie "aud" w JWT.
    audiences: List<Text>,
    /// JWT w serializacji kompaktowej ("header.payload.signature").
    token: Text,
    /// Sparsowane roszczenie "exp".
    expires_at: Instant,
    /// Sparsowane roszczenie "iat", jeśli występuje.
    issued_at: Maybe<Instant>,
    /// Pozostałe roszczenia przekazane jako nieprzezroczysty JSON.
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
    /// JSON w formacie JWKS z zaufanymi kluczami podpisującymi (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Przypadek użycia — **uwierzytelnianie HTTP `Authorization: Bearer ...` między usługami**,
gdzie mTLS jest niewygodny (proxy usuwa certyfikaty klienta, klient
przeglądarkowy itp.). JWT przenosi SPIFFE ID w swoim roszczeniu `sub`.

### Zbiory pakietów i odpowiedzi {#bundle-sets}

`X509BundleSet` oraz `JwtBundleSet` przechowują po jednym pakiecie na domenę zaufania
(`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — obciążenia
zazwyczaj muszą weryfikować partnerów zarówno z własnej domeny zaufania,
JAK I z wszelkich domen sfederowanych, z którymi współpracują. Workload API
opakowuje partie w `X509SvidResponse` (`public svids`, `public bundles`, `new(...)`),
`JwtSvidResponse` (`public svids`, `new(...)`) oraz `JwtBundlesResponse`
(`public bundles`, `new(...)`).

---

## Klient Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

Agent SPIRE Workload API działa jako lokalny agent nasłuchujący na gnieździe domeny
Unix (domyślnie `unix:///tmp/spire-agent/public/api.sock` lub
`unix:///run/spire/sockets/agent.sock`). Procesy podłączają się i otrzymują
dokumenty SVID oraz pakiety zaufania, automatycznie rotowane.

### Wykrywanie gniazda {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Rozwiązuje ścieżkę gniazda:

1. Zmienna środowiskowa `SPIFFE_ENDPOINT_SOCKET` (usuwa wiodący prefiks `"unix://"`; zwraca `NoEndpointConfigured`, jeśli ustawiono na `""` lub `"unix://"`).
2. W przeciwnym razie przełącza się na `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`).

### Klient {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // plus nieprzezroczysty wewnętrzny stan sesji HTTP/2-over-UDS
};

implement WorkloadApiClient {
    /// Połącz przy użyciu zmiennej środowiskowej / domyślnej ścieżki gniazda.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Połącz z jawną ścieżką UDS (testy / wdrożenia niestandardowe).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Jednorazowe pobranie X.509-SVID. Dla aplikacji obsługujących rotację użyj
    /// `x509_svid_stream`, który zwraca aktualizacje przy każdej rotacji.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Strumieniowe aktualizacje X.509-SVID. Zwraca element przy każdej rotacji i
    /// zmianie pakietu zaufania. Respektuje `token` do anulowania.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Pobierz podpisany JWT-SVID dla podanych odbiorców. `subject`
    /// jest opcjonalny — gdy zostanie pominięty, agent wybiera domyślną
    /// tożsamość dla tego obciążenia.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Strumieniuj aktualizacje pakietów zaufania JWT.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Zwaliduj JWT-SVID względem podanego odbiorcy przy użyciu
    /// własnego pakietu agenta — wygodne, gdy nie chcesz zarządzać
    /// pakietami samodzielnie.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

Zarówno `X509SvidStream`, jak i `JwtBundlesStream` implementują
[`Stream`](/pl/docs/stdlib/async#stream) oraz
[`AsyncIterator`](/pl/docs/stdlib/async#stream) — użyj
`.poll_next(cx)` albo `for await item in stream { ... }`.

### Błędy {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET ustawione na "" / "unix://" lub connect_to("")
    | ConnectFailed(UnixError)          // połączenie z gniazdem nie powiodło się
    | HandshakeFailed(Text)             // błąd uzgadniania gRPC / TLS
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // nieprawidłowe SPIFFE ID w zwróconym SVID
    | NoIdentityAvailable               // agent nie posiada SVID dla tego obciążenia
    | Cancelled                          // token anulowania został uruchomiony
    | Closed;                            // klient został już zamknięty
```

### Szybki przykład — jednorazowe pobranie SVID {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() automatycznie rozwiązuje zmienną środowiskową SPIFFE_ENDPOINT_SOCKET
    // lub wraca do domyślnej ścieżki.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### Szybki przykład — automatyczna rotacja {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // Strumień zwraca świeże SVID za każdym razem, gdy SPIRE je rotuje.
    let mut stream = client.x509_svid_stream(&token);

    // Zadanie w tle przeładowujące konfigurację TLS za każdym razem, gdy pojawi się
    // nowy SVID. Anuluj `token`, aby czysto zamknąć strumień.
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

Połącz ten strumień rotacji z implementacją `TrustBundleProvider` dla
`SpiffeAuthLayer` z [`core.net.weft.spiffe`](/pl/docs/stdlib/net/weft/spiffe),
aby przychodzące żądania były weryfikowane względem stale odświeżanych
pakietów zaufania JWT i X.509.

---

## Wzorce wdrożeniowe {#deployment-patterns}

### mTLS ze SPIFFE (usługa-do-usługi) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Usługa A  │   │   agent    │   │ Usługa B  │
     │           │   │   SPIRE    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (rotuje co           X509Svid
       (pakiet)         30 min)             (pakiet)
                                          
       A rozmawia z B po TLS:
         handshake:  A przedstawia swój X509Svid (certyfikat klienta)
                     B weryfikuje go swoim pakietem zaufania
                     A weryfikuje certyfikat B swoim pakietem zaufania
         autoryzacja: A sprawdza SPIFFE ID w SAN certyfikatu B
                     względem swojej listy dozwolonych; B robi to samo
```

### Token typu bearer JWT-SVID {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Usługa A  │      │   SPIRE    │    │  API GW  │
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
           │                                     │ weryfikacja podpisu pakietem
           │                                     │ sprawdzenie dopasowania sub do ACL
           │                                     │ sprawdzenie czy aud zawiera "gw"
           │                                     │ kontynuacja
```

---

## Kwestie bezpieczeństwa {#security-considerations}

### Dyscyplina domen zaufania {#trust-domain-discipline}

Obciążenia w obrębie jednej domeny zaufania domyślnie ufają swoim dokumentom
SVID wydanym przez SPIRE. Federacja między domenami zaufania wymaga
wymiany *pakietów zaufania* — administrator domeny zaufania publikuje swój
pakiet; partnerzy importują go, aby ufać jej dokumentom SVID.

Nie mieszaj domen zaufania bez zastanowienia. Utworzenie `spiffe://staging/`
oraz `spiffe://prod/` ze wspólnym pakietem zaufania jest równoważne nadaniu
obciążeniom ze środowiska staging tożsamości produkcyjnej.

### Rotacja SVID {#svid-rotation}

Obciążenie, które nie pobiera rotacji pakietów zaufania, ulegnie awarii, gdy
jego SVID wygaśnie. Zawsze subskrybuj strumień — nie wywołuj jedynie
jednorazowo `fetch_*` z zapisem do pamięci podręcznej na zawsze.

### Ochrona klucza prywatnego {#private-key-protection}

`X509Svid.private_key` jest daną wrażliwą. Nigdy:

- Nie loguj go.
- Nie przesyłaj go poza obciążenie.
- Nie zapisuj go na dysku bez szyfrowania.

Dostarczanie przez SPIRE za pośrednictwem lokalnego gniazda domeny Unix jest zaprojektowane tak, aby
utrzymywać klucz w pamięci procesu; nigdy nie trafia on na dysk.

Wyzeruj bajty tajnego klucza przed jego zwolnieniem, używając
[`core.subtle.zeroize.secure_zero`](/pl/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Rozbieżność zegarów {#clock-skew}

Czas wygaśnięcia SVID jest czasem bezwzględnym. Obciążenie z mocno rozsynchronizowanym
zegarem albo będzie nadużywać wygasłego certyfikatu (wygrywa atakujący), albo
odrzuci ważne dokumenty SVID (odmowa usługi dla samego siebie). Uruchom NTP. Odmów
startu przy zegarze rozbieżnym o > 5 min.

### Czego ten moduł nie robi {#what-this-module-doesn-t-do}

- Nie uruchamia SPIRE. Potrzebujesz wdrożenia SPIRE — serwera
  (wydającego SVID), agenta (lokalnego gniazda, z którym komunikuje się ten moduł)
  oraz atestatorów (mechanizmu, za pomocą którego agent weryfikuje, jaki
  proces się podłącza).
- Nie zarządza dystrybucją pakietów zaufania. Pakiety pochodzą z
  agenta SPIRE (tego samego Workload API), przy czym federacja pakietów
  obsługiwana jest na poziomie serwera.
- `core.security.spiffe` dostarcza typy tożsamości, SVID, pakietu zaufania oraz
  klienta Workload API; kryptograficzna weryfikacja SVID dla obciążeń HTTP
  i mTLS znajduje się w
  [`core.net.weft.spiffe`](/pl/docs/stdlib/net/weft/spiffe) (`validate_jwt_svid`
  / `validate_jwt_svid_at` oraz `validate_x509_svid` / `validate_x509_svid_at`)
  zbudowanym na `core.security.jwt` i `core.security.x509`.

---

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/security/spiffe/id.vr` | Typ `SpiffeId` — parsowanie + walidacja |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, pakiety, odpowiedzi |
| `core/security/spiffe/workload_api.vr` | Klient SPIRE Workload API |
| `core/security/spiffe/mod.vr` | Publiczne re-eksporty |

## Powiązane moduły {#related-modules}

- [`core.net.weft.spiffe`](/pl/docs/stdlib/net/weft/spiffe) — oprogramowanie pośredniczące
  HTTP Weft (`SpiffeAuthLayer`) oraz kryptograficzne walidatory JWT-SVID
  (`validate_jwt_svid` / `validate_jwt_svid_at`) i X.509-SVID
  (`validate_x509_svid` / `validate_x509_svid_at`) w czystym Verum (Pierścień 5).
- [`core.net.tls`](/pl/docs/stdlib/net/tls/) — wykorzystuje `X509Svid` jako
  certyfikat tożsamości oraz `X509BundleSet` jako główne certyfikaty zaufania (trust roots).
- [`core.security.secrets`](/pl/docs/stdlib/security/secrets) — jeśli
  potrzebujesz sekretu oprócz tożsamości (np. hasła do bazy danych),
  pobierz go z magazynu sekretów.

## Literatura {#references}

- [Specyfikacja SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Specyfikacja SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Specyfikacja X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Specyfikacja JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Projekt SPIRE](https://spiffe.io/docs/latest/spire-about/)
