---
title: Servidor de eco TCP
description: Um servidor e cliente de eco bloqueantes completos, enquadramento de fluxo de bytes, E/S parcial e erros de socket.
locale: "pt-br"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/pt-br/docs/cookbook/tcp"
---

# Servidor de eco TCP {#tcp-echo-server}

O TCP transporta um fluxo ordenado de bytes. Uma escrita pode chegar em várias
leituras, e várias escritas podem chegar em uma leitura. Um protocolo de aplicação
deve especificar seus próprios limites de mensagem.

Os programas abaixo usam sockets bloqueantes e atendem uma conexão. Eles são um
ponto de partida para entender o comportamento do transporte. Admissão concorrente,
prazos de requisição, cancelamento e drenagem exigem lógica adicional de servidor;
consulte [o listener do Weft](/pt-br/docs/stdlib/net/weft/listener).

Para um listener assíncrono, `accept_async().await` aguarda uma conexão.
Use `accept_future()` quando um executor ou um braço de `select` precisar fazer
poll explícito do accept. Um listener vazio retorna `Pending`. Descartar o
future pendente mantém o listener aberto e as conexões enfileiradas disponíveis
para accepts posteriores. Após `Ready`, crie um novo future para a próxima conexão —
fazer poll novamente de um `TcpAcceptFut` concluído gera panic. Para accepts com
suporte a cancelamento, use `accept_cancellable(&token)`.

## Servidor {#server}

Salve este programa completo em `src/main.vr` de um cog e execute
`verum run --tier interpret`. Ele faz bind na interface loopback, aceita um cliente,
ecoa cada bloco recebido e encerra quando o cliente fecha seu lado de escrita.

```verum
mount core.net.tcp.{TcpListener, TcpStream};
mount core.io.protocols.{Read, Write, StreamError};

fn echo_once() -> Result<(), StreamError> {
    let listener = TcpListener.bind("127.0.0.1:7777")?;
    print("listening on 127.0.0.1:7777");
    let (accepted, _) = listener.accept()?;
    let mut stream: TcpStream = accepted;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;

    let mut buffer: List<Byte> = List.with_capacity(4096);
    while buffer.len() < 4096 { buffer.push(0); }
    loop {
        let count = stream.read(buffer.as_mut_slice())?;
        if count == 0 { break; }
        stream.write_all(&buffer.as_slice()[..count])?;
    }
    Result.Ok(())
}

fn main() {
    echo_once().unwrap();
}
```

`read` inicializa apenas os primeiros `count` bytes. O servidor escreve esse prefixo,
e não o restante não utilizado do buffer. Seu requisito de memória não cresce
com a quantidade de bytes enviados durante a conexão.

## Cliente {#client}

Execute este segundo programa completo a partir de outro cog enquanto o servidor estiver aguardando:

```verum
mount core.net.tcp.{TcpStream, Shutdown};
mount core.io.protocols.{Read, Write, StreamError};

fn ping() -> Result<(), StreamError> {
    let mut stream = TcpStream.connect("127.0.0.1:7777")?;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;
    stream.write_all("ping\n".as_bytes())?;
    stream.shutdown(Shutdown.Write)?;

    let mut reply: [Byte; 5] = [0; 5];
    stream.read_exact(&mut reply[..])?;
    assert_eq(Text.from_utf8(&reply[..]).unwrap(), "ping\n");
    Result.Ok(())
}

fn main() {
    ping().unwrap();
    print("echo received");
}
```

O cliente conhece o comprimento da resposta, então usa `read_exact`. Fechar a metade
de escrita sinaliza fim de entrada ao servidor enquanto mantém a metade de leitura
disponível para a resposta. Um protocolo que mantém conexões abertas precisa de
outro delimitador, como um prefixo de comprimento ou um marcador de fim.

## Operações parciais e buffers vazios {#partial-operations-and-empty-buffers}

`write` retorna o número de bytes aceitos pelo transporte. Esse número pode ser
menor que o slice fornecido (uma única chamada bloqueante prepara no máximo
4096 bytes por chamada de sistema). `Write.write_all` repete a operação até que todos
os bytes sejam escritos ou ocorra um erro; uma escrita sem progresso retorna `WriteZero`.
Uma escrita bem-sucedida significa que o transporte local aceitou os dados, não que
a aplicação remota os processou ou persistiu.

`read` pode retornar menos bytes do que o solicitado. Com um destino não vazio,
`Ok(0)` significa que o par fechou seu lado de escrita. Um destino vazio também
retorna zero e, portanto, não pode ser usado para detectar desconexão.
`Read.read_exact` preenche todo o destino ou reporta um erro, incluindo
`UnexpectedEof` em um fim de entrada inesperado.

