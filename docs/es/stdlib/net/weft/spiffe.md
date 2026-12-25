---
sidebar_position: 11
title: Identidad de carga de trabajo SPIFFE
description: Configure TrustBundleProvider y SpiffeAuthLayer de Weft, interprete los rechazos HTTP de credenciales e inspeccione la semántica de coincidencia de Principal.
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal y AuthRejection están implementados en core.net.weft.spiffe; la verificación criptográfica de SVID actualmente falla de forma cerrada a la espera de la integración del verificador, y no existe una fila de conformidad dedicada en INVENTORY.md."
locale: "es"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/es/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` integra la identidad de carga de trabajo SPIFFE en una canalización de middleware de Weft mediante `SpiffeAuthLayer<P>` y `TrustBundleProvider`. Todos los elementos públicos se reexportan desde el paraguas `core.net.weft`.

:::warning{title="Limitación actual de validación SVID con fallo cerrado"}
Ambos puntos de entrada de validación en tiempo de ejecución (`runtime_validate_jwt_svid` y `runtime_validate_x509_svid` en `core/net/weft/spiffe.vr`) actualmente **fallan de forma cerrada** y devuelven `AuthRejection.InvalidCredential` siempre que haya presente un paquete de confianza coincidente. Como resultado, `SpiffeAuthLayer` rechaza actualmente toda petición con HTTP 401 (o 403 cuando no hay ningún paquete de confianza cargado), y ningún `Principal` autenticado alcanza el manejador interno hasta que se conecte la verificación criptográfica de SVID.
:::

## Tipos principales {#core-types}

```verum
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
```

- `SpiffeAuthLayer.jwt(provider)` y `SpiffeAuthLayer.mtls(provider)` toman posesión de un `TrustBundleProvider` dentro de `Shared<P>`. Envolver manejadores mediante `ServiceBuilder.layer(&auth)` comparte el mismo manejador de proveedor para que los paquetes de confianza puedan actualizarse en su sitio.
- `JwtBundle` y `X509Bundle` provienen de `core.security.spiffe.svid`.

## Manejo de peticiones y mapeo de rechazos HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: lee la cabecera `authorization` y exige el prefijo `Bearer `.
- **`AuthMode.Mtls`**: lee el texto del certificado del par desde `x-weft-client-cert` (trate esta cabecera como entrada no verificada salvo que sea eliminada y poblada exclusivamente por un terminador TLS de confianza).
- Tras una validación exitosa, `SpiffeAuthHandler` estampa `x-weft-spiffe-id` con `principal.spiffe_id().to_uri()` antes de invocar el manejador interno.
- En caso de rechazo, `SpiffeAuthHandler<P, H>` devuelve una `Response` HTTP completada (manteniendo `Handler.Error = H.Error`):

| Condición de la petición | Variante de `AuthRejection` | Estado HTTP | Cuerpo de respuesta |
| --- | --- | :---: | --- |
| Falta la cabecera obligatoria | `MissingCredential` | `401` | `missing credential` |
| La cabecera JWT carece del prefijo `Bearer ` | `InvalidCredential` | `401` | `invalid credential` |
| Credencial presente, paquete de confianza coincidente ausente | `UntrustedSource` | `403` | `untrusted issuer` |
| Credencial y paquete de confianza coincidente presentes (ruta actual de fallo cerrado) | `InvalidCredential` | `401` | `invalid credential` |
| SVID expirado | `Expired` | `401` | `credential expired` |

`AuthRejection` expone `http_status(&self) -> Int`, `public_message(&self) -> Text` e implementa `IntoResponse`.

## Inspección de `Principal` {#principal-inspection}

`Principal` representa una identidad SPIFFE validada y expone:

| Método | Firma | Semántica |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Toma prestado el `SpiffeId` analizado |
| `expires_at` | `expires_at(&self) -> Instant` | Devuelve la marca temporal de expiración de la credencial |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Toma prestadas las reclamaciones JWT/SVID verificadas |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Compara `spiffe_id.to_uri()` segmento por segmento (delimitados por `/`); `*` coincide con un segmento completo sin cruzar `/` |

## Ejemplo completo de servidor {#worked-server-example}

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    jwt: Maybe<JwtBundle>,
    x509: Maybe<X509Bundle>,
};

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { self.x509.clone() }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> { self.jwt.clone() }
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

async fn run_spiffe_server(bundles: StaticBundles) -> Result<(), Text> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    let app = ServiceBuilder.new(router)
        .layer(&auth)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8443")?;
    server.serve().await
}
```

## Véase también {#see-also}

- [Manejador y extractores FromRequest](./handler)
- [Servicio / Capa / ServiceBuilder](./service)
- [Modelo de errores](./error)
