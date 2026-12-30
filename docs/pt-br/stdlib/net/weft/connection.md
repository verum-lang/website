---
sidebar_position: 8
title: Connection — pipeline HTTP/1.1
description: "Laço keep-alive HTTP/1.1 por conexão com decodificação de entrada em blocos (chunked), prazos por fase, limite de tamanho de carga útil, negociação de encerramento de conexão ciente de drenagem e cancelamento em cada leitura."
status: partial
status_detail: "core-tests/net/weft/connection passa no interpretador cobrindo padrões e clonagem de ConnectionConfig e variantes de ConnError; o atendimento HTTP/1.1 de ponta a ponta e a paridade AOT nativa exigem validação separada."
locale: "pt-br"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/pt-br/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Pipeline HTTP/1.1 por conexão. Uma única tarefa gerada conduz um único
fluxo `WeftTransport` (TCP simples, TCP encapsulado em TLS ou um transporte
personalizado) através do laço keep-alive enquanto chegam requisições, saindo
quando o cliente fecha, o listener drena, um prazo expira ou o token de
cancelamento dispara.

Fonte: `core/net/weft/connection.vr`.

## Início rápido {#quick-start}

Crie uma configuração HTTP/1.1 por conexão usando os limites padrão e os prazos por fase:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## Resumo da API {#api-summary}

| Símbolo | Papel | Comportamento principal |
|---|---|---|
| `ConnectionConfig` | Limites e prazos por conexão | `default()` define máximo de requisição de 1 MiB, buffer de leitura de 16 KiB, keep-alive ativo, prazos de 5 s para cabeçalho / 30 s para corpo / 60 s de ociosidade; `with_pool` e `with_arena_pool` habilitam slabs/arenas em pool. |
| `serve_http1<T, S>(...)` | Laço de pipeline keep-alive HTTP/1.1 | Verifica `CancellationToken` e a flag `draining` do listener em cada iteração, impõe prazos por fase, carimba `x-weft-submitted-at` e invoca o `Handler`. |
| `ConnError` | ADT tipado de falha de conexão | Distingue `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), sintaxe de rede malformada (`Parse`) e erros de E/S de transporte; implementa `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // padrão 1 MiB
    public read_buffer_capacity: Int,       // padrão 16 KiB
    public keep_alive: Bool,                // padrão true
    public header_deadline_ms: Int,         // padrão 5_000 (0 desabilita)
    public body_deadline_ms: Int,           // padrão 30_000 (0 desabilita)
    public idle_deadline_ms: Int,           // padrão 60_000 (0 desabilita)
    pool: Maybe<Shared<BufferPool>>,        // privado; padrão Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // privado; padrão Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` implementa `Clone`. Substituições no nível da aplicação fluem
através de `WeftApp.with_connection_config(cfg)` (`ListenerConfig.connection` é
privado e `ListenerConfig.with_connection_config` é `public(in core.net.weft)`).
Optar por `with_pool` aluga um slot de `BufferHandle` por mensagem e espelha as
leituras recebidas nesse slab; optar por `with_arena_pool` aluga um
`ArenaLease` por requisição cuja arena é redefinida ao ser descartada.

## `serve_http1` — o ponto de entrada do pipeline {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

O executor detém a posse do handler durante a duração da conexão. O
laço HTTP/1.1 toma esse handler emprestado a cada requisição.

Comportamento:

1. **Verificação do token** no topo de cada iteração do laço. Se cancelado,
   retorna `Result.Err(ConnError.Cancelled)`.
2. **Verificação de drenagem** — se a flag `draining` no nível do listener estiver definida,
   o keep-alive é desabilitado para a próxima mensagem para que a resposta seja
   carimbada com `Connection: close` e o laço saia após escrevê-la.
3. **Leitura da requisição** — acumula bytes via `read_until` com o prazo
   de fase ativo (`header_deadline_ms` na primeira requisição; `idle_deadline_ms`
   antes do primeiro byte de requisições keep-alive subsequentes, alternando para
   `header_deadline_ms` no primeiro byte) e alimenta `HttpParser` para obter
   `ParseProgress.Done { consumed, body_len, body_start }` ou `ParseProgress.Error`
   (erros de análise de cabeçalho retornam `ConnError.Parse(e)` diretamente sem
   escrever uma resposta `400`). Exceder `max_request_size` retorna `413`
   (`ConnError.TooLarge`); a expiração de um prazo retorna `408`
   (`ConnError.ReadTimeout`).
4. **Carimbo de tempo de permanência** — registra `x-weft-submitted-at` (ms) para que
   a camada de admissão CoDel possa calcular o tempo de fila a jusante.
   Qualquer valor fornecido pelo cliente é preservado como
   `x-weft-submitted-at-client` para detectar tentativas de injeção.
5. **Leitura do corpo** — `content-length` ou `chunked` sob `body_deadline_ms`. Limite rígido
   em `max_request_size`. Corpos excedentes retornam `413` (`ConnError.TooLarge`),
   blocos malformados retornam `400` (`ConnError.Parse`) e estouros de prazo do corpo
   retornam `408` (`ConnError.ReadTimeout`).
6. **Despacho** para `app.handle(request)` dentro de uma barreira de pânico `try ... recover`.
   Erros do handler são renderizados por meio de `IntoResponse`; um pânico no handler produz
   um `500 Internal Server Error` genérico com `Connection: close` sem ecoar
   a carga útil do pânico.
