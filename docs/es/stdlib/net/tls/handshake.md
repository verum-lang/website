---
sidebar_position: 2
title: "Handshake de TLS 1.3 (RFC 8446 §4)"
description: "Máquinas de estados tipados de handshake para cliente y servidor, disposiciones de mensajes y plegado del transcript."
locale: "es"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/es/docs/stdlib/net/tls/handshake"
---

# Handshake de TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` define los mensajes y estados de un handshake de
TLS 1.3. El cliente consume cada mensaje de handshake decodificado mediante
`ClientSm.on_handshake` y devuelve el siguiente estado o un error de TLS.

## Máquina de estados tipada {#typed-state-machine}

El estado del cliente transporta los datos necesarios para el mensaje siguiente.

```verum
// Cada variante lleva el sufijo `Sm` — los nombres sin sufijo son los
// tipos registro de estado, y las variantes del tipo suma no deben colisionar con ellos.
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

`ClientSm.start()` obtiene pares de claves efímeros desde `LocalDhePool`.
Una aplicación con su propia fuente de claves efímeras puede pasar un `DhePool`
a `start_with_key_pool`. `DheKeyPair.from_x25519_secret` deriva la mitad
pública a partir de una clave privada nueva proporcionada por el llamador. El
cliente envía cada parte pública y conserva la mitad privada correspondiente
para `ServerHello`. Con X25519 seleccionado, el cliente QUIC puede emitir un
vuelo Initial que contiene el `ClientHello` de TLS, su valor aleatorio de 32
bytes y una parte pública X25519 de 32 bytes. Esta ruta se ejecuta en el
intérprete tanto desde código fuente como desde bytecode serializado.

`ServerConfig.new` recibe una cadena de certificados DER comenzando por el
certificado hoja (leaf-first), un `Heap<dyn CertSigner>`, un `Heap<dyn DhePool>`, los grupos
aceptados, las preferencias de ALPN y las suites de cifrado. Cada handshake
del servidor extrae un `ServerHello.random` nuevo. Las conexiones que utilizan
una política compartida usan el mismo firmante y solicitan al pool configurado
su propio par de claves efímero. El bloqueo sobre el pool cubre únicamente esa
solicitud.

`ServerSm` espera un `ClientHello`, produce su vuelo y verifica el `Finished`
del cliente antes de informar una sesión conectada.

## Tabla de mensajes del handshake {#handshake-message-table}

| Código de tipo | Mensaje | Módulo | KAT |
|:--------------:|---------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | mismo | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | mismo | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | mismo | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | mismo | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | mismo | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | mismo | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | mismo | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | mismo | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | mismo | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (sintético, §4.4.1) | mismo | [`derive_secret_label_bytes`](#references) |

Cada mensaje se codifica con un envoltorio común de 4 bytes:

```
[msg_type u8] [length u24] [body ...]
```

El recorrido completo codificación → decodificación se ejercita en
[`handshake_roundtrip`](#references) para las 10 variantes emitidas.

El codificador reserva la longitud en la salida y la rellena después de que el
cuerpo se complete con éxito. Un escritor que falla conserva los bytes que ya
ha añadido. Un cuerpo demasiado grande para su prefijo devuelve
`CodecError.Overflow`. Las funciones públicas `vec_u8`, `vec_u16` y `vec_u24`
requieren un escritor síncrono.

Para una oferta PSK, construya cada identidad con `PskIdentity.new(identity, age)`
y luego pase las identidades y sus binders correspondientes a `OfferedPsks.new`.
Ambos constructores devuelven `Result<..., CodecError>`. Una identidad contiene entre 1 y
65 535 bytes. `encode_binders` escribe un byte de longitud para cada binder de
entre 32 y 255 bytes. Una oferta vacía, un binder de menos de 32 bytes o un número distinto de
identidades y binders se rechaza con `CodecError.InvalidValue`.

Configure `ExactMatchResolver` de `core.net.tls13.handshake.sni_resolver` con
`with_exact(host, identity)`, `with_wildcard(pattern, identity)` y
`with_default(identity)`. Cada método devuelve el resolvedor configurado; un patrón
comodín debe comenzar con `*.` o `with_wildcard` deja el resolvedor sin cambios.
`ServerIdentity.new(chain, signer)` mantiene juntos la cadena de certificados
leaf-first y el backend de firma. Un host exacto tiene prioridad sobre un
comodín, que coincide con una etiqueta no vacía. El valor predeterminado cubre
nombres no emparejados o ausentes. Un resolvedor sin entrada coincidente ni
valor predeterminado devuelve `SniResolveError.NoMatch` o
`SniResolveError.NoSniProvided`.

Actualmente, el intérprete informa un error cuando libera el último manejador
en propiedad de un `CertSigner` implementado dinámicamente.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← compatibilidad con middleboxes (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Particularidades para atravesar middleboxes integradas en el codificador:

- `legacy_version` es siempre `0x0303`; la versión real va en la extensión
  `supported_versions`.
- `legacy_compression_methods` es siempre `[0x00]`.
- `legacy_session_id` es devuelto como eco por el servidor en su
  `legacy_session_id_echo`; un valor de 32 bytes es lo habitual.

## ServerHello y HelloRetryRequest {#serverhello-and-helloretryrequest}

`ServerHello` y HRR comparten la misma forma en el cable. El servidor indica
«reintento solicitado» estableciendo el campo `random` al hash SHA-256 fijo de
32 bytes de `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Detección en el cliente: comparación exacta por byte del `random` recibido
frente a `HRR_RANDOM`. Los servidores DEBEN emitir este valor exacto; véase
[`hrr_random_sentinel`](#references).

## Centinela de degradación (§4.1.3) {#downgrade-sentinel-4-1-3}

Un servidor compatible con TLS 1.3 obligado a negociar 1.2 debe establecer los
últimos 8 bytes de `ServerHello.random` a un centinela:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

Un cliente compatible con TLS 1.3 detecta cualquiera de los centinelas en un
`ServerHello` 1.2 y aborta con `TlsError.ProtocolVersion`. Véase
[`version_codepoints`](#references).

## Hash del transcript (§4.4.1) {#transcript-hash-4-4-1}

Un único hash acumulado registra cada byte de mensaje de handshake desde
`ClientHello1` hasta el punto actual. `Transcript.snapshot()` devuelve una
`List<Byte>` en propiedad de 32 bytes para SHA-256 o 48 bytes para SHA-384.
El `HashKind` de la suite de cifrado implementa `Clone`. Clonar el selector
preserva el algoritmo para su uso en el transcript y en el esquema de claves.
Los llamadores pueden conservar o modificar una instantánea mientras el
transcript acepta más mensajes. `HelloRetryRequest` reinicia la semilla del
transcript con un registro sintético `message_hash`.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` reemplaza el hasher activo por uno nuevo y le
alimenta el prefijo de 4 bytes + `Hash(CH1)`. Véase
[`transcript_surface`](#references).

## MAC de Finished (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` es el secreto de tráfico del *escritor* en la etapa actual
(`client_handshake_traffic_secret` para el `Finished` del cliente,
`server_handshake_traffic_secret` para el del servidor). El cuerpo del mensaje
de handshake `Finished` es exactamente `verify_data`, sin más enmarcado que el
envoltorio estándar de handshake de 4 bytes.

Ambas máquinas de estados de handshake comprueban que la MAC tenga la longitud
del hash negociado y comparan sus bytes en tiempo constante. Tras un `Finished`
válido del cliente, la máquina de estados del servidor y su salida de
finalización comparten la sesión negociada. La salida conserva los secretos de
tráfico de aplicación del cliente y del servidor después de que la máquina de
estados sea liberada.

Véanse [`finished_mac`](#references) y [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

Después de un mensaje `Certificate` del servidor,
`WaitCertVerify.received_certificate()` toma prestada la hoja analizada y
`received_chain_der()` toma prestadas las entradas DER originales en orden de
cable. En esta etapa el par ha presentado esos bytes. Autenticar al par aún
requiere `CertificateVerify`, comprobaciones de cadena de confianza y nombre
de host, y verificación de `Finished`. `StepOutput.is_connected()` informa si
un paso produjo una conexión establecida.

Para codificar un mensaje `Certificate` del servidor, pase las entradas DER en
su orden previsto a `CertificateMessage.server_chain`. El codificador emite un
contexto de solicitud vacío y listas de extensiones por entrada vacías.

La firma se calcula sobre:

```
64 × 0x20 (relleno de espacios)
|| context_string
|| 0x00
|| Transcript-Hash(hasta Certificate incluido)
```

Cadenas de contexto:

- `"TLS 1.3, server CertificateVerify"` (servidor → cliente)
- `"TLS 1.3, client CertificateVerify"` (cliente → servidor, mTLS)

El mensaje `CertificateVerify` transporta:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3 prohíbe SHA-1 y PKCS#1 v1.5 para `CertificateVerify`; solo son
elegibles los esquemas RSA-PSS, ECDSA-SHA2 y Ed25519/Ed448.
`SignatureScheme.is_valid_for_certificate_verify()` hace cumplir esta regla.

## Ida y vuelta de ClientHello → Finished {#clienthello-finished-round-trip}

Vuelo completo de 1-RTT (sin HRR, sin reanudación):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [extensiones grease]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [otras]
← Certificate
← CertificateVerify
← Finished

→ [ChangeCipherSpec ficticio opcional para middleboxes]
→ Finished
→ (datos de aplicación)

← NewSessionTicket × N   (el servidor puede retrasarlos)
```

El Apéndice A de RFC 8448 fija el transcript exacto por byte para este flujo —
véase [`rfc8448_simple_1rtt`](#references). El Apéndice B cubre la variante
reanudada / 0-RTT; el Apéndice C, la variante HRR.

## Post-handshake {#post-handshake}

- **KeyUpdate (§4.6.3):** solicita la rotación de claves; el par DEBERÍA
  responder con su propio `KeyUpdate`. Ambos lados derivan los secretos de
  tráfico de la siguiente generación mediante
  `HKDF-Expand-Label(current, "traffic upd", "", len)`. El teorema V2 descarga
  la obligación de monotonicidad (véase [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1):** el servidor emite material de reanudación
  vinculado al secreto maestro; puede portar la extensión `early_data` que
  anuncia `max_early_data_size` para 0-RTT.
- **CertificateRequest (§4.6.2):** autenticación mutua post-handshake — la
  extensión `post_handshake_auth` del cliente la habilita en el momento de
  `ClientHello`.

Las funciones `issue_post_handshake_ticket` e `issue_post_handshake_tickets` de
`core.net.tls13.handshake.ticket_issuer` reciben una marca de tiempo Unix sin
signo en segundos como argumento final. El servidor almacena esa marca de
tiempo dentro del ticket cifrado. Cada ticket utiliza aleatoriedad nueva del
SO para su ofuscador de antigüedad y su nonce. Ante un fallo de entropía del
SO, la emisión se detiene antes de poder devolver un ticket. El cliente registra
su hora local de recepción con un `Instant` monótono cuando crea una sesión.

`client_session_from_nst` crea una sesión de cliente a partir del
`NewSessionTicket` recibido. Llame a `offer_identity(now)` sobre esa sesión
para producir su identidad opaca y su antigüedad enmascarada actual. El emisor
autentica el tiempo de vida, la máscara de antigüedad, el instante de emisión y
el límite de datos tempranos dentro del ticket cifrado. El tiempo de vida
máximo es de siete días. Un tiempo de vida de cero desactiva la reanudación.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` devuelve
`Result<ResumedSession, ResumeVerifyError>`, donde `selected_identity()` indica
el índice de identidad seleccionado (basado en 0) y `early_data_limit()` indica
el límite en bytes de datos tempranos. Una diferencia de antigüedad superior a
diez segundos permite la reanudación en 1-RTT con un límite de datos tempranos
de cero. Solo la primera identidad ofrecida puede recibir datos tempranos. El
servidor sigue necesitando la protección anti-repetición de su despliegue antes
de aceptar 0-RTT. Un binder que no coincida en un ticket seleccionado hace
fallar el handshake con `ResumeVerifyError.BinderMismatch`. El verificador
omite los tickets caducados, los tiempos de emisión futuros y los formatos de
ticket antiguos que no portan un tiempo de vida autenticado.

## Referencias {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
