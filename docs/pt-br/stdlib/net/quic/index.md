---
sidebar_position: 1
title: "core.net.quic — Transporte QUIC v1"
description: "Implementação em Verum puro das RFCs 9000, 9001 e 9002 com fases de conexão tipadas, bombeamentos UDP sensíveis a cancelamento e controle de congestionamento conectável."
status: partial
status_detail: "Os módulos de versão, ID de conexão e erro são estáveis sob o interpretador; a suíte agregadora QUIC, além de ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} e connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}, possuem cobertura parcial, enquanto connection_sm.aead permanece não verificado."
locale: "pt-br"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/pt-br/docs/stdlib/net/quic"
---

# `core.net.quic` — Transporte QUIC v1 {#core-net-quic-quic-v1-transport}

`core.net.quic` é a pilha de transporte QUIC versão 1 em Verum puro do Verum
(**Anel 5 — domain** em `core/rings.toml`), construída sem dependências de
bibliotecas QUIC externas em C. Ela combina uma fachada assíncrona de alto
nível (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) com um
motor de protocolo modular sans-I/O (`packet`, `frame`, `crypto`, `recovery`,
`stream_sm`, `connection_sm`, `transport`).

## Escolhendo uma camada QUIC {#choosing-a-quic-layer}

| Necessidade | Módulo(s) | Tipos e pontos de entrada principais |
| --- | --- | --- |
| Conexões e streams QUIC cliente/servidor assíncronos de alto nível | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Análise de pacotes sans-I/O, codec de quadros com 24 variantes e parâmetros de transporte | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Máquina de estados de conexão tipada, montagem de streams e bombeamento UDP | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Detecção de perdas, estimativa de RTT, pacing e controle de congestionamento | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Proteção de pacotes, proteção de cabeçalho, atualizações de chaves e tokens Retry/de endereço | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Validação de caminho, DPLPMTUD, CIDs QUIC-LB e escalonamento multicaminho | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Início rápido {#quick-start}

Valide constantes de negociação de versão QUIC e construa um `ConnectionId` seguro para transmissão sem abrir um socket UDP:

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## Alinhamento com especificações {#specification-alignment}

| Especificação | Título | Escopo |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Enquadramento de pacotes, streams, controle de fluxo, validação de caminho, rotação de CID, timeout de ociosidade |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Proteção de pacotes Initial / Handshake / 1-RTT, proteção de cabeçalho, atualização de chaves |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Contabilização de pacotes que solicitam ACK, estimador de RTT, PTO, NewReno, pacer |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | Quadros `DATAGRAM` (`0x30`/`0x31`) e `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | Controlador de congestionamento `Cubic` |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | Máquina de estados DPLPMTUD `PmtuTracker` |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Constantes de versão e GREASE (além de RFC 9369 `VERSION_2`, RFC 8701) | Constantes de `version` e tratamento GREASE |

## Mapa de módulos {#module-map}

| Responsabilidade | Módulo | Tipos e funções principais |
| --- | --- | --- |
| Handles de runtime | `core.net.quic` e `core.net.quic.{connection, stream}` | `QuicConfig` (raiz), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Erros | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Versionamento | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| IDs de conexão | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| Pool de CIDs | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| CIDs de balanceador de carga | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (roteamento QUIC-LB) |
| Camada de pacotes | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Codec de quadros | `core.net.quic.frame` | `QuicFrame` (24 variantes), `decode_frame`, `encode_frame`, `decode_all_frames` |
| Intervalos ACK | `core.net.quic.ack_ranges` | `AckRanges` (disjuntos, estritamente decrescentes, lacuna ≥ 2) |
| Parâmetros de transporte | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Criptografia | `core.net.quic.crypto` e `core.net.quic.connection_sm.{keys, aead}` | Segredos/chaves Initial, proteção de cabeçalho, tag Retry (`crypto`); derivação de chaves Handshake/1-RTT e AEAD `QuicSpaceKeys` (`connection_sm.{keys, aead}`) |
| Validação de caminho | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, antiamplificação |
| Descoberta de MTU de caminho | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Escalonamento multicaminho | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Máquina de estados de stream | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Máquina de estados de conexão | `core.net.quic.connection_sm` | Fases tipadas (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Reinício sem estado | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Perda e recuperação | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Controle de congestionamento | `core.net.quic.recovery.cc` | Protocolo `CongestionCtrl` + `NewReno`, `Cubic`, `Bbr` reexportados (`cc.{new_reno, cubic, bbr}`) |
| Atualização de chaves (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` em balde de fichas, `PacerDecision` |
| Temporizador de ociosidade (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Tokens de endereço (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Transporte / bombeamento UDP | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Fachada de alto nível | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Observabilidade | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` retorna `Maybe<PathId>`, selecionando o
caminho elegível com a menor razão entre seleções anteriores e peso (empates
seguem a ordem dos caminhos). Caminhos aposentados e caminhos com peso zero são
ignorados; um conjunto elegível vazio retorna `Maybe.None`.

## Arquitetura {#architecture}

Cada conexão conduz a montagem e o pacing de pacotes TX, a descriptografia e o
despacho de quadros RX, e os temporizadores de detecção de perdas / PTO dentro
de um único `loop` + `select` de `ConnectionPump.run` sensível a cancelamento
(multiplexando cancelamento, `sleep_until` e `UdpRecvFuture`), em vez de tarefas
desanexadas:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ loss-detection timer │<─── callbacks PTO / OnAck       │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    app writes ──> ┌─────────────────┐   pacing   ┌───────────────┐          │
│                   │  TX: pump       │──────────> │ UdpTransport  │          │
│                   │  - coalesce     │            │ .send(dgram)  │          │
│                   │  - header prot. │            └───────────────┘          │
│                   │  - AEAD seal    │                                       │
│                   │  - build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│    app reads <───  │  RX: pump       │<─── datagram ─────┘                  │
│                    │  - header open  │                                      │
│                    │  - AEAD open    │                                      │
│                    │  - frame decode │                                      │
│                    │  - SM dispatch  │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│          Connection SM (typed) ──> stream FC ──> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Três compromissos de projeto moldam cada camada:

1. **Invariantes de protocolo verificados** — construtores e transições de
   estado impõem disjunção de intervalos ACK (`AckRanges`), limites de
   antiamplificação (`sent <= 3 * received` antes da validação de caminho),
   tetos de CID ativo (`CidPool`), janela mínima de congestionamento NewReno
   (`2 * MAX_DATAGRAM_SIZE`) e limites de parâmetros de transporte da
   RFC 9000 §18.2.
2. **Transições de fase tipadas** — `QuicConnectionSm<S>` avança por
   `Initial`, `Handshake`, `OneRtt`, `Closing` e `Draining` consumindo o estado
   anterior para que quadros 1-RTT não possam ser emitidos antes da conclusão do
   handshake.
3. **Cancelamento em laço único** — `ConnectionPump.run` conduz TX, RX e
   temporizadores de recuperação cooperativamente em um único laço `select`
   protegido por um `CancellationToken` para que o encerramento interrompa todos
   os três de forma limpa em conjunto.

### Remontagem de streams e rotação de CID {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` retorna o prefixo contíguo a partir do próximo byte não
  lido junto com um indicador informando se o stream atingiu seu tamanho final.
  Lacunas mantêm blocos posteriores em buffer, e fragmentos sobrepostos ou
  repetidos entregam cada byte uma única vez.
- `CidPool.on_new_connection_id(...)` valida o limite de CID ativo após
  contabilizar aposentadorias propostas, retornando sequências a aposentar na
  admissão e mantendo inalterados os IDs ativos e as marcas d'água de
  aposentadoria em caso de rejeição.

## Invariantes de protocolo {#protocol-invariants}

Principais invariantes das RFCs 9000 / 9001 / 9002 impostos em toda a árvore
do módulo:

| Invariante | Imposto em |
| --- | --- |
| `VERSION_1`, `VERSION_2` e `VERSION_NEGOTIATION` são mutuamente distintos; versões GREASE correspondem a `0x?A?A?A?A` | `core.net.quic.version` |
| O comprimento de `ConnectionId` fica estritamente dentro de `0..=20` bytes | `core.net.quic.connection_id` |
| `AckRanges` permanece sem sobreposição, estritamente decrescente, com lacuna ≥ 2 | `core.net.quic.ack_ranges` |
| A alocação de número de pacote por espaço é estritamente monotônica (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| A janela de congestionamento NewReno permanece igual ou superior a `2 * MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| A contagem de CIDs ativos do par nunca excede `active_connection_id_limit` | `core.net.quic.cid_pool` |
| A saída do servidor antes da validação satisfaz antiamplificação (`sent <= 3 * received`) | `core.net.quic.path` |
| Os parâmetros de transporte satisfazem todos os limites da RFC 9000 §18.2 (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| O prazo de timeout de ociosidade avança monotonicamente conforme a RFC 9000 §10.1 | `core.net.quic.idle_timeout` |

## API cliente/servidor de alto nível e transporte UDP {#high-level-client-server-api-and-udp-transport}

Para código de aplicação, `core.net.quic` exporta `QuicConfig`,
`QuicConnection`, `QuicListener` e `QuicStream`:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api` fornece ainda construtores de opções de endpoint
(`QuicClientOptions`, `QuicServerOptions`) e metades divididas de stream
(`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)`
preservando o ID do stream). Construtores de opções expõem `transport_params()`
(janela de conexão de 1 MiB para cliente, 10 MiB para servidor); observe que
`QuicClient.connect` e `QuicServer.bind` em `core.net.quic.api` são atualmente
stubs não conectados que retornam `Result.Err(...)` (use
`core.net.quic.{QuicConnection, QuicListener}` ou `connection_sm` +
`RealUdpTransport` / `ServerListener`).

Na camada de transporte:

- `RealUdpTransport.bind` vincula um endereço UDP (`local_addr()` retorna a
  porta efêmera atribuída quando vinculado à porta `0`), produz datagramas
  completos (`bytes()`, `peer_address()`, `ecn()`), rejeita datagramas que
  excedem `max_datagram_size()` com `TransportError.TooLarge` e libera a porta
  em `close()`. `core.net.quic.transport.batch_io` define a interface UDP em
  lote (`RealBatchUdp`, `BatchCapabilities`), embora os ganchos de kernel
  `recvmmsg`/`sendmmsg` no Linux não estejam atualmente conectados e recorram a
  E/S de datagrama único.
- `ServerListener.bind` multiplexa um socket UDP entre conexões recebidas via
  `receive_one().await` e `accept().await`, roteando pacotes `Initial`
  retransmitidos do cliente endereçados ou ao DCID original ou ao SCID
  escolhido pelo servidor.
- `SimNetwork` fornece uma rede determinística de datagramas em memória com
  perda de pacotes configurável para testes de simulação
  (`with_reorder_rate_bp` é armazenado em `SimNetwork`, enquanto a simulação de
  reordenação e latência ainda não é aplicada em `SimUdpTransport`).

:::note{title="Nota do interpretador para credenciais TLS dinâmicas"}
Liberar a última sessão de servidor em `ServerListener` pode atualmente
reportar um erro de destruição em uma credencial TLS encaixotada depois que a
porta UDP já foi liberada.
:::

## Descendo para `connection_sm` {#dropping-down-to-connectionsm}

Use `core.net.quic.connection_sm` ao integrar o QUIC com uma camada de
datagramas personalizada ou `SimNetwork`. `QuicConnectionSm<S>` avança por meio
de transições consumidoras (`promote_to_handshake`, `promote_to_app`, `close`,
`recv_peer_close`). `core.net.quic.connection_sm.handshake_driver.HandshakeDriver`
ingere fragmentos TLS via `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))`
(`CryptoChunk` reside em `core.net.quic.connection_sm.dispatch`) e expõe a
conclusão verificada via `completion()`.

| Etapa do laço de eventos | Ponto de entrada |
| --- | --- |
| Analisar pacote recebido | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Drenar quadros de saída | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Verificar conclusão do handshake | `HandshakeDriver.handshake_complete() -> Bool`, então `promote_to_app` |
| Avançar temporizadores de caminho | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Controle de congestionamento {#congestion-control}

Todos os três controladores implementam `core.net.quic.recovery.cc.CongestionCtrl`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — algoritmo de referência da RFC 9002, padrão em `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — controlador de crescimento cúbico da RFC 9438.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — máquina de estados BBR (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`) com filtros em janela de largura de banda e RTT mínimo.

## Observabilidade {#observability}

Preencha `QuicStats` via `set_counter` (totais acumulados) e `set_gauge`
(leituras instantâneas como RTT suavizado) usando nomes de métricas tipados de
`core.net.quic.stats`. `EndpointStats.merge_connection` soma contadores entre
snapshots (evite mesclar o mesmo snapshot acumulado duas vezes) e mantém o
valor mais recente não nulo de medidor.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Amostras de endpoint não carregam rótulo de conexão; amostras agregadas de
conexão usam `conn="aggregate"`.

## Páginas de aprofundamento {#deep-dive-pages}

- [Quadros (RFC 9000 §19)](/pt-br/docs/stdlib/net/quic/frames) — todas as 24 variantes de `QuicFrame`, codificação varint, regras de solicitação de ACK e sondagem.
- [Pacotes (RFC 9000 §17)](/pt-br/docs/stdlib/net/quic/packets) — Initial / Handshake / 0-RTT / Retry de cabeçalho longo, 1-RTT de cabeçalho curto, Version Negotiation, coalescência.
- [Criptografia (RFC 9001)](/pt-br/docs/stdlib/net/quic/crypto) — segredos Initial, selagem/abertura AEAD, proteção de cabeçalho, tag de integridade Retry, atualizações de chaves.
- [Parâmetros de transporte (RFC 9000 §18)](/pt-br/docs/stdlib/net/quic/transport-params) — catálogo completo de parâmetros, validação de limites, layout wire.
- [Recuperação (RFC 9002)](/pt-br/docs/stdlib/net/quic/recovery) — detecção de perdas, estimador de RTT, recuo de PTO, NewReno / CUBIC / BBR, pacing, descoberta de PMTU.

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.net.quic` (guarda-chuva) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` & `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## Veja também {#see-also}

- [`core.net.h3` / `core.net.http3`](/pt-br/docs/stdlib/net/http3/) — HTTP/3 e QPACK em camadas sobre QUIC.
- [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/) — handshake TLS 1.3 transportado dentro de quadros `CRYPTO` do QUIC.
- [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) — framework de servidor HTTP integrando endpoints QUIC/HTTP/3.
