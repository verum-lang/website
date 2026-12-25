---
title: Servidor QUIC
description: Codifique os parâmetros de transporte do servidor QUIC e inspecione a API de escuta.
locale: "pt-br"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/pt-br/docs/cookbook/quic-server"
---

# Servidor QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` recebe uma cadeia de
certificados DER iniciada pela folha (`List<List<Byte>>`) e um
`Heap<dyn CertSigner>`. Implemente o protocolo `CertSigner` de
`core.net.tls13.handshake.server_sm` para selecionar um esquema de
assinatura TLS (`scheme(&self) -> SignatureScheme`) e assinar uma entrada
CertificateVerify (`sign(&self, scheme, signed_input)`). Ler os parâmetros
de transporte anunciados não invoca a chave de assinatura. Para
inspecionar o anúncio do servidor independentemente das credenciais, use
`TransportParams.server_defaults()`.

Para cadeias de certificados PEM, `Certificate.from_pem_chain` em
`core.security.x509.credential` preserva a ordem dos blocos de
certificados.

## Anúncio do servidor {#server-advertisement}

`opts.transport_params()` toma emprestados os parâmetros para passar a
`core.net.quic.transport_params.encode`. O servidor concede ao seu par uma
janela de recepção de conexão de 10 MiB e 1 MiB em cada fluxo. Ele anuncia
128 fluxos em cada direção, um tempo limite de ociosidade de 30 segundos e
um limite de IDs de conexão ativos de quatro. Use `opts.with_alpn(protocols)`
(`List<List<Byte>>`) para definir as preferências ALPN do servidor.

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

O anúncio padrão codificado do servidor ocupa 53 bytes.

## Escutando {#listening}

`QuicServer.bind(addr, opts).await` analisa `addr` via
`SocketAddr.from_text`. A fachada de alto nível retorna
`QuicServerError.Bind` em caso de falha na análise do endereço ou de
transporte de escuta UDP indisponível. `accept().await` retorna
`QuicServerError.Closed` sem um ouvinte vinculado, e `accept_loop(handler)`
conduz `accept()` até `QuicServerError.Closed`. Um transporte de escuta
vinculado e um handshake TLS concluído são pré-requisitos para uma conexão
aceita e seus fluxos.

## Observabilidade {#observability}

Mantenha um `EndpointStats` no componente que coleta medições. Mescle o
retrato final de cada conexão uma única vez e atualize o medidor de
conexões ativas quando a contagem mudar.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Passe o retrato do endpoint para `render_endpoint` de
`core.net.quic.stats_prometheus` para produzir a saída no formato de
exposição de texto do Prometheus para uma resposta de métricas.

## Veja também {#see-also}

- [`core.net.quic`](/pt-br/docs/stdlib/net/quic/) — referência do módulo.
- [Parâmetros de transporte](/pt-br/docs/stdlib/net/quic/transport-params) —
  o que é anunciado em `EncryptedExtensions` do servidor.
- [Handshake TLS 1.3](/pt-br/docs/stdlib/net/tls/handshake) — máquina de
  estados tipada do servidor que conduz cada handshake.
