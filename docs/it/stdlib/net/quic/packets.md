---
sidebar_position: 3
title: Pacchetti QUIC (RFC 9000 §17)
description: Layout dei pacchetti Long-header e Short-header, Version Negotiation, Retry e pipeline di parsing e costruzione.
locale: "it"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/it/docs/stdlib/net/quic/packets"
---

# Pacchetti QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Il livello dei pacchetti in chiaro è `core.net.quic.packet`. Espone un tipo
somma `Packet` con tre varianti — `Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { dcid, scid, versions }` — oltre ai codec per l'header
in chiaro e il numero di pacchetto (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`). Le pipeline protette di
costruzione, ricezione, coalescenza e Retry che combinano sigillatura AEAD e
protezione dell'header risiedono in
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Pacchetti Long-header (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← primo byte: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Solo Initial]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← copre byte PN + payload + tag AEAD da 16 byte
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

I bit di tipo lungo `TT` selezionano il sottotipo (`LongPacketType`):

| Bit di tipo | Sottotipo | Primo byte (post-HP) |
|:-----------:|-----------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (nessun PN) |

I bit riservati `RR` DEVONO essere 0 dopo la rimozione della protezione
dell'header; se impostati, il ricevitore DEVE chiudere la connessione con
`TransportErrorCode.PROTOCOL_VIOLATION`.

### Pacchetto Initial (§17.2.2) {#initial-packet-17-2-2}

I pacchetti Initial trasportano il primo frame `CRYPTO` dell'handshake
(`ClientHello` / `ServerHello`) più gli ACK. Il campo Token ripete un token
Retry del server (dopo Retry) oppure un token `NEW_TOKEN` (sulle connessioni
riprese); altrimenti è vuoto.

Layout wire per un Initial con token vuoto e DCID minimo:

```
0xC0                                       ← primo byte, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← DCID a 4 byte
0x00                                       ← SCID vuoto
0x00                                       ← lunghezza token vuota
0x04                                       ← Length = 4 (1 pn + 3 payload)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← payload
```

[`initial_handshake_parse_kat`](#references) verifica esattamente questo
layout, oltre a una variante con token a 4 byte (`"tokn"`) e al rifiuto dei
token troncati.

### Handshake e 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Identici a Initial senza i campi Token; cambiano solo i bit di tipo. I
pacchetti Handshake sono cifrati con le chiavi AEAD della fase handshake
derivate da `handshake_secret`; 0-RTT usa le chiavi early-data derivate
durante la ripresa della sessione.

### Retry (§17.2.5) {#retry-17-2-5}

Un pacchetto Retry di QUIC v1 trasporta l'ID di connessione sorgente
selezionato dal server, un token e un tag di integrità a 16 byte. L'ID di
destinazione ripete l'ID sorgente del client dal relativo pacchetto Initial.

```
0xF0–0xFF                                  ← primo byte, tipo=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variabile)]
[Integrity Tag (16 byte fissi)]
```

Il tag è `AEAD_AES_128_GCM` con la chiave e il nonce fissi della RFC 9001
§5.8 (`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

L'AAD è costituito dall'ID di destinazione originale preceduto dalla
lunghezza seguito da ogni byte ricevuto del Retry prima del tag. Per
costruire un Retry lato server, passa la versione, l'ID di destinazione
originale, l'ID sorgente del client, l'ID sorgente Retry del server e il
token a `build_server_retry` in `core.net.quic.connection_sm.retry`. Lato
client, `accept_retry` verifica il tag di integrità e deriva le successive
chiavi di protezione dei pacchetti Initial usando l'ID sorgente Retry del
server come materiale chiave di ingresso per HKDF.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

Forma speciale del primo byte — il campo Version = `0x00000000`
(`VERSION_NEGOTIATION`) seleziona il ramo VN indipendentemente dai bit di
tipo. Il corpo è una lista di versioni supportate da 4 byte:

```
[primo byte: qualsiasi]
0x00 0x00 0x00 0x00                        ← version = 0 → sentinella VN
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions: 4 byte ciascuna, N ≥ 1]
```

`parse_long` invia al parsing VN quando osserva `version == 0`.
`core.net.quic.version` definisce `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) e `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` accetta attualmente `VERSION_1`; `VERSION_2` è definita
per il parsing di Version Negotiation. `is_greased(v)` riconosce le versioni
greased della RFC 8701 corrispondenti a `0x?A?A?A?A` (ogni byte ha nibble
basso `0xA` — es. `0xAABAAAAA`). Vedi [`version_greased_predicate`](#references)
e [`retry_vn_parse_kat`](#references).

## Pacchetti Short-header (§17.3) {#short-header-packets-17-3}

I pacchetti 1-RTT utilizzano un header compatto in cui la lunghezza del DCID
*non è presente su wire* — il ricevitore la conosce dal contesto di emissione
del CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len byte)       |
| Packet Number (1..4 byte)             |
| Payload (..)                           |
```

Semantica dei bit:

