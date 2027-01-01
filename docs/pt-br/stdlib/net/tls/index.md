---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Implementação em Verum puro das RFC 8446, RFC 8449 e RFC 8879 com fases de handshake tipadas, cronograma linear de chaves HKDF e primitivas X25519/Ed25519 em Verum puro."
status: partial
status_detail: "Submódulos de codepoints (alert, cipher_suite, named_group, sig_scheme, version) são stable sob o interpretador; as suítes guarda-chuva tls13, cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} e session.state possuem cobertura parcial do interpretador; a paridade com AOT nativo requer validação separada."
locale: "pt-br"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/pt-br/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` é o motor de protocolo TLS 1.3 em Verum puro (**Ring 5 — domain** em `core/rings.toml`). Ele sustenta a fachada de fluxos de alto nível [`core.net.tls`](/pt-br/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` e `SystemCerts` com `SSL_CERT_FILE` e carregamento de pacote de CAs da plataforma) sem exigir bibliotecas C externas de TLS.

## Escolhendo uma camada TLS 1.3 {#choosing-a-tls13-layer}

| Necessidade | Módulo(s) | Tipos e pontos de entrada principais |
| --- | --- | --- |
| Sockets TLS cliente/servidor de alto nível com CAs raiz do sistema | [`core.net.tls`](/pt-br/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Sessões cliente/servidor sans-I/O tipadas (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Máquinas de estados de handshake RFC 8446 diretas, extensões e roteamento SNI | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Cronograma linear de chaves HKDF e hash de transcrição | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Proteção de registros, enquadramento e negociação de cifra/grupo/assinatura | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| Dados antecipados 0-RTT, tickets de sessão e proteção contra replay | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Início rápido {#quick-start}

Negocie uma suíte de cifras TLS 1.3 e valide a capacidade de assinatura Ed25519 sem abrir um socket de rede:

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

## Alinhamento com especificações {#specification-alignment}

| Especificação | Título | Escopo |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Camada de registro, máquinas de estados de handshake, cronograma de chaves HKDF, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Alinhamento de rastros no nível de rede |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Extensão `record_size_limit` |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Auxiliares de *greasing* de extensibilidade |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | Extensão `compress_certificate` e mensagens de certificado comprimidas |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitiva de derivação do cronograma de chaves |

O TLS 1.3 em Verum enfatiza duas propriedades estruturais:

1. **Fases tipadas de sessão e handshake** — `TlsClient<Phase>` e `TlsServer<Phase>` carregam sua fase de ciclo de vida (`Handshaking`, `Established`, `Closed`) no nível de tipos, e `ClientSm` / `ServerSm` codificam cada etapa de handshake da RFC 8446 como uma variante de estado explícita.
2. **Cronograma de chaves em estágios e transcrição monotônica** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` e `TrafficSecret` são tipos distintos que consomem instantâneos de `Transcript`, impedindo o uso indevido de segredos entre estágios.

## Mapa de módulos {#module-map}

| Responsabilidade | Módulo | Tipos e funções principais |
| --- | --- | --- |
| Camada de registro | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Cronograma de chaves | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Máquinas de estados de handshake | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (alias de `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Sessões tipadas | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Suítes de cifras | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Grupos nomeados | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Esquemas de assinatura | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Extensões | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Alertas e erros | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT e retomada | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Antirreplay | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| Roteamento SNI | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Compressão de certificado | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` e auxiliares de codepoints da RFC 8701 |

## Fluxo de sessão tipada {#typed-session-flow}

Construa uma configuração de cliente com um `TrustStore` da aplicação, um valor novo de 32 bytes do CSPRNG para `ClientHello.random` e os grupos nomeados, suítes de cifras, esquemas de assinatura e protocolos ALPN oferecidos:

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

`TlsClient.new(config)` inicia o handshake e retorna `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` carregando os bytes de saída do handshake `ClientHello`. Alimente cada mensagem de handshake decodificada do par em `progress(self, &inbound) -> Result<Progress, TlsError>` (consumindo o handle atual). Chame `take_pending()` na sessão retornada dentro de `Progress.Continue` ou `Progress.Done` para drenar os bytes de handshake enfileirados para saída uma vez; o voo final do cliente carrega `Finished`, que a camada de registro protege sob a chave de tráfego de handshake do cliente antes de enviar dados de aplicação ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

Um `TlsClient<Established>` ou `TlsServer<Established>` estabelecido expõe `write(&mut self, data: &[Byte])` e `recv(&mut self, wire: &[Byte])`. `TlsServer<Closed>.connected_summary()` toma emprestado o resumo da negociação pelo tempo de vida do servidor fechado. Tanto a troca de chaves X25519 quanto a assinatura/verificação Ed25519 (`core.security.ecc.ed25519`) executam em Verum puro sem bibliotecas criptográficas C externas.

## Cronograma de chaves (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

O cronograma de chaves é uma cadeia HKDF linear com tipos distintos para cada estágio, de modo que a confusão de segredos entre estágios seja rejeitada em tempo de compilação:

```text
zero_salt                        PSK (or zero)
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

`EarlySecret`, `HandshakeSecret`, `MasterSecret` e `TrafficSecret` residem em `core.net.tls13.keyschedule.schedule` e suportam tanto `HashKind.Sha256` quanto `HashKind.Sha384`.

## Invariantes de protocolo {#protocol-invariants}

A arquitetura do módulo impõe estes invariantes centrais da RFC 8446 entre seus tipos e codecs:

| Invariante | Imposto em |
| --- | --- |
| O contador de sequência AEAD por direção cresce monotonicamente e falha fechado no estouro de `UInt64` | `core.net.tls13.record.aead` (`AeadState`) |
| O nonce AEAD por registro é igual ao IV estático de 12 bytes XOR o contador de sequência de 64 bits em big-endian (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` é distinto e não vazio; SHA-1 e RSA PKCS#1 v1.5 são rejeitados para `CertificateVerify` | `core.net.tls13.sig_scheme` |
| Cada `CipherSuite` mapeia de forma limpa para seu par `(AeadKind, HashKind)` da RFC 8446 | `core.net.tls13.cipher_suite` |
| `Transcript` estende-se monotonicamente e é ressemeado via `message_hash` sintético em HelloRetryRequest (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Sentinelas de downgrade (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) abortam handshakes rebaixados (§4.1.3) | `core.net.tls13.version` e `client_sm` |
| `ReplayCache` rotativo de filtro de Bloom em dois baldes cobre toda a janela de frescor com sobreposição de tolerância (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Verificação MAC em tempo constante para `Finished` e binders de PSK | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Tratamento de buffers secretos"}
`SecretBytes` envolve `List<Byte>` como um portador tipado de segredo; a zeragem automática ao descartar ainda não é emitida pelo compilador, portanto chamadores com requisitos estritos de limpeza de memória devem sobrescrever buffers sensíveis explicitamente antes de descartá-los.
:::

## 0-RTT e retomada de sessão {#0-rtt-and-session-resumption}

Após receber o `Finished` do cliente, um servidor pode emitir uma ou mais mensagens `NewSessionTicket` via `core.net.tls13.handshake.ticket_issuer`. Em um cliente estabelecido, `recv` expõe o evento pós-handshake mais recente por meio de `last_post_handshake()`. Quando isso retornar `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`, assuma a posse do ticket antes de processar a próxima mensagem pós-handshake ou chamar `close()` (que faz a transição para `TlsClient<Closed>`, onde `last_post_handshake()` não é mais exposto).

`TlsClient.new(config)` sempre inicia um novo handshake 1-RTT; um construtor público de cliente retomado que apresente um ticket salvo e envie dados de aplicação antecipados ainda não está exposto em `TlsClient`. A verificação de PSK no servidor (`core.net.tls13.handshake.resume_verify.verify_offered_psks`) e o antirreplay de 0-RTT (`ReplayCache` com filtros de Bloom rotativos e rastreamento de tickets de uso único) estão disponíveis como componentes sans-I/O.

## Autenticação pós-handshake e descarga para kTLS {#post-handshake-authentication-ktls-offload}

- **Autenticação pós-handshake (RFC 8446 §4.6.2):** `core.net.tls13.handshake.extension` modela a extensão de rede `Extension.PostHandshakeAuthExt` (ID 49) e `core.net.tls13.handshake.messages` codifica/decodifica `CertificateRequest` (tipo 13). A reautenticação automática do cliente pós-handshake não está conectada em `TlsClient`/`TlsServer`.
- **Descarga para Kernel TLS (kTLS):** kTLS é exposto no invólucro de fluxo [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/pt-br/docs/stdlib/net#tls-transport) em vez de dentro de `core.net.tls13.record`. Assim que o handshake TLS 1.3 conclui em um socket Linux, `enable_ktls` instala as chaves de tráfego negociadas no socket do kernel para que leituras e escritas subsequentes descarreguem o AEAD para o kernel enquanto mantêm a lógica de handshake, atualização de chaves e alertas em Verum.

## Páginas de aprofundamento {#deep-dive-pages}

- [Máquina de estados de handshake (RFC 8446 §4)](/pt-br/docs/stdlib/net/tls/handshake) — progressão de `ClientSm` / `ServerSm`, mensagens de handshake, dobra de transcrição, ressemeadura de HRR, MAC de `Finished`, `CertificateVerify` e verificação de tickets de retomada.
- [Extensões (RFC 8446 §4.2)](/pt-br/docs/stdlib/net/tls/extensions) — catálogo de extensões com layout de rede, contextos de portadores, GREASE, PSK, early data e parâmetros de transporte QUIC.
- [Cronograma de chaves (RFC 8446 §7)](/pt-br/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, derivação early/handshake/master, chaves de tráfego e rotação `KeyUpdate`.
- [Camada de registro (RFC 8446 §5)](/pt-br/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, preenchimento de texto simples interno, selagem/abertura de `AeadState`, construção de nonce e `HandshakeReassembler`.

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.net.tls13` (guarda-chuva) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` & `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## Veja também {#see-also}

- [`core.net.tls`](/pt-br/docs/stdlib/net#tls-transport) — fachada de alto nível `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` e `enable_ktls`.
- [`core.net.quic`](/pt-br/docs/stdlib/net/quic/) — o QUIC transporta `core.net.tls13.handshake` dentro de quadros `CRYPTO`.
- [`core.net.h3`](/pt-br/docs/stdlib/net/http3/) — HTTP/3 negociado por ALPN em camadas sobre QUIC.
- [`core.security`](/pt-br/docs/stdlib/security/overview) — `TrustStore.verify` X.509, AEADs, curvas e primitivas HKDF.
