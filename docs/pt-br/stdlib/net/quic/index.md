---
sidebar_position: 1
title: "core.net.quic — Transporte QUIC v1"
description: "Implementação pura em Verum das RFCs 9000 / 9001 / 9002 com invariantes tipados por refinamento e arquitetura de bombeamento em concorrência estruturada."
locale: "pt-br"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/pt-br/docs/stdlib/net/quic"
---

# `core.net.quic` — Transporte QUIC v1 {#core-net-quic-quic-v1-transport}

Uma implementação pura em Verum do QUIC versão 1 cobrindo as especificações de
transporte, criptografia e recuperação:

| Especificação | Título | Escopo |
|---------------|--------|--------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Enquadramento de pacotes, fluxos, controle de fluxo, validação de caminho, rotação de CID |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Proteção de pacotes Initial / Handshake / 1-RTT, atualização de chaves |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Contabilização de pacotes que solicitam ACK, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Consumido por `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | Constantes de `version.vr` e tratamento de GREASE |

A pilha é autocontida: sem dependência de C, sem rotas de escape por
intrínsecos. `core.net.quic.transport` abstrai sobre um soquete UDP, e
`core.net.quic.connection_sm` conduz a máquina de estados por conexão por meio
de atores no escopo de `nursery`, de modo que TX, RX e o temporizador de
detecção de perdas não possam sobreviver à conexão (regra de concorrência
estruturada de Verum, especificação §4.4).

## Mapa de módulos {#module-map}

O módulo é organizado por fronteira de seção da RFC. Cada módulo possui um
[orçamento de invariantes](#refinement-contracts): quando o sistema de tipos
consegue expressar uma propriedade de segurança, ele o faz por meio de
refinamento — essas colunas são os ponteiros compilados de descarga de
`verum verify`.

| Responsabilidade | Módulo | Tipos principais |
|------------------|--------|------------------|
| Versionamento | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| IDs de conexão | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| Pool de CIDs | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, encanamento NEW/RETIRE |
| Camada de pacotes | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Codec de quadros | `core.net.quic.frame` | `Frame` (27 variantes), `decode_frame`, `encode_frame` |
| Intervalos de ACK | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — não sobrepostos, decrescentes |
| Parâmetros de transporte | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Criptografia | `core.net.quic.crypto` | AEAD Initial/Handshake/1-RTT, proteção de cabeçalho, tag de integridade Retry |
| Validação de caminho | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, antiamplificação |
| Escalonamento de caminhos | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Máquina de estados de fluxo | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Máquina de estados de conexão | `core.net.quic.connection_sm` | Fases tipadas (`Initial → Handshake → OneRtt → Closing`) |
| Redefinição sem estado | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Perda e recuperação | `core.net.quic.recovery` | `LossDetector`, amostragem de RTT, agendamento de PTO |
| Controle de congestionamento | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | Protocolo `CongestionCtrl` + três algoritmos concretos |
| Atualização de chaves (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, limites de confidencialidade/integridade |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` em balde de tokens, `PacerDecision` |
| Temporizador de ociosidade (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Tokens de endereço (§8.1.3) | `core.net.quic.address_token` | `Token` opaco, selado por AES-GCM |
| Transporte / bomba UDP | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| Fachada de alto nível | `core.net.quic.api` | `QuicClient`, `QuicServer`, construtores voltados ao usuário |
| Observabilidade | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Contadores, formato de exposição |

`WeightedScheduler.next_path(&paths)` retorna um `Maybe<PathId>`. Ele escolhe
o caminho elegível com a menor razão entre seleções anteriores e peso. Empates
seguem a ordem dos caminhos. Um escalonador compartilhado contabiliza cada
seleção antes que a próxima chamada escolha um caminho. Caminhos aposentados e
caminhos com peso zero são ignorados. Um conjunto vazio de caminhos elegíveis
retorna `Maybe.None`.

## Arquitetura {#architecture}

Por conexão, o QUIC executa três responsabilidades concorrentes. A bomba pura
em Verum as modela como atores cooperativos dentro de um único escopo `nursery`
— nada mais pode legalmente sobreviver à conexão, que é o que faz a prova de
concorrência estruturada fechar.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌──────────────────────────────┐                         │
│                    │ temporizador de detecção     │◀─── callbacks PTO/OnAck │
│                    │ de perdas                    │                         │
│                    └──────────────┬───────────────┘                         │
│                                   │                                         │
│                                   ▼                                         │
│    escritas app ─▶ ┌─────────────────┐   pacing   ┌───────────────┐         │
│                    │  TX: bomba      │───────────▶│ UdpTransport  │         │
│                    │  ┌─ coalesce    │            │ .send(dgram)  │         │
│                    │  ├─ prot. cab.  │            └───────────────┘         │
│                    │  ├─ selo AEAD   │                                      │
│                    │  └─ build_packet│            ┌───────────────┐         │
│                    └─────────────────┘            │ UdpTransport  │         │
│                                                   │ .recv()       │         │
│                                                   └───────┬───────┘         │
│                                                           │                 │
│                    ┌─────────────────┐                    │                 │
│    leituras app ◀─ │  RX: bomba      │◀─── datagrama ─────┘                 │
│                    │  ┌─ abr. cab.   │                                      │
│                    │  ├─ abr. AEAD   │                                      │
│                    │  ├─ decod. quad.│                                      │
│                    │  └─ despacho SM │                                      │
│                    └────────┬────────┘                                      │
│                             │                                               │
│                             ▼                                               │
│       SM de Conexão (tipada) ─▶ FC de fluxo ─▶ {MAX_DATA, MAX_STREAM_DATA}  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Três compromissos de projeto moldam cada camada:

1. **Invariantes tipados por refinamento** sempre que verificáveis por máquina
   (§4.6 intervalos de ACK, §8.1.3 antiamplificação, §5.1.1 limite de CIDs
   ativos, RFC 9002 §7.2 piso de cwnd). Violações falham no construtor, não no
   par.
2. **Transições de fase tipadas** (`Initial → Handshake → OneRtt → Closing`)
   codificadas como o parâmetro de tipo da máquina de estados da conexão — o
   compilador proíbe o envio de quadros 1-RTT antes que o handshake seja
   concluído.
3. **Nenhum estado mutável compartilhado fora de um único `nursery`**. A fila
   TX, o despachante RX e o temporizador de detecção de perdas são irmãos no
   escopo da conexão; o cancelamento da conexão cancela todos os três
   atomicamente.

### Recebimento de fluxos e rotação de IDs de conexão {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` retorna o prefixo contíguo a partir do próximo byte não
lido e um sinalizador indicando que atingiu o tamanho final. Uma lacuna deixa
bytes posteriores em buffer. Fragmentos sobrepostos e repetidos entregam cada
byte uma única vez, inclusive quando um novo fragmento une dois trechos em
buffer.

`CidPool.on_new_connection_id(...)` verifica o limite ativo após contabilizar
as aposentadorias propostas. Uma admissão bem-sucedida retorna as sequências a
aposentar. Uma admissão rejeitada preserva os IDs ativos e a marca d'água de
aposentadoria.

## Contratos de refinamento {#refinement-contracts}

Dez invariantes (V1–V10) sustentam a garantia de correção do protocolo QUIC —
exclusão mútua de versões, limite de comprimento do ID de conexão,
monotonicidade de intervalos de ACK, monotonicidade de números de pacote, piso
de janela do NewReno, limite de CIDs ativos, razão de antiamplificação,
validade e limites de endereço do par nos parâmetros de transporte e validação
da cadeia X.509. Cada um deles é codificado nos tipos e descarregado por
`verum verify`:

| # | Invariante | Módulo | Arquivo de teorema |
|---|------------|--------|--------------------|
| V1 | Constantes de versão mutuamente exclusivas | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` não sobrepostos, estritamente decrescentes, lacuna ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (monotonicidade de PN) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` antes do caminho validado | `path` | `v7_anti_amp_theorem.vr` |
| V8 | `peer_addr` de parâmetros de transporte válido (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Limites de parâmetros de transporte (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Temporizador de ociosidade monotônico | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Execute `verum audit --framework-axioms` em um projeto que importe
transitivamente `core.net.quic` para ver a fronteira confiável completa dessas
provas; todas as citações externas de cada teorema (números de RFC, provadores
de teoremas consultados) aparecem nessa auditoria.

## Uso da fachada de alto nível {#using-the-high-level-facade}

`core.net.quic.api` exporta os construtores de opções de extremidade e os
tipos de manipulador de fluxo `QuicApiStream`, `QuicSendStream` e
`QuicRecvStream`. `QuicApiStream.into_halves()` preserva o ID do fluxo em
ambas as metades.

Ambos os construtores de opções expõem `transport_params()`, uma visão somente
leitura dos limites de recebimento que a extremidade local anuncia. Um cliente
anuncia uma janela de conexão de 1 MiB e um servidor anuncia 10 MiB. Os
parâmetros autenticados do par estabelecem o crédito inicial do remetente.

A fachada de cliente relata `QuicClientError.Handshake` após uma resolução de
nomes bem-sucedida. A fachada de servidor relata `QuicServerError.Bind`. Para
codificar o anúncio local, consulte
[Parâmetros de transporte QUIC](/pt-br/docs/stdlib/net/quic/transport-params).

Na camada UDP, `RealUdpTransport.bind` vincula um endereço de soquete e
`local_addr()` retorna a porta atribuída, inclusive quando o chamador
solicitou a porta zero. Cada `recv()` bem-sucedido retorna um datagrama
completo. Use `bytes()`, `peer_address()` e `ecn()` sobre o resultado. Um
datagrama acima de `max_datagram_size()` produz `TransportError.TooLarge`.
Chamar `close()` consome a extremidade e libera sua porta.

`ServerListener.bind` compartilha uma única extremidade UDP vinculada entre
suas conexões. Chame `receive_one().await` para processar um datagrama. Um
Initial autenticado de cliente cria uma conexão quando há capacidade disponível.
Seu ACK vem da porta vinculada do ouvinte. Initials retransmitidos do mesmo
par podem endereçar tanto o ID de destino original quanto o ID do servidor
enquanto o handshake estiver em andamento. `accept().await` aguarda o TLS
verificar o Finished. Liberar a última sessão pode relatar um erro de
destruição para uma credencial TLS encaixotada depois que a porta UDP já foi
liberada.

## Descendo para a máquina de estados de conexão {#dropping-down-to-the-connection-sm}

A máquina de estados tipada em `core.net.quic.connection_sm` é o ponto de
entrada quando um transporte personalizado (como uma camada de datagramas não
UDP ou a `SimNetwork` em memória) fica abaixo do QUIC. `QuicConnectionSm<S>`
codifica a fase do handshake em seu parâmetro de tipo — começando em
`QuicConnectionSm<Initial>` e consumindo o estado anterior na transição por
meio de `promote_to_handshake` (`QuicConnectionSm<Handshake>`), `promote_to_app`
(`QuicConnectionSm<OneRtt>`), `close` (`QuicConnectionSm<Closing>`) e
`recv_peer_close` (`QuicConnectionSm<Draining>`). Como cada transição retorna um
tipo distinto, o compilador impõe a progressão do handshake estaticamente em
vez de verificar um sinalizador booleano mutável em um laço.

Um laço de eventos que toma emprestado um `HandshakeDriver` alimenta bytes TLS
recebidos com `driver.receive_crypto_chunk(chunk)`, construindo cada fragmento
via `CryptoChunk.new(space, offset, bytes)` de
`core.net.quic.connection_sm.dispatch`. Cada espaço de números de pacote mantém
deslocamentos de bytes independentes; o driver armazena em buffer mensagens TLS
incompletas, espera a mensagem `Finished` do par no espaço `Handshake` e
expõe o resultado verificado por meio de `driver.completion()` enquanto o
driver permanecer ativo.

| Etapa do laço de eventos | Ponto de entrada |
|---|---|
| Analisar um pacote de entrada | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Drenar quadros de saída | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Verificar conclusão do handshake | `HandshakeDriver.handshake_complete() -> Bool`, depois `promote_to_app` |
| Avançar temporizadores de caminho | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` fornece um injetor determinístico de perda de pacotes em memória
para testar a SM em unidade sob padrões arbitrários de perda
(`vcs/specs/L2-standard/net/quic/` — cada ponto de conformidade com a RFC tem
um cenário conduzido por SimNetwork).

## Controle de congestionamento {#congestion-control}

Três algoritmos são fornecidos sob o mesmo protocolo `CongestionCtrl`:

```verum
type CongestionCtrl is protocol {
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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — o controlador de
  referência da RFC 9002. Escolha padrão para testes de conformidade. O
  invariante V5 (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) é verificado por máquina a cada
  atualização de janela.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — implementação da RFC 9438,
  correspondente ao algoritmo implantado em BSD/Linux. A função de janela de
  crescimento cúbico é refinada de modo que a reta tangente seja avaliada
  apenas em aritmética de ponto fixo.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — fases do BBRv1 (Startup, Drain,
  ProbeBw, ProbeRtt) com filtros de largura de banda / min-RTT.

Troque de controlador construindo a SM de conexão com uma implementação
diferente de `CongestionCtrl` — a SM é genérica sobre ele.

## Observabilidade {#observability}

As aplicações preenchem `QuicStats` com as medições que coletam. Use
`set_counter` para totais cumulativos e `set_gauge` para amostras como o RTT
suavizado. Ambas as operações recebem um nome de métrica tipado de
`core.net.quic.stats`. Um novo instantâneo inicia em zero.

`EndpointStats.merge_connection` soma os contadores dos instantâneos
fornecidos a ele. Para cada medidor, ele mantém a leitura não nula mais
recente. Mesclar o mesmo instantâneo cumulativo duas vezes, portanto, conta
seus totais duas vezes. Os contadores da extremidade e o medidor de conexões
ativas são registrados separadamente.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

As amostras da extremidade não possuem rótulo de conexão. As amostras
agregadas de conexão usam `conn="aggregate"`.

## Infraestrutura de testes {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — substituto determinístico de UDP em
  memória com taxa de perda, janela de reordenação e distribuição de atraso
  configuráveis.
- Todos os testes de resposta conhecida da RFC 9001 §A.1–§A.5 (segredos Initial,
  tag de integridade Retry, máscaras de proteção de cabeçalho para AES-128 e
  ChaCha20) residem em `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- Ida e volta da codificação de inteiros de comprimento variável da RFC 9000
  §A.1 — consulte `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## Veja também {#see-also}

- [`core.net.h3`](/pt-br/docs/stdlib/net/http3/) — HTTP/3 + QPACK se apoiam sobre esta camada.
- [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/) — driver de handshake TLS 1.3 que
  `connection_sm` consome por meio do caminho de quadros CRYPTO.
- [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) — pools de conexões,
  verificações de integridade e disjuntores se apoiam sobre esta camada
  (agnósticos ao transporte).

## Páginas de aprofundamento {#deep-dive-pages}

O mapa acima apresenta a superfície; as páginas dedicadas abaixo cobrem cada
subsistema com o layout exato em bytes na transmissão, contratos de refinamento
e referências a arquivos KAT:

- [Quadros (RFC 9000 §19)](/pt-br/docs/stdlib/net/quic/frames) — todos os 20 tipos de
  quadro + DATAGRAM, classes de tamanho de varint, classificação entre
  solicitação de ACK e sondagem.
- [Pacotes (RFC 9000 §17)](/pt-br/docs/stdlib/net/quic/packets) — Initial / Handshake /
  0-RTT / Retry com cabeçalho longo, 1-RTT com cabeçalho curto, Negociação de
  Versão.
- [Criptografia (RFC 9001)](/pt-br/docs/stdlib/net/quic/crypto) — segredos Initial,
  proteção de cabeçalho (AES-ECB + ChaCha20), tag de integridade Retry.
- [Parâmetros de transporte (RFC 9000 §18)](/pt-br/docs/stdlib/net/quic/transport-params) — os 19
  parâmetros na transmissão, teorema de limites V9, disciplina de
  codificação/decodificação.
- [Recuperação (RFC 9002)](/pt-br/docs/stdlib/net/quic/recovery) — detecção de perdas,
  estimador de RTT, recuo de PTO, NewReno / CUBIC / BBR.

## Status {#status}

Todos os módulos listados no mapa possuem implementações puras em Verum,
enquanto a cobertura de conformidade varia por submódulo (`stable`, `partial`,
`regression-only` ou `unverified` no inventário de conformidade). Uma linha
`unverified` não tem resultado de conformidade registrado e não representa
nem aprovação nem falha. Inspecione as linhas dos módulos diretamente em
`core-tests/INVENTORY.md`:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

Os arquivos de teoremas de refinamento para as obrigações V1–V10 residem em
três diretórios de conformidade sob `vcs/specs/L2-standard/`:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork` fornece reprodução determinística para testes de integração, e
`core.net.quic.transport.batch_io` expõe `recvmmsg` e `sendmmsg` no Linux.
CUBIC e BBR seguem a RFC 9438 e `draft-ietf-ccwg-bbr`.
