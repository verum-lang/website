---
sidebar_position: 2
title: "Tramas HTTP/3 (RFC 9114 §7)"
description: "Disposición en el cable de cada tipo de trama HTTP/3, reglas de legalidad por flujo, identificadores SETTINGS, prefijos de flujos unidireccionales y semántica de GOAWAY."
status: partial
status_detail: "Los códecs de tramas HTTP/3 y los auxiliares de tipos de flujo están implementados en core.net.h3.{frame, settings} y cuentan con cobertura parcial de pruebas de conformidad del intérprete en core-tests/net/h3/frame, core-tests/net/h3/settings y core-tests/net/h3; la paridad AOT nativa se sigue por separado."
locale: "es"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/es/docs/stdlib/net/http3/frames"
---

# Tramas HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Toda trama HTTP/3 comparte el formato en el cable de RFC 9114 §7.1:

```text
HTTP/3 Frame Format {
    Type (i),              // entero de longitud variable QUIC
    Length (i),            // entero de longitud variable QUIC: longitud de bytes de carga útil
    Frame Payload (..),
}
```

Las tramas viajan en tres categorías de flujos QUIC:

- **Flujo de control** — flujo unidireccional prefijado con el tipo de flujo `0x00`, abierto una vez por par; transporta `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` y `MAX_PUSH_ID`.
- **Flujos de petición / respuesta** — flujos bidireccionales iniciados por el cliente (ID `4 * N`); transportan `DATA`, `HEADERS` y (del servidor al cliente) `PUSH_PROMISE`.
- **Flujos *push*** — flujos unidireccionales iniciados por el servidor prefijados con el tipo de flujo `0x01` seguido de `push_id`; transportan `HEADERS` y `DATA`.

Los tipos de trama desconocidos en flujos de petición o de control se preservan como `H3Frame.ReservedFrame` y se ignoran según RFC 9114 §7.2.8 (incluidos los tipos GREASE `0x1F * N + 0x21`).

## Inicio rápido {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Prefijar un flujo de control con 0x00 seguido de una trama SETTINGS.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Decodificar el prefijo del flujo unidireccional y luego la trama SETTINGS.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Catálogo de tramas {#frame-catalogue}

| Tipo | Nombre | Control | Petición | Semántica |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Sí | Flujo de bytes del cuerpo |
| `0x01` | `HEADERS` | — | Sí | Sección de campos codificada con QPACK |
| `0x03` | `CANCEL_PUSH` | Sí | — | Rechazar un *push* del servidor (varint `push_id`) |
| `0x04` | `SETTINGS` | Sí | — | Lista de parámetros de pares varint `(id, value)` |
| `0x05` | `PUSH_PROMISE` | — | Sí | Anuncio de *push* del servidor (`push_id` + cabeceras) |
| `0x07` | `GOAWAY` | Sí | — | Apagado ordenado (`stream_id` o `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Sí | — | Elevar el tope de ID de *push* del servidor |
| otro | `ReservedFrame` | Sí | Sí | Trama de extensión o GREASE ignorada (RFC 9114 §7.2.8) |

`core.net.h3.frame` proporciona `encode_frame(&H3Frame, &mut List<Byte>)` y `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` sobre `H3Frame` (`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`). Los errores de decodificación informan `H3FrameError` (`Truncated`, `VarintFailure` o `InvalidValue(Text)`).

## Trama `SETTINGS` (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Identificadores registrados en `core.net.h3.frame` (los tres primeros se reexportan desde `core.net.h3`):

| ID | Constante | Predeterminado | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Sin especificar | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (desactivado) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (desactivado) | RFC 9297 |

`H3Settings.defaults()` omite `0x06`. Llama a `with_field_section_limit(n)` para anunciar un límite finito de tamaño de cabeceras sin comprimir (incluido `0`); los valores superiores a `2⁶² − 1` devuelven `H3Error.SettingOutOfRange`. `field_section_limit()` devuelve `Maybe.None` cuando se omite y `Maybe.Some(n)` cuando se suministra. Los identificadores desconocidos se preservan dentro de `H3Settings` (su campo `extras` es privado) y pueden inspeccionarse mediante `H3Settings.to_entries(&self)`.

Ejemplo de trama `SETTINGS` con `qpack_max_table_capacity = 4` y `max_field_section_size = 8`:

```text
[0x04]        // tipo SETTINGS
[0x04]        // longitud = 4 bytes
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Legalidad por flujo (§7.2) {#stream-legality-7-2}

| Trama | Flujo de control | Flujo de petición | Flujo *push* |
| --- | :---: | :---: | :---: |
| `DATA` | No | Sí | Sí |
| `HEADERS` | No | Sí | Sí |
| `CANCEL_PUSH` | Sí | No | No |
| `SETTINGS` | Solo primera trama | No | No |
| `PUSH_PROMISE` | No | Sí (servidor a cliente) | No |
| `GOAWAY` | Sí | No | No |
| `MAX_PUSH_ID` | Sí | No | No |
| `ReservedFrame` | Sí | Sí | Sí |

`H3Frame` expone `is_control_stream_legal(&self) -> Bool` e `is_request_stream_legal(&self) -> Bool`. Las tramas mal ubicadas producen `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, y las tramas `SETTINGS` duplicadas producen `H3Error.SettingsRepeat`; ambos se mapean al código de cable `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Prefijos de flujos unidireccionales (§6.2) {#unidirectional-stream-prefixes-6-2}

Cada par abre su flujo de control con el prefijo varint `0x00` seguido inmediatamente de `SETTINGS`:

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // trama SETTINGS
[tramas de control posteriores...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` en `core.net.h3.frame`) cubre:

- `0x00` — Flujo de control (`STREAM_TYPE_CONTROL`)
- `0x01` — Flujo *push* (`STREAM_TYPE_PUSH`, seguido del varint `push_id`)
- `0x02` — Flujo codificador QPACK
- `0x03` — Flujo decodificador QPACK

## `GOAWAY` (`0x07`) {#goaway-0x07}

Señal de apagado ordenado en el flujo de control que transporta un varint:

- **Servidor a cliente**: el último `stream_id` de petición iniciada por el cliente que procesará el servidor.
- **Cliente a servidor**: el último `push_id` que aceptará el cliente.

Los flujos más allá de ese umbral se rechazan con `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Véase también {#see-also}

- [Descripción general de `core.net.h3`](/es/docs/stdlib/net/http3/) — mapa de módulos y estado de conformidad.
- [QPACK](/es/docs/stdlib/net/http3/qpack) — codificación de secciones de campos dentro de `HEADERS` y `PUSH_PROMISE`.
- [Server push](/es/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` y `CANCEL_PUSH`.
