---
sidebar_position: 2
title: "Handshake TLS 1.3 (RFC 8446 §4)"
description: "Máquinas de estados tipadas do handshake de cliente e servidor, layouts de mensagens e dobra de transcrição."
locale: "pt-br"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/pt-br/docs/stdlib/net/tls/handshake"
---

# Handshake TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` define as mensagens e os estados de um handshake
TLS 1.3. O cliente consome cada mensagem de handshake decodificada por meio de
`ClientSm.on_handshake` e retorna o próximo estado ou um erro TLS.

## Máquina de estados tipada {#typed-state-machine}

O estado do cliente carrega os dados necessários para a próxima mensagem.

```verum
// Cada ramo carrega o sufixo `Sm` — os nomes simples são os tipos registro
// de estado, e os ramos do tipo soma não podem colidir com eles.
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

`ClientSm.start()` obtém pares de chaves efêmeras de `LocalDhePool`.
Uma aplicação com sua própria fonte de chaves efêmeras pode passar um `DhePool`
para `start_with_key_pool`. `DheKeyPair.from_x25519_secret` deriva a
metade pública a partir de uma chave privada recém-fornecida pelo chamador. O cliente envia
cada compartilhamento público e mantém a metade privada correspondente para o ServerHello.
Com X25519 selecionado, o cliente QUIC pode emitir um voo Initial contendo
o TLS ClientHello, seu valor aleatório de 32 bytes e um compartilhamento público X25519 de 32 bytes.
Esse caminho executa no interpretador a partir de código-fonte e bytecode serializado.

`ServerConfig.new` recebe uma cadeia de certificados DER começando pela folha, um `Heap<dyn CertSigner>`,
um `Heap<dyn DhePool>`, os grupos aceitos, as preferências de ALPN e as suítes de cifras.
Cada handshake do servidor sorteia um novo `ServerHello.random`. Conexões que usam uma
política compartilhada utilizam o mesmo assinante e solicitam ao pool configurado seu próprio
par de chaves efêmeras. O bloqueio no pool cobre apenas essa solicitação.

`ServerSm` aguarda um ClientHello, produz seu voo e verifica o
Finished do cliente antes de relatar uma sessão conectada.

## Tabela de mensagens de handshake {#handshake-message-table}

| Código de tipo | Mensagem | Módulo | KAT |
|:--------------:|----------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | mesmo | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | mesmo | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | mesmo | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | mesmo | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | mesmo | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | mesmo | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | mesmo | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | mesmo | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | mesmo | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (sintética, §4.4.1) | mesmo | [`derive_secret_label_bytes`](#references) |

Toda mensagem é codificada com um invólucro comum de 4 bytes:

```
[msg_type u8] [length u24] [body ...]
```

A ida e volta codificação → decodificação é exercitada em
[`handshake_roundtrip`](#references) para todas as 10 variantes emitidas.

O codificador reserva o comprimento na saída e o preenche após o corpo ser bem-sucedido.
Um escritor que falha mantém os bytes que já anexou. Um corpo grande demais para
seu prefixo retorna `CodecError.Overflow`. As funções públicas `vec_u8`, `vec_u16` e
`vec_u24` exigem um escritor síncrono.

Para uma oferta PSK, construa cada identidade com `PskIdentity.new(identity, age)`
e então passe as identidades e seus binders correspondentes para `OfferedPsks.new`.
Ambos os construtores retornam `Result<..., CodecError>`. Uma identidade contém 1–65.535 bytes.
`encode_binders` escreve um byte de comprimento para cada binder de 32–255 bytes.
Uma oferta vazia, um binder menor que 32 bytes ou uma quantidade diferente de identidades
e binders é rejeitada com `CodecError.InvalidValue`.

Configure `ExactMatchResolver` de `core.net.tls13.handshake.sni_resolver` com
`with_exact(host, identity)`, `with_wildcard(pattern, identity)` e
`with_default(identity)`. Cada método retorna o resolvedor configurado; um padrão curinga
deve começar com `*.`, ou `with_wildcard` deixa o resolvedor inalterado.
`ServerIdentity.new(chain, signer)` mantém juntos a cadeia de certificados começando pela folha
e o backend de assinatura. Um host exato tem precedência sobre um curinga,
que corresponde a um rótulo não vazio. O padrão cobre nomes sem correspondência ou
ausentes. Um resolvedor sem entrada correspondente nem padrão retorna `SniResolveError.NoMatch`
ou `SniResolveError.NoSniProvided`.

Atualmente, o interpretador relata um erro quando libera o último
manipulador próprio de um `CertSigner` implementado dinamicamente.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← compatibilidade com middlebox (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Armadilhas de travessia de middleboxes já contempladas no codificador:

- `legacy_version` é sempre `0x0303`; a versão real vai na
  extensão `supported_versions`.
- `legacy_compression_methods` é sempre `[0x00]`.
- `legacy_session_id` é ecoado de volta pelo servidor em seu
  `legacy_session_id_echo`; um valor de 32 bytes é típico.

## ServerHello e HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello e HRR compartilham o mesmo formato na rede. O servidor sinaliza
"tentativa novamente solicitada" definindo o campo `random` para o hash SHA-256
fixo de 32 bytes de `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Detecção pelo cliente: comparação exata byte a byte do `random` recebido contra
`HRR_RANDOM`. Servidores DEVEM emitir exatamente esse valor; veja
[`hrr_random_sentinel`](#references).

## Sentinela de downgrade (§4.1.3) {#downgrade-sentinel-4-1-3}

Um servidor compatível com TLS 1.3 forçado a negociar 1.2 deve definir os últimos
8 bytes de `ServerHello.random` como uma sentinela:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

Um cliente ciente de 1.3 detecta qualquer uma das sentinelas em um ServerHello 1.2 e
aborta com `TlsError.ProtocolVersion`. Veja
[`version_codepoints`](#references).

## Hash de transcrição (§4.4.1) {#transcript-hash-4-4-1}

Um único hash contínuo acumula cada byte de mensagem de handshake desde
`ClientHello1` até o ponto atual. `Transcript.snapshot()` retorna
uma `List<Byte>` própria de 32 bytes para SHA-256 ou 48 bytes para SHA-384.
`HashKind` da suíte de cifras implementa `Clone`. Clonar o seletor
preserva o algoritmo para uso na transcrição e no escalonamento de chaves.
Chamadores podem manter ou modificar um instantâneo enquanto a transcrição aceita
mais mensagens. HelloRetryRequest reinicializa a transcrição com um registro
sintético `message_hash`.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` substitui o hasher ativo por um novo
e alimenta o prefixo de 4 bytes + `Hash(CH1)`. Veja
[`transcript_surface`](#references).

## MAC Finished (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(tudo até aqui))
```

`base_key` é o segredo de tráfego do *remetente* no estágio atual
(`client_handshake_traffic_secret` para o Finished do cliente,
`server_handshake_traffic_secret` para o do servidor). O corpo da
mensagem de handshake Finished é exatamente `verify_data`, sem enquadramento
além do invólucro padrão de handshake de 4 bytes.

Ambas as máquinas de estados de handshake verificam que o MAC tem o comprimento de hash
negociado e comparam seus bytes em tempo constante. Após um Finished válido do cliente,
a máquina de estados do servidor e sua saída de conclusão compartilham a sessão
negociada. A saída retém os segredos de tráfego de aplicação do cliente e do servidor
após a máquina de estados ser liberada.

Veja [`finished_mac`](#references) e [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

Após uma mensagem Certificate do servidor, `WaitCertVerify.received_certificate()`
empresta o certificado folha analisado e `received_chain_der()` empresta as entradas DER
originais na ordem da rede. Nesse estágio o par apresentou esses bytes.
Autenticar o par ainda requer CertificateVerify, verificações de cadeia de confiança e
nome de host, além da verificação do Finished. `StepOutput.is_connected()`
informa se um passo produziu uma conexão estabelecida.

Para codificar uma mensagem Certificate do servidor, passe as entradas DER na ordem
pretendida para `CertificateMessage.server_chain`. O codificador emite um contexto
de solicitação vazio e listas de extensões por entrada vazias.

A assinatura é calculada sobre:

```
64 × 0x20 (preenchimento com espaços)
|| context_string
|| 0x00
|| Transcript-Hash(até Certificate inclusive)
```

Cadeias de contexto:

- `"TLS 1.3, server CertificateVerify"` (servidor → cliente)
- `"TLS 1.3, client CertificateVerify"` (cliente → servidor, mTLS)

A mensagem `CertificateVerify` carrega:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

A RFC 8446 §4.4.3 proíbe SHA-1 e PKCS#1 v1.5 para CertificateVerify;
apenas esquemas RSA-PSS, ECDSA-SHA2 e Ed25519/Ed448 são elegíveis.
`SignatureScheme.is_valid_for_certificate_verify()` impõe essa regra.

## Ida e volta ClientHello → Finished {#clienthello-finished-round-trip}

Voo completo de 1-RTT (sem HRR, sem retomada):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [extensões grease]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [outras]
← Certificate
← CertificateVerify
← Finished

→ [opcional ChangeCipherSpec fictício para middlebox]
→ Finished
→ (dados de aplicação)

← NewSessionTicket × N   (o servidor pode atrasar estes)
```

O Apêndice A da RFC 8448 fixa a transcrição exata em bytes para esse fluxo —
veja [`rfc8448_simple_1rtt`](#references). O Apêndice B cobre a variante
retomada / 0-RTT; o Apêndice C, a variante HRR.

## Pós-handshake {#post-handshake}

- **KeyUpdate (§4.6.3):** solicita rotação de chaves; o par DEVE responder
  com seu próprio KeyUpdate. Ambos os lados derivam os segredos de tráfego da próxima
  geração via `HKDF-Expand-Label(current, "traffic upd", "", len)`.
  O teorema V2 descarrega a obrigação de monotonicidade (veja
  [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1):** o servidor emite material de retomada
  vinculado ao segredo mestre; pode carregar a extensão `early_data`
  anunciando `max_early_data_size` para 0-RTT.
- **CertificateRequest (§4.6.2):** autenticação mútua pós-handshake — a
  extensão `post_handshake_auth` do cliente opta por isso no momento do ClientHello.

As funções de `core.net.tls13.handshake.ticket_issuer`
`issue_post_handshake_ticket` e `issue_post_handshake_tickets` recebem um
timestamp Unix sem sinal em segundos como argumento final. O servidor
armazena esse timestamp dentro do tíquete criptografado. Cada tíquete usa aleatoriedade
nova do SO para seu ofuscador de idade e nonce. Em caso de falha de entropia do SO,
a emissão para antes que um tíquete possa ser retornado. O cliente registra seu
instante local de recebimento com um `Instant` monotônico quando cria uma sessão.

`client_session_from_nst` cria uma sessão de cliente a partir do
`NewSessionTicket` recebido. Chame `offer_identity(now)` nessa sessão para produzir sua
identidade opaca e idade mascarada atual. O emissor autentica o tempo de vida,
a máscara de idade, o instante de emissão e o limite de dados antecipados no tíquete criptografado. O
tempo de vida máximo é de sete dias. Um tempo de vida zero desabilita a retomada.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` retorna
`Result<ResumedSession, ResumeVerifyError>`, em que `selected_identity()` fornece
o índice baseado em 0 da identidade selecionada e `early_data_limit()` fornece o limite
de bytes de dados antecipados. Uma diferença de idade superior a dez segundos permite retomada em 1-RTT
com limite de dados antecipados igual a zero. Apenas a primeira identidade oferecida pode receber dados
antecipados. O servidor ainda precisa da proteção contra repetição (replay) de sua implantação antes de aceitar
0-RTT. Um binder incompatível em um tíquete selecionado falha o handshake com
`ResumeVerifyError.BinderMismatch`. O verificador ignora tíquetes expirados, instantes
de emissão no futuro e formatos de tíquete mais antigos que não carregam tempo de vida autenticado.

## Referências {#references}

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
