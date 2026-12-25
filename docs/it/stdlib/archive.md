---
sidebar_position: 5
title: archive
description: "Crea archivi tar, ispeziona viste in prestito delle voci e valida flussi di archivio completi e limitati."
status: regression-only
locale: "it"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/it/docs/stdlib/archive"
---

# `core.archive` — Impacchettamento di archivi di file {#core-archive-file-archive-packaging}

Un archivio raggruppa voci nominate in un unico flusso di byte. La compressione è separata:
`core.archive.tar` legge e scrive byte tar; `core.compress.mod_gzip.Gzip`
decodifica byte gzip prima che raggiungano il lettore tar.

Usa `read_archive_strict` per una validazione completa dell'input. Controlla il framing e
i limiti di risorse prima di restituire le voci. Il chiamante deve comunque validare percorsi,
tipi di voce e metadati applicativi prima di utilizzare un archivio non fidato.

## Creare e ispezionare un archivio tar {#create-and-inspect-a-tar-archive}

Questo programma completo scrive una voce di file binario e la rilegge con limiti
espliciti. Eseguilo in un progetto con `verum run --tier interpret`.

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

L'esempio esercita l'esecuzione nell'interprete. Non stabilisce il supporto AOT
nativo per ogni operazione sugli archivi.

## Viste in prestito delle voci {#borrowed-entry-views}

`TarEntry` memorizza i propri campi privatamente. I metodi di accesso prendono in prestito i valori memorizzati;
leggere un percorso, un tipo o un payload non richiede la copia dell'intera voce.

| Metodo | Tipo di ritorno | Significato |
|---|---|---|
| `path()` | `&Text` | Percorso nell'archivio, con separatori `/`. |
| `entry_type()` | `&EntryType` | File regolare, directory, collegamento o altro tipo tar. |
| `content()` | `&List<Byte>` | Payload binario esatto. |
| `mode()` | `Int` | Bit di modo POSIX. |
| `mtime()` | `Int` | Tempo di modifica in secondi Unix. |

Mantieni una vista in prestito entro la durata di vita della relativa voce. Esegui una copia esplicita
quando il valore deve sopravvivere a tale proprietario. Ispeziona `EntryType.Symlink(target)` e
`EntryType.Hardlink(target)` per leggere la destinazione di un collegamento; un collegamento non è un file regolare.

## Costruttori e scrittura {#constructors-and-writing}

Le funzioni seguenti risiedono in `core.archive.tar` e restituiscono `TarEntry`:

| Costruttore | Argomenti |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`; il modo predefinito è `0o777`. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` restituisce `Result<List<Byte>, TarError>` contenente
byte tar non compressi. Non scrive file, non comprime il risultato né concede
l'autorizzazione a estrarre le voci. Per avvolgere i byte tar in gzip, passali con un
livello di compressione e un buffer di output a [`Gzip.encode`](/it/docs/stdlib/compress).

## Lettura rigorosa del flusso completo {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` restituisce
`Result<List<TarEntry>, TarReadError>`. Il profilo supportato comprende:

- Intestazioni USTAR e GNU esatte, inclusi numeri ottali non negativi controllati e numeri binari GNU.
- File regolari, directory, collegamenti simbolici e hard link.
- Estensioni GNU long-path e long-link.
- Un'intestazione PAX locale per voce, con campi `path`, `linkpath`, `size`, `uid`, `gid`,
  `uname`, `gname` e `mtime` intero. Il campo PAX `size` controlla il payload fisico
  e il padding della voce successiva.

I percorsi e i metadati testuali devono essere UTF-8. Il lettore rifiuta byte NUL incorporati nei
valori delle estensioni, estensioni duplicate o in conflitto, estensioni orfane, PAX
globali, file sparsi, dispositivi, FIFO, chiavi PAX sconosciute e flag di tipo non supportati.
I metadati numerici negativi o frazionari vengono rifiutati. I numeri binari GNU ambigui
con il bit di segno impostato vengono rifiutati.

Ogni payload richiede un padding completo a zero. L'archivio deve terminare con due blocchi
di zeri; qualsiasi input rimanente deve consistere interamente di blocchi interi di zeri limitati.
Nessuna lista parziale di voci viene restituita quando una voce successiva o un byte finale fallisce.

### Limiti di risorse {#resource-limits}

Ogni campo di `TarReadLimits` è pubblico e obbligatorio. Tutti i limiti sono
non negativi; zero vieta tale risorsa. Un archivio vuoto valido richiede comunque almeno
1024 byte di input per i suoi due blocchi terminatori.

