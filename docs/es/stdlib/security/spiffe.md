---
sidebar_position: 10
title: "spiffe — identidad de cargas de trabajo (SPIFFE / SPIRE)"
description: Identidad de cargas de trabajo SPIFFE — X.509-SVID, JWT-SVID, paquetes de confianza y el cliente de la API de carga de trabajo de SPIRE.
status: partial
status_detail: "spiffe.id y spiffe.svid residen en Ring 5 (domain) y pasan bajo el intérprete (core-tests/security/spiffe/{id, svid}); spiffe.workload_api reside en Ring 5.5 (integration-client) con cobertura de constantes de socket y WorkloadApiError en core-tests/security/spiffe/workload_api, mientras que las llamadas UDS RPC en vivo al agente SPIRE requieren un socket de agente en ejecución."
locale: "es"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/es/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — identidad de cargas de trabajo {#core-security-spiffe-workload-identity}

**Ring 5 (`id`, `svid`) / Ring 5.5 (`workload_api`) — URI SPIFFE, SVID X.509/JWT y cliente de la API de carga de trabajo de SPIRE en Verum puro**

:::note{title="Implementación de transporte y cobertura de pruebas"}

`core.security.spiffe.workload_api` implementa la API de carga de trabajo
SPIFFE directamente en Verum puro como gRPC sobre HTTP/2 en un socket de
dominio Unix (`core.net.unix`, `core.net.http2`, `core.protobuf.wire` y
`core.security.x509`).

El análisis y la validación de ID de SPIFFE, los tipos de SVID y paquetes, así
como las constantes de socket y la taxonomía de errores de la Workload API, se
ejercitan en `core-tests/security/spiffe/{id, svid, workload_api}` (pasan bajo
el intérprete). Las llamadas de extremo a extremo de la Workload API requieren
un socket de agente SPIRE en ejecución y ejecución del entorno asíncrono, y
requieren validación de integración por separado.

:::


## Inicio rápido {#quick-start}

Analice y valide un URI de carga de trabajo SPIFFE sin necesidad de un agente SPIRE en ejecución:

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

## ¿Qué es SPIFFE y por qué importa? {#what-is-spiffe-and-why-does-it-matter}

El marco **Secure Production Identity Framework For Everyone** (SPIFFE)
es la respuesta estándar de la industria a una pregunta engañosamente simple:
«¿qué identidad tiene esta carga de trabajo?».

En despliegues nativos de la nube, el modelo antiguo —cortafuegos por
dirección IP, cuentas de servicio de larga duración, TLS mutuo con
certificados— falla a gran escala:

- Los pods son efímeros; sus IP cambian constantemente.
- Las cuentas de servicio de Kubernetes solo pueden recibir alcance local al
  clúster.
- La rotación manual de certificados es propensa a errores; las caídas por
  expiración de certificados son célebres (Microsoft Azure, Slack, GitHub, …).
- Las flotas multiclúster y multinube necesitan un espacio de nombres de
  identidad unificado.

SPIFFE resuelve esto con:

1. **SPIFFE ID** — un URI que nombra una carga de trabajo de manera uniforme
   en toda la infraestructura: `spiffe://<trust-domain>/<path>`.
2. **SVID** — la credencial criptográfica que atestigua el ID. Dos
   variantes: X.509-SVID (certificados) y JWT-SVID (tokens portadores).
3. **Workload API** — un agente local sobre socket de dominio Unix
   (normalmente [SPIRE](https://spiffe.io/docs/latest/spire-about/))
   que entrega SVID de corta duración y los rota automáticamente.
4. **Paquetes de confianza (*trust bundles*)** — las claves públicas usadas
   para verificar SVID de cargas de trabajo pares.

### La promesa en tres partes {#the-three-part-promise}

1. **Credenciales de corta duración** — los SVID suelen ser válidos durante
   1 hora y se rotan al minuto 30. Las claves perdidas pierden su valor
   rápidamente.
2. **Cero autoridad ambiental** — un proceso que desea una identidad debe
   conectarse al socket local de la Workload API, demostrando su identidad
   atestiguada por el kernel (UID, ruta del ejecutable, metadatos del pod de
   K8s). El agente emite entonces un SVID.
3. **Multiplataforma** — las identidades se federan entre clústeres de K8s,
   máquinas virtuales, servidores físicos y entornos serverless. Un único
   protocolo; `spiffe://prod/service` tiene un significado estable sin
   importar si la carga de trabajo se ejecuta en AWS EKS, GKE, una máquina
   virtual o un rack físico.

## Integración en Verum {#verum-s-integration}

Tres archivos en `core/security/spiffe/`:

| Archivo | Rol |
|---|---|
| `id.vr` | Tipo `SpiffeId` — analizar, validar y representar URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, paquetes de confianza — credenciales tipadas + estado de verificador |
| `workload_api.vr` | Cliente de la Workload API de SPIRE — obtiene SVID y transmite actualizaciones de rotación |

Además de un middleware Weft de nivel superior
([`core.net.weft.spiffe`](/es/docs/stdlib/net/weft/spiffe) — fuera de este
subárbol) que envuelve estos tipos en `SpiffeAuthLayer<P>` y proporciona
validadores criptográficos en Verum puro de Ring 5 tanto para JWT-SVIDs
(`validate_jwt_svid` / `validate_jwt_svid_at`) como para X.509-SVIDs
(`validate_x509_svid` / `validate_x509_svid_at`).

---

## `SpiffeId` — la identidad {#spiffeid-the-identity}

### Estructura {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // similar a DNS, p. ej. "prod.example.com"
    path: Text,                // componente de ruta, p. ej. "/ns/team/sa/billing"
};
```

Un URI de SPIFFE ID se ve así:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
          dominio de confianza      ruta
```

### API {#api}

```verum
implement SpiffeId {
    // Construcción
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Accesores
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true sii no hay componente de ruta

    // Representación
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Consultas
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Reglas de validación (de la especificación SPIFFE) {#validation-rules-from-the-spiffe-spec}

Dominio de confianza:

- 1–255 bytes.
- Solo minúsculas `a-z`, `0-9`, `-`, `.`, `_` (las letras mayúsculas se rechazan con `InvalidCharacters`; solo el prefijo de esquema `spiffe://` se compara sin distinguir mayúsculas de minúsculas).

Ruta:

- Comienza con `/` (o está vacía para ID de solo dominio de confianza).
- Caracteres permitidos por `validate_path`: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (no se aceptan subdelimitadores de RFC 3986).
- Longitud total del URI ≤ 2048 bytes.

Una entrada inválida devuelve un error tipado (`SpiffeId.parse` informa de un esquema incorrecto como `MissingScheme`; `InvalidScheme` está reservado en la enumeración):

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

### Ejemplo rápido {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — credenciales {#svids-credentials}

Dos variantes, cada una con su tipo correspondiente de *paquete de confianza*.

### `X509Svid` — basado en certificados {#x509svid-certificate-based}

```verum
// svid.vr reutiliza los tipos de certificado y clave de la pila X.509 en lugar
// de definir sus propias variantes de blob DER — un solo analizador, una sola auditoría.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID vinculado en el URI SAN del certificado hoja.
    id: SpiffeId,
    /// Certificado hoja primero, seguido de la cadena intermedia.
    cert_chain: List<Certificate>,
    /// Clave privada para el certificado hoja (normalmente ECDSA-P256 o Ed25519).
    /// SENSIBLE — limpiar antes de liberar.
    private_key: PrivateKey,
    /// NotAfter del certificado hoja.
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
    /// Certificados de CA autorizados para firmar SVID pares para este dominio de confianza.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Una entrada por dominio de confianza — los despliegues federados mantienen varios;
    /// los despliegues de un solo dominio mantienen exactamente uno.
    bundles: List<X509Bundle>,
};
```

Caso de uso — **TLS mutuo con identidad SPIFFE en el SAN del certificado**.
El certificado de cliente del apretón de manos TLS es un `X509Svid`; el
servidor lo verifica contra su `X509BundleSet`. Identidad del par = URI SAN
SPIFFE en el certificado verificado.

#### Auxiliares de certificados X.509 para verificación SPIFFE (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`X509Certificate` en `core.security.x509.certificate` (reexportado desde `core.security.x509`) expone dos accesores de alto nivel utilizados durante la validación de X.509-SVID SPIFFE junto con `is_ca()` y la verificación de ruta RFC 5280 §6.1:

| Método | Firma | Semántica |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Devuelve `true` cuando la extensión `extendedKeyUsage` está ausente (permisiva) o incluye `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Devuelve todos los nombres alternativos del sujeto `uniformResourceIdentifier` (`GeneralName.Uri`) (RFC 5280 §4.2.1.6). Los certificados hoja X.509-SVID SPIFFE deben llevar exactamente un URI SAN que codifique un `SpiffeId` válido. |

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

Para la verificación completa de paquetes de confianza —combinando `allows_client_auth()`, `uri_sans()`, vinculación de dominio de confianza y `build_paths` / `validate_path` de RFC 5280 §6.1— consulta [`core.net.weft.spiffe`](/es/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — basado en tokens {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// SPIFFE ID del sujeto (copia del reclamo "sub" del JWT).
    id: SpiffeId,
    /// Lista de audiencias — reclamo "aud" del JWT.
    audiences: List<Text>,
    /// JWT serializado de forma compacta ("header.payload.signature").
    token: Text,
    /// Reclamo "exp" analizado.
    expires_at: Instant,
    /// Reclamo "iat" analizado, si está presente.
    issued_at: Maybe<Instant>,
    /// Reclamos restantes como transferencia opaca en JSON.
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
    /// JSON en formato JWKS con claves de firma confiables (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Caso de uso — **HTTP `Authorization: Bearer ...` para autenticación entre
servicios** cuando mTLS resulta inconveniente (un proxy elimina certificados
de cliente, un cliente de navegador, etc.). El JWT transporta el SPIFFE ID en
su reclamo `sub`.

### Conjuntos de paquetes y respuestas {#bundle-sets}

`X509BundleSet` y `JwtBundleSet` mantienen un paquete por dominio de
confianza (`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`): las
cargas de trabajo normalmente necesitan verificar pares de su propio dominio
de confianza Y de cualquier dominio federado con el que interoperen. La
Workload API envuelve los lotes en `X509SvidResponse` (`public svids`,
`public bundles`, `new(...)`), `JwtSvidResponse` (`public svids`,
`new(...)`) y `JwtBundlesResponse` (`public bundles`, `new(...)`).

---

## Cliente de la Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

La Workload API de SPIRE se ejecuta como un agente local que escucha en un
socket de dominio Unix (por defecto `unix:///tmp/spire-agent/public/api.sock` o
`unix:///run/spire/sockets/agent.sock`). Los procesos se conectan y reciben
SVID + paquetes, rotados automáticamente.

### Descubrimiento del socket {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Resuelve la ruta del socket:

1. Variable de entorno `SPIFFE_ENDPOINT_SOCKET` (elimina un prefijo inicial `"unix://"`; devuelve `NoEndpointConfigured` si tiene el valor `""` o `"unix://"`).
2. En caso contrario, recurre a `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`).


