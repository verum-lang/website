---
sidebar_position: 35
title: "core.compress — codec di compressione"
description: "Codec Gzip, DEFLATE raw, zlib, Brotli, Zstd (con dizionari) e LZ4 in puro Verum con decodifica limitata, protezione da decompression bomb e smistamento dell'algoritmo a runtime."
status: partial
status_detail: "I test di conformità dell'interprete passano per mod_gzip, mod_lz4, mod_brotli e mod_zstd (stable) e coprono la superficie di dispatch di primo livello Algorithm e CompressError in core-tests/compress/mod (partial); la piena parità nativa AOT resta tracciata."
locale: "it"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/it/docs/stdlib/compress"
---

# `core.compress` — Codec di compressione {#core-compress-compression-codecs}

`core.compress` fornisce codificatori one-shot e decodificatori limitati in puro
Verum nell'**Anello 5 (domain)** per **Gzip** (RFC 1952), **DEFLATE raw**
(RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932), **Zstandard**
(RFC 8878, inclusi dizionari raw e addestrati), **LZ4** (frame e blocchi raw) e
**Identity** (passthrough no-op).

Ogni decodificatore impone un tetto positivo esplicito `max_output_bytes` per
bloccare le decompression bomb e prepara i byte decodificati in modo
transazionale affinché qualsiasi errore lasci intatto il buffer di destinazione
del chiamante.

## Scelta di un codec di compressione {#choosing-a-compression-codec}

