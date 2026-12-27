---
sidebar_position: 11
title: Identidad de carga de trabajo SPIFFE
description: Configure TrustBundleProvider, SpiffeAuthLayer, los validadores JWT-SVID y X.509-SVID en Verum puro, las denegaciones HTTP de credenciales y la semántica de coincidencia de Principal en Weft.
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection y los validadores criptográficos JWT-SVID y X.509-SVID en Verum puro (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) están implementados en core.net.weft.spiffe; no existe una fila de conformidad dedicada en INVENTORY.md."
locale: "es"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/es/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` integra la identidad de carga de trabajo SPIFFE en una canalización de middleware de Weft mediante `SpiffeAuthLayer<P>` y `TrustBundleProvider`, respaldados por validadores criptográficos en Verum puro de Anillo 5 para credenciales tanto JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) como X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`). Todos los elementos públicos se reexportan desde el paraguas `core.net.weft`.

## Inicio rápido {#quick-start}

Analice un identificador de carga de trabajo SPIFFE e inspeccione las variantes de `AuthMode` y `AuthRejection`:

```verum
mount core.net.weft.spiffe.{AuthMode, AuthRejection};
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let mode = AuthMode.Jwt;
    let rej = AuthRejection.MissingCredential;
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/api/sa/gateway").unwrap();
    assert(mode is AuthMode.Jwt);
    assert(rej is AuthRejection.MissingCredential);
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    print(f"weft spiffe ok: {id.to_uri()}\n");
}
```

## Tipos principales {#core-types}

```verum
// Implementa `Copy` y `Clone`.
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};

implement<P: TrustBundleProvider + Send + Sync + 'static> SpiffeAuthLayer<P> {
    public fn jwt(provider: P) -> SpiffeAuthLayer<P>;
    public fn mtls(provider: P) -> SpiffeAuthLayer<P>;
}
```

- `SpiffeAuthLayer.jwt(provider)` y `SpiffeAuthLayer.mtls(provider)` requieren `P: TrustBundleProvider + Send + Sync + 'static`, tomando posesión de un proveedor dentro de `Shared<P>` y envolviendo los manejadores en `SpiffeAuthHandler<P, H>`. Envolver manejadores mediante `ServiceBuilder.layer(&auth)` comparte el mismo manejador de proveedor para que los paquetes de confianza puedan actualizarse en su sitio.
- `JwtBundle` y `X509Bundle` provienen de `core.security.spiffe.svid`.

## Validadores criptográficos de SVID {#cryptographic-svid-validators}

Ambos modos de middleware delegan en validadores de Anillo 5 en Verum puro que también pueden llamarse directamente en código de aplicación o en pruebas unitarias deterministas:

```verum
public fn validate_jwt_svid(token: &Text, bundle: &JwtBundle)
    -> Result<Principal, AuthRejection>;

public fn validate_jwt_svid_at(token: &Text, bundle: &JwtBundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid(cert_pem: &Text, bundle: &X509Bundle)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid_at(cert_pem: &Text, bundle: &X509Bundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;
```

`validate_jwt_svid` y `validate_x509_svid` evalúan la caducidad respecto al tiempo de época actual del reloj de pared (`core.time.system_time.epoch_seconds()`). Sus homólogos `*_at` aceptan una marca temporal Unix explícita (`now_unix: Int`) para una verificación determinista sin dependencia del reloj.

