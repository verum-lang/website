---
sidebar_position: 5
title: "Parâmetros de transporte QUIC (RFC 9000 §18)"
description: "Layout na rede, catálogo completo de parâmetros, teorema de limites V9 e disciplina de codificação/decodificação."
locale: "pt-br"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/pt-br/docs/stdlib/net/quic/transport-params"
---

# Parâmetros de transporte QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Os parâmetros de transporte são trocados dentro da extensão TLS 1.3
`quic_transport_parameters` (ID 57). Cada parâmetro é:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← comprimento em bytes do valor
    Parameter Value (..),
}
```

Parâmetros escalares codificam seu valor como um varint QUIC dentro da
região de valor; parâmetros de sinalizador (flag) têm valor de comprimento zero; parâmetros
complexos (`preferred_address`) carregam uma subestrutura.

Uma nova conexão impõe seus limites locais de recebimento imediatamente. O crédito
remoto de envio começa em zero. Após autenticar os parâmetros de transporte do par,
chame `install_peer_parameters(params)` em `QuicConnectionSm<Handshaking>` para
instalar os limites iniciais de bytes e fluxos do par. O método retorna
`Result<(), QuicError>`, rejeitando uma chamada repetida ou um conjunto de parâmetros que falhe
na verificação de limites.

## Catálogo de parâmetros {#parameter-catalogue}

| ID | Nome | Tipo | Padrão | Portador |
|----:|------|------|--------|----------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 bytes) | ausente | apenas servidor |
| 0x01 | `max_idle_timeout` | varint ms | 0 (desabilitado) | ambos |
| 0x02 | `stateless_reset_token` | 16 bytes | ausente | apenas servidor |
| 0x03 | `max_udp_payload_size` | varint | 65527 | ambos (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | ambos |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | ambos |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | ambos |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | ambos |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | ambos (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | ambos (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | ambos (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | ambos (< 16384) |
| 0x0C | `disable_active_migration` | flag | ausente | ambos |
| 0x0D | `preferred_address` | struct | ausente | apenas servidor |
| 0x0E | `active_connection_id_limit` | varint | 2 | ambos (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | obrigatório | ambos |
| 0x10 | `retry_source_connection_id` | CID | ausente | apenas servidor após Retry |
| 0x20 | `max_datagram_frame_size` | varint | ausente | ambos (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | flag | ausente | ambos (RFC 9287) |

O tipo é `core.net.quic.transport_params.TransportParams`:

```verum
public type TransportParams is {
    original_destination_connection_id: Maybe<ConnectionId>,
    max_idle_timeout_ms:                 UInt64,
    stateless_reset_token:               Maybe<[Byte; 16]>,
    max_udp_payload_size:                UInt64,
    initial_max_data:                    UInt64,
    initial_max_stream_data_bidi_local:  UInt64,
    initial_max_stream_data_bidi_remote: UInt64,
    initial_max_stream_data_uni:         UInt64,
    initial_max_streams_bidi:            UInt64,
    initial_max_streams_uni:             UInt64,
    ack_delay_exponent:                  UInt8,
    max_ack_delay_ms:                    UInt64,
    disable_active_migration:            Bool,
    preferred_address:                   Maybe<PreferredAddress>,
    active_connection_id_limit:          UInt64,
    initial_source_connection_id:        Maybe<ConnectionId>,
    retry_source_connection_id:          Maybe<ConnectionId>,
    max_datagram_frame_size:             Maybe<UInt64>,
    grease_quic_bit:                     Bool,
};
```

`TransportParams.defaults()` retorna os padrões da RFC 9000 §18.2. Os campos do registro
têm escopo restrito a `core.net.quic`; chamadores externos constroem valores por meio de
`defaults()`, `client_defaults()`, `server_defaults()` ou `decode(...)`.

## Teorema de limites (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` impõe
as restrições da §18.2 que DEVEM valer para todo conjunto válido de parâmetros:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

O decodificador público verifica esses limites antes de retornar `TransportParams`. O maior atraso de confirmação aceito é de 16383 milissegundos.

A decodificação rejeita um ID de parâmetro repetido, incluindo um ID desconhecido. Um único parâmetro desconhecido é ignorado. Se o comprimento declarado exceder os bytes disponíveis, a decodificação retorna `TpError.Truncated`. Varints malformados retornam `TpError.VarintFailure`; comprimentos fixos ou de flag incorretos (ou bytes excedentes dentro de um valor varint) retornam `TpError.InvalidLength`; valores numéricos inválidos ou IDs duplicados retornam `TpError.InvalidValue`.

## Codificação na rede {#wire-encoding}

Cada parâmetro escalar consiste em três varints aninhados: identificador, comprimento e valor.
Exemplo exato em bytes de um bloco mínimo de parâmetros de servidor com
`max_idle_timeout=0 ms`, `max_udp_payload_size=1200 B` e
`initial_max_data=5`:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

O `max_udp_payload_size` de 1200 bytes transborda para um varint de 2 bytes:
2 bits superiores `01` (prefixo de 14 bits) + valor de 14 bits 0x4B0 → bytes na rede
`0x44 0xB0` (0x4000 | 0x04B0).

Parâmetros de corpo vazio (`disable_active_migration`, `grease_quic_bit`)
emitem `[id_varint, 0x00]`:

```
0x0C 0x00                     ← disable_active_migration presente
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → varint de 2 bytes)
```

O ID aplicado por GREASE `grease_quic_bit` (0x2AB2) é codificado como um varint QUIC
de 2 bytes: 2 bits superiores `01` (prefixo de 14 bits) mais o valor 0x2AB2 → bytes na rede
`0x6A 0xB2`. Veja [`transport_params_encode_kat`](#references)
e [`rfc9000_transport_params_roundtrip`](#references).

## Endereço preferencial {#preferred-address}

Parâmetro 0x0D exclusivo do servidor que transporta uma sugestão de migração:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← byte de comprimento + bytes do CID
    stateless_reset_token: [Byte; 16],
}
```

Tanto IPv4 quanto IPv6 podem ser preenchidos com zeros para indicar "não oferecido". O comprimento
do CID é um único byte seguido pelos bytes do CID. Veja
[`preferred_address_roundtrip`](#references).

## API {#api}

`TransportParams.defaults()` constrói os padrões da RFC para parâmetros ausentes.
`TransportParams.client_defaults()` e `TransportParams.server_defaults()`
constroem os anúncios locais usados pelos construtores de endpoint, incluindo
suas janelas de conexão e por fluxo. `encode(params: &TransportParams, out: &mut List<Byte>)`
aceita qualquer um dos perfis ou o empréstimo retornado pelo método `transport_params()` das opções.
`decode(buf: &[Byte])` retorna `Result<TransportParams, TpError>`.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice()).unwrap();
    assert(parsed.bounds_ok());
}
```

## Referências {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
