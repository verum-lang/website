---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Implementação em Verum puro de RFC 8446 + RFC 8449 + RFC 8879 com fases de handshake tipadas, transcrições provadas por refinamento e invariantes de sessão verificados por SMT."
locale: "pt-br"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "95a4e41f6e6248be"
slug: "/pt-br/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Uma implementação em Verum puro do TLS 1.3 que dá suporte à fachada de fluxos de alto nível
[`core.net.tls`](/pt-br/docs/stdlib/net#tls-transport) (`TlsStream`,
`TlsConfig` e `SystemCerts` com `SSL_CERT_FILE` e carregamento de pacote de CAs
da plataforma) por meio de um pipeline totalmente tipado e verificado por refinamento. O módulo segue
estas especificações:

| Especificação | Título | Escopo |
|---------------|--------|--------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Camada de registro, handshake, escalonamento de chaves, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Cobertura de KATs em nível de bytes |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Extensão `max_fragment_length` |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | Interoperação com compressão brotli / zstd |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitiva do escalonamento de chaves |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | Referenciada em conjunto com QUIC 0-RTT |

O projeto do TLS 1.3 em Verum adota dois afastamentos deliberados em relação a
implementações que apenas espelham a rede:

1. **Fases de handshake tipadas** — o valor de sessão carrega seu
   estado de handshake como parâmetro de tipo. Mover de `Handshaking` para
   `Established` é uma transição de tipo, não uma verificação em tempo de execução.
2. **Hash de transcrição como parâmetro dependente** — cada mensagem
   de handshake é indexada pelo hash de prefixo ao qual deve ser anexada, de modo que
   erros de incompatibilidade de transcrição (por exemplo, do estilo Lucky-13) sejam erros
   em tempo de compilação em vez de abortos de protocolo em tempo de execução.

## Mapa de módulos {#module-map}

| Responsabilidade | Módulo | Tipos principais |
|------------------|--------|------------------|
| Camada de registro | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Escalonamento de chaves | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| Condutor de handshake | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Sessão tipada | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Suítes de cifras | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Grupos nomeados | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| Esquemas de assinatura | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Extensões | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Alertas | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / retomada | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| Autenticação pós-handshake | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, gatilho de CertificateRequest |
| Anti-replay | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, filtro de Bloom + registro de acertos |
| Descarregamento kTLS | `core.net.tls13.record.ktls` | Camada de registro descarregada no kernel Linux 5.x |

## Fluxo de sessão tipada {#typed-session-flow}

Construa uma configuração de cliente com um armazenamento de confiança da aplicação, um valor CSPRNG
novo de 32 bytes para `ClientHello.random`, e os grupos, suítes de cifras,
esquemas de assinatura e protocolos ALPN a oferecer.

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

