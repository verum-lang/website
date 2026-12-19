---
sidebar_position: 10
title: "spiffe — identidad de cargas de trabajo (SPIFFE / SPIRE)"
description: "Identidad de cargas de trabajo SPIFFE — X.509-SVID, JWT-SVID, paquetes de confianza y el cliente de la API de carga de trabajo de SPIRE."
locale: "es"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "370a0107f26d36be"
slug: "/es/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — identidad de cargas de trabajo {#core-security-spiffe-workload-identity}

:::caution{title="El cliente de la Workload API no tiene backend en esta compilación"}

`core.security.spiffe.workload_api` accede a la API de carga de trabajo (*Workload API*) de SPIFFE mediante intrínsecos de tiempo de ejecución que esta compilación no implementa: `connect`, `fetch_jwt_svid`, `fetch_x509_svid` y sus homólogos consisten cada uno en una única llamada `@intrinsic("verum.spiffe.…")`, y esas claves forman parte del conjunto congelado de funciones no implementadas. Una llamada se detiene ahí, con un pánico que nombra la clave, antes de abrir ningún socket.

Léalo en lugar de ejecutarlo: el cliente es `async` y necesita un entorno de ejecución, por lo que lo medido aquí es la forma del cuerpo de cada método, no una traza de ejecución. La forma del pánico es la medida en familias hermanas; véase [`pq`](/es/docs/stdlib/security/pq).

**Qué funciona hoy:** los tipos de identificador SPIFFE y dominio de confianza, sus reglas de análisis y validación, y las formas de SVID son código Verum ordinario y se comportan según lo documentado.

Esta nota deja de ser válida en el momento en que se implementa un intrínseco `verum.spiffe.*`.

:::


## Qué es SPIFFE y por qué importa {#what-is-spiffe-and-why-does-it-matter}

El **Secure Production Identity Framework For Everyone** (SPIFFE) es la respuesta estándar de la industria a una pregunta engañosamente sencilla: «¿qué identidad tiene esta carga de trabajo?».

En despliegues nativos de la nube, el modelo antiguo —cortafuegos por dirección IP, cuentas de servicio de larga duración, TLS mutuo con certificados manuales— se quiebra a gran escala:

- Los pods son efímeros; sus direcciones IP rotan constantemente.
- Las cuentas de servicio de Kubernetes solo pueden recibir un ámbito local al clúster.
- La rotación manual de certificados es propensa a errores; las caídas por expiración de certificados son célebres (Microsoft Azure, Slack, GitHub, …).
- Las flotas multiclúster y multinube necesitan un espacio de nombres de identidad unificado.

SPIFFE resuelve esto con:

