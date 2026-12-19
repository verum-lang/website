---
sidebar_position: 11
title: Identidad de carga de trabajo SPIFFE
description: Configura la fuente de paquetes de confianza compartida de Weft e interpreta los rechazos HTTP de credenciales.
locale: "es"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "78932b14881289a0"
slug: "/es/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` y `SpiffeAuthLayer.mtls(provider)` envuelven un manejador Weft. Ambos constructores toman posesión de un `TrustBundleProvider`. Los manejadores construidos a partir de la misma capa comparten ese proveedor, de modo que su caché de paquetes de confianza puede refrescarse en el sitio. El proveedor debe implementar `Send` y `Sync` y satisfacer `'static`.

## Manejo de peticiones {#request-handling}

La capa JWT lee la cabecera `authorization`. La capa mTLS lee el texto del certificado suministrado en `x-weft-client-cert`. Trata ese texto como entrada no verificada. En ambos modos, las funciones de verificación de Weft devuelven `InvalidCredential` siempre que hay un paquete presente. Por lo tanto, toda petición recibe un rechazo y la aplicación interna no recibe ningún principal autenticado. Las dos funciones de verificación están definidas en `core/net/weft/spiffe.vr`.

| Entrada | Estado HTTP | Cuerpo de la respuesta |
|---|---|---|
| Credencial requerida ausente | 401 | `missing credential` |
| La cabecera JWT carece del prefijo `Bearer ` | 401 | `invalid credential` |
| Credencial presente, paquete de confianza correspondiente ausente | 403 | `untrusted issuer` |
| Credencial y paquete del tipo coincidente presentes | 401 | `invalid credential` |

Un rechazo es una respuesta HTTP completada. El tipo `Error` del manejador envuelto sigue siendo el tipo de error asociado del manejador interno.

## Paquetes de confianza {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

La capa solicita al proveedor el paquete correspondiente en cada petición que aporta una credencial en el formato esperado. El proveedor es propietario de su caché, política de actualización y cualquier trabajo en segundo plano. `JwtBundle` y `X509Bundle` están declarados en `core.security.spiffe.svid`.

## Datos del principal {#principal-data}

`Principal` es un registro con descriptores de acceso para el identificador SPIFFE, el instante de expiración y el mapa de reclamos (claims). `Principal.matches(pattern)` compara la URI segmento a segmento. Un `*` coincide con un segmento completo. La puerta de peticiones no puede producir este registro hasta que la verificación de credenciales tenga éxito.

Consulta el [contrato del manejador de Weft](./handler) y la [composición de capas](./service).