7. **Carimbo** de `Connection: keep-alive` ou `Connection: close` na
   resposta com base na versão HTTP, no cabeçalho `Connection` da requisição,
   na configuração do servidor, na recuperação de pânico e no estado de drenagem.
8. **Escrita da resposta** — serializa o quadro de resposta em `List<Byte>` e o envia
   via `stream.write_frame(out).await`. Erros de E/S retornam
   `Result.Err(ConnError.IoFailed(e))`.
9. **Laço ou retorno** — a decisão interna de keep-alive continua para a
   próxima requisição ou sai de forma limpa com `Result.Ok(())`.

## `ConnError` — erros tipados do laço de conexão {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // o erro tipado, não Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // proteção contra slowloris
    | HandlerError(WeftError);
```

`ConnError` implementa `Display`, `Debug`, `PartialEq` e `Eq`. Essas variantes
nunca chegam ao cliente como bytes na rede — são classificações internas para
registro em log e métricas. A resposta de rede já foi escrita (ou não pôde
ser escrita) no momento em que o erro emerge.

## Carimbo de tempo de permanência {#sojourn-time-stamping}

O carimbo é um timestamp em milissegundos capturado quando a conexão
começa a ler a requisição. `CoDelLayer` (`core.net.weft.backpressure`) lê
`x-weft-submitted-at` e calcula `now - stamp` como o tempo de permanência
da requisição. Quando o tempo de permanência mínimo observado em uma janela
deslizante `interval_ms` (padrão `100` ms) excede `target_ms` (padrão `5` ms),
o CoDel entra em modo de descarte e rejeita requisições excedentes com
`WeftError.Overloaded`.

O carimbo também é útil para rastreamento: a duração entre a aceitação e o
início do handler fornece a profundidade da fila sem instrumentar camadas
intermediárias.

## Codificação de transferência em blocos (chunked) {#chunked-transfer-encoding}

A decodificação da entrada em blocos passa por `ChunkedDecoder` de
`core.net.http_parser`. O decodificador é alimentado com fatias de buffer
acumuladas e emite variantes de `ChunkProgress`:

- `ChunkOutput { consumed, data_start, data_len }` para a carga útil de cada
  bloco (a conexão anexa `data_len` bytes ao buffer de saída
  do corpo);
- `ChunkEnd { consumed }` após o bloco de comprimento zero e o terminador de trailer.
  A contagem inclui a linha em branco final.
- `ChunkNeedMore` quando são necessários mais bytes (a conexão lê
  mais do fluxo e realimenta);
- `ChunkErr(error)` em caso de violação de protocolo — a conexão escreve
  uma resposta 400 e retorna `ConnError.Parse(error)`.

O limite rígido para o tamanho total do corpo decodificado é `max_request_size`. Um
cliente malicioso ou defeituoso não pode esgotar a memória transmitindo blocos
indefinidamente.

Respostas do lado do servidor usam enquadramento de comprimento de conteúdo fixo; streaming
de resposta em blocos (chunked) não está disponível.

## Decisão de keep-alive {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Regras:

- Se a configuração do servidor desabilitar keep-alive ou o listener estiver
  drenando, retorna `false`.
- Para HTTP/1.1: keep-alive **a menos que** o cliente tenha enviado
  `Connection: close`.
- Para HTTP/1.0: keep-alive **somente se** o cliente tiver enviado
  `Connection: keep-alive`.
- Para outras versões: sem keep-alive (HTTP/2 / HTTP/3 usam sua própria
  multiplexação; este caminho não deve ser alcançado).

A comparação é `eq_ignore_case` rápida em ASCII sobre o valor emprestado —
sem nova alocação de `Text` por requisição.

## Propagação de cancelamento {#cancellation-propagation}

Cada leitura de cabeçalho e corpo usa `read_until` com o
`CancellationToken` da conexão e o prazo de fase ativo. O fluxo:

1. `accept_loop` clona o token do nível do listener para a tarefa
   gerada.
2. `serve_http1` verifica `token.is_cancelled()` no topo de cada iteração do laço.
3. Dentro de `read_until`, cada poll verifica `token.throw_if_cancelled()` e o
   prazo de fase antes de chamar `poll_transport_read`.
4. Os pontos de `await` do handler também podem observar o mesmo token quando
   propagado por meio de `provide CancellationToken = ...`.

Quando o encerramento é solicitado, toda conexão ociosa ou em leitura observa o
cancelamento no seu próximo poll ou dentro de `idle_deadline_ms` / `header_deadline_ms`,
enquanto uma `write_frame` ativa termina de transmitir sua resposta, a menos que o
transporte falhe ou esteja semifechado (half-closed).

## Limitações conhecidas {#known-limitations}

- As respostas do lado do servidor usam enquadramento fixo com `Content-Length`; o streaming de resposta em blocos (chunked) não é implementado em `serve_http1`.
- O pipelining de requisições HTTP/1.1 (múltiplas requisições em voo simultaneamente em um único fluxo TCP) não é suportado.
- Upgrades de protocolo HTTP (como WebSocket) são tratados separadamente por `WsServer` em vez de serem promovidos no local a partir de `serve_http1`.

## Documentação relacionada {#related-documentation}

- [Listener](./listener)
- [Transporte](./transport)
- [TLS](../tls/)
