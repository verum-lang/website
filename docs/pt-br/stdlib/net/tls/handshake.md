---
sidebar_position: 2
title: "Handshake TLS 1.3 (RFC 8446 §4)"
description: "Máquinas de estados tipadas do handshake de cliente e servidor, layouts de mensagens, dobra de transcrição e verificação de tíquetes de sessão."
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} e a suíte guarda-chuva tls13 passam sob o interpretador; core-tests/net/tls13/handshake/client_sm permanece não verificada e a paridade com AOT nativo é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/pt-br/docs/stdlib/net/tls/handshake"
---

# Handshake TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` define as mensagens, codecs, hash de transcrição e
máquinas de estados de cliente/servidor de um handshake TLS 1.3. O cliente
consome cada mensagem de handshake decodificada por meio de
`ClientSm.on_handshake` e retorna o próximo estado junto com um `StepOutput`
(ou um `TlsError`).

## Início rápido {#quick-start}

Construa e valide uma entrada de identidade de chave pré-compartilhada (PSK) TLS 1.3 para retomada de sessão:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Máquina de estados tipada {#typed-state-machine}

Cada ramo de `ClientSm` guarda o estado exato necessário para a próxima
mensagem legal do handshake:

```verum
// Cada ramo carrega o sufixo `Sm` para que as variantes da soma não colidam
// com os tipos registro de estado subjacentes.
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

- `ClientSm.start()` obtém pares de chaves efêmeras de `LocalDhePool`. Aplicações que fornecem geração de chaves personalizada passam um `&mut dyn DhePool` para `start_with_key_pool`. `DheKeyPair.from_x25519_secret` deriva a metade pública a partir de uma nova chave privada fornecida pelo chamador.
- `ServerConfig.new` aceita uma cadeia de certificados DER iniciada pela folha (*leaf-first*), um `Heap<dyn CertSigner>`, um `Heap<dyn DhePool>`, valores `NamedGroup` aceitos, preferências ALPN e valores `CipherSuite`. Cada handshake gera um novo `ServerHello.random` e solicita seu próprio par de chaves efêmeras ao pool configurado.
- `ServerSm` consome um `ClientHello`, emite o voo do servidor (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`) e verifica o `Finished` do cliente antes de transicionar para uma sessão conectada.

:::note{title="Nota do interpretador para handles dinâmicos CertSigner"}
O interpretador atualmente relata um erro ao liberar o último handle próprio para um `CertSigner` implementado dinamicamente.
:::

## Tabela de mensagens de handshake {#handshake-message-table}

| Código de tipo | Mensagem | Módulo | Seção da RFC 8446 |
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
| `254` | `message_hash` (digest sintético de HRR) | `handshake.transcript` | §4.4.1 |

Toda mensagem de handshake usa o invólucro comum de 4 bytes:

```text
[msg_type u8] [length u24] [body ...]
```

Os auxiliares prefixados por comprimento (`vec_u8`, `vec_u16`, `vec_u24` em
`handshake.codec`) reservam espaço de prefixo no buffer de saída e preenchem o
comprimento após o retorno da closure síncrona de escrita; um corpo que exceda
a largura do prefixo retorna `CodecError.Overflow`, e um escritor com falha
deixa no buffer os bytes já gravados.

### Ofertas PSK e resolução SNI {#psk-offers-and-sni-resolution}

- **Ofertas PSK (`handshake.psk`)**: construa cada identidade via `PskIdentity.new(identity, age)` (1–65.535 bytes) e monte ofertas com `OfferedPsks.new(identities, binders)`. `encode_binders` emite comprimentos de 1 byte para cada binder de 32–255 bytes. Ofertas vazias, binders menores que 32 bytes ou contagens incompatíveis falham com `CodecError.InvalidValue`.
- **Resolução SNI (`handshake.sni_resolver`)**: configure `ExactMatchResolver` com `with_exact(host, identity)`, `with_wildcard(pattern, identity)` (o padrão deve começar com `*.`) e `with_default(identity)`, pareando cadeias iniciadas pela folha com um assinador via `ServerIdentity.new(chain, signer)`. Nomes de host exatos têm precedência sobre curingas de rótulo único, que têm precedência sobre o padrão; nomes sem correspondência ou ausentes produzem `SniResolveError.NoMatch` ou `SniResolveError.NoSniProvided`.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // compatibilidade com middlebox (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Requisitos de compatibilidade com middlebox preenchidos por `ClientSm` e validados em `ServerHello` (`encode_client_hello` grava os campos conforme fornecidos):

- `legacy_version` é sempre `0x0303`; TLS 1.3 (`0x0304`) é negociado na extensão `supported_versions`.
- `legacy_compression_methods` é sempre `[0x00]`.
- `legacy_session_id` é ecoado pelo servidor em `legacy_session_id_echo`.

