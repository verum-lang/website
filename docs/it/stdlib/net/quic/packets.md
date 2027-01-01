---
sidebar_position: 3
title: Pacchetti QUIC (RFC 9000 §17)
description: Layout dei pacchetti Long-header e Short-header, Version Negotiation, Retry, codifica del numero di pacchetto e pipeline protette di costruzione/ricezione.
status: partial
status_detail: "I codec degli header dei pacchetti, la coalescenza e le pipeline TX/RX/Retry dispongono di copertura parziale di conformità nell'interprete in core-tests/net/quic/packet e core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry}; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/it/docs/stdlib/net/quic/packets"
---

# Pacchetti QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Il codec dei pacchetti in chiaro risiede in `core.net.quic.packet` ed espone
il tipo somma `Packet` (`Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { .. }`) insieme a `parse_long`,
`parse_short`, `encode_packet_number_len` e `decode_packet_number` (tutti i
campi di `LongHeader`, `LongBody`, `LongPacket`, `ShortHeader` e
`Packet.VersionNegotiation` sono privati in `core.net.quic.packet`). Le
pipeline protette di TX, RX, coalescenza e Retry che combinano sigillatura AEAD
e protezione dell'header risiedono in
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Avvio rapido {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // Verifica il supporto di QUIC v1 e il rilevamento delle versioni greased RFC 8701.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Tronca il numero di pacchetto 0x0001_0005 dato largest_acked = 0x0001_0000.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Decodifica un pacchetto Initial in chiaro (PN a 1 byte, DCID a 4 byte, SCID/token vuoti).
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

## Pacchetti Long-header (§17.2) {#long-header-packets-17-2}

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
| [solo Initial]     |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // byte PN + payload + tag AEAD a 16 byte
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

I bit di tipo lungo `TT` selezionano `LongPacketType`:

| Bit di tipo | Sottotipo | Primo byte (dopo HP) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (nessun numero di pacchetto) |

Secondo la RFC 9000 §17.2, i bit riservati `RR` devono valere `0` dopo la
rimozione della protezione dell'header (`TransportErrorCode.PROTOCOL_VIOLATION`
in caso di bit diversi da zero; la validazione dei bit riservati e del bit
fisso dopo la rimozione dell'header protection non è ancora applicata
automaticamente in `packet.vr` / `rx.vr`).

### Initial, Handshake e 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

I pacchetti Initial trasportano frame `CRYPTO` e `ACK` iniziali più un token
Retry o `NEW_TOKEN` opzionale. Esempio di layout in chiaro per un pacchetto
Initial con token vuoto e DCID a 4 byte:

```text
0xC0                                       // primo byte, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // DCID a 4 byte
0x00                                       // SCID vuoto
0x00                                       // lunghezza token vuota
0x04                                       // Length = 4 (1 PN + 3 payload)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // payload
```

I pacchetti Handshake e 0-RTT utilizzano lo stesso layout dell'header senza i
campi Token, differendo solo per i bit di tipo e le chiavi di cifratura.

### Retry (§17.2.5) {#retry-17-2-5}

Un pacchetto Retry QUIC v1 trasporta il CID sorgente scelto dal server, un
token Retry opaco e un tag di integrità `AEAD_AES_128_GCM` a 16 byte calcolato
sulla chiave e sul nonce fissi di RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```text
0xF0..0xFF                                 // primo byte, tipo = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variabile)]
[Integrity Tag (16 byte)]
```

Usa `core.net.quic.connection_sm.retry.build_server_retry` sul server e
`accept_retry` sul client; `accept_retry` verifica il tag e deriva nuove
chiavi Initial dallo SCID Retry del server
([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

Quando `Version == 0x00000000` (`VERSION_NEGOTIATION`), `parse_long` decodifica
un pacchetto Version Negotiation contenente una lista di versioni supportate
a 4 byte. `core.net.quic.version` definisce `VERSION_1` (`0x00000001`),
`VERSION_2` (`0x6B3343CF`, RFC 9369) e `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` accetta `VERSION_1`; `is_greased(v)` corrisponde ai valori
greased RFC 8701 nella forma `0x?A?A?A?A`.

## Pacchetti Short-header (§17.3) {#short-header-packets-17-3}

I pacchetti 1-RTT omettono la lunghezza del DCID su filo (nota dalla lunghezza
del CID locale):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len byte)       |
| Packet Number (1..4 byte)             |
| Payload (..)                          |
```

- Bit 7 (`form`) = `0`; Bit 6 (`fixed`) = `1` (obbligatorio a meno che non sia negoziato il bit GREASE).
- Bit 5 (`spin`) = bit di spin di latenza RFC 9000 §17.4.
- Bit 4–3 (`reserved`) = devono valere `0` dopo HP.
- Bit 2 (`key_phase`) = commuta a ogni rotazione delle chiavi RFC 9001 §6.
- Bit 1–0 (`pn_len - 1`) = 1, 2, 3 o 4 byte PN.

La protezione dell'header maschera i 5 bit bassi del primo byte e i byte del PN,
lasciando osservabili i bit form, fixed e spin.

## Codifica del numero di pacchetto (§17.1) {#packet-number-encoding-17-1}

I numeri di pacchetto sono interi a 62 bit troncati a 1–4 byte su filo.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
sceglie la codifica non ambigua più corta:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` recupera il numero
completo di pacchetto secondo RFC 9000 §A.3.

## Pipeline protette TX, coalescenza e RX {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame per ciascuno
  -> costruisce header in chiaro (primo byte, versione, CID, [token], lunghezza, PN)
  -> sigillo AEAD(key, nonce = iv XOR pn, aad = header, payload)
  -> applica maschera di protezione dell'header da sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> datagramma wire
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` e `ShortPacketInput.new` prendono in prestito i CID, i frame e le `QuicSpaceKeys` direzionali, poi li passano a `build_long_packet` o `build_short_packet`. I payload brevi (come un PN da 1 byte più un `PING` da 1 byte) vengono automaticamente riempiti da `encode_frames` fino ad almeno `4 - pn_len` byte affinché sia disponibile il campione da 16 byte per la protezione dell'header senza dover aggiungere manualmente `PADDING`. I numeri di pacchetto `>= 2⁶²` falliscono con `TxError.InvalidPacketNumber`; passare `LongPacketType.Retry` restituisce `TxError.InvalidLongPacketType`.
- **Coalescenza (`core.net.quic.connection_sm.coalesce`)**: passa le voci `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` in `CoalescePlan.new(version, dcid, scid, packets, pad_to)` e chiama `assemble(&plan)`. Può comparire al massimo un pacchetto short-header, e solo per ultimo (`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to` imposta la lunghezza minima del datagramma fino a `MAX_PLPMTU` accodando `PADDING` all'interno del payload autenticato dell'ultimo pacchetto (un piano vuoto con `pad_to` non nullo restituisce `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` e `parse_short_packet` restituiscono `Result<InboundPacket, RxError>`. `InboundPacket.consumed()` segnala i byte su filo consumati su tutte le varianti; `InboundLongPacket` e `InboundShortPacket` espongono `packet_number()` e `payload()`. I fallimenti di verifica del tag restituiscono `RxError.AeadFailure`.

## Vedi anche {#see-also}

- [Panoramica di `core.net.quic`](/it/docs/stdlib/net/quic/) — mappa dei moduli e stato di conformità.
- [Frame QUIC](/it/docs/stdlib/net/quic/frames) — codifica dei frame del payload.
- [Crittografia QUIC](/it/docs/stdlib/net/quic/crypto) — chiavi AEAD, protezione dell'header e tag Retry.