| Codec / API | Modulo | Ideale per | Note |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Archiviazione generica, RPC e piccoli payload ripetuti | Alto rapporto di compressione e velocità; supporta dizionari raw e addestrati (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Cache ultraveloci, frame WAL e pipeline in tempo reale | Con frame (`encode`/`decode` con XXH32) o blocchi raw (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Risorse HTTP/web statiche (`Content-Encoding: br`) | Rapporto di compressione più elevato per testo/HTML/JS |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | HTTP legacy (`gzip`), archivi `.tar.gz` e interoperabilità universale | Gzip RFC 1952 (`Gzip`), zlib RFC 1950 e DEFLATE raw RFC 1951 |
| **Dispatch dinamico** | `core.compress.Algorithm` | Negoziazione a runtime degli header `Content-Encoding` | `Algorithm.from_content_encoding` + `encode`/`decode` di primo livello (incluso `Identity`) |

## Avvio rapido {#quick-start}

### Decodificare un membro gzip {#decode-a-gzip-member}

Questo programma completo decodifica un membro gzip fisso e ne verifica l'output
(eseguilo con `verum run --tier interpret`):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Un membro gzip completo contenente i byte UTF-8 di "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Dispatch a runtime di `Content-Encoding` e dizionari Zstd {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### Frame LZ4 rispetto a blocchi raw {#lz4-frames-vs-raw-blocks}

Usa `Lz4.encode` / `Lz4.decode` per flussi con framing autodescrittivo con
checksum XXH32 di blocco e di contenuto, oppure `Lz4.encode_raw` /
`Lz4.decode_raw` quando un contenitore esterno fornisce già il framing e i
controlli di integrità:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Scelta del codec {#choosing-a-codec}

| Codec | Controllo d'integrità | Dizionari | Casi d'uso tipici |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (più CRC-16 opzionale nell'header) | No | `Content-Encoding: gzip` HTTP, archivi `.tar.gz`, interoperabilità con strumenti portabili. |
| `Deflate` | Nessuno | No | Flussi RFC 1951 raw all'interno di contenitori di livello superiore (WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | Rifiutato (`DictionaryMismatch`) | Flussi `IDAT` PNG e payload incorniciati RFC 1950. |
| `Brotli` | Convalida del bitstream | Dizionario statico incorporato RFC 7932 | `Content-Encoding: br` HTTP per risorse HTML, CSS, JavaScript e JSON. |
| `Zstd` | XXH64 opzionale (verificato in decodifica) | Prefisso di cronologia raw o dizionario addestrato RFC 8878 | Bundle `.tar.zst`, payload RPC, pagine di database, dizionari per piccoli messaggi. |
| `Lz4` | XXH32 (modalità con frame) / Nessuno (modalità raw) | Rifiutato (`DictionaryMismatch`) | Pipeline sensibili alla latenza, buffer IPC/RDMA, blocchi di log. |
| `Identity` | Nessuno | No | Fallback di negoziazione passthrough con la stessa guardia `max_output_bytes`. |

## Struttura del modulo {#module-layout}

| Modulo | Esportazioni | Checksum / framing |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, protocollo `Codec`, funzioni libere `encode` e `decode`. | Dispatcher a runtime su tutti i codec + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Codec DEFLATE condiviso; CRC-32 + ISIZE per gzip, Adler-32 per zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | Bitstream RFC 7932 + dizionario statico incorporato. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | Frame RFC 8878, verifica checksum di contenuto XXH64, dizionari raw e addestrati. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | Frame LZ4 standard/skippable (checksum XXH32 di blocco e contenuto) + blocchi raw. |

## `Algorithm` e negoziazione HTTP {#algorithm-and-http-negotiation}

`Algorithm` ha sette varianti e implementa `Display`, `Debug`, `PartialEq` ed `Eq`:

| Variante | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Note |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Corrisponde a `"gzip"` (ASCII insensibile alle maiuscole) | Contenitore RFC 1952 attorno a DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Corrisponde a `"deflate"` | DEFLATE raw RFC 1951 (nessun wrapper). |
| `Algorithm.Zlib` | `"deflate"` | *(selezionare `Algorithm.Zlib` esplicitamente)* | Contenitore zlib RFC 1950; condivide il token HTTP con `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Corrisponde a `"br"` | Codec RFC 7932 ottimizzato per testo denso. |
| `Algorithm.Zstd` | `"zstd"` | Corrisponde a `"zstd"` | Codec RFC 8878 con rapporto/velocità regolabile. |
| `Algorithm.Lz4` | `"lz4"` | Corrisponde a `"lz4"` | Codec a frame/blocchi ad alta velocità. |
| `Algorithm.Identity` | `"identity"` | Corrisponde a `"identity"` | Passthrough no-op. |

I token sconosciuti restituiscono `Maybe.None`. Poiché il token `"deflate"` di
HTTP è ambiguo, `from_content_encoding` lo mappa su `Algorithm.Deflate` raw;
scegli `Algorithm.Zlib` esplicitamente quando il peer utilizza il framing zlib.

## Protocollo `Codec` rispetto a struct unitarie di codec {#codec-protocol-vs-unit-codec-structs}

`core.compress` definisce un protocollo one-shot `Codec` accanto alle funzioni
libere di dispatch a runtime:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Metodi inerenti sui tipi unitari dei codec integrati"}
I tipi unitari dei codec integrati (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`,
`Lz4`) espongono `ALGORITHM`, `encode`, `decode` e le estensioni specifiche del
codec come elementi inerenti anziché blocchi `implement Codec for ...`. Chiamali
direttamente (come `Gzip.encode(...)`) quando l'algoritmo è noto staticamente,
oppure usa `core.compress.encode(algo, ...)` e `core.compress.decode(algo, ...)`
per il dispatch a runtime.
:::

## Metodi dei codec e livelli di compressione {#codec-methods-and-compression-levels}

Tutti i codificatori restituiscono `Result<Int, CompressError>` con il numero di
byte accodati a `out`. Tutti i decodificatori accettano `input: &[Byte]`, un
`max_output_bytes: Int` positivo e `out: &mut List<Byte>`, restituendo il
conteggio dei byte decodificati accodati.

| Codec | Metodi | Livelli (predefinito / fallback fuori intervallo) | Comportamento in decodifica |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` memorizzato, `1..=9` profondità di ricerca (predefinito e fallback `6`). | `decode` legge 1+ membri gzip completi consecutivi; `decode_single` accetta esattamente un membro. Convalida il CRC16 dell'header (se presente), il CRC-32 del payload e ISIZE. Rifiuta i byte finali incluso lo zero padding. |
| `Deflate` | `encode`, `decode` | `0` memorizzato, `1..=9` profondità di ricerca (predefinito e fallback `6`). | Decodifica uno stream DEFLATE raw completo (blocchi stored, fixed-Huffman e dynamic-Huffman); rifiuta i byte finali. |
| `Zlib` | `encode`, `decode` | `0` memorizzato, `1..=9` profondità di ricerca (predefinito e fallback `6`). | Decodifica uno stream zlib, convalidando i bit di controllo CMF/FLG e il trailer Adler-32. Gli stream con dizionario preimpostato falliscono con `DictionaryMismatch`. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (predefinito e fallback `4`); `window_bits` `10..=24` (predefinito e fallback `22`). | Decodifica uno stream RFC 7932 completo usando il dizionario statico incorporato; rifiuta bit di padding finali non nulli e byte finali. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` e livelli rapidi negativi `-131072..=-1` (predefinito, `0` e fallback `3`). | Decodifica frame standard e skippable concatenati, verificando la dimensione dichiarata del contenuto e il checksum XXH64 quando presente. Il codificatore scrive al più una corrispondenza per blocco compresso e omette il checksum opzionale. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (predefinito e fallback `1`). | `encode` scrive blocchi indipendenti da 64 KiB con checksum XXH32 di blocco e contenuto. `decode` legge frame standard e skippable (inclusi blocchi dipendenti); gli ID di dizionario preimpostati falliscono con `DictionaryMismatch`. `encode_raw`/`decode_raw` operano su un singolo blocco senza framing. |

### Dizionari Zstandard {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` e
`Zstd.decode_with_dict(input, dict, max_output_bytes, out)` accettano un
[dizionario RFC 8878](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
addestrato (dotato di magic `0xec30a437`, ID dizionario non nullo, tabelle di
entropia e offset ripetuti) oppure un prefisso di cronologia raw:

- I dizionari addestrati incorporano il proprio ID nell'header del frame; un ID
  mancante o discordante produce `CompressError.DictionaryMismatch`.
- I prefissi raw non trasportano alcun ID; i chiamanti devono fornire la
  medesima slice di byte esatta sia in codifica sia in decodifica.

## Protezione da decompression bomb e semantica transazionale {#decompression-bomb-protection-and-transactional-semantics}

Ogni decodificatore impone tre invarianti di sicurezza:

1. **Limite positivo obbligatorio:** `max_output_bytes <= 0` fallisce
   immediatamente con `CompressError.OutputTooLarge { limit: max_output_bytes }`.
   Il limite vincola i byte totali accodati tra tutti i membri o frame
   concatenati.
2. **Output transazionale:** i decodificatori preparano i byte decodificati in
   un buffer interno e li accodano a `out` solo dopo che tutti i controlli di
   framing, checksum e byte finali hanno avuto successo. Qualsiasi fallimento —
   anche su un secondo membro dopo che un membro precedente era riuscito —
   lascia intatti i byte preesistenti di `out`.
3. **Cronologia isolata:** i byte già presenti in `out` prima della chiamata non
   sono mai visibili ai riferimenti all'indietro LZ77.

:::caution{title="Budget di memoria e limiti stratificati"}
Poiché i decodificatori preparano l'output decodificato prima di accodarlo a
`out`, il picco di memoria durante la decodifica arriva fino al doppio della
dimensione del payload decodificato. Limita sempre la dimensione dell'input
compresso prima della decodifica, scegli un `max_output_bytes` realistico e —
per archivi compressi come `.tar.gz` — fai seguire alla decompressione il
[lettore tar rigoroso](/it/docs/stdlib/archive#strict-complete-stream-reading)
con il proprio `TarReadLimits`. I checksum (CRC-32, Adler-32, XXH32, XXH64)
rilevano soltanto la corruzione; non autenticano un mittente non attendibile.
:::

## Tassonomia degli errori {#error-taxonomy}

`CompressError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`:

| Variante | Campi pubblici / payload | Quando viene restituita |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Magic errato, header/albero/back-reference non valido, troncamento, checksum discordante, padding non nullo o byte finali. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, espansione oltre `max_output_bytes` o overflow della dimensione della lista di output. |
| `DictionaryMismatch` | *(nessuno)* | ID del dizionario Zstd mancante/discordante oppure flag di dizionario preimpostato impostato in uno stream zlib o LZ4. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Errore dichiarato per un algoritmo non disponibile. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Errore dichiarato per spazio di archiviazione fisso in output insufficiente. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Errore dichiarato per un livello di codifica non valido. |
| `IoFailure` | `(Text)` | Errore I/O oppure overflow dei limiti di dimensione (ad esempio, controlli di dimensione di `Zstd.encode`). |

## Limitazioni attuali {#current-limitations}

- **Diagnostica della build sorgente AOT nativa per Brotli:** sotto
  interprete, `Brotli` codifica e decodifica correttamente gli stream di
  riferimento. La compilazione di `br_compressed` in
  `core/compress/mod_brotli.vr` tramite il backend LLVM può segnalare
  `Unproven native array storage`; esegui i progetti interessati con
  `verum run --tier interpret`.
- **API bufferizzata one-shot:** non sono ancora forniti adattatori wrapper
  streaming `Read`/`Write`; i codec operano su slice completi in memoria e
  buffer `List<Byte>`.

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `mod.vr` | **parziale** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — token `Algorithm`, parsing insensibile alle maiuscole e copertura di `CompressError`. |
| `mod_gzip.vr` | **stabile** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — DEFLATE raw, gzip multi-membro, errori CRC/ISIZE e zlib sotto interprete. |
| `mod_lz4.vr` | **stabile** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — blocchi raw, stream incorniciati, limiti, offset corrotti e checksum XXH32 sotto interprete. |
| `mod_brotli.vr` | **stabile** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — trasformazioni del dizionario statico, contesti dei blocchi, limiti di decodifica e stream malformati sotto interprete. |
| `mod_zstd.vr` | **stabile** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — checksum, dizionari raw/addestrati, frame concatenati, decodifica Huffman/FSE e limiti sotto interprete. |

## Vedi anche {#see-also}

- [`core.archive`](/it/docs/stdlib/archive) — impacchettamento tar costruito sopra `core.compress`.
- [`core.encoding`](/it/docs/stdlib/encoding) — codec JSON, Base64, hex e varint.
- [`core.net`](/it/docs/stdlib/net) — integrazione del trasporto HTTP `Content-Encoding`.
