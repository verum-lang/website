---
sidebar_position: 3
title: "Pacotes QUIC (RFC 9000 §17)"
description: "Layouts de pacotes de cabeçalho longo e cabeçalho curto, Negociação de Versão, Retry, codificação de número de pacote e o pipeline protegido de construção e recebimento."
status: partial
status_detail: "Codecs de cabeçalho de pacote, coalescência e pipelines TX/RX/Retry possuem cobertura parcial de conformidade no interpretador em core-tests/net/quic/packet e core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry}; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/pt-br/docs/stdlib/net/quic/packets"
---

# Pacotes QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

O codec de pacotes em texto simples reside em `core.net.quic.packet` e expõe o tipo soma `Packet` (`Long(LongPacket)`, `Short(ShortHeader)`, `VersionNegotiation { .. }`) juntamente com `parse_long`, `parse_short`, `encode_packet_number_len` e `decode_packet_number` (todos os campos em `LongHeader`, `LongBody`, `LongPacket`, `ShortHeader` e `Packet.VersionNegotiation` são privados a `core.net.quic.packet`). Os pipelines protegidos de TX, RX, coalescência e Retry que combinam selagem AEAD e proteção de cabeçalho residem em `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Início rápido {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // Verifica o suporte a QUIC v1 e a detecção de versões greased da RFC 8701.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Trunca o número de pacote 0x0001_0005 dado largest_acked = 0x0001_0000.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Decodifica um pacote Initial em texto simples (PN de 1 byte, DCID de 4 bytes, SCID/token vazios).
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## Pacotes de cabeçalho longo (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // bytes de PN + carga útil + tag AEAD de 16 bytes
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Os bits de tipo longo `TT` selecionam `LongPacketType`:

| Bits de tipo | Subtipo | Primeiro byte (pós-HP) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (sem número de pacote) |

Conforme a RFC 9000 §17.2, os bits reservados `RR` devem ser `0` após a remoção da proteção de cabeçalho (`TransportErrorCode.PROTOCOL_VIOLATION` em bits não nulos; a validação automática de bits reservados e bit fixo pós-HP ainda não é imposta em `packet.vr` / `rx.vr`).

### Initial, Handshake e 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Pacotes Initial transportam quadros iniciais `CRYPTO` e `ACK`, além de um token opcional de Retry ou `NEW_TOKEN`. Exemplo de layout em texto simples para um pacote Initial com token vazio e DCID de 4 bytes:

```text
0xC0                                       // primeiro byte, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // DCID de 4 bytes
0x00                                       // SCID vazio
0x00                                       // comprimento de token vazio
0x04                                       // Length = 4 (1 PN + 3 carga útil)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // carga útil
```

Pacotes Handshake e 0-RTT usam o mesmo layout de cabeçalho sem os campos de Token, diferindo apenas nos bits de tipo e nas chaves de criptografia.

### Retry (§17.2.5) {#retry-17-2-5}

Um pacote Retry do QUIC v1 transporta o CID de origem escolhido pelo servidor, um token Retry opaco e uma tag de integridade `AEAD_AES_128_GCM` de 16 bytes calculada sobre a chave e o nonce fixos da RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```text
0xF0..0xFF                                 // primeiro byte, type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variável)]
[Integrity Tag (16 bytes)]
```

Use `core.net.quic.connection_sm.retry.build_server_retry` no servidor e `accept_retry` no cliente; `accept_retry` verifica a tag e deriva novas chaves Initial a partir do SCID de Retry do servidor ([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Negociação de Versão (§17.2.1) {#version-negotiation-17-2-1}

Quando `Version == 0x00000000` (`VERSION_NEGOTIATION`), `parse_long` decodifica um pacote de Negociação de Versão contendo uma lista de versões suportadas de 4 bytes. `core.net.quic.version` define `VERSION_1` (`0x00000001`), `VERSION_2` (`0x6B3343CF`, RFC 9369) e `VERSION_NEGOTIATION` (`0x00000000`). `is_supported(v)` aceita `VERSION_1`; `is_greased(v)` corresponde a valores greased da RFC 8701 na forma `0x?A?A?A?A`.

## Pacotes de cabeçalho curto (§17.3) {#short-header-packets-17-3}

Pacotes 1-RTT omitem o comprimento do DCID na rede (conhecido a partir do comprimento do CID local):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                          |
```

- Bit 7 (`form`) = `0`; Bit 6 (`fixed`) = `1` (obrigatório, a menos que o bit GREASE seja negociado).
- Bit 5 (`spin`) = bit de spin de latência da RFC 9000 §17.4.
- Bits 4–3 (`reserved`) = devem ser `0` pós-HP.
- Bit 2 (`key_phase`) = alterna a cada rotação de chaves da RFC 9001 §6.
- Bits 1–0 (`pn_len - 1`) = 1, 2, 3 ou 4 bytes de PN.

A proteção de cabeçalho mascara os 5 bits inferiores do primeiro byte e os bytes de PN, deixando observáveis os bits `form`, `fixed` e `spin`.

## Codificação de número de pacote (§17.1) {#packet-number-encoding-17-1}

Números de pacote são inteiros de 62 bits truncados para 1–4 bytes na rede. `encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` escolhe a codificação não ambígua mais curta:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` recupera o número de pacote completo conforme a RFC 9000 §A.3.

## Pipelines protegidos de TX, coalescência e RX {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame para cada um
  -> constrói cabeçalho em texto simples (primeiro byte, versão, CIDs, [token], length, PN)
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> aplica máscara de proteção de cabeçalho a partir de sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> datagrama de rede
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` e `ShortPacketInput.new` tomam emprestados CIDs, quadros e `QuicSpaceKeys` direcionais, passando-os em seguida para `build_long_packet` ou `build_short_packet`. Cargas úteis curtas (como um PN de 1 byte mais um `PING` de 1 byte) recebem preenchimento automático por `encode_frames` até pelo menos `4 - pn_len` bytes para que a amostra de proteção de cabeçalho de 16 bytes esteja disponível sem adicionar `PADDING` manualmente. Números de pacote `>= 2⁶²` falham com `TxError.InvalidPacketNumber`; passar `LongPacketType.Retry` retorna `TxError.InvalidLongPacketType`.
- **Coalescência (`core.net.quic.connection_sm.coalesce`)**: passe entradas `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` em `CoalescePlan.new(version, dcid, scid, packets, pad_to)` e chame `assemble(&plan)`. No máximo um pacote de cabeçalho curto pode aparecer, e apenas por último (`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to` define o comprimento mínimo do datagrama até `MAX_PLPMTU` anexando `PADDING` dentro da carga útil autenticada do pacote final (um plano vazio com `pad_to` diferente de zero retorna `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` e `parse_short_packet` retornam `Result<InboundPacket, RxError>`. `InboundPacket.consumed()` informa os bytes de rede consumidos em todas as variantes; `InboundLongPacket` e `InboundShortPacket` expõem `packet_number()` e `payload()`. Falhas de verificação de tag retornam `RxError.AeadFailure`.

## Veja também {#see-also}

- [Visão geral de `core.net.quic`](/pt-br/docs/stdlib/net/quic/) — mapa de módulos e status de conformidade.
- [Quadros QUIC](/pt-br/docs/stdlib/net/quic/frames) — codificação de quadros de carga útil.
- [Criptografia QUIC](/pt-br/docs/stdlib/net/quic/crypto) — chaves AEAD, proteção de cabeçalho e tag Retry.