## `ServerHello`, `HelloRetryRequest` e sentinelas de downgrade {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` e `HelloRetryRequest` compartilham o mesmo layout na rede. Um
servidor sinaliza uma nova tentativa definindo `ServerHello.random` como o
digest SHA-256 fixo de 32 bytes de `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Use `is_hello_retry_request(&server_hello)` para distinguir um HRR de um
`ServerHello` normal.

Conforme RFC 8446 §4.1.3, um servidor compatível com TLS 1.3 que esteja
negociando TLS 1.2 ou 1.1 coloca uma sentinela de 8 bytes ao final de
`ServerHello.random`:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` detecta qualquer uma das sentinelas e aborta com
`TlsError.ProtocolVersion`.

## Hash de transcrição (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` acumula cada byte de mensagem de handshake a partir de
`ClientHello1` em diante. `Transcript.snapshot()` retorna uma `List<Byte>`
própria de 32 bytes para `HashKind.Sha256` ou 48 bytes para `HashKind.Sha384`
sem mutar o hasher em execução. Em `HelloRetryRequest`,
`Transcript.reseed_for_hrr()` substitui o hasher em execução por uma nova
instância semeada com o enquadramento sintético `message_hash`:

```text
nova transcrição := type(254) || length(hash_len) || Hash(ClientHello1)
```

## MAC `Finished` (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(tudo até aqui))
```

`base_key` é o segredo de tráfego de handshake do escritor
(`client_handshake_traffic_secret` ou `server_handshake_traffic_secret`). Ambas
as máquinas de estados verificam o comprimento exato do digest e comparam
`verify_data` em tempo constante. Após verificar o `Finished` do cliente,
`ServerSm` compartilha a sessão negociada com sua saída de conclusão para que
os segredos de tráfego de aplicação permaneçam disponíveis após a liberação da
máquina de estados.

## `Certificate` e `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

Após processar uma mensagem `Certificate` do servidor,
`WaitCertVerify.received_certificate()` empresta o certificado folha analisado e
`received_chain_der()` empresta as entradas DER brutas na ordem da rede. A
autenticação do par não é concluída até que `CertificateVerify`, a validação de
cadeia de confiança/nome de host e `Finished` tenham sucesso;
`StepOutput.is_connected()` informa quando o handshake foi concluído.

Para codificar uma cadeia do servidor, passe entradas DER iniciadas pela folha
para `CertificateMessage.server_chain`, que emite um contexto de requisição
vazio e extensões por entrada vazias.

`CertificateVerify` assina:

```text
64 * 0x20 (espaço ASCII)
|| context_string
|| 0x00
|| Transcript-Hash(até Certificate inclusive)
```

As strings de contexto são `"TLS 1.3, server CertificateVerify"` (servidor para
cliente) e `"TLS 1.3, client CertificateVerify"` (cliente para servidor).
Conforme RFC 8446 §4.4.3, SHA-1 e RSA PKCS#1 v1.5 são proibidos em
`CertificateVerify`; `SignatureScheme.is_valid_for_certificate_verify()` impõe
essa regra.

## Voo completo de 1-RTT {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [extensões grease]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [ChangeCipherSpec opcional para compatibilidade com middlebox]
-> Finished
-> (dados da aplicação)

<- NewSessionTicket * N
```

## Mensagens pós-handshake e retomada por tíquete {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: rotaciona chaves de tráfego de aplicação via `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` recebem um timestamp Unix sem sinal (segundos) como argumento final, autenticam tempo de vida, máscara de idade, horário de emissão e limite de early-data dentro do tíquete cifrado usando entropia fresca do SO (falhando de modo fechado em erro de entropia) e rejeitam `lifetime_seconds > 604_800` (7 dias) com `IssueError.Ticket(TicketError.MalformedTicket)` (tempo de vida `0` desabilita a retomada).
- **Estado de retomada do cliente (`handshake.resumption`)**: `client_session_from_nst` constrói uma `ClientSession` registrando o horário monotônico local de recebimento; `offer_identity(now)` calcula a identidade opaca e a idade ofuscada do tíquete.
- **Verificação de PSK no servidor (`handshake.resume_verify`)**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` retorna `Result<ResumedSession, ResumeVerifyError>`, expondo `selected_identity()` (índice baseado em 0) e `early_data_limit()`. Desvio de idade além de 10 segundos permite retomada de 1-RTT com limite zero de early-data; apenas o índice de identidade `0` pode receber early data, e servidores ainda devem impor proteção contra replay (`core.net.tls13.handshake.zero_rtt_antireplay`). Divergências de binder falham com `ResumeVerifyError.BinderMismatch`, e tíquetes expirados, com data futura ou legados não autenticados são ignorados.

## Veja também {#see-also}

- [Visão geral de `core.net.tls13`](/pt-br/docs/stdlib/net/tls/) — mapa de módulos e tabela de conformidade.
- [Extensões (RFC 8446 §4.2)](/pt-br/docs/stdlib/net/tls/extensions) — contextos portadores e formatos na rede.
- [Escalonamento de chaves (RFC 8446 §7)](/pt-br/docs/stdlib/net/tls/keyschedule) — cadeia de derivação de segredos.
- [Camada de registros (RFC 8446 §5)](/pt-br/docs/stdlib/net/tls/record-layer) — enquadramento AEAD e `HandshakeReassembler`.
