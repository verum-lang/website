---
sidebar_position: 5
title: "Parâmetros de transporte QUIC (RFC 9000 §18)"
description: "Layout na rede, catálogo completo de parâmetros de transporte da RFC 9000, validação de limites e API de codificação/decodificação."
status: partial
status_detail: "A codificação, decodificação e verificações de limites da RFC 9000 §18.2 para parâmetros de transporte em core.net.quic.transport_params possuem cobertura parcial de conformidade no interpretador em core-tests/net/quic/transport_params; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/pt-br/docs/stdlib/net/quic/transport-params"
---

# Parâmetros de transporte QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Os parâmetros de transporte são trocados dentro da extensão TLS 1.3
`quic_transport_parameters` (ID `57`). Cada parâmetro é codificado como uma
tripla `(id, length, value)`:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // comprimento em bytes do valor
    Parameter Value (..),
}
```

Parâmetros escalares carregam um varint QUIC dentro da região de valor;
parâmetros de sinalizador (flag) carregam um valor de comprimento zero;
`preferred_address` carrega um registro binário composto.

Uma conexão impõe seus limites locais de recebimento imediatamente enquanto o
crédito remoto de envio começa em zero. Após autenticar os parâmetros de
transporte do par, chame `install_peer_parameters(params)` em
`QuicConnectionSm<Handshake>` para instalar os limites iniciais de bytes e
fluxos; chamadas repetidas ou limites inválidos retornam
`Result.Err(QuicError)`.

## Início rápido {#quick-start}

Valide os parâmetros de transporte padrão de cliente da RFC 9000 e realize uma viagem de ida e volta por meio da codificação e decodificação na rede:

```verum
mount core.net.quic.transport_params.{TransportParams, encode, decode};

fn main() {
    let params = TransportParams.client_defaults();
    assert(params.bounds_ok());
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    let decoded = decode(wire.as_slice()).unwrap();
    assert(decoded.bounds_ok());
    print(f"quic transport_params ok: {wire.len()} bytes\n");
}
```

## Catálogo de parâmetros {#parameter-catalogue}

| ID | Nome | Tipo na rede | Padrão | Portador |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | ausente | Somente servidor |
| `0x01` | `max_idle_timeout` | varint ms | `0` (desabilitado) | Ambos |
| `0x02` | `stateless_reset_token` | 16 bytes | ausente | Somente servidor |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Ambos (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Ambos |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Ambos |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Ambos |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Ambos |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Ambos (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Ambos (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Ambos (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint ms | `25` | Ambos (`< 16384`) |
| `0x0C` | `disable_active_migration` | flag | ausente | Ambos |
| `0x0D` | `preferred_address` | registro composto | ausente | Somente servidor |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Ambos (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | obrigatório | Ambos |
| `0x10` | `retry_source_connection_id` | CID | ausente | Somente servidor após Retry |
| `0x20` | `max_datagram_frame_size` | varint | ausente | Ambos (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | flag | ausente | Ambos (RFC 9287) |

```verum
public type TransportParams is {
    pub(in core.net.quic) original_destination_connection_id: Maybe<ConnectionId>,
    pub(in core.net.quic) max_idle_timeout_ms:                 UInt64,
    pub(in core.net.quic) stateless_reset_token:               Maybe<[Byte; 16]>,
    pub(in core.net.quic) max_udp_payload_size:                UInt64,
    pub(in core.net.quic) initial_max_data:                    UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_local:  UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_remote: UInt64,
    pub(in core.net.quic) initial_max_stream_data_uni:         UInt64,
    pub(in core.net.quic) initial_max_streams_bidi:            UInt64,
    pub(in core.net.quic) initial_max_streams_uni:             UInt64,
    pub(in core.net.quic) ack_delay_exponent:                  UInt8,
    pub(in core.net.quic) max_ack_delay_ms:                    UInt64,
    pub(in core.net.quic) disable_active_migration:            Bool,
    pub(in core.net.quic) preferred_address:                   Maybe<PreferredAddress>,
    pub(in core.net.quic) active_connection_id_limit:          UInt64,
    pub(in core.net.quic) initial_source_connection_id:        Maybe<ConnectionId>,
    pub(in core.net.quic) retry_source_connection_id:          Maybe<ConnectionId>,
    pub(in core.net.quic) max_datagram_frame_size:             Maybe<UInt64>,
    pub(in core.net.quic) grease_quic_bit:                     Bool,
};
```

Os campos têm escopo restrito a `core.net.quic`; chamadores externos constroem
instâncias via `defaults()`, `client_defaults()`, `server_defaults()` ou
`decode(...)`.

## Validação de limites da RFC 9000 §18.2 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` verifica todos os limites
normativos:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (valor máximo aceito: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` verifica `bounds_ok()` antes de retornar `Result.Ok(params)` e
impõe higiene estrita na rede:

- IDs de parâmetro duplicados (incluindo IDs desconhecidos) são rejeitados com `TpError.InvalidValue`; uma única ocorrência de um ID desconhecido é ignorada conforme RFC 9000 §18.1.
- Comprimentos declarados além do fim do buffer retornam `TpError.Truncated`.
- Varints malformados retornam `TpError.VarintFailure`; comprimentos fixos/de flag inválidos ou bytes residuais dentro de um valor varint retornam `TpError.InvalidLength`.

## Exemplos de codificação na rede {#wire-encoding-examples}

Parâmetros escalares são codificados como três varints (`id`, `length`,
`value`):

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Parâmetros de sinalizador são codificados com um byte de comprimento zero:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 como varint de 2 bytes)
```

### `PreferredAddress` (`0x0D`) {#preferredaddress-0x0d}

```verum
public type PreferredAddress is {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,
    stateless_reset_token: [Byte; 16],
};
```

Um endereço IPv4 ou IPv6 todo zerado indica que essa família não é oferecida.

## Exemplo de codificação / decodificação {#encode-decode-example}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode, TpError};

fn roundtrip_params() -> Result<(), TpError> {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice())?;
    assert(parsed.bounds_ok());
    Result.Ok(())
}
```

## Veja também {#see-also}

- [Visão geral de `core.net.quic`](/pt-br/docs/stdlib/net/quic/) — mapa de módulos e status.
- [Extensões TLS 1.3](/pt-br/docs/stdlib/net/tls/extensions) — extensão ID `57` carregando os parâmetros de transporte codificados.
