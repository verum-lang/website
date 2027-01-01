---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Implementación en Verum puro de RFC 8446, RFC 8449 y RFC 8879 con fases de handshake tipadas, esquema de claves HKDF lineal y primitivas X25519/Ed25519 en Verum puro."
status: partial
status_detail: "Los submódulos de puntos de código (alert, cipher_suite, named_group, sig_scheme, version) son estables bajo el intérprete; la suite paraguas tls13 y las suites cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} y session.state cuentan con cobertura parcial bajo el intérprete; la paridad con AOT nativo requiere validación por separado."
locale: "es"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/es/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` es el motor de protocolo TLS 1.3 en Verum puro (**Anillo 5 — domain** en `core/rings.toml`). Respalda la fachada de flujos de alto nivel [`core.net.tls`](/es/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` y `SystemCerts` con carga de `SSL_CERT_FILE` y paquetes de CA de la plataforma) sin requerir bibliotecas TLS externas en C.

## Elegir una capa de TLS 1.3 {#choosing-a-tls13-layer}

| Necesidad | Módulo(s) | Tipos principales y puntos de entrada |
| --- | --- | --- |
| Sockets TLS de cliente/servidor de alto nivel con CAs raíz del sistema | [`core.net.tls`](/es/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Sesiones tipadas *sans-I/O* de cliente/servidor (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Máquinas de estados del handshake RFC 8446 directas, extensiones y enrutamiento SNI | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Esquema de claves HKDF lineal y hash de la transcripción | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Protección de registros, entramado y negociación de cifrado, grupo y firma | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| Datos tempranos 0-RTT, tickets de sesión y protección antirrepetición | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Inicio rápido {#quick-start}

Negocie un conjunto de cifrado TLS 1.3 y valide la capacidad de firma Ed25519 sin abrir un *socket* de red:

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## Alineación con especificaciones {#specification-alignment}

| Especificación | Título | Alcance |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Capa de registro, máquinas de estados del handshake, esquema de claves HKDF, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Alineación con trazas de red |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Extensión `record_size_limit` |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Auxiliares de extensibilidad *grease* |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | Extensión `compress_certificate` y mensajes de certificado comprimidos |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitiva de derivación del esquema de claves |

TLS 1.3 en Verum hace énfasis en dos propiedades estructurales:

1. **Fases de sesión y handshake tipadas** — `TlsClient<Phase>` y `TlsServer<Phase>` portan su fase de ciclo de vida (`Handshaking`, `Established`, `Closed`) a nivel de tipos, y `ClientSm` / `ServerSm` codifican cada paso del handshake de RFC 8446 como una variante de estado explícita.
2. **Esquema de claves por etapas y transcripción monótona** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` y `TrafficSecret` son tipos distintos que consumen instantáneas de `Transcript`, evitando el uso indebido de secretos entre etapas.

## Mapa de módulos {#module-map}

| Área | Módulo | Tipos y funciones clave |
| --- | --- | --- |
| Capa de registro | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Esquema de claves | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Máquinas de estados del handshake | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (alias de `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Sesiones tipadas | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Conjuntos de cifrado | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Grupos con nombre | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Esquemas de firma | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Extensiones | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Alertas y errores | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT y reanudación | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Antirrepetición | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| Enrutamiento SNI | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Compresión de certificados | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` y auxiliares de puntos de código RFC 8701 |

## Flujo de sesión tipada {#typed-session-flow}

Construya una configuración de cliente con un `TrustStore` de aplicación, un valor fresco de 32 bytes del CSPRNG para `ClientHello.random`, y los grupos con nombre, conjuntos de cifrado, esquemas de firma y protocolos ALPN ofrecidos:

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` inicia el handshake y devuelve `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` que transporta los bytes salientes del handshake `ClientHello`. Entregue cada mensaje de handshake decodificado del par a `progress(self, &inbound) -> Result<Progress, TlsError>` (consumiendo el manejador actual). Llame a `take_pending()` sobre la sesión devuelta dentro de `Progress.Continue` o `Progress.Done` para vaciar una sola vez los bytes salientes encolados; el último vuelo del cliente transporta `Finished`, que la capa de registro protege bajo la clave de tráfico de handshake del cliente antes de enviar datos de aplicación ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

Un `TlsClient<Established>` o `TlsServer<Established>` establecido expone `write(&mut self, data: &[Byte])` y `recv(&mut self, wire: &[Byte])`. `TlsServer<Closed>.connected_summary()` toma prestado el resumen de negociación durante el tiempo de vida del servidor cerrado. Tanto el intercambio de claves X25519 como la firma/verificación Ed25519 (`core.security.ecc.ed25519`) se ejecutan en Verum puro sin bibliotecas criptográficas externas en C.

## Esquema de claves (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

El esquema de claves es una cadena lineal HKDF con tipos distintos para cada etapa de modo que la confusión de secretos entre etapas se rechace en tiempo de compilación:

```text
zero_salt                        PSK (o cero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`, `HandshakeSecret`, `MasterSecret` y `TrafficSecret` residen en `core.net.tls13.keyschedule.schedule` y admiten tanto `HashKind.Sha256` como `HashKind.Sha384`.

## Invariantes del protocolo {#protocol-invariants}

La arquitectura del módulo impone estos invariantes fundamentales de RFC 8446 a través de sus tipos y códecs:

| Invariante | Aplicado en |
| --- | --- |
| El contador de secuencia AEAD por dirección aumenta monótonamente y falla cerrado en el desbordamiento de `UInt64` | `core.net.tls13.record.aead` (`AeadState`) |
| El nonce AEAD por registro equivale al IV estático de 12 bytes XOR el contador de secuencia big-endian de 64 bits (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` es distinto y no vacío; SHA-1 y RSA PKCS#1 v1.5 se rechazan para `CertificateVerify` | `core.net.tls13.sig_scheme` |
| Cada `CipherSuite` se asigna limpiamente a su par `(AeadKind, HashKind)` de RFC 8446 | `core.net.tls13.cipher_suite` |
| `Transcript` se extiende monótonamente y se resiembra mediante `message_hash` sintético en HelloRetryRequest (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Los centinelas de degradación (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) abortan handshakes degradados (§4.1.3) | `core.net.tls13.version` y `client_sm` |
| El filtro de Bloom rotativo de dos cubetas `ReplayCache` cubre toda la ventana de frescura con solapamiento de gracia (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Verificación MAC en tiempo constante para `Finished` y vinculadores PSK | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Manejo de búferes secretos"}
`SecretBytes` envuelve `List<Byte>` como un portador tipado de secretos; el compilador aún no emite puesta a cero automática al liberar (*drop*), por lo que los llamadores con requisitos estrictos de borrado de memoria deben sobrescribir explícitamente los búferes sensibles antes de descartarlos.
:::

## 0-RTT y reanudación de sesión {#0-rtt-and-session-resumption}

Tras recibir el `Finished` del cliente, un servidor puede emitir uno o más mensajes `NewSessionTicket` mediante `core.net.tls13.handshake.ticket_issuer`. En un cliente establecido, `recv` expone el último evento post-handshake mediante `last_post_handshake()`. Cuando devuelve `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`, tome propiedad del ticket antes de procesar el siguiente mensaje post-handshake o llamar a `close()` (lo cual transiciona a `TlsClient<Closed>`, donde `last_post_handshake()` ya no está expuesto).

`TlsClient.new(config)` inicia siempre un handshake fresco de 1-RTT; todavía no se expone en `TlsClient` un constructor público de cliente reanudado que presente un ticket guardado y envíe datos de aplicación tempranos. La verificación de PSK en el lado del servidor (`core.net.tls13.handshake.resume_verify.verify_offered_psks`) y la antirrepetición 0-RTT (filtros de Bloom rotativos `ReplayCache` y seguimiento de tickets de un solo uso) están disponibles como componentes sans-I/O.

## Autenticación post-handshake y descarga kTLS {#post-handshake-authentication-ktls-offload}

- **Autenticación post-handshake (RFC 8446 §4.6.2)**: `core.net.tls13.handshake.extension` modela la extensión de red `Extension.PostHandshakeAuthExt` (ID 49) y `core.net.tls13.handshake.messages` codifica/decodifica `CertificateRequest` (tipo 13). La reautenticación automática del cliente post-handshake no está conectada en `TlsClient`/`TlsServer`.
- **Descarga Kernel TLS (kTLS)**: kTLS se expone en el envoltorio de flujos [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/es/docs/stdlib/net#tls-transport) en lugar de dentro de `core.net.tls13.record`. Una vez que el handshake TLS 1.3 finaliza en un socket Linux, `enable_ktls` instala las claves de tráfico negociadas en el socket del núcleo para que las lecturas y escrituras posteriores descarguen AEAD al núcleo mientras mantienen la lógica de handshake, actualización de claves y alertas en Verum.

## Páginas en profundidad {#deep-dive-pages}

- [Máquina de estados del handshake (RFC 8446 §4)](/es/docs/stdlib/net/tls/handshake) — progresión de `ClientSm` / `ServerSm`, mensajes de handshake, plegado de transcripción, resiembra HRR, MAC de `Finished`, `CertificateVerify` y verificación de tickets de reanudación.
- [Extensiones (RFC 8446 §4.2)](/es/docs/stdlib/net/tls/extensions) — catálogo de extensiones con disposición en red, contextos portadores, GREASE, PSK, datos tempranos y parámetros de transporte QUIC.
- [Esquema de claves (RFC 8446 §7)](/es/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, derivación temprana/de handshake/maestra, claves de tráfico y rotación `KeyUpdate`.
- [Capa de registro (RFC 8446 §5)](/es/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, relleno de texto plano interno, sellado/apertura `AeadState`, construcción de nonce y `HandshakeReassembler`.

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.net.tls13` (paraguas) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` y `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## Véase también {#see-also}

- [`core.net.tls`](/es/docs/stdlib/net#tls-transport) — `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` y `enable_ktls` de alto nivel.
- [`core.net.quic`](/es/docs/stdlib/net/quic/) — QUIC transporta `core.net.tls13.handshake` dentro de tramas `CRYPTO`.
- [`core.net.h3`](/es/docs/stdlib/net/http3/) — HTTP/3 negociado por ALPN en capas sobre QUIC.
- [`core.security`](/es/docs/stdlib/security/overview) — `TrustStore.verify` X.509, AEADs, curvas y primitivas HKDF.