| Campo | Budget |
|---|---|
| `max_input_bytes` | Input tar totale non compresso. |
| `max_entries` | Voci restituite, escluse le intestazioni di estensione. |
| `max_entry_bytes` | Byte di payload di una singola voce restituita. |
| `max_total_content_bytes` | Byte di payload combinati delle voci restituite. |
| `max_extensions` | Numero di intestazioni di estensione. |
| `max_extension_bytes` | Byte di payload combinati delle estensioni. |
| `max_text_bytes` | Lunghezza di un campo testuale decodificato. |
| `max_trailing_padding_bytes` | Padding a zero dopo i blocchi finali richiesti. |

I superamenti dei limiti restituiscono `TarReadError.LimitExceeded(TarReadLimit)` che identifica il
budget. Altri errori distinguono intestazioni malformate, padding, terminatori,
dati finali e record di estensione. `TarReadError.Format(TarError)` conserva
l'errore sottostante di intestazione o numerico; `TarReadError.InvalidLimits` rifiuta un
budget negativo.

### Ammissione applicativa {#application-admission}

La validazione rigorosa del formato non rende i percorsi dell'archivio sicuri per l'estrazione.
Le applicazioni devono rifiutare autonomamente percorsi assoluti, traversal, nomi
duplicati e percorsi di file/directory in conflitto, e decidere se i collegamenti sono
consentiti. Gli input compressi richiedono un limite di espansione separato prima del parsing.
La pubblicazione dei cog richiede inoltre la concordanza tra checksum e manifest; vedi
[archivi sorgente](/it/docs/tooling/cog-packages#source-archive).

### Lettore permissivo {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` conserva il proprio
comportamento permissivo legacy. Non è un validatore di ammissione: non richiede un
framing rigoroso dell'intero input e non implementa il profilo GNU rigoroso.
`TarFormat.unpack` utilizza questo lettore; usa direttamente `read_archive_strict`
quando è richiesto il contratto rigoroso.

## Protocollo di archivio universale {#universal-archive-protocol}

`core.archive.Archive` definisce `algorithm()`, `pack(&List<ArchiveEntry>)` e
`unpack(&[Byte])`. L'impacchettamento restituisce i byte dell'archivio; lo spacchettamento restituisce le voci;
entrambe le operazioni restituiscono `Result<…, ArchiveError>`.

`ArchiveEntry` memorizza privatamente un percorso, un modo POSIX, un tempo di modifica, un tipo e
un payload binario. `ArchiveEntryKind` rappresenta file regolari, directory,
collegamenti simbolici e hard link. Le funzioni `entry_for_file`,
`entry_for_directory` e `entry_for_symlink` del modulo padre costruiscono voci universali.
Le loro controparti in `core.archive.tar` costruiscono voci specifiche del formato; il
modulo padre riesporta inoltre tali costruttori con il prefisso `tar_`.

### Adattatori `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-adapters}

| Funzione | Risultato |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

Le conversioni utilizzano viste in prestito e costruttori pubblici. Preservano percorso,
modo, tempo di modifica, contenuto binario e destinazioni dei collegamenti supportate. I tipi
tar non supportati restituiscono `ArchiveError.InvalidEntry`; non vengono mai rietichettati come
file regolari. `TarFormat.unpack` propaga tale errore senza restituire una
lista parziale di voci universali.

Il modello universale non dispone di campi UID, GID o nome del proprietario. Tali campi vanno persi
nella conversione; la riconversione utilizza i valori di proprietario predefiniti dei costruttori tar.
Usa direttamente `TarEntry` quando i metadati di proprietà specifici del formato sono rilevanti.

### Dispatch degli algoritmi {#algorithm-dispatch}

`tar_format() -> TarFormat` costruisce l'adattatore tar concreto. La funzione dichiarata
`adapter_for(ArchiveAlgorithm)` restituisce `Result<Heap<dyn Archive>, ArchiveError>`;
la sua coercizione generica da heap a protocollo non è dimostrata dagli esempi con
adattatore concreto e può fallire il controllo rigoroso del sorgente. Usa l'adattatore concreto
quando tale factory viene rifiutata.

| Algoritmo | Tag | Estensioni | Adattatore |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | Non implementato. |
| `Ar` | `ar` | `a`, `ar` | Non implementato. |
| `Cpio` | `cpio` | `cpio` | Non implementato. |

`archive_algorithm_tag` e `archive_algorithm_extensions` accettano
`&ArchiveAlgorithm`; identificano un formato selezionato senza ispezionare i byte.
Gli adattatori non disponibili restituiscono `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`.
Gli errori di formato usano `ArchiveError.Format(Text)`; le voci non supportate usano
`ArchiveError.InvalidEntry(Text)`.

## Riferimenti all'implementazione {#implementation-references}

- [Sorgente tar e API pubblica](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [Adattatori di archivio universali](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [Controlli eseguibili per gli archivi](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
