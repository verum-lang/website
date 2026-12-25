---
title: "core.compress — codec di compressione"
description: "Compressione Gzip, DEFLATE raw, zlib, LZ4, Brotli e Zstd, decodifica limitata e selezione del codec."
status: regression-only
locale: "it"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/it/docs/stdlib/compress"
---

# `core.compress` — codec di compressione {#core-compress-compression-codecs}

Gzip, DEFLATE raw, zlib, LZ4, Brotli e Zstd forniscono codificatori e
decodificatori limitati scritti in Verum. `Identity` copia i byte senza
compressione.

## Decodificare un membro gzip {#decode-one-gzip-member}

Questo programma completo decodifica un membro gzip fisso e ne verifica
l'output. Eseguilo con `verum run --tier interpret` in un progetto.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Un membro gzip completo contenente i byte UTF-8 di "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

L'esempio verifica l'esecuzione tramite interprete. Non garantisce il supporto
AOT nativo per ogni operazione di compressione.

## Contratto di decodifica {#decoding-contract}

I metodi di decodifica elencati di seguito accettano `input: &[Byte]`, un
`max_output_bytes: Int` positivo e `out: &mut List<Byte>`. Restituiscono
`Result<Int, CompressError>` con il numero di byte aggiunti in caso di successo.

| Metodo | Input accettato |
|---|---|
| `Gzip.decode` | Uno o più membri gzip completi consecutivi. |
| `Gzip.decode_single` | Esattamente un membro gzip completo. |
| `Deflate.decode` | Un flusso DEFLATE raw completo, senza contenitore. |
| `Zlib.decode` | Un singolo flusso zlib con finestra, header e checksum Adler-32 validi. |
| `Lz4.decode` | Frame LZ4 completi, inclusi frame ignorabili (skippable) e blocchi dipendenti. |
| `Lz4.decode_raw` | Un singolo blocco LZ4 raw. |
| `Brotli.decode` | Esattamente un flusso Brotli completo. |
| `Zstd.decode` | Frame Zstandard completi, inclusi frame concatenati e ignorabili (skippable). |
| `Zstd.decode_with_dict` | Frame Zstandard con un prefisso di cronologia condiviso o un dizionario addestrato. |

Il limite si applica alla somma dei byte aggiunti su tutti i membri o frame.
I byte di output già presenti vengono mantenuti. Un errore lascia `out`
invariato, anche quando un membro successivo fallisce dopo la decodifica
corretta di un membro precedente. Il decodificatore prepara il proprio output
prima di aggiungerlo, pertanto occorre prevedere memoria sia per il buffer
decodificato sia per la destinazione, invece di trattare l'API come un lettore
in streaming.

La decodifica gzip valida gli header, i campi opzionali dell'header, il CRC
dell'header quando presente, il CRC32 del payload e ISIZE. DEFLATE supporta
blocchi stored, con codifica Huffman fissa e con codifica Huffman dinamica.
Alberi di codice non validi, simboli riservati, riferimenti all'indietro
impossibili e input troncati vengono rifiutati. I byte finali in eccesso,
incluso il padding con zeri, vengono rifiutati; `decode_single` rifiuta anche
un secondo membro gzip. I controlli di CRC e lunghezza rilevano la
corruzione, ma non autenticano il mittente.

## Flussi Brotli {#brotli-streams}

