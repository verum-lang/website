---
sidebar_position: 2
title: "Handshake de TLS 1.3 (RFC 8446 §4)"
description: "Máquinas de estados tipados de handshake para cliente y servidor, disposiciones de mensajes, plegado del transcript y verificación de tickets de sesión."
status: partial
status_detail: "Las suites core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} y la suite paraguas tls13 pasan bajo el intérprete; core-tests/net/tls13/handshake/client_sm permanece sin verificar y la paridad con AOT nativo se sigue por separado."
locale: "es"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/es/docs/stdlib/net/tls/handshake"
---

# Handshake de TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` define los mensajes, códecs, hash de *transcript* y
máquinas de estados de cliente y servidor de un handshake de TLS 1.3. El cliente
consume cada mensaje de handshake decodificado mediante `ClientSm.on_handshake` y
devuelve el siguiente estado junto con un `StepOutput` (o un `TlsError`).

## Inicio rápido {#quick-start}

Construya y valide una entrada de identidad de clave precompartida (PSK) de TLS 1.3 para la reanudación de sesión:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Máquina de estados tipada {#typed-state-machine}

Cada variante de `ClientSm` contiene el estado exacto necesario para el siguiente
mensaje de handshake válido:

```verum
// Cada variante lleva el sufijo `Sm` para que las variantes del tipo suma no
// colisionen con los tipos registro de estado subyacentes.
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

- `ClientSm.start()` obtiene pares de claves efímeros de `LocalDhePool`. Las aplicaciones que proporcionan generación de claves personalizada pasan un `&mut dyn DhePool` a `start_with_key_pool`. `DheKeyPair.from_x25519_secret` deriva la mitad pública a partir de una clave privada nueva suministrada por quien llama.
- `ServerConfig.new` acepta una cadena de certificados DER comenzando por la hoja, un `Heap<dyn CertSigner>`, un `Heap<dyn DhePool>`, valores `NamedGroup` aceptados, preferencias ALPN y valores `CipherSuite`. Cada handshake extrae un `ServerHello.random` nuevo y solicita su propio par de claves efímero del fondo configurado.
- `ServerSm` consume un `ClientHello`, emite el vuelo del servidor (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`) y verifica el `Finished` del cliente antes de pasar a una sesión conectada.

:::note{title="Nota del intérprete para manejadores dinámicos CertSigner"}
El intérprete informa actualmente un error al liberar el último manejador en
propiedad de un `CertSigner` implementado dinámicamente.
:::

## Tabla de mensajes del handshake {#handshake-message-table}

| Código de tipo | Mensaje | Módulo | Sección RFC 8446 |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash` (resumen HRR sintético) | `handshake.transcript` | §4.4.1 |

Cada mensaje de handshake usa el envoltorio común de 4 bytes:

```text
[msg_type u8] [length u24] [body ...]
```

Los auxiliares con prefijo de longitud (`vec_u8`, `vec_u16`, `vec_u24` en
`handshake.codec`) reservan espacio de prefijo en el búfer de salida y rellenan
la longitud después de que retorne la clausura escritora síncrona; un cuerpo que
supere el ancho del prefijo devuelve `CodecError.Overflow`, y un escritor que
falle deja en el búfer los bytes ya escritos.

### Ofertas PSK y resolución SNI {#psk-offers-and-sni-resolution}

- **Ofertas PSK (`handshake.psk`)**: construya cada identidad mediante `PskIdentity.new(identity, age)` (1–65 535 bytes) y ensamble ofertas con `OfferedPsks.new(identities, binders)`. `encode_binders` emite longitudes de 1 byte para cada vinculador (*binder*) de 32–255 bytes. Las ofertas vacías, los vinculadores menores de 32 bytes o los conteos discordantes fallan con `CodecError.InvalidValue`.
- **Resolución SNI (`handshake.sni_resolver`)**: configure `ExactMatchResolver` con `with_exact(host, identity)`, `with_wildcard(pattern, identity)` (el patrón debe empezar por `*.`) y `with_default(identity)`, emparejando cadenas comenzando por la hoja con un firmante mediante `ServerIdentity.new(chain, signer)`. Los nombres de host exactos tienen precedencia sobre los comodines de etiqueta única, los cuales tienen precedencia sobre el predeterminado; los nombres sin coincidencia o ausentes producen `SniResolveError.NoMatch` o `SniResolveError.NoSniProvided`.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // compatibilidad con middleboxes (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Requisitos de compatibilidad con middleboxes rellenados por `ClientSm` y validados en `ServerHello` (`encode_client_hello` escribe los campos tal como se proporcionan):

- `legacy_version` es siempre `0x0303`; TLS 1.3 (`0x0304`) se negocia en la extensión `supported_versions`.
- `legacy_compression_methods` es siempre `[0x00]`.
- `legacy_session_id` es devuelto como eco por el servidor en `legacy_session_id_echo`.

## `ServerHello`, `HelloRetryRequest` y centinelas de degradación {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` y `HelloRetryRequest` comparten la misma disposición en el cable.
Un servidor señala un reintento estableciendo `ServerHello.random` al resumen
SHA-256 fijo de 32 bytes de `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Use `is_hello_retry_request(&server_hello)` para distinguir un HRR de un
`ServerHello` normal.

Según RFC 8446 §4.1.3, un servidor compatible con TLS 1.3 que negocia TLS 1.2 o
1.1 coloca un centinela de 8 bytes al final de `ServerHello.random`:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` detecta cualquiera de los centinelas y aborta con
`TlsError.ProtocolVersion`.

