---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Implementación en Verum puro de RFC 8446 + RFC 8449 + RFC 8879 con fases de handshake tipadas, transcripts demostrados por refinamiento e invariantes de sesión verificados por SMT."
locale: "es"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "fb7f6e44c9f61070"
slug: "/es/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Una implementación de TLS 1.3 en Verum puro que respalda la fachada de flujos
de alto nivel [`core.net.tls`](/es/docs/stdlib/net#tls-transport)
(`TlsStream`, `TlsConfig` y `SystemCerts` con carga de `SSL_CERT_FILE` y
paquetes de CA de la plataforma) mediante una canalización totalmente tipada
y verificada con refinamientos. El módulo sigue estas especificaciones:

| Especificación | Título | Alcance |
|----------------|--------|---------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Capa de registro, handshake, esquema de claves, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Cobertura de KAT a nivel de byte |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Extensión `max_fragment_length` |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | Interoperabilidad con compresión brotli / zstd |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitiva del esquema de claves |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | Semántica de datos tempranos en DTLS 1.3 | Referenciada cruzadamente por QUIC 0-RTT |

El diseño de TLS 1.3 en Verum presenta dos apartamientos deliberados respecto a
las implementaciones espejo del formato en cable:

1. **Fases de handshake tipadas** — el valor de sesión transporta su estado de
   handshake como un parámetro de tipo. Pasar de `Handshaking` a `Established`
   es una transición de tipo, no una comprobación en tiempo de ejecución.
2. **Hash del transcript como parámetro dependiente** — cada mensaje de
   handshake está indexado por el hash de prefijo al que debe añadirse, de modo
   que los errores de desajuste de transcript (p. ej., al estilo Lucky-13) son
   errores en tiempo de compilación y no abortos de protocolo en tiempo de
   ejecución.

## Mapa de módulos {#module-map}

| Responsabilidad | Módulo | Tipos clave |
|-----------------|--------|-------------|
| Capa de registro | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Esquema de claves | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| Controlador de handshake | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Sesión tipada | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Suites de cifrado | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Grupos nombrados | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| Esquemas de firma | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Extensiones | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Alertas | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / reanudación | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| Autenticación post-handshake | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, disparador de CertificateRequest |
| Anti-repetición | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, filtro de Bloom + registro de impactos |
| Descarga a kTLS | `core.net.tls13.record.ktls` | Capa de registro descargada al kernel de Linux 5.x |

## Flujo de sesión tipada {#typed-session-flow}

Construya una configuración de cliente con un almacén de confianza de
aplicación, un valor CSPRNG nuevo de 32 bytes para `ClientHello.random`, y los
grupos, suites de cifrado, esquemas de firma y protocolos ALPN a ofrecer.

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` inicia el handshake y devuelve la sesión en handshake
junto con sus bytes salientes de `ClientHello`. Pase un mensaje de handshake
decodificado a `progress`. Llame a `take_pending()` sobre la sesión devuelta
tanto por `Progress.Continue` como por `Progress.Done`. Transfiere una sola vez
los mensajes de handshake en cola. El vuelo final del cliente incluye
`Finished`. La capa de registro debe proteger ese mensaje con la clave de
tráfico de handshake del cliente antes de enviar datos de aplicación.
[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Un cliente o servidor establecido expone `write` y `recv`.
`TlsServer<Closed>.connected_summary()` presta el resumen de la negociación
durante el tiempo de vida del servidor cerrado. Tanto la derivación de clave
compartida X25519 (`verum.x25519.scalar_mult`) como la firma y verificación
Ed25519 (`core.security.ecc.ed25519`) se ejecutan sin bibliotecas externas de
criptografía en C.

## Esquema de claves (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

El esquema de claves es una cadena HKDF lineal. Cada derivación es una función
separada, de modo que etiquetar erróneamente un secreto (p. ej., derivar el
secreto `c hs traffic` a partir de `server_handshake_secret`) es detectado por
el sistema de tipos:

```text
zero_salt                        PSK (o cero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

Los tres puntos de entrada (`early_secret`, `handshake_secret`,
`master_secret`) son tipos distintos; `derive_secret` es paramétrico a nivel de
módulo sobre el hash (`Sha256`, `Sha384`).

## Contratos de refinamiento (V1–V9) {#refinement-contracts-v1-v9}

Invariantes codificados a nivel de tipos y descargados por `verum verify`:

| # | Invariante | Módulo |
|---|------------|--------|
| V1 | Secuencia de registro monótona (por dirección) | `record` |
| V2 | Nonce AEAD = IV estático XOR contador de secuencia (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` distinto + no vacío | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` coincide con el tipo de hash (invariante de tupla TLS 1.3) | `cipher_suite` |
| V5 | El hash del transcript se extiende de forma monótona | `handshake.transcript` |
| V6 | `CertificateRequest` de autenticación post-handshake permitido en 0 o más posiciones | `handshake.post_handshake_auth` |
| V7 | La ventana anti-repetición `(psk_id, hash de ClientHello)` nunca se encoge | `handshake.zero_rtt_antireplay` |
| V8 | Los niveles de alerta (`Warning`/`Fatal`) agotan el enum de descripciones | `alert` |
| V9 | Límites de actualización de claves ≥ límite de confidencialidad | compartido con `key_update` de QUIC |

Cada invariante cuenta con un archivo de teorema bajo
`vcs/specs/L2-standard/net/tls13/`. Las demostraciones dependen de que HKDF esté
axiomatizado frente a su especificación RFC 5869 (visible mediante
`verum audit --framework-axioms`).

## 0-RTT / reanudación {#0-rtt-resumption}

Un servidor puede enviar un `NewSessionTicket` después de recibir el `Finished`
del cliente. En un cliente establecido, `recv` pone a disposición el último
evento post-handshake mediante `last_post_handshake()`. Cuando ese evento es
`NewSession(ticket)`, el llamador es propietario del ticket. Tómelo antes de
procesar el siguiente mensaje post-handshake o cerrar la sesión. `close` borra
este evento. [RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` inicia un handshake nuevo. Presentar un ticket guardado
y enviar datos tempranos de aplicación requieren un constructor de cliente
reanudado, que la API pública no proporciona.

El servidor debe hacer cumplir la protección anti-repetición.
`zero_rtt_antireplay` ofrece dos estrategias — tickets de un solo uso
(inutilizados en el primer uso) y deduplicación mediante filtro de Bloom sobre
`(psk_id, hash de ClientHello)` — según RFC 8446 §8.

## Autenticación post-handshake (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` permite que el servidor emita un
`CertificateRequest` en cualquier momento una vez completado el handshake. La
sesión tipada transporta un parámetro fantasma `HasClientAuth` que cambia de
estado en cuanto el cliente envía su mensaje `Certificate` post-handshake, de
modo que la capa de aplicación puede afirmar `client.is_authenticated()` en un
contexto con tipos de refinamiento.

## Descarga a kTLS {#ktls-offload}

`core.net.tls13.record.ktls` expone una capa de registro descargada al kernel
de Linux 5.x: una vez completado el handshake, `TlsClient<Established>` puede
entregar sus claves de tráfico al kernel mediante `setsockopt(TLS_TX)` /
`setsockopt(TLS_RX)`. Las operaciones `write`/`read` posteriores pasan entonces
a través de E/S normal de `TcpStream` — el kernel aplica AEAD. Esto ahorra una
copia en el plano de datos sin debilitar las garantías de la máquina de estados
de TLS 1.3 (el handshake, la actualización de claves, las alertas y la
autenticación post-handshake permanecen todos en Verum).

## Pruebas {#testing}

- Trazas RFC 8448 a nivel de byte:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- Las pruebas de alertas ejercitan cada descripción de alerta en ambos niveles.
- Las pruebas unitarias de la caché anti-repetición simulan filtros de Bloom de
  10⁶ entradas y verifican la tasa de falsos positivos.

## Páginas de análisis detallado {#deep-dive-pages}

- [Máquina de estados del handshake (RFC 8446 §4)](/es/docs/stdlib/net/tls/handshake) —
  progresión de cliente y servidor con estados tipados, los 10 mensajes de
  handshake, plegado del hash del transcript + reinicio de semilla HRR, MAC de
  Finished, contexto de CertificateVerify.
- [Extensiones (RFC 8446 §4.2)](/es/docs/stdlib/net/tls/extensions) — catálogo
  completo con disposición en el cable: SNI, ALPN, key_share,
  supported_versions, PSK, early_data, signature_algorithms(_cert), cookie,
  status_request, record_size_limit, quic_transport_parameters.
- [Esquema de claves (RFC 8446 §7)](/es/docs/stdlib/net/tls/keyschedule) —
  HKDF-Expand-Label, Derive-Secret, la cadena early → handshake → master,
  teoremas V1/V2.
- [Capa de registro (RFC 8446 §5)](/es/docs/stdlib/net/tls/record-layer) —
  cabecera externa TLSPlaintext, TLSInnerPlaintext, sellado/apertura AEAD,
  construcción de nonces, monotonicidad V8.

## Véase también {#see-also}

- [`core.net.quic`](/es/docs/stdlib/net/quic/) — QUIC consume
  `tls13.handshake` mediante tramas CRYPTO; se reutiliza la superficie
  `session`.
- [`core.net.h3`](/es/docs/stdlib/net/http3/) — HTTP/3 negociado por ALPN se
  asienta encima.
- [`core.security`](/es/docs/stdlib/security/overview) — validación de cadenas
  de certificados (`TrustStore.verify(...)`) y las primitivas de cifrado /
  AEAD / KDF que consume el esquema de claves.

## Estado {#status}

Se entrega la ruta completa de handshake (1-RTT + 0-RTT) + reanudación + HRR.
La autenticación post-handshake del lado del servidor está conectada; la
protección anti-repetición se entrega como dos estrategias independientes
(filtro de Bloom + reloj monótono).

La conformidad L2 no pasa sobre todo el módulo. Consulte las auditorías por
módulo y el inventario de conformidad para la superficie probada; no se afirma
aquí ninguna tasa de aprobación global del módulo.

La brecha **no** está en el código del protocolo TLS: todos los módulos de
implementación pasan el chequeo de tipos de forma independiente, los teoremas
V1 / V2 / V8 siguen descargándose a través de la capa SMT y los vectores de
referencia RFC 8448 (`rfc8448_simple_1rtt`, `rfc8448_hrr_appendix_c`,
`rfc8448_resumed_appendix_b`) calculan los secretos intermedios correctos
cuando se ejecutan como scripts independientes.

Los 33 fallos se agrupan en los mismos cuatro problemas de resolución de
símbolos entre cogs descritos en la sección de estado de QUIC:

1. `mount X.{TEXT_CONST}` desde un submódulo de estilo `mod.vr` no enlaza la
   constante — afecta a las constantes de etiqueta por etapa de handshake
   (`LABEL_CLIENT_IN`, `LABEL_QUIC_KEY`, `LABEL_FINISHED`, etc.).
2. Indexación por nombre simple de nombres de variantes — afecta a los
   constructores de etiquetas de extensión que comparten nombres entre
   `tls13.extension` y `tls13.handshake.messages`.
3. Nombres de tipo obsoletos — unos pocos archivos KAT hacen referencia a tipos
   anteriores a su renombrado.
4. Argumentos de tipo explícitos en el sitio de llamada — afecta a ayudantes
   genéricos que toman `T` y necesitan llamar a `T.from_bytes(...)`.

Cuando estos problemas del compilador se cierren, la suite de TLS volverá a la
franja del 100 % sobre el mismo corpus de pruebas.

La auditoría (disciplina en tiempo constante en la comparación de secretos,
puesta a cero al liberar bytes secretos, prevención de degradación, RNG seguro,
protección contra repetición de 0-RTT, robustez ante entradas malformadas y
superficie DoS) está documentada por separado y tiene sus seis elementos bajo
seguimiento cerrados.