Usa `Algorithm.Brotli` per contenuti HTTP codificati con `br`. Il
decodificatore utilizza automaticamente il [dizionario statico RFC 7932](https://www.rfc-editor.org/rfc/rfc7932.html#section-8).
I riferimenti all'indietro possono attraversare i confini dei meta-blocchi
all'interno della finestra del flusso. I byte già presenti in `out` non
entrano mai in tale cronologia.

Il limite `max_output_bytes` limita l'output combinato di tutti i meta-blocchi.
`Brotli.decode` verifica il padding finale prima di aggiungere alcun byte.
Troncamento, bit di padding diversi da zero e dati finali in eccesso, incluso un
secondo flusso, producono `CorruptInput`. In caso di errore, `out` conserva il
proprio contenuto originale.

L'interprete è in grado di leggere flussi prodotti dagli strumenti di
riferimento Brotli e scrivere flussi che questi possono decodificare. Quando si
compila il decodificatore dai sorgenti, il backend LLVM può segnalare
`Unproven native array storage` per una lettura da array compatto in
[`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr).
Se si incontra questa diagnostica, eseguire il progetto con
`verum run --tier interpret`.

## Frame e dizionari Zstandard {#zstandard-frames-and-dictionaries}

Usa `Algorithm.Zstd` per i frame ordinari. Il decodificatore accetta blocchi
raw, a byte ripetuto e compressi. Verifica le dimensioni dichiarate del
contenuto e controlla i 32 bit bassi del checksum XXH64 quando presente. Ogni
frame inizia con una cronologia vuota. Il contenuto precedente della
destinazione non può soddisfare un riferimento all'indietro.

Per la compressione con dizionario, chiama `Zstd.encode_with_dict(input, dict, level, out)`
e `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`. Passa la stessa
slice di byte come `dict` su entrambi i lati. Un [dizionario Zstandard addestrato](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
include un identificatore, tabelle di entropia e distanze di corrispondenza
iniziali. Quando un frame specifica un identificatore di dizionario diverso da
zero, un identificatore mancante o differente produce `DictionaryMismatch`. La
cronologia raw non ha identificatore. Tieni traccia separatamente del prefisso
corretto, perché il decodificatore non può rilevare in modo affidabile un
prefisso raw diverso.

## Limiti ed errori {#limits-and-errors}

Limita l'input compresso prima di chiamare un decodificatore e scegli un budget
di output realistico per l'applicazione. Un limite di espansione positivo non
sostituisce i limiti sulla dimensione delle richieste in ingresso, sulle
richieste concorrenti o sul formato contenuto nei byte decodificati. Per un
archivio tar compresso con gzip, decodifica prima e poi chiama il
[lettore tar rigoroso](/it/docs/stdlib/archive#strict-complete-stream-reading)
con la sua policy sulle risorse.

| Errore | Significato |
|---|---|
| `CorruptInput(Text)` | Framing non valido, troncamento, checksum o dati compressi errati. |
| `OutputTooLarge { limit }` | Limite di output non positivo o espansione superiore al budget. |
| `UnsupportedAlgorithm(Algorithm)` | Errore dichiarato per un algoritmo non disponibile. |
| `BufferTooSmall { need, have }` | Errore dichiarato per spazio di output fisso insufficiente. |
| `InvalidLevel { algo, level }` | Errore dichiarato per un livello di codifica non valido. |
| `DictionaryMismatch` | Un dizionario incompatibile o non disponibile. |
| `IoFailure(Text)` | Errore di I/O o vettore di overflow delle dimensioni (ad es. controlli di dimensione in `Zstd.encode`). |

Le interfacce zlib e LZ4 non accettano dizionari preimpostati. I flussi che ne
dichiarano uno falliscono con `DictionaryMismatch`.

## Scegliere un livello di compressione {#choose-a-compression-level}

Per `Gzip.encode`, `Deflate.encode` e `Zlib.encode`, il livello 0 memorizza i
blocchi senza compressione. I livelli da 1 a 9 impostano la profondità di
ricerca per le sequenze ripetute. Il codificatore scrive blocchi stored o con
codifica Huffman fissa. Un livello fuori intervallo seleziona 6.

`Lz4.encode` scrive blocchi indipendenti fino a 64 KiB con checksum di blocco
e di contenuto. I livelli da 1 a 12 controllano lo sforzo di ricerca. Altri
valori selezionano il livello 1. Usa `Lz4.encode_raw` quando il formato
circostante fornisce già il framing e il lettore si aspetta un singolo blocco.

`Brotli.encode` accetta livelli da 0 a 11 e utilizza una finestra a 22 bit.
Livelli più alti consentono una tabella di ricerca più ampia e corrispondenze
più brevi. Un livello fuori intervallo seleziona 4. Usa
`Brotli.encode_with(input, level, window_bits, out)` per impostare la finestra
da 10 a 24 bit. Altre impostazioni della finestra selezionano 22.

`Zstd.encode` utilizza blocchi raw, sequenze di un byte ripetuto e
corrispondenze rispetto ai byte precedenti. Scrive al massimo una
corrispondenza per blocco compresso. I livelli 1–5 e 6–22 selezionano due
dimensioni della tabella di ricerca. I livelli negativi fino a −131072
selezionano una tabella più piccola, con un passo di ricerca limitato a 64 byte.
Il livello 0 e i valori al di fuori di questo intervallo selezionano il livello 3.
Il codificatore omette il checksum opzionale del contenuto. I numeri di livello
non implicano lo stesso rapporto di compressione di altri codificatori.

## Struttura dei moduli {#module-layout}

| Modulo | Tipi e operazioni |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. Codificatore e decodificatore DEFLATE condivisi con framing gzip e zlib. |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with` e `Brotli.decode`. |
| `core.compress.mod_zstd` | Frame Zstandard, cronologia raw e dizionari addestrati. |
| `core.compress.mod_lz4` | Frame LZ4 e blocchi raw. |

Le implementazioni Verum usano CRC32 per gzip, Adler-32 per zlib, XXH32 per
LZ4 e XXH64 per i frame Zstandard. Verifica separatamente le dipendenze di
ciascun eseguibile nativo.

## Selezione dell'algoritmo {#algorithm-selection}

`Algorithm` contiene `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4` e
`Identity`. `content_encoding()` restituisce un token HTTP;
`Algorithm.from_content_encoding(&Text)` analizza i token senza distinzione
tra maiuscole e minuscole e restituisce `Maybe.None` per un token sconosciuto.

| Algoritmo | Token |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

L'helper mappa l'ambiguo token `deflate` al formato raw `Deflate`. Quando un
protocollo richiede il framing zlib, seleziona esplicitamente `Algorithm.Zlib`.

## Protocollo e dispatch {#protocol-and-dispatch}

`Codec` dichiara una costante associata `ALGORITHM` oltre ai metodi `encode` e
`decode`. La codifica accetta un livello; la decodifica accetta un limite di
output. Entrambe accettano una slice di byte e una lista di output mutabile,
restituendo il numero di byte aggiunti tramite `Result<Int, CompressError>`.
I tipi unitari dei codec integrati (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`,
`Lz4`) espongono `ALGORITHM`, `encode` e `decode` come elementi inerenti
anziché blocchi `implement Codec for ...`.

Passa un `Algorithm` alle funzioni libere `encode` e `decode` per selezionare
un codec a runtime. Con `Algorithm.Identity`, entrambe le funzioni aggiungono
i byte di input alla destinazione esistente. La decodifica richiede un limite
positivo. Se l'input lo supera, fai pattern matching su
`CompressError.OutputTooLarge { limit }` per leggere il limite fornito. La
destinazione contiene ancora esattamente i suoi byte precedenti.

## Vedi anche {#see-also}

- [Pacchettizzazione di archivi](/it/docs/stdlib/archive) — voci con nome all'interno dei byte decodificati.
- [Formati di codifica](/it/docs/stdlib/encoding) — rappresentazione dei dati, inclusi JSON e Base64.
- [Rete](/it/docs/stdlib/net) — integrazioni HTTP e trasporto.
- [Implementazione del decodificatore](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
