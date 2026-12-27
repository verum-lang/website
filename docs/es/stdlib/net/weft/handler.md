---
sidebar_position: 3
title: "Manejador y extractores FromRequest"
description: "WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest y extractores integrados, incluidos PathParam<T>, QueryParam<T>, BodyBytes, BodyText y Json<T>."
locale: "es"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/es/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, Next afín, catch_panic, FromRequest y los extractores Json<T> están implementados en core.net.weft.{handler, json_extractor}; no existe una fila de conformidad dedicada por submódulo en INVENTORY.md."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

La capa de manejadores define el registro de petición del lado del servidor,
los protocolos `Handler` y `Middleware`, y los extractores tipados de peticiones.

Fuentes: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Inicio rápido {#quick-start}

Construya un `WeftRequest` en memoria e inspeccione sus parámetros de consulta decodificados por porcentaje y sus auxiliares de cuerpo UTF-8:

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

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
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // decodificado por porcentaje
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 con reemplazo por pérdida
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // para proxy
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
`Next` se declara como `public type affine Next`, por lo que un middleware puede
devolver una respuesta de inmediato o pasar la petición a `next.call(req).await`.
Llamar a `next.call(req).await` consume la continuación; una segunda llamada sobre
el mismo valor es un error de tipos.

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

Los extractores de cuerpo (`BodyBytes`, `BodyText`, `Json<T>`) implementan `FromRequest`.
El protocolo es asíncrono para que los extractores puedan esperar con `await`
el procesamiento asíncrono del cuerpo o consultas a servicios.

Los tipos de rechazo integrados se convierten directamente en respuestas HTTP:
`ExtractRejection` implementa `IntoResponse` y `JsonExtractError`
proporciona `into_response(self) -> Response`. Los manejadores invocan `from_request`
(o una función auxiliar con nombre) sobre la petición y convierten `Result.Err(rej)`
mediante `rej.into_response()`.

## Extractores integrados {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Extrae capturas de ruta con nombre mediante las funciones auxiliares tipadas
`path_text` y `path_int`. Para capturas de ruta comprobadas con predicados, consulta
[Rutas con tipos de refinamiento](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Los parámetros de cadena de consulta usan `QueryParam<T>` (con `new` e `into_inner`)
y las funciones auxiliares correspondientes:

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

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Clona el cuerpo sin procesar de la petición sin validación UTF-8. Usa `into_inner`,
`as_slice` o `len` para inspeccionar los bytes extraídos.

### `BodyText` — cuerpo UTF-8 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Valida UTF-8 en la frontera de extracción. Los manejadores reciben `Text` válido,
accesible mediante `into_inner()` o `as_str()`.

### `Json<T>` — cuerpo JSON tipado {#json-typed-json-body}

Weft comprueba cada petición en este orden.

1. **Comprobación de Content-Type** — el valor predeterminado acepta `application/json` y
   `application/*+json`, incluido un tipo de medio con un parámetro `charset`.
   Una cabecera ausente produce `MissingContentType`. Otros tipos de medio producen
   `WrongContentType`.
2. **Límite de tamaño del cuerpo** — configurado por quien llama (por defecto 1 MiB). Excederlo
   devuelve `Result.Err(PayloadTooLarge { len, cap })`.
3. **Validación UTF-8** — las secuencias inválidas devuelven
   `Result.Err(InvalidUtf8 { offset })`.
4. **Análisis sintáctico** — `core.encoding.json.parse`. Los errores producen
   `Result.Err(ParseError { json_err })`.
5. **Materialización dirigida por tipos** — `T.from_json(value, path)`
   mediante el protocolo `JsonDeserialize<T>`. Las violaciones de tipos de refinamiento
   emergen como `Result.Err(RefinementViolation { reason, path })`.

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
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

La configuración predeterminada acepta `application/json` y `application/*+json`, exige una
cabecera content-type y limita el cuerpo a 1 MiB. Usa `with_max_body_bytes`
para establecer un límite distinto. Usa `relaxed_content_type()` cuando deba
aceptarse una cabecera ausente. Pasa la configuración por valor a
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Como
`JsonExtractorConfig` deriva `Clone` y `Copy`, sus ajustes pueden
reutilizarse entre peticiones.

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

Todos los campos de carga útil de las variantes de `JsonExtractError` son `public`,
por lo que los llamadores externos pueden hacer coincidencia de patrones e
inspeccionar los diagnósticos directamente. `JsonExtractError` implementa
`Display`, `Debug`, `PartialEq` y `Eq`:

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response` convierte cada variante en una
respuesta `text/plain; charset=utf-8` con su estado HTTP predeterminado:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (la petición se analizó
  estructuralmente, pero no satisfizo un predicado de refinamiento)

La distinción entre 400 y 422 importa: los clientes deben reintentar un 400 con una
estructura corregida, pero **no** un 422 con los mismos datos.

## Escritura de manejadores — forma típica {#handler-authoring-typical-shape}

Implementa `Handler` en un tipo manejador, ejecuta los extractores dentro de `handle`
y convierte cualquier rechazo en una respuesta HTTP `Response`:

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

Dado que `Handler.Error` tiene la restricción `IntoResponse`, un manejador puede
usar el valor predeterminado `WeftError` o definir un tipo de error de dominio que implemente
`IntoResponse`. Los enrutadores y `Next.from_handler` convierten los errores devueltos en
la frontera HTTP mediante `into_response()`.

## `ClosureHandler<F>` — clausuras ad hoc como manejadores {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Útil para pruebas y prototipos rápidos cuando el cuerpo del manejador es síncrono.
Los manejadores de producción deben implementar `Handler` directamente en tipos con nombre
para cuerpos asíncronos, tipos de error personalizados y trazabilidad.

## Comparación con frameworks convencionales {#comparison-with-mainstream-frameworks}

| Aspecto | Estilo axum convencional | Weft |
|---|---|---|
| Mecanismo de extractor | Trait `FromRequest` con implementaciones de manejadores por tuplas | Protocolo `FromRequest` (`BodyBytes`, `BodyText`, `Json<T>`) más auxiliares con nombre (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Parámetros con tipos de refinamiento | Envoltorios newtype personalizados | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) y `JsonExtractError.RefinementViolation` |
| Errores tipados en `Json<T>` | Enumeración única de rechazo | Siete variantes con asignaciones de estado 400 / 413 / 415 / 422 diferenciadas |
| 422 para violación de refinamiento | Asignación de estado manual | Integrado en `JsonExtractError.into_response()` |
| Continuación de middleware | Envoltorio de función / estructura `Next` | Tipo afín `Next` que garantiza un único consumo |
| Inyección de dependencias | Envoltorios extractores (`State<T>`, `Extension<T>`) | Cláusulas de contexto explícitas `using [...]` en funciones de Verum |

## Documentación relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Enrutador](./router)
- [Rutas con tipos de refinamiento](./refined_routes)
- [Modelo de errores](./error)