1. **SPIFFE ID** — un URI que nombra una carga de trabajo de manera uniforme en toda la infraestructura: `spiffe://<trust-domain>/<path>`.
2. **SVID** — la credencial criptográfica que atestigua el ID. Dos variantes: X.509-SVID (certificados) y JWT-SVID (tokens portadores).
3. **Workload API** — un agente local sobre socket de dominio Unix (habitualmente [SPIRE](https://spiffe.io/docs/latest/spire-about/)) que entrega SVIDs de corta duración y los rota automáticamente.
4. **Paquetes de confianza (*trust bundles*)** — las claves públicas usadas para verificar SVIDs de cargas de trabajo pares.

### La promesa en tres partes {#the-three-part-promise}

1. **Credenciales de corta duración** — los SVIDs suelen ser válidos durante 1 hora y se rotan a los 30 minutos. Las claves perdidas pierden valor rápidamente.
2. **Cero autoridad ambiental** — un proceso que desea una identidad debe conectarse al socket local de la API de carga de trabajo, demostrando su identidad atestiguada por el núcleo (UID, ruta del ejecutable, metadatos del pod de K8s). El agente emite entonces un SVID.
3. **Multiplataforma** — las identidades se federan entre clústeres de K8s, máquinas virtuales, servidores físicos (*bare-metal*) y entornos *serverless*. Un único protocolo; `spiffe://prod/service` tiene un significado estable sin importar si la carga de trabajo se ejecuta en AWS EKS, GKE, una máquina virtual o un rack físico.

## Integración en Verum {#verum-s-integration}

Tres archivos en `core/security/spiffe/`:

| Archivo | Rol |
|---|---|
| `id.vr` | Tipo `SpiffeId` — analizar, validar, renderizar URIs `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, paquetes de confianza — credenciales tipadas + estado del verificador |
| `workload_api.vr` | Cliente de la API de carga de trabajo de SPIRE — obtiene SVIDs, transmite actualizaciones de rotación |

Además de un middleware Weft de más alto nivel ([`net/weft/spiffe.vr`](/es/docs/stdlib/net/weft/overview) — fuera de este subárbol) que envuelve estos componentes en una capa de autenticación HTTP.

---

## `SpiffeId` — la identidad {#spiffeid-the-identity}

### Forma {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // similar a DNS, p. ej. "prod.example.com"
    path: Text,                 // componente de ruta, p. ej. "/ns/team/sa/billing"
};
```

Un URI de SPIFFE ID tiene este aspecto:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
        dominio de confianza         ruta
```

### API {#api}

```verum
implement SpiffeId {
    // Construcción
    pub fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Descriptores de acceso
    pub fn trust_domain(&self) -> &Text;
    pub fn path(&self) -> &Text;
    pub fn is_trust_domain_id(&self) -> Bool;   // verdadero sii no hay componente de ruta

    // Renderizado
    pub fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Consultas
    pub fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Reglas de validación (de la especificación SPIFFE) {#validation-rules-from-the-spiffe-spec}

Dominio de confianza:

- 1–255 bytes.
- Solo `a-z`, `0-9`, `-`, `.`, `_`.
- Insensible a mayúsculas y minúsculas, pero canónicamente en minúsculas.
- Sin puntos iniciales ni finales; sin dos puntos consecutivos.

Ruta:

- Comienza con `/` (o está vacía para IDs que solo contienen el dominio de confianza).
- Cada segmento es seguro para URL: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, subdelimitadores, `:`, `@`, `%`.
- Longitud total ≤ 2048 bytes.

Una entrada inválida devuelve un error tipado:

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

## SVIDs — credenciales {#svids-credentials}

Dos variantes, cada una con su tipo de *paquete de confianza* correspondiente.

### `X509Svid` — basado en certificados {#x509svid-certificate-based}

```verum
// svid.vr reutiliza los tipos de certificado y clave de la pila TLS en lugar
// de definir sus propias variantes de blobs DER — un analizador, una auditoría.
mount core.net.tls.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID vinculado en el URI SAN del certificado hoja.
    id: SpiffeId,
    /// Certificado hoja primero, seguido de la cadena intermedia.
    cert_chain: List<Certificate>,
    /// Clave privada del certificado hoja (ECDSA-P256 o Ed25519 típicamente).
    /// SENSIBLE — borrar al descartar.
    private_key: PrivateKey,
    /// NotAfter del certificado hoja.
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
    /// Certificados de CA autorizados para firmar SVIDs de pares para este dominio de confianza.
    cas: List<Certificate>,
};

implement X509Bundle {
    pub fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Una entrada por dominio de confianza — los despliegues federados mantienen muchas;
    /// los despliegues de dominio único mantienen exactamente una.
    bundles: List<X509Bundle>,
};
```

Caso de uso — **TLS mutuo con identidad SPIFFE en el SAN del certificado**. El certificado de cliente del apretón de manos TLS es un `X509Svid`; el servidor lo verifica contra su `X509BundleSet`. Identidad del par = URI SAN de SPIFFE en el certificado verificado.

### `JwtSvid` — basado en tokens {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// SPIFFE ID del sujeto (copia del reclamo JWT "sub").
    id: SpiffeId,
    /// Lista de audiencias — reclamo JWT "aud".
    audiences: List<Text>,
    /// JWT serializado de forma compacta ("header.payload.signature").
    token: Text,
    /// Reclamo "exp" analizado.
    expires_at: Instant,
    /// Reclamo "iat" analizado, si está presente.
    issued_at: Maybe<Instant>,
    /// Reclamos restantes como JSON opaco directo.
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
    /// JSON en formato JWKS de claves de firma de confianza (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    pub fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn jwks(&self) -> &Text;
}
```

Caso de uso — **HTTP `Authorization: Bearer ...` para autenticación servicio a servicio** donde mTLS resulta inconveniente (un proxy elimina los certificados de cliente, un cliente de navegador, etc.). El JWT transporta el SPIFFE ID en su reclamo `sub`.

### Conjuntos de paquetes {#bundle-sets}

`X509BundleSet` y `JwtBundleSet` almacenan un paquete por dominio de confianza: las cargas de trabajo suelen necesitar verificar pares de su propio dominio de confianza Y de cualquier dominio federado con el que interoperen.

---


## Cliente de la Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

La API de carga de trabajo de SPIRE se ejecuta como un agente local, escuchando en un socket de dominio Unix (por defecto `unix:/tmp/spire-agent/public/api.sock` o `unix:/run/spire/sockets/agent.sock`). Los procesos se conectan y reciben SVIDs + paquetes, rotados automáticamente.

### Descubrimiento del socket {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Resuelve la ruta del socket según la especificación SPIFFE:

1. Variable de entorno `SPIFFE_ENDPOINT_SOCKET` (máxima prioridad).
2. Ruta predeterminada del sistema operativo (`/tmp/spire-agent/public/api.sock`).
3. Error si no existe ninguna.

### Cliente {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    handle: UInt64,
};

implement WorkloadApiClient {
    /// Conectar usando la variable de entorno o la ruta de socket predeterminada.
    pub async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Conectar a una ruta UDS explícita (pruebas / despliegues no estándar).
    pub async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    pub fn socket_path(&self) -> &Text;

    /// Obtención única de X.509-SVID. Para aplicaciones conscientes de la rotación use
    /// `x509_svid_stream`, que emite actualizaciones en cada rotación.
    pub async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Flujo de actualizaciones X.509-SVID. Emite en cada rotación y
    /// cambio de paquete de confianza. Respeta `token` para la cancelación.
    pub fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Obtener un JWT-SVID firmado para las audiencias indicadas. `subject`
    /// es opcional — cuando se omite, el agente elige la identidad
    /// predeterminada para esta carga de trabajo.
    pub async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Flujo de actualizaciones de paquetes de confianza JWT.
    pub fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Validar un JWT-SVID contra la audiencia indicada usando el
    /// propio paquete del agente — conveniente cuando no desea gestionar
    /// los paquetes usted mismo.
    pub async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    pub async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

Tanto `X509SvidStream` como `JwtBundlesStream` implementan [`Stream`](/es/docs/stdlib/async#stream) y [`AsyncIterator`](/es/docs/stdlib/async#stream) — use `.poll_next(cx)` o `for await item in stream { ... }`.

### Errores {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET no definido/vacío + sin valor predeterminado
    | ConnectFailed(UnixError)          // falló la conexión al socket
    | HandshakeFailed(Text)             // error de apretón de manos gRPC / TLS
    | RpcError { code: Int, message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // SPIFFE ID inválido en un SVID devuelto
    | NoIdentityAvailable               // el agente no tiene ningún SVID para esta carga de trabajo
    | Cancelled                          // el token de cancelación se activó
    | Closed;                            // el cliente ya está cerrado
```

### Ejemplo rápido — obtener un SVID una vez {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient};

async fn get_my_identity() -> Result<(), Error> {
    // connect() resuelve automáticamente la variable de entorno SPIFFE_ENDPOINT_SOCKET
    // o recurre a la ruta predeterminada.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Ok(())
}
```

### Ejemplo rápido — rotar automáticamente {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};

async fn run_with_rotation(mut app_tls_config: TlsConfig) {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await.unwrap();

    // El flujo emite SVIDs nuevos cada vez que SPIRE los rota.
    let mut stream = client.x509_svid_stream(&token);

    // Tarea en segundo plano que recarga la configuración TLS cada vez que llega
    // un nuevo SVID. Cancele `token` para cerrar el flujo de forma limpia.
    task.spawn(async move {
        for await update in stream {
            match update {
                Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    // Su aplicación se ejecuta...
}
```

Este es el patrón detrás de `SpiffeAuthLayer` y `SpiffeClientTransport` de [`net/weft/spiffe.vr`](/es/docs/stdlib/net/weft/overview): gestionan el flujo de SVID en segundo plano y entregan credenciales renovadas a la pila TLS.

---

## Patrones de despliegue {#deployment-patterns}

### mTLS con SPIFFE (servicio a servicio) {#mtls-with-spiffe-service-to-service}

```
     ┌────────────┐   ┌────────────┐   ┌────────────┐
     │ Servicio A │   │   Agente   │   │ Servicio B │
     │            │   │   SPIRE    │   │            │
     └─────┬──────┘   └─────┬──────┘   └─────┬──────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid          (rota             X509Svid
       (paquete)       cada 30 min)        (paquete)
                                          
       A habla TLS con B:
         apretón:    A presenta su X509Svid (certificado de cliente)
                     B verifica con su paquete
                     A verifica el certificado de B con su paquete
         autoriza:   A comprueba el SPIFFE ID en el SAN del certificado de B
                     frente a su lista de permitidos; B hace lo mismo
```

### Token portador JWT-SVID {#jwt-svid-bearer-token}

```
     ┌────────────┐      ┌────────────┐    ┌──────────┐
     │ Servicio A │      │   Agente   │    │  API GW  │
     │            │      │   SPIRE    │    │          │
     └─────┬──────┘      └─────┬──────┘    └────┬─────┘
           │ fetch_jwt_svid    │                │
           │  (audience=gw)    ▼                │
           │◀──── jwt ────┐                     │
           │              ▼                     │
           │       jwt:{sub:"spiffe://prod/A",  │
           │            aud:["gw"],             │
           │            exp:Instant+1h}         │
           │                                    │
           │ GET /api  Authorization: Bearer <jwt>
           │───────────────────────────────────▶
           │                                    │ verifica firma con paquete
           │                                    │ comprueba coincidencia sub en ACL
           │                                    │ comprueba aud contiene "gw"
           │                                    │ continúa
```

---

## Consideraciones de seguridad {#security-considerations}

### Disciplina de dominios de confianza {#trust-domain-discipline}

Las cargas de trabajo dentro de un mismo dominio de confianza confían implícitamente en los SVIDs emitidos por SPIRE de las demás. Federar entre dominios de confianza requiere intercambiar *paquetes*: el administrador de un dominio de confianza publica su paquete y los pares lo importan para confiar en sus SVIDs.

No mezcle dominios de confianza a la ligera. Crear `spiffe://staging/` y `spiffe://prod/` con un paquete compartido equivale a otorgar identidad de producción a las cargas de trabajo de preproducción (*staging*).

### Rotación de SVID {#svid-rotation}

Una carga de trabajo que no recoja la rotación de paquetes sufrirá una caída cuando expire su SVID. Suscríbase siempre al flujo: no llame a `fetch_*` una sola vez para almacenarlo en caché indefinidamente.

### Protección de clave privada {#private-key-protection}

`X509Svid.private_key` es sensible. Nunca:

- La registre en logs.
- La transmita fuera de la carga de trabajo.
- La escriba en disco sin cifrado.

La entrega de SPIRE sobre el socket local de dominio Unix está diseñada para mantener la clave en la memoria del proceso; nunca toca el disco.

Borre la memoria al descartar usando [`zeroise`](/es/docs/stdlib/subtle) (planificado P1).

### Desfase de reloj {#clock-skew}

La expiración de un SVID es tiempo absoluto. Una carga de trabajo con un reloj severamente desfasado seguirá usando un certificado expirado (gana el atacante) o rechazará SVIDs válidos (denegación de servicio sobre sí misma). Ejecute NTP. Rehúse arrancar con un reloj desfasado en > 5 min.

### Qué no hace este módulo {#what-this-module-doesn-t-do}

- No ejecuta SPIRE. Necesita un despliegue de SPIRE: servidor (que emite SVIDs), agente (el socket local con el que habla este módulo) y atestadores (el mecanismo mediante el cual el agente verifica qué proceso se está conectando).
- No gestiona la distribución de paquetes de confianza. Los paquetes provienen del agente SPIRE (la misma API de carga de trabajo), y la federación de paquetes se gestiona a nivel de servidor.
- No reemplaza la validación estándar de certificados TLS en código de capa superior: úselo como fuente de material para `TlsConfig`, no como un verificador separado.

---

## Estructura de archivos {#file-layout}

| Archivo | Rol |
|---|---|
| `core/security/spiffe/id.vr` | Tipo `SpiffeId` — analizar + validar |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, paquetes, respuestas |
| `core/security/spiffe/workload_api.vr` | Cliente de la API de carga de trabajo de SPIRE |
| `core/security/spiffe/mod.vr` | Reexportaciones públicas |

## Módulos relacionados {#related-modules}

- [`net.weft.spiffe`](/es/docs/stdlib/net/weft/spiffe) — middleware HTTP que envuelve estos tipos para autenticación SPIFFE por solicitud.
- [`core.net.tls`](/es/docs/stdlib/net/tls/) — consume `X509Svid` como certificado de identidad + `X509BundleSet` como raíces de confianza.
- [`core.security.secrets`](/es/docs/stdlib/security/secrets) — si necesita un secreto además de una identidad (p. ej., una contraseña de base de datos), obténgalo de un almacén de secretos.

## Referencias {#references}

- [Especificación SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Especificación SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Especificación X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Especificación JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Proyecto SPIRE](https://spiffe.io/docs/latest/spire-about/)