`TlsClient.new(config)` inicia o handshake e retorna a sessão em handshake
e seus bytes de ClientHello de saída. Passe uma mensagem de handshake decodificada para
`progress`. Chame `take_pending()` na sessão retornada por
`Progress.Continue` ou `Progress.Done`. Isso transfere as mensagens de handshake
enfileiradas uma única vez. O voo final do cliente inclui Finished. A
camada de registro deve proteger essa mensagem com a chave de tráfego de handshake
do cliente antes de enviar dados de aplicação. [RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Um cliente ou servidor estabelecido expõe `write` e `recv`.
`TlsServer<Closed>.connected_summary()` empresta o resumo da negociação pelo
tempo de vida do servidor fechado. Tanto a derivação de compartilhamento de chave X25519
(`verum.x25519.scalar_mult`) quanto a assinatura/verificação Ed25519
(`core.security.ecc.ed25519`) executam sem bibliotecas criptográficas externas em C.

## Escalonamento de chaves (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

O escalonamento de chaves é uma cadeia linear de HKDF. Cada derivação é uma
função separada para que rotular incorretamente um segredo (por exemplo, derivar o
segredo `c hs traffic` a partir de `server_handshake_secret`) seja capturado
pelo sistema de tipos:

```text
zero_salt                        PSK (ou zero)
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

Os três pontos de entrada (`early_secret`, `handshake_secret`,
`master_secret`) são tipos distintos; `derive_secret` é
paramétrico em nível de módulo sobre o hash (`Sha256`, `Sha384`).

## Contratos de refinamento (V1–V9) {#refinement-contracts-v1-v9}

Invariantes codificados em nível de tipo e descarregados por `verum verify`:

| # | Invariante | Módulo |
|---|------------|--------|
| V1 | Sequência de registro monotônica (por direção) | `record` |
| V2 | Nonce AEAD = IV estático xor contador de sequência (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` distinto + não vazio | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` corresponde ao tipo de hash (invariante de tupla do TLS 1.3) | `cipher_suite` |
| V5 | Hash de transcrição estende-se monotonicamente | `handshake.transcript` |
| V6 | CertificateRequest de autenticação pós-handshake é permitido em 0 ou mais posições | `handshake.post_handshake_auth` |
| V7 | Janela anti-replay `(psk_id, hash do ClientHello)` nunca encolhe | `handshake.zero_rtt_antireplay` |
| V8 | Níveis de alerta (`Warning`/`Fatal`) esgotam o enum de descrição | `alert` |
| V9 | Limites de atualização de chave ≥ limite de confidencialidade | compartilhado com `key_update` do QUIC |

Cada invariante possui um arquivo de teorema em
`vcs/specs/L2-standard/net/tls13/`. As provas dependem de o HKDF ser
axiomatizado em relação à sua especificação da RFC 5869 (visível via
`verum audit --framework-axioms`).

## 0-RTT / retomada {#0-rtt-resumption}

Um servidor pode enviar um NewSessionTicket após receber o Finished
do cliente. Em um cliente estabelecido, `recv` disponibiliza o último
evento pós-handshake por meio de `last_post_handshake()`. Quando esse
evento é `NewSession(ticket)`, o chamador possui o tíquete. Retire-o antes de
processar a próxima mensagem pós-handshake ou fechar a sessão.
`close` limpa esse evento. [RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` inicia um novo handshake. Apresentar um tíquete
salvo e enviar dados iniciais de aplicação exigem um construtor de cliente
retomado, o qual a API pública não fornece.

O servidor deve impor proteção anti-replay. `zero_rtt_antireplay` oferece duas
estratégias — tíquetes de uso único (queimados no primeiro uso) e deduplicação por
filtro de Bloom sobre `(psk_id, ClientHello-hash)` — conforme a RFC 8446 §8.

## Autenticação pós-handshake (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` permite ao servidor emitir um
`CertificateRequest` a qualquer momento após a conclusão do handshake. A
sessão tipada carrega um parâmetro fantasma `HasClientAuth` que muda
assim que o cliente envia sua mensagem `Certificate` pós-handshake, para que
a camada de aplicação possa afirmar `client.is_authenticated()` em um
contexto com tipos de refinamento.

## Descarregamento kTLS {#ktls-offload}

`core.net.tls13.record.ktls` expõe uma camada de registro descarregada no kernel Linux 5.x:
uma vez concluído o handshake, `TlsClient<Established>`
pode entregar suas chaves de tráfego ao kernel via `setsockopt(TLS_TX)` /
`setsockopt(TLS_RX)`. Chamadas subsequentes de `write`/`read` passam então por E/S
simples de `TcpStream` — o kernel aplica o AEAD. Isso economiza uma cópia no
plano de dados sem enfraquecer as garantias da máquina de estados do TLS 1.3
(o handshake, a atualização de chaves, os alertas e a autenticação pós-handshake permanecem todos
em Verum).

## Testes {#testing}

- Traços em nível de bytes da RFC 8448:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- Testes de alerta exercitam cada descrição de alerta em ambos os níveis.
- Testes unitários de cache anti-replay simulam filtros de Bloom com 10⁶ entradas e
  verificam a taxa de falsos positivos.

## Páginas de aprofundamento {#deep-dive-pages}

- [Máquina de estados do handshake (RFC 8446 §4)](/pt-br/docs/stdlib/net/tls/handshake) — progressão tipada
  de cliente / servidor, todas as 10 mensagens de handshake, dobra de hash de
  transcrição + reinicialização de HRR, MAC Finished, contexto de CertificateVerify.
- [Extensões (RFC 8446 §4.2)](/pt-br/docs/stdlib/net/tls/extensions) — catálogo completo com
  layout na rede: SNI, ALPN, key_share, supported_versions, PSK,
  early_data, signature_algorithms(_cert), cookie, status_request,
  record_size_limit, quic_transport_parameters.
- [Escalonamento de chaves (RFC 8446 §7)](/pt-br/docs/stdlib/net/tls/keyschedule) — HKDF-Expand-Label,
  Derive-Secret, a cadeia early → handshake → master, teoremas V1/V2.
- [Camada de registro (RFC 8446 §5)](/pt-br/docs/stdlib/net/tls/record-layer) — cabeçalho externo
  TLSPlaintext, TLSInnerPlaintext, selagem/abertura AEAD, construção de nonce,
  monotonicidade V8.

## Veja também {#see-also}

- [`core.net.quic`](/pt-br/docs/stdlib/net/quic/) — o QUIC consome `tls13.handshake` via
  quadros CRYPTO; a superfície de `session` é reutilizada.
- [`core.net.h3`](/pt-br/docs/stdlib/net/http3/) — o HTTP/3 negociado via ALPN apoia-se sobre ele.
- [`core.security`](/pt-br/docs/stdlib/security/overview) — validação de cadeia de
  certificados (`TrustStore.verify(...)`) e as primitivas de cifra /
  AEAD / KDF consumidas pelo escalonamento de chaves.

## Status {#status}

`core.net.tls13` implementa a máquina de estados do handshake 1-RTT e 0-RTT da RFC 8446,
o escalonamento de chaves HKDF, HelloRetryRequest, autenticação pós-handshake do lado
do servidor, caches anti-replay (estratégias de filtro de Bloom e registro de acertos),
proteção de registros e descarregamento kTLS no Linux, apoiados por primitivas X25519 e
Ed25519 em Verum puro.

A cobertura de conformidade entre submódulos de `core.net.tls13` é parcial no
interpretador, e um construtor de cliente retomado para apresentar um tíquete salvo
com dados iniciais de aplicação não está exposto na API pública de `TlsClient`.
Inspecione `core-tests/INVENTORY.md` para o status de conformidade por submódulo e
`vcs/specs/L2-standard/net/tls13/` para os traços de resposta conhecida da RFC 8448 e
teoremas de refinamento descarregados por SMT (`V1`, `V2`, `V8`).

A higiene de segurança em todo o módulo impõe comparação de segredos em tempo constante,
zeragem ao descartar para buffers de bytes secretos, prevenção de downgrade de protocolo,
entropia de CSPRNG da plataforma, proteção contra replay em 0-RTT e rejeição de entradas
malformadas.
