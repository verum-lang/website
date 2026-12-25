---
title: Cliente QUIC
description: Construa um anúncio de cliente QUIC e codifique seus parâmetros de transporte.
locale: "pt-br"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/pt-br/docs/cookbook/quic-client"
---

# Cliente QUIC {#quic-client}

`QuicClientOptions.default()` constrói a oferta TLS 1.3 e os parâmetros de
transporte QUIC do cliente. O repositório de confiança padrão é vazio
(`TrustStore.empty()`). Use `QuicClientOptions.with_system_trust()` para
solicitar as âncoras de confiança do sistema e `with_alpn(protocols)`
(`List<List<Byte>>`) para definir os protocolos de aplicação codificados em
formato de transmissão a serem ofertados.

## Codificar o anúncio do cliente {#encode-the-client-advertisement}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

O anúncio codificado ocupa 53 bytes. Ele concede ao par uma janela de
recepção de conexão de 1 MiB e 256 KiB em cada fluxo. As contagens
iniciais de fluxos são de 100 fluxos bidirecionais e 100 fluxos
unidirecionais. O tempo limite de ociosidade é de 30 segundos e o limite
de IDs de conexão ativos é dois.

## Conectando {#connecting}

`QuicClient.connect(authority, opts).await` separa `authority`
(`"host:port"`, assumindo a porta 443 por padrão quando omitida) e a
resolve por meio de `core.net.dns.resolve_async`. Erros de resolução
produzem `QuicClientError.Resolve`. Após a resolução, a fachada de alto
nível relata `QuicClientError.Handshake` porque o transporte UDP/TLS de
handshake do cliente está indisponível. Abrir fluxos (`open_bidi_stream`,
`open_uni_stream`), enviar datagramas (`send_datagram`) e fechar (`close`)
retornam `QuicClientError.Closed` até que existam uma conexão negociada e
crédito de controle de fluxo do par.

## Observabilidade {#observability}

Registre medições coletadas pela aplicação em um retrato `QuicStats`. Um
contador mantém um total acumulado observado. Medidores (*gauges*) mantêm
medições individuais, como o RTT suavizado em microssegundos e a janela de
congestionamento em bytes.

```verum
mount core.net.quic.stats.{QuicStats, QuicCounter, QuicGauge};
mount core.net.quic.stats_prometheus.render_connection;

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

As amostras renderizadas carregam o rótulo de conexão `conn="conn-1"`.

## Veja também {#see-also}

- [`core.net.quic`](/pt-br/docs/stdlib/net/quic/) — referência do módulo e
  matriz de contratos de refinamento.
- [Pacotes](/pt-br/docs/stdlib/net/quic/packets) — formatos de transmissão
  QUIC.
- [`core.net.h3.client`](/pt-br/docs/stdlib/net/http3/) — API de
  requisição/resposta HTTP/3 construída por cima.
