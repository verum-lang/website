---
sidebar_position: 11
title: Identidad de carga de trabajo SPIFFE
description: Configura la fuente de paquetes de confianza compartida de Weft e interpreta los rechazos HTTP de credenciales.
locale: "es"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/es/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` y `SpiffeAuthLayer.mtls(provider)` envuelven un manejador Weft. Ambos constructores toman posesión de un `TrustBundleProvider` dentro de un `Shared<P>`. Los manejadores construidos a partir de la misma capa mediante `Layer.wrap` comparten ese proveedor, de modo que su caché de paquetes de confianza puede actualizarse en el sitio. El proveedor debe implementar `TrustBundleProvider + Send + Sync + 'static`.

Todos los elementos públicos de `core.net.weft.spiffe` también se reexportan desde el módulo paraguas `core.net.weft`.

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

## Manejo de peticiones {#request-handling}

La capa JWT lee la cabecera `authorization` y exige el prefijo `Bearer `. La capa mTLS lee el texto del certificado suministrado en `x-weft-client-cert`; trata ese texto como entrada no verificada.

En ambos modos, las funciones de verificación actuales de Weft (`runtime_validate_jwt_svid` y `runtime_validate_x509_svid` en `core/net/weft/spiffe.vr`) fallan de forma cerrada y devuelven `AuthRejection.InvalidCredential` siempre que haya un paquete presente. Por lo tanto, toda petición recibe un rechazo y la aplicación interna no recibe ningún principal autenticado. Cuando la verificación tiene éxito, `SpiffeAuthHandler` escribe `x-weft-spiffe-id` con `principal.spiffe_id().to_uri()` antes de invocar al manejador interno.

| Entrada | Variante de rechazo | Estado HTTP | Cuerpo de la respuesta |
|---|---|---|---|
| Credencial requerida ausente | `MissingCredential` | 401 | `missing credential` |
| La cabecera JWT carece del prefijo `Bearer ` | `InvalidCredential` | 401 | `invalid credential` |
| Credencial presente, paquete de confianza correspondiente ausente | `UntrustedSource` | 403 | `untrusted issuer` |
| Credencial y paquete del tipo coincidente presentes | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` corresponde al estado HTTP 401 con cuerpo `credential expired`. `AuthRejection` expone `http_status(&self) -> Int` y `public_message(&self) -> Text`, e implementa `IntoResponse`.

Un rechazo es una respuesta HTTP completada. `SpiffeAuthHandler<P, H>` implementa `Handler`, y su tipo asociado `Error` sigue siendo `H.Error` del manejador interno.

## Paquetes de confianza {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

La capa solicita al proveedor el paquete correspondiente en cada petición que aporta una credencial en el formato esperado. El proveedor es propietario de su caché, política de actualización y cualquier trabajo de renovación en segundo plano. `JwtBundle` y `X509Bundle` están declarados en `core.security.spiffe.svid`.

## Datos del principal {#principal-data}

`Principal` es un registro que representa una identidad SPIFFE validada con los siguientes descriptores de acceso:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` compara la URI de `spiffe_id.to_uri()` segmento por segmento delimitado por `/`. Un `*` coincide con un segmento completo y no cruza `/`. La puerta de peticiones no puede producir un `Principal` hasta que la verificación de credenciales tenga éxito.

Consulta el [contrato del manejador de Weft](./handler) y la [composición de capas](./service).