- **Bit 7 (form)** = 0 per short header.
- **Bit 6 (fixed)** = 1; se ricevuto a 0 senza negoziazione GREASE, il
  ricevitore DEVE chiudere con `TransportErrorCode.PROTOCOL_VIOLATION`.
- **Bit 5 (spin)** — bit latency-spin della RFC 9000 §17.4; segnale RTT
  passivo opzionale.
- **Bit 4-3 (reserved)** — DEVONO essere 0 post-HP.
- **Bit 2 (key phase)** — segnale di aggiornamento chiavi della RFC 9001 §6
  (commuta a ogni rotazione).
- **Bit 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

La protezione dell'header maschera i bit 0–4 (5 bit bassi) e i byte del PN;
i bit 5–7 (spin / fixed / form) restano osservabili. Vedi
[`short_header_fields`](#references) e
[`short_header_parse_roundtrip`](#references).

## Codifica del numero di pacchetto (§17.1) {#packet-number-encoding-17-1}

I numeri di pacchetto sono valori completi a 62 bit, ma la forma su wire è
troncata a 1–4 byte secondo i bit di flag.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
sceglie l'ampiezza minima che mantiene univoca la forma troncata:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Il decoder inverte questa operazione tramite
`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` utilizzando
l'algoritmo standard di recupero della finestra (RFC 9000 §A.3). Vedi
[`pn_encoding_kat`](#references).

## Pipeline di costruzione {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame per ciascuno (→ byte di payload)
  → costruzione header (primo byte | versione | CID | [token] | length | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → applicazione maschera HP da sample = wire[pn_offset+4..pn_offset+20]
  → datagramma wire
```

I builder dei pacchetti in `core.net.quic.connection_sm.tx` accettano input
presi a prestito. `LongPacketInput.new` riceve il tipo di pacchetto lungo, la
versione, gli ID di connessione di destinazione e sorgente, il token, il
numero di pacchetto, il massimo numero confermato, i frame e le chiavi
direzionali (`QuicSpaceKeys`). `ShortPacketInput.new` riceve l'ID di
destinazione, il bit spin, la key phase, il numero di pacchetto, il massimo
numero confermato, i frame e le chiavi direzionali. Passa l'input a
`build_long_packet` o `build_short_packet`. Ad esempio, un numero di
pacchetto a un byte e un `PING` a un byte richiedono due byte `PADDING`
affinché sia disponibile il campione di protezione dell'header a 16 byte che
inizia 4 byte dopo l'offset del campo PN. I numeri di pacchetto devono
essere inferiori a 2⁶² (`TxError.InvalidPacketNumber`), e
`LongPacketType.Retry` viene rifiutato con `TxError.InvalidLongPacketType`
perché i pacchetti Retry usano il proprio formato con tag di integrità.

[`build_long_packet_integration_kat`](#references) guida l'intera pipeline
con le chiavi iniziali della RFC 9001 §A.1 e asserisce le invarianti
strutturali post-HP (bit form/fixed, versione big-endian, DCID preservato,
espansione AEAD limitata). [`build_short_packet_integration_kat`](#references)
è l'analogo 1-RTT.

Per eseguire la coalescenza dei pacchetti, usa
`core.net.quic.connection_sm.coalesce`: passa una lista di valori
`CoalescedPacket.initial`, `.zero_rtt`, `.handshake` o `.one_rtt` a
`CoalescePlan.new(version, dcid, scid, packets, pad_to)` e chiama
`assemble(&plan)`. Fornisci il numero di pacchetto, il massimo numero
confermato e le chiavi direzionali per lo spazio di numerazione di ciascun
pacchetto. Un pacchetto short-header può comparire al massimo una volta e
solo alla fine del datagramma (`CoalesceError.MultipleShortHeaders` /
`CoalesceError.ShortHeaderNotLast`).

`pad_to` imposta la dimensione minima del datagramma in byte (limitata da
`MAX_PLPMTU`). L'ultimo pacchetto trasporta gli eventuali frame `PADDING`
aggiuntivi all'interno del proprio payload autenticato. Il campo Length di
un pacchetto lungo include tale padding e il superamento di una soglia di
codifica di Length può rendere il datagramma leggermente più grande del
minimo richiesto. Un piano vuoto produce un datagramma vuoto quando `pad_to`
è zero e restituisce `CoalesceError.InvalidDatagramSize` quando `pad_to` è
diverso da zero.

In `core.net.quic.connection_sm.rx`, `parse_long_packet` e
`parse_short_packet` restituiscono `Result<InboundPacket, RxError>`.
`InboundPacket.consumed()` restituisce il numero di byte wire nel pacchetto
per tutte le varianti (inclusa `VersionNegotiation`). Il matching su
`InboundPacket.Long(packet)` o `InboundPacket.Short(packet)` produce
`InboundLongPacket` o `InboundShortPacket`, il cui `packet_number()`
restituisce il numero ricostruito e il cui `payload()` prende a prestito i
byte autenticati dei frame. Un fallimento del tag AEAD restituisce
`RxError.AeadFailure`.

## Riferimenti {#references}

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
