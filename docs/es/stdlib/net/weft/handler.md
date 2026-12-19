---
sidebar_position: 3
title: "Manejador y extractores FromRequest"
description: "Convierte funciones asíncronas de Verum en servicios mediante extractores tipados. PathParam<T>, QueryParam<T>, Json<T>, BodyText, BodyBytes — análisis con tipos de refinamiento en firmas de manejadores."
locale: "es"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "fe1f7a90440b6d27"
slug: "/es/docs/stdlib/net/weft/handler"
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

La capa de manejadores adapta funciones asíncronas al manejo de peticiones mediante
extractores tipados.

Fuentes: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## `WeftRequest` — petición enriquecida del lado del servidor {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // rellenado por el enrutador al coincidir
    public peer_addr: Maybe<SocketAddr>,
};
```

Los siete campos son datos públicos de aplicación para adaptadores y middleware.
Quienes llaman pueden construir una petición y actualizar sus campos. La construcción de una petición,
incluido un `peer_addr` suministrado, no establece ninguna garantía de autenticación.
El enrutador rellena `path_params` tras una coincidencia exitosa; el oyente
rellena `peer_addr` antes de invocar al manejador.

### Descriptores de acceso de conveniencia {#convenience-accessors}

```verum
implement WeftRequest {
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // decodificado por porcentaje
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 con reemplazo por pérdida
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> HttpRequest    // para proxy
}
```

Elige el descriptor de acceso según la entrada que necesite tu manejador:

- `header` devuelve la primera coincidencia insensible a mayúsculas y minúsculas. Usa
  `headers.get_all` cuando la validación necesite todas las apariciones de una cabecera.
- `query_param` devuelve el primer valor coincidente, decodificado por porcentaje con `+`
  convertido a espacio. `raw_query` conserva la consulta codificada y la
  distinción entre una consulta ausente y una consulta vacía.
- `body_text` reemplaza el UTF-8 inválido. El campo `body` y `body_bytes`
  conservan los bytes, incluidos datos binarios.

`to_http_request(url)` usa la URL de destino suministrada y copia el
método, todas las cabeceras en orden de inserción y cualquier cuerpo binario no vacío.
Un cuerpo Weft vacío produce una petición HTTP con cuerpo ausente.

## `Handler` y middleware {#handler-and-middleware}

Un manejador recibe la petición por valor. Su tipo de error asociado debe
implementar `IntoResponse` y su valor predeterminado es `WeftError`.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Importa `Next`, `Middleware` y `catch_panic` desde `core.net.weft.handler`.
Un middleware puede devolver una respuesta de inmediato o pasar la petición a
`next.call(req).await`. Esto último consume la continuación. Una segunda llamada
sobre el mismo valor es un error de tipos.

- `Next.new` acepta una función asíncrona de `WeftRequest` a `Response`.
  Los valores capturados viajan con la continuación.
- `Next.from_handler(handler)` preserva una respuesta exitosa y convierte
  un error del manejador con `into_response()`.
- `catch_panic` espera una función asíncrona sin argumentos que devuelve un
  `Response`. Su resultado es `Result<Response, Text>`. Un pánico capturado transporta
  el mensaje del pánico. Quien llama elige el estado HTTP y el cuerpo de la respuesta.

## `FromRequest` — protocolo de extractor tipado {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Cada tipo extractor implementa `FromRequest`. El protocolo es
asíncrono: un extractor que lee el cuerpo puede esperar con `await` a que el búfer del cuerpo
se llene, y un extractor de contexto que consulta un servicio puede
realizar llamadas de E/S.

El tipo asociado `Rejection` debe implementar `IntoResponse`. Así es
como las peticiones mal formadas se convierten en respuestas HTTP sin
necesidad de código repetitivo en el autor del manejador: el framework ataja automáticamente
ante `Err(rejection)`.

## Extractores integrados {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn into_inner(self) -> T { self.value }
}
```