### Cliente {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // además del estado opaco interno de la sesión HTTP/2 sobre UDS
};

implement WorkloadApiClient {
    /// Conecta usando la variable de entorno / ruta de socket predeterminada.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Conecta a una ruta UDS explícita (pruebas / despliegues no estándar).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Obtención única de X.509-SVID. Para aplicaciones conscientes de la rotación
    /// use `x509_svid_stream`, que entrega actualizaciones en cada rotación.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Flujo continuo de actualizaciones de X.509-SVID. Emite en cada rotación y
    /// cambio de paquete de confianza. Respeta `token` para la cancelación.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Obtiene un JWT-SVID firmado para las audiencias dadas. `subject` es
    /// opcional — cuando se omite, el agente elige la identidad predeterminada
    /// para esta carga de trabajo.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Flujo continuo de actualizaciones de paquetes de confianza JWT.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Valida un JWT-SVID contra la audiencia dada usando el propio paquete del
    /// agente — práctico cuando no desea gestionar paquetes manualmente.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

Tanto `X509SvidStream` como `JwtBundlesStream` implementan
[`Stream`](/es/docs/stdlib/async#stream) y
[`AsyncIterator`](/es/docs/stdlib/async#stream) — use `.poll_next(cx)` o
`for await item in stream { ... }`.

### Errores {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET definido como "" / "unix://" o connect_to("")
    | ConnectFailed(UnixError)          // falló la conexión al socket
    | HandshakeFailed(Text)             // error de apretón de manos gRPC / TLS
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // SPIFFE ID inválido en un SVID devuelto
    | NoIdentityAvailable               // el agente no tiene ningún SVID para esta carga de trabajo
    | Cancelled                          // se activó el token de cancelación
    | Closed;                            // el cliente ya estaba cerrado
```

### Ejemplo rápido — obtener un SVID una vez {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() resuelve automáticamente la variable de entorno SPIFFE_ENDPOINT_SOCKET
    // o recurre a la ruta predeterminada.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"Soy: {me.id().to_uri()}");
    print(f"Mi certificado expira en: {me.expires_at()}");
    Result.Ok(())
}
```

### Ejemplo rápido — rotar automáticamente {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // El flujo entrega SVID frescos cada vez que SPIRE los rota.
    let mut stream = client.x509_svid_stream(&token);

    // Tarea en segundo plano que recarga la configuración TLS cada vez que llega
    // un nuevo SVID. Cancele `token` para cerrar el flujo limpiamente.
    task.spawn(async {
        for await update in stream {
            match update {
                Result.Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Result.Err(e)   => log_error(&f"Error en flujo de SVID: {e}"),
            }
        }
    });

    Result.Ok(())
}
```

Empareja este flujo de rotación con una implementación de `TrustBundleProvider`
para `SpiffeAuthLayer` en [`core.net.weft.spiffe`](/es/docs/stdlib/net/weft/spiffe)
de modo que las solicitudes entrantes se verifiquen frente a paquetes de
confianza JWT y X.509 actualizados continuamente.

---

## Patrones de despliegue {#deployment-patterns}

### mTLS con SPIFFE (servicio a servicio) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Servicio A│   │   Agente   │   │ Servicio B│
     │           │   │   SPIRE    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (rota cada           X509Svid
       (paquete)         30 min)            (paquete)
                                          
       A habla TLS con B:
         apretón de manos:  A presenta su X509Svid (certificado cliente)
                            B verifica con su paquete
                            A verifica el cert de B con su paquete
         autorización:      A comprueba el SPIFFE ID en el SAN del cert de B
                            contra su lista de permitidos; B hace lo mismo
```

### Token portador JWT-SVID {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Servicio A│      │   Agente   │    │  API GW  │
     │           │      │   SPIRE    │    │          │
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
           │                                     │ verificar firma con paquete
           │                                     │ verificar coincidencia sub con ACL
           │                                     │ verificar que aud contiene "gw"
           │                                     │ continuar
```

---

## Consideraciones de seguridad {#security-considerations}

### Disciplina de dominios de confianza {#trust-domain-discipline}

Las cargas de trabajo dentro de un mismo dominio de confianza confían
implícitamente en los SVID emitidos por SPIRE de las demás. Federar entre
dominios de confianza requiere intercambiar *paquetes*: un administrador de
dominio de confianza publica su paquete y los pares lo importan para confiar
en sus SVID.

No mezcle dominios de confianza a la ligera. Crear `spiffe://staging/` y
`spiffe://prod/` con un paquete compartido equivale a otorgar identidad de
producción a las cargas de trabajo de pruebas.

### Rotación de SVID {#svid-rotation}

Una carga de trabajo que no recoja la rotación de paquetes sufrirá una caída
cuando expire su SVID. Suscríbase siempre al flujo continuo — no llame a
`fetch_*` una sola vez ni lo almacene en caché para siempre.

### Protección de claves privadas {#private-key-protection}

`X509Svid.private_key` es sensible. Nunca:

- La registre en logs.
- La transmita fuera de la carga de trabajo.
- La escriba en disco sin cifrado.

La entrega de SPIRE sobre el socket de dominio Unix local está diseñada para
mantener la clave en la memoria del proceso; nunca toca el disco.

Limpie los bytes de la clave secreta antes de liberarlos utilizando
[`core.subtle.zeroize.secure_zero`](/es/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Desfase horario {#clock-skew}

La expiración de los SVID es un tiempo absoluto. Una carga de trabajo con un
reloj severamente desfasado seguirá usando un certificado expirado (gana el
atacante) o rechazará SVID válidos (denegación de servicio propia). Ejecute
NTP. Rechace iniciar con un desfase de reloj > 5 min.

### Qué no hace este módulo {#what-this-module-doesn-t-do}

- No ejecuta SPIRE. Necesita un despliegue de SPIRE: servidor (que emite
  SVID), agente (el socket local con el que habla este módulo) y
  atestadores (el mecanismo mediante el cual el agente verifica qué proceso
  se está conectando).
- No gestiona la distribución de paquetes de confianza. Los paquetes
  provienen del agente SPIRE (la misma Workload API), y la federación de
  paquetes se gestiona a nivel de servidor.
- `core.security.spiffe` proporciona los tipos de identidad, SVID, paquete de
  confianza y cliente de la Workload API; la verificación criptográfica de
  SVID para cargas de trabajo HTTP y mTLS reside en
  [`core.net.weft.spiffe`](/es/docs/stdlib/net/weft/spiffe) (`validate_jwt_svid`
  / `validate_jwt_svid_at` y `validate_x509_svid` / `validate_x509_svid_at`)
  construido sobre `core.security.jwt` y `core.security.x509`.

---

## Estructura de archivos {#file-layout}

| Archivo | Rol |
|---|---|
| `core/security/spiffe/id.vr` | Tipo `SpiffeId` — analizar + validar |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, paquetes, respuestas |
| `core/security/spiffe/workload_api.vr` | Cliente de la Workload API de SPIRE |
| `core/security/spiffe/mod.vr` | Reexportaciones públicas |

## Módulos relacionados {#related-modules}

- [`core.net.weft.spiffe`](/es/docs/stdlib/net/weft/spiffe) — middleware HTTP
  de Weft (`SpiffeAuthLayer`) y validadores criptográficos en Verum puro de
  Ring 5 para JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) y
  X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`).
- [`core.net.tls`](/es/docs/stdlib/net/tls/) — consume `X509Svid` como
  certificado de identidad + `X509BundleSet` como raíces de confianza.
- [`core.security.secrets`](/es/docs/stdlib/security/secrets) — si necesita
  un secreto además de una identidad (p. ej., una contraseña de BD),
  obténgalo de un almacén de secretos.

## Referencias {#references}

- [Especificación SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Especificación SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Especificación X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Especificación JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Proyecto SPIRE](https://spiffe.io/docs/latest/spire-about/)