### Validación de JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Imposición de cabecera y algoritmo**: decodifica la cabecera protegida JWS mediante `core.security.jwt.decode_header_only`, rechaza `alg=none` (`JwtError.AlgNone`), HMAC simétrico y todos los algoritmos distintos de EdDSA, aceptando únicamente `JwtAlgorithm.EdDSA`.
2. **Análisis JWKS Ed25519 según RFC 7517**: analiza `bundle.jwks()` con decodificación JSON estricta (`core.encoding.json.decode_bytes_strict`, limitada a 1 MiB) y extrae claves públicas `"kty": "OKP"` / `"crv": "Ed25519"` (respetando `"alg": "EdDSA"` y `"use": "sig"` opcionales, validando material de clave pública `"x"` canónico de 32 bytes en base64url sin relleno de 43 caracteres y rechazando entradas `"kid"` duplicadas o cualquier JWK que contenga el campo de clave privada `"d"`). La selección de clave coincide con el `kid` de la cabecera o recurre a la única clave en un paquete de una sola clave; paquetes mal formados, `kid` desconocidos o búsquedas ambiguas con múltiples claves devuelven `AuthRejection.UntrustedSource`.
3. **Verificación de firma EdDSA y tiempo**: verifica criptográficamente el JWS compacto mediante `core.security.jwt.verify_compact` con `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (margen de desfase de reloj de 60 segundos en `exp` y `nbf`).
4. **Reclamaciones SPIFFE obligatorias y vinculación al dominio de confianza**: exige una reclamación numérica `exp` (rechazando tokens expirados con `AuthRejection.Expired`) y una reclamación de cadena `sub` analizable mediante `SpiffeId.parse`. Verifica `spiffe_id.is_member_of(bundle.trust_domain())`, devolviendo `AuthRejection.UntrustedSource` si hay discrepancia de dominio de confianza.
5. **Construcción de `Principal`**: copia reclamaciones JWT de nivel superior de tipo cadena, entero y booleano en `Principal.claims` (`Map<Text, Text>`, prevalece la primera clave vista) y establece `Principal.expires_at` a partir del tiempo de vida restante hasta `exp`.

### Validación de X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **Cadena PEM y decodificación DER**: decodifica el certificado hoja y los intermedios opcionales desde PEM mediante `Certificate.from_pem_chain(cert_pem)` y analiza cada certificado con `core.security.x509.certificate.parse_certificate`.
2. **Comprobaciones SPIFFE de la hoja**: rechaza cualquier certificado hoja con `BasicConstraints cA=TRUE` (`leaf.is_ca()`), exige `leaf.allows_client_auth()` (EKU ausente o que permita `clientAuth` / `anyExtendedKeyUsage`) y exige que `leaf.uri_sans()` contenga **exactamente un** URI SAN analizable como un `SpiffeId` perteneciente a `bundle.trust_domain()` (devolviendo `AuthRejection.UntrustedSource` ante un dominio de confianza no coincidente).
3. **Construcción y validación de rutas según RFC 5280 §6.1**: carga `bundle.cas()` en `core.security.x509.trust_store.TrustStore`, construye cadenas candidatas con `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` y ejecuta `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`) para verificar firmas, intervalos de validez, encadenamiento DN emisor/sujeto, límites de CA/keyCertSign/pathLen, restricciones de nombres y extensiones críticas. Si ninguna ruta candidata valida, cualquier `PathError.Expired` se mapea a `AuthRejection.Expired` y otros errores de validación se mapean a `AuthRejection.InvalidCredential`.
4. **Construcción de `Principal`**: deriva `expires_at` de `leaf.validity_unix_bounds()` (`notAfter`) y puebla `Principal.claims` con `"spiffe.trust_domain"` y `"spiffe.path"`.

## Manejo de peticiones y mapeo de rechazos HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: lee la cabecera `authorization`, exige el prefijo `Bearer ` y llama a `validate_jwt_svid` frente a `provider.jwt_bundle()`.
- **`AuthMode.Mtls`**: lee la cadena de certificados PEM desde `x-weft-client-cert` y llama a `validate_x509_svid` frente a `provider.x509_bundle()` (trate esta cabecera como entrada no verificada salvo que sea eliminada y poblada exclusivamente por un terminador TLS de confianza).
- Tras una validación exitosa, `SpiffeAuthHandler` estampa `x-weft-spiffe-id` con `principal.spiffe_id().to_uri()` antes de invocar el manejador interno.
- En caso de rechazo, `SpiffeAuthHandler<P, H>` devuelve una `Response` HTTP completada (manteniendo `Handler.Error = H.Error`):

| Condición de la petición | Variante de `AuthRejection` | Estado HTTP | Cuerpo de respuesta |
| --- | --- | :---: | --- |
| Falta la cabecera obligatoria | `MissingCredential` | `401` | `missing credential` |
| La cabecera JWT carece del prefijo `Bearer `, usa `alg=none` o un algoritmo no compatible, falla la verificación EdDSA o falta/está mal formado `exp`/`sub` | `InvalidCredential` | `401` | `invalid credential` |
| PEM/DER X.509 mal formado, la hoja tiene `cA=TRUE`, EKU prohíbe `clientAuth`, el recuento de URI SAN es distinto de 1 o el SPIFFE ID es inválido, o falla la validación de ruta RFC 5280 §6.1 | `InvalidCredential` | `401` | `invalid credential` |
| JWT-SVID expirado (`exp` más allá del margen de 60 s) o cadena de certificados X.509-SVID expirada | `Expired` | `401` | `credential expired` |
| Paquete de confianza ausente/mal formado, `kid` de JWK desconocido/ambiguo, sin ruta X.509 hacia una CA del paquete o SPIFFE ID fuera de `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` expone `http_status(&self) -> Int`, `public_message(&self) -> Text` e implementa `IntoResponse`.

## Inspección de `Principal` {#principal-inspection}

`Principal` representa una identidad SPIFFE validada y expone:

| Método | Firma | Semántica |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Toma prestado el `SpiffeId` analizado |
| `expires_at` | `expires_at(&self) -> Instant` | Devuelve la marca temporal de expiración de la credencial |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Toma prestadas las reclamaciones JWT/SVID verificadas |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Compara `spiffe_id.to_uri()` segmento por segmento (delimitados por `/`); `*` coincide con un segmento completo sin cruzar `/` |

## Ejemplo completo de middleware {#worked-server-example}

```verum
mount core.base.protocols.{Send, Sync};
mount core.net.http.{Method, Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthHandler, SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    trust_domain: Text,
    jwks_json: Text,
};

implement Send for StaticBundles {}
implement Sync for StaticBundles {}

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { Maybe.None }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> {
        Maybe.Some(JwtBundle.new(self.trust_domain.clone(), self.jwks_json.clone()))
    }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

fn build_spiffe_app(bundles: StaticBundles) -> SpiffeAuthHandler<StaticBundles, Router> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    ServiceBuilder.new(router)
        .layer(&auth)
        .build()
}
```

## Véase también {#see-also}

- [`core.security.spiffe`](/es/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, paquetes de confianza y ayudantes `X509Certificate.{allows_client_auth, uri_sans}`.
- [Manejador y extractores FromRequest](./handler)
- [Servicio / Capa / ServiceBuilder](./service)
- [Modelo de errores](./error)