Se usa como tipo de argumento de manejador. Actualmente la monomorfización por T
(`path_text` / `path_int`) es la forma canónica; los argumentos de tipo explícitos
en el punto de llamada (`PathParam.parse<T>(...)`) esperan una
mejora del compilador.

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Misma forma, variante de cadena de consulta:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — cuerpo sin procesar {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Renombrado desde un nombre histórico más corto para evitar colisión con el
alias de la stdlib para `List<Byte>`. La tabla de variantes de generación de código está indexada
por nombre simple de tipo, de modo que dos tipos de la stdlib con el mismo nombre se
ocultarían mutuamente.

### `BodyText` — cuerpo UTF-8 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(&req.body) {
            Ok(t)  => Ok(BodyText { inner: t }),
            Err(_) => Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Valida UTF-8 en la frontera del framework. Los manejadores reciben `Text`
con decodificación garantizada.

### `Json<T>` — cuerpo JSON tipado {#json-typed-json-body}

Weft comprueba cada petición en este orden.

1. **Comprobación de Content-Type** — el valor predeterminado acepta `application/json` y
   `application/*+json`, incluido un tipo de medio con un parámetro `charset`.
   Una cabecera ausente produce `MissingContentType`. Otros tipos de medio producen
   `WrongContentType`.
2. **Límite de tamaño del cuerpo** — configurado por quien llama (por defecto 1 MiB). Excederlo
   devuelve `Err(PayloadTooLarge { len, cap })`.
3. **Validación UTF-8** — las secuencias inválidas devuelven
   `Err(InvalidUtf8 { offset })`.
4. **Análisis sintáctico** — `core.encoding.json.parse`. Los errores producen
   `Err(ParseError { json_err })`.
5. **Materialización dirigida por tipos** — `T.from_json(value, path)`
   mediante el protocolo `JsonDeserialize<T>`. Las violaciones de tipos de refinamiento
   emergen como `Err(RefinementViolation { reason, path })`.

Para una petición con cabecera `application/json` y cuerpo `73`, esperar con `await`
a `Json<Int>.from_request` produce un valor cuyo `into_inner()` devuelve `73`.
Con una cabecera `text/plain`, el mismo cuerpo produce `WrongContentType`.

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

La configuración predeterminada acepta `application/json` y `application/*+json`, exige una
cabecera content-type y limita el cuerpo a 1 MiB. Usa `with_max_body_bytes`
para establecer un límite distinto. Usa `relaxed_content_type()` cuando deba
aceptarse una cabecera ausente. Pasa la configuración por valor a `extract_json`. Sus
tres ajustes pueden copiarse y reutilizarse entre peticiones.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Implementación de `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft proporciona implementaciones para `Int`, `Float`, `Bool`, `Text`,
`List<T>` y `Maybe<T>`. Implementa el protocolo para un tipo de aplicación
para describir su representación JSON. La implementación es propietaria del árbol de entrada
y de la ruta usada para informar errores. Los elementos de arreglo reciben rutas
como `$[2]`.

Este tipo usa el decodificador de texto integrado. Una cadena JSON transfiere su texto
a la etiqueta. Una forma JSON distinta devuelve un error en la ruta de quien llama.

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — rechazo tipado {#jsonextracterror-typed-rejection}

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { actual: Text }
    | PayloadTooLarge { len: Int, cap: Int }
    | InvalidUtf8 { offset: Int }
    | ParseError { json_err: JsonError }
    | ShapeMismatch { reason: Text, path: Text }
    | RefinementViolation { reason: Text, path: Text };
```

Cada variante tiene un estado HTTP predeterminado:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (la petición se analizó
  estructuralmente, pero no satisfizo un predicado de refinamiento)

La distinción entre 400 y 422 importa: los clientes deben reintentar un 400 con una
estructura corregida, pero **no** un 422 con los mismos datos.

## Escritura de manejadores — forma típica {#handler-authoring-typical-shape}

```verum
async fn create_user(
    Json(input): Json<CreateUserInput>,    // extractor del cuerpo
    Ctx(db): Ctx<Database>,                // extractor de DI (cuando está conectado)
) -> Result<Json<User>, ApiError>
    using [Database]                       // requisito de contexto
{
    input.validate().map_err(ApiError.Validation)?;
    let id = db.save(input.into_user()).await
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    Ok(Json { inner: User { id, ..input.into_user() } })
}
```

El compilador hace el trabajo pesado:

- `Json<CreateUserInput>` — `from_request` ejecuta las cinco puertas.
- `Ctx<Database>` — búsqueda de contexto en la cadena `provide` activa.
- `using [Database]` — la capacidad `Database` fluye a través de la llamada.
- `Result<Json<User>, ApiError>` — el éxito se serializa como JSON; el error
  pasa por `IntoResponse for ApiError`.

Si olvidas `using [Database]` e intentas llamar a `db.save(...)`,
el compilador lo rechaza. Si `ApiError` no implementa
`IntoResponse`, el framework no puede construir la respuesta — también es
un error de compilación.

## `ClosureHandler<F>` — clausuras ad hoc como manejadores {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Útil para pruebas y prototipos rápidos. Los manejadores de producción deben
ser funciones con nombre para mayor trazabilidad.

## Comparación con frameworks convencionales {#comparison-with-mainstream-frameworks}

| Aspecto | Estilo axum convencional | Weft |
|---|---|---|
| Mecanismo de extractor | Trait `FromRequest` con magia de macros | Protocolo `FromRequest` más `meta fn` |
| Parámetros con tipos de refinamiento | Newtype en tiempo de ejecución | Cláusula `where` verificada por SMT |
| Errores tipados en `Json<T>` | Una variante `JsonRejection` | Siete variantes, 400 / 413 / 415 / 422 separados |
| 422 para violación de refinamiento | Manual | Automático |
| La firma del manejador deriva Service | Macro procedimental | `meta fn Weft.handler(...)` |
| Manejador tipado por efectos | Ninguno | `using [Database]` más propiedades |

## Documentación relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Enrutador](./router)
- [Rutas con tipos de refinamiento](./refined_routes)
- [Modelo de errores](./error)