## Hash del transcript (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` acumula cada byte de mensaje de handshake desde `ClientHello1` en
adelante. `Transcript.snapshot()` devuelve un `List<Byte>` en propiedad de 32
bytes para `HashKind.Sha256` o 48 bytes para `HashKind.Sha384` sin mutar el
hasher en curso. Ante un `HelloRetryRequest`, `Transcript.reseed_for_hrr()`
reemplaza el hasher en curso por una nueva instancia sembrada con el entramado
sintético `message_hash`:

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## MAC de `Finished` (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` es el secreto de tráfico de handshake del escritor
(`client_handshake_traffic_secret` o `server_handshake_traffic_secret`). Ambas
máquinas de estados verifican la longitud exacta del resumen y comparan
`verify_data` en tiempo constante. Tras verificar el `Finished` del cliente,
`ServerSm` comparte la sesión negociada con su salida de finalización para que
los secretos de tráfico de aplicación sigan disponibles después de liberar la
máquina de estados.

## `Certificate` y `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

Tras procesar un mensaje `Certificate` del servidor,
`WaitCertVerify.received_certificate()` toma prestado el certificado hoja
analizado y `received_chain_der()` toma prestadas las entradas DER sin procesar
en orden de transmisión. La autenticación del par no está completa hasta que
`CertificateVerify`, la validación de cadena de confianza/nombre de host y
`Finished` tienen éxito; `StepOutput.is_connected()` informa cuándo se ha
completado el handshake.

Para codificar una cadena de servidor, pase entradas DER comenzando por la hoja a
`CertificateMessage.server_chain`, que emite un contexto de solicitud vacío y
extensiones vacías por entrada.

`CertificateVerify` firma:

```text
64 * 0x20 (ASCII space)
|| context_string
|| 0x00
|| Transcript-Hash(up to and including Certificate)
```

Las cadenas de contexto son `"TLS 1.3, server CertificateVerify"` (servidor a
cliente) y `"TLS 1.3, client CertificateVerify"` (cliente a servidor). Según
RFC 8446 §4.4.3, SHA-1 y RSA PKCS#1 v1.5 están prohibidos en
`CertificateVerify`; `SignatureScheme.is_valid_for_certificate_verify()` hace
cumplir esta regla.

## Vuelo completo de 1-RTT {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [grease extensions]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [optional ChangeCipherSpec middlebox compatibility]
-> Finished
-> (application data)

<- NewSessionTicket * N
```

## Mensajes posteriores al handshake y reanudación por ticket {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: rota las claves de tráfico de aplicación mediante `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` toman una marca de tiempo Unix sin signo (segundos) como argumento final, autentican la vigencia, la máscara de edad, el momento de emisión y el límite de datos tempranos dentro del ticket cifrado usando entropía fresca del SO (fallando de forma cerrada ante un fallo de entropía) y rechazan `lifetime_seconds > 604_800` (7 días) con `IssueError.Ticket(TicketError.MalformedTicket)` (una vigencia de `0` desactiva la reanudación).
- **Estado de reanudación del cliente (`handshake.resumption`)**: `client_session_from_nst` construye una `ClientSession` registrando el tiempo monotónico local de recepción; `offer_identity(now)` calcula la identidad opaca y la edad ofuscada del ticket.
- **Verificación de PSK en el servidor (`handshake.resume_verify`)**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` devuelve `Result<ResumedSession, ResumeVerifyError>`, exponiendo `selected_identity()` (índice basado en 0) y `early_data_limit()`. Una desviación de edad superior a 10 segundos permite la reanudación 1-RTT con un límite de datos tempranos de cero; solo el índice de identidad `0` puede recibir datos tempranos, y los servidores aún deben aplicar protección contra repeticiones (`core.net.tls13.handshake.zero_rtt_antireplay`). Las discrepancias de vinculador fallan con `ResumeVerifyError.BinderMismatch`, y se omiten los tickets caducados, con fecha futura o heredados sin autenticar.

## Véase también {#see-also}

- [Visión general de `core.net.tls13`](/es/docs/stdlib/net/tls/) — mapa de módulos y tabla de conformidad.
- [Extensiones (RFC 8446 §4.2)](/es/docs/stdlib/net/tls/extensions) — contextos portadores y formatos de transmisión.
- [Esquema de claves (RFC 8446 §7)](/es/docs/stdlib/net/tls/keyschedule) — cadena de derivación de secretos.
- [Capa de registro (RFC 8446 §5)](/es/docs/stdlib/net/tls/record-layer) — entramado AEAD y `HandshakeReassembler`.