Operações síncronas aceitam slices de bytes, incluindo slices em `List<Byte>`
e arrays fixos. Sua unidade observável é o byte, independentemente da
representação interna do contêiner. Dados binários, incluindo bytes nulos, não
devem ser convertidos por meio de texto.

## Tempos limite e tratamento de erros {#timeouts-and-error-handling}

`set_read_timeout` e `set_write_timeout` aceitam `Maybe.Some(milliseconds)`;
`Maybe.None` desabilita o tempo limite correspondente do socket. Esses são limites
em nível de socket para operações bloqueantes individuais. Eles não impõem um prazo
para uma requisição inteira. Para limitar o próprio handshake inicial de conexão, use
`TcpStream.connect_timeout(address, timeout_ms)`, que aplica um único orçamento
em milissegundos entre os endpoints resolvidos (a resolução síncrona de endereços
conta para o orçamento) e retorna um `TcpStream` bloqueante.

Os erros são valores `StreamError` (reexportados como `IoError` em `core.io`). Inspecione
`error.kind()` para obter um `IoErrorKind`; não faça pattern-match com variantes
fictícias como `IoError.Timeout` ou `IoError.Cancelled`. Tempos limite de socket podem
aparecer como `WouldBlock` ou `TimedOut`, dependendo do sistema operacional.

| Tipo de erro | Significado e resposta |
|---|---|
| `WouldBlock`, `TimedOut` | Sem progresso dentro das restrições operacionais do socket. Aplique a política de novas tentativas ou prazo da aplicação. |
| `ConnectionReset`, `BrokenPipe` | A conexão não pode mais ser usada para a operação tentada. Encerre essa sessão. |
| `ConnectionRefused` | O destino recusou a conexão. Limite as novas tentativas e o backoff. |
| `AddrInUse` | O endereço de bind está ocupado. Selecione um endereço disponível ou configure deliberadamente o compartilhamento de listener. |
| `Interrupted` | Uma chamada de sistema foi interrompida. Tente novamente apenas enquanto a aplicação ainda permitir a operação. |
| `UnexpectedEof` | O par encerrou o fluxo antes de `read_exact` concluir. Trate a mensagem como truncada. |

## Opções de socket e serviços concorrentes {#socket-options-and-concurrent-services}

`set_nodelay(true)` desabilita o algoritmo de Nagle. Escolha conforme os requisitos
de latência e tamanho de pacote do protocolo. `set_keepalive(true)` habilita o
keepalive TCP; ele não substitui prazos da aplicação.

`TcpListener` e `TcpStream` são tipos de recurso `affine` que detêm a posse de seus
sockets vinculados ou conectados. Passar qualquer um dos handles por valor transfere
a posse; empreste um listener para aceitar conexões ou inspecionar `local_addr()`.
Descartar o detentor fecha o descritor de arquivo subjacente.

Backlog e compartilhamento de listener são escolhidos no momento do bind com
`TcpListener.bind_with_backlog(address, backlog)` (o backlog padrão é 1024) ou
`TcpListener.bind_reuseport(address)`. Um backlog de listen é um limite da fila do
kernel, não um limite para manipuladores ativos da aplicação. Imponha este último separadamente.

A superfície de E/S assíncrona (`AsyncRead`, `AsyncWrite`, `read_async`, `write_async`,
`write_all_bytes`, `read_cancellable`, `write_cancellable`) opera sobre buffers
`List<Byte>` (ou `&[Byte]` para `write_all_bytes`). `AsyncRead.poll_read` e
`read_async` leem até `buf.capacity()` bytes (limitados a 64 KiB por poll)
e anexam os bytes recebidos a `buf`, portanto pré-aloque capacidade com
`List.with_capacity(...)`; em contrapartida, o `Read.read` síncrono sobrescreve um
slice mutável fornecido. Não misture esses contratos de buffer. Revise também
[chamadas async ansiosas e handles de tarefa](/pt-br/docs/cookbook/async-basics) antes de
transformar um laço bloqueante de accept em um serviço concorrente. Um modificador `async`
por si só não estabelece atendimento concorrente, limpeza em cancelamento nem drenagem limitada.

## Veja também {#see-also}

- [API de rede](/pt-br/docs/stdlib/net)
- [Listener do Weft e limites de conexão](/pt-br/docs/stdlib/net/weft/listener)
- [Noções básicas de async / await](/pt-br/docs/cookbook/async-basics)
- [Tratamento de erros](/pt-br/docs/language/error-handling)
