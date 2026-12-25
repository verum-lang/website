---
sidebar_position: 3
title: "Pacotes QUIC (RFC 9000 §17)"
description: "Layouts de pacotes de cabeçalho longo e cabeçalho curto, Negociação de Versão, Retry e o pipeline de análise e construção."
locale: "pt-br"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/pt-br/docs/stdlib/net/quic/packets"
---

# Pacotes QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

A camada de pacotes em texto simples é `core.net.quic.packet`. Ela expõe uma
soma `Packet` com três variantes — `Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { dcid, scid, versions }` — além dos codecs de cabeçalho
em texto simples e de número de pacote (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`). Os pipelines protegidos
de construção, recebimento, coalescência e Retry que combinam selagem AEAD e
proteção de cabeçalho residem em
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Pacotes de cabeçalho longo (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← primeiro byte: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Somente Initial]  |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← cobre bytes de PN + carga útil + tag AEAD de 16 bytes
| Packet Number (1..4) |
| Payload (..)       |
+-------------------+
```

Os bits de tipo longo `TT` selecionam o subtipo (`LongPacketType`):

| Bits de tipo | Subtipo | Primeiro byte (pós-HP) |
|:------------:|---------|------------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (sem PN) |

Os bits reservados `RR` DEVEM ser 0 após a remoção da proteção de cabeçalho;
se estiverem definidos, o receptor DEVE fechar a conexão com
`TransportErrorCode.PROTOCOL_VIOLATION`.

### Pacote Initial (§17.2.2) {#initial-packet-17-2-2}

Pacotes Initial transportam o primeiro quadro `CRYPTO` do handshake
(`ClientHello` / `ServerHello`), além de ACKs. O campo Token ecoa um token de
Retry do servidor (após Retry) ou um token `NEW_TOKEN` (em conexões retomadas);
caso contrário, é vazio.

Layout na transmissão para um Initial de DCID mínimo com token vazio:

```
0xC0                                       ← primeiro byte, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← DCID de 4 bytes
0x00                                       ← SCID vazio
0x00                                       ← comprimento de token vazio
0x04                                       ← Length = 4 (1 pn + 3 carga útil)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← carga útil
```

[`initial_handshake_parse_kat`](#references) exercita exatamente esse layout,
além de uma variante com token de 4 bytes (`"tokn"`) e a rejeição de token
truncado.

### Handshake e 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Idênticos ao Initial sem os campos de Token; apenas os bits de tipo mudam.
Pacotes Handshake são criptografados com as chaves AEAD da etapa de handshake
derivadas de `handshake_secret`; 0-RTT usa as chaves de dados iniciais
derivadas durante a retomada.

### Retry (§17.2.5) {#retry-17-2-5}

Um pacote Retry do QUIC v1 transporta o ID de conexão de origem selecionado
pelo servidor, um token e uma tag de integridade de 16 bytes. O ID de destino
ecoa o ID de origem do cliente proveniente do seu pacote Initial.

```
0xF0–0xFF                                  ← primeiro byte, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[comprimento de DCID + DCID]
[comprimento de SCID + SCID]
[Retry Token (variável)]
[Tag de Integridade (16 bytes fixos)]
```

A tag é `AEAD_AES_128_GCM` com a chave e o nonce fixos da RFC 9001 §5.8
(`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

O AAD é o ID de destino original prefixado pelo comprimento seguido de cada
byte recebido do Retry que precede a tag. Para construir um Retry de servidor,
passe a versão, o ID de destino original, o ID de origem do cliente, o ID de
origem Retry do servidor e o token para `build_server_retry` em
`core.net.quic.connection_sm.retry`. Do lado do cliente, `accept_retry`
verifica a tag de integridade e deriva as próximas chaves de proteção de
pacotes Initial usando o ID de origem Retry do servidor como material de chave
de entrada do HKDF.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Negociação de Versão (§17.2.1) {#version-negotiation-17-2-1}

Forma especial de primeiro byte — o campo Version = `0x00000000`
(`VERSION_NEGOTIATION`) seleciona o ramo VN independentemente dos bits de tipo.
O corpo é uma lista de versões suportadas de 4 bytes:

```
[primeiro byte: qualquer]
0x00 0x00 0x00 0x00                        ← version = 0 → sentinela VN
[comprimento de DCID + DCID]
[comprimento de SCID + SCID]
[Versões Suportadas: 4 bytes cada, N ≥ 1]
```

`parse_long` despacha para a análise de VN quando observa `version == 0`.
`core.net.quic.version` define `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) e `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` atualmente aceita `VERSION_1`; `VERSION_2` é definida para
a análise de Negociação de Versão. `is_greased(v)` reconhece versões greased
da RFC 8701 correspondentes a `0x?A?A?A?A` (cada byte tem o nibble inferior
`0xA` — por exemplo, `0xAABAAAAA`). Consulte
[`version_greased_predicate`](#references) e
[`retry_vn_parse_kat`](#references).

## Pacotes de cabeçalho curto (§17.3) {#short-header-packets-17-3}

Pacotes 1-RTT usam um cabeçalho compacto em que o comprimento do DCID *não
está na transmissão* — o receptor o conhece a partir do contexto de emissão de
CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                           |
```

Semântica dos bits:

- **Bit 7 (form)** = 0 para cabeçalho curto.
- **Bit 6 (fixed)** = 1; se recebido como 0 sem negociação de GREASE, o
  receptor DEVE fechar com `TransportErrorCode.PROTOCOL_VIOLATION`.
- **Bit 5 (spin)** — bit de spin de latência da RFC 9000 §17.4; sinal passivo
  opcional de RTT.
- **Bits 4-3 (reserved)** — DEVEM ser 0 pós-HP.
- **Bit 2 (key phase)** — sinal de atualização de chaves da RFC 9001 §6
  (alterna a cada rotação).
- **Bits 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

A proteção de cabeçalho mascara os bits 0–4 (5 bits inferiores) e os bytes de
PN; os bits 5–7 (spin / fixed / form) permanecem observáveis. Consulte
[`short_header_fields`](#references) e
[`short_header_parse_roundtrip`](#references).

## Codificação de número de pacote (§17.1) {#packet-number-encoding-17-1}

Números de pacote são valores completos de 62 bits, mas a forma na transmissão é
truncada para 1–4 bytes conforme os bits de sinalização.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
escolhe a largura mínima que mantém a forma truncada inequívoca:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

O decodificador reverte isso via
`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` usando o algoritmo
padrão de recuperação de janela (RFC 9000 §A.3). Consulte
[`pn_encoding_kat`](#references).

## Pipeline de construção {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame para cada um (→ bytes de carga útil)
  → construir cabeçalho (primeiro byte | versão | CIDs | [token] | comprimento | pn)
  → selagem AEAD(aead_key, nonce = iv XOR pn, aad = cabeçalho, carga útil)
  → aplicar máscara HP a partir de sample = wire[pn_offset+4..pn_offset+20]
  → datagrama na transmissão
```

Os construtores de pacotes em `core.net.quic.connection_sm.tx` aceitam
entradas emprestadas. `LongPacketInput.new` recebe o tipo de pacote longo, a
versão, os IDs de conexão de destino e origem, o token, o número do pacote, o
maior número confirmado, os quadros e as chaves direcionais (`QuicSpaceKeys`).
`ShortPacketInput.new` recebe o ID de destino, o bit de spin, a fase de chave,
o número do pacote, o maior número confirmado, os quadros e as chaves
direcionais. Passe a entrada para `build_long_packet` ou `build_short_packet`.
Por exemplo, um número de pacote de um byte e um `PING` de um byte exigem dois
bytes de `PADDING` para que a amostra de proteção de cabeçalho de 16 bytes,
iniciando 4 bytes após o deslocamento do campo PN, esteja disponível. Números
de pacote devem estar abaixo de 2⁶² (`TxError.InvalidPacketNumber`), e
`LongPacketType.Retry` é rejeitado com `TxError.InvalidLongPacketType` porque
pacotes Retry usam seu próprio formato de tag de integridade.

[`build_long_packet_integration_kat`](#references) exercita todo o pipeline
com as chaves iniciais da RFC 9001 §A.1 e verifica os invariantes estruturais
pós-HP (bits form/fixed, versão em big-endian, DCID preservado, expansão AEAD
limitada). [`build_short_packet_integration_kat`](#references) é o análogo
1-RTT.

Para coalescer pacotes, use `core.net.quic.connection_sm.coalesce`: passe uma
lista de valores `CoalescedPacket.initial`, `.zero_rtt`, `.handshake` ou
`.one_rtt` para `CoalescePlan.new(version, dcid, scid, packets, pad_to)` e
chame `assemble(&plan)`. Forneça o número do pacote, o maior número confirmado
e as chaves direcionais para o espaço de numeração de cada pacote. Um pacote
de cabeçalho curto pode aparecer no máximo uma vez e apenas no final do
datagrama (`CoalesceError.MultipleShortHeaders` /
`CoalesceError.ShortHeaderNotLast`).

`pad_to` define o tamanho mínimo do datagrama em bytes (limitado por
`MAX_PLPMTU`). O último pacote transporta quaisquer quadros `PADDING`
adicionais dentro de sua carga útil autenticada. O campo Length de um pacote
longo inclui esse preenchimento, e cruzar um limite de codificação de Length
pode tornar o datagrama ligeiramente maior que o mínimo solicitado. Um plano
vazio produz um datagrama vazio quando `pad_to` é zero e retorna
`CoalesceError.InvalidDatagramSize` quando `pad_to` é diferente de zero.

Em `core.net.quic.connection_sm.rx`, `parse_long_packet` e
`parse_short_packet` retornam `Result<InboundPacket, RxError>`.
`InboundPacket.consumed()` retorna o número de bytes na transmissão do pacote
em todas as variantes (incluindo `VersionNegotiation`). Fazer correspondência
com `InboundPacket.Long(packet)` ou `InboundPacket.Short(packet)` fornece
`InboundLongPacket` ou `InboundShortPacket`, cujo `packet_number()` retorna o
número reconstruído e cujo `payload()` toma por empréstimo os bytes de quadro
autenticados. Uma falha de tag AEAD retorna `RxError.AeadFailure`.

## Referências {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
