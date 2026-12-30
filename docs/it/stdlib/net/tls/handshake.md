---
sidebar_position: 2
title: "Handshake TLS 1.3 (RFC 8446 §4)"
description: "Macchine a stati tipizzate per l'handshake client e server, layout dei messaggi, concatenazione nel transcript e verifica dei ticket di sessione."
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} e la suite ombrello tls13 passano sotto l'interprete; core-tests/net/tls13/handshake/client_sm resta non verificata e la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/it/docs/stdlib/net/tls/handshake"
---

# Handshake TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` definisce i messaggi, i codec, l'hash del transcript e le macchine a stati client/server di un handshake TLS 1.3. Il client consuma ogni messaggio di handshake decodificato tramite `ClientSm.on_handshake` e restituisce lo stato successivo insieme a uno `StepOutput` (oppure a un `TlsError`).

## Avvio rapido {#quick-start}

Costruire e validare una voce di identità pre-shared key (PSK) TLS 1.3 per la ripresa della sessione:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Macchina a stati tipizzata {#typed-state-machine}

Ciascun ramo di `ClientSm` contiene l'esatto stato richiesto per il successivo messaggio di handshake lecito:

```verum
// Ogni ramo porta il suffisso `Sm` in modo che le varianti somma non
// entrino in collisione con i tipi record di stato sottostanti.
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

- `ClientSm.start()` ottiene coppie di chiavi effimere da `LocalDhePool`. Le applicazioni che forniscono una generazione di chiavi personalizzata passano un `&mut dyn DhePool` a `start_with_key_pool`. `DheKeyPair.from_x25519_secret` deriva la metà pubblica da una chiave privata fresca fornita dal chiamante.
- `ServerConfig.new` accetta una catena di certificati DER con foglia per prima, uno `Heap<dyn CertSigner>`, uno `Heap<dyn DhePool>`, i valori `NamedGroup` accettati, le preferenze ALPN e i valori `CipherSuite`. Ogni handshake estrae un nuovo `ServerHello.random` e richiede la propria coppia di chiavi effimere dal pool configurato.
- `ServerSm` consuma un `ClientHello`, emette il volo del server (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`) e verifica il `Finished` del client prima di passare a una sessione connessa.

:::note{title="Nota sull'interprete per handle dinamici CertSigner"}
L'interprete segnala attualmente un errore al rilascio dell'ultimo handle posseduto verso un `CertSigner` implementato dinamicamente.
:::

## Tabella dei messaggi di handshake {#handshake-message-table}

| Codice tipo | Messaggio | Modulo | Sezione RFC 8446 |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash` (digest sintetico HRR) | `handshake.transcript` | §4.4.1 |

Ogni messaggio di handshake usa il wrapper comune a 4 byte:

```text
[msg_type u8] [length u24] [body ...]
```

Gli helper con prefisso di lunghezza (`vec_u8`, `vec_u16`, `vec_u24` in `handshake.codec`) riservano spazio per il prefisso nel buffer di uscita e compilano retroattivamente la lunghezza dopo che la closure sincrona di scrittura ritorna; un corpo che supera l'ampiezza del prefisso restituisce `CodecError.Overflow` e uno scrittore che fallisce lascia nel buffer i byte già scritti.

### Offerte PSK e risoluzione SNI {#psk-offers-and-sni-resolution}

- **Offerte PSK (`handshake.psk`)**: costruisci ciascuna identità tramite `PskIdentity.new(identity, age)` (1–65.535 byte) e assembla le offerte con `OfferedPsks.new(identities, binders)`. `encode_binders` emette lunghezze a 1 byte per ciascun binder da 32–255 byte. Offerte vuote, binder più corti di 32 byte o conteggi non corrispondenti falliscono con `CodecError.InvalidValue`.
- **Risoluzione SNI (`handshake.sni_resolver`)**: configura `ExactMatchResolver` con `with_exact(host, identity)`, `with_wildcard(pattern, identity)` (il pattern deve iniziare con `*.`) e `with_default(identity)`, abbinando catene foglia-prima a un firmatario tramite `ServerIdentity.new(chain, signer)`. I nomi host esatti hanno la precedenza sui caratteri jolly a singola etichetta, che hanno la precedenza sul valore predefinito; nomi non corrispondenti o assenti producono `SniResolveError.NoMatch` o `SniResolveError.NoSniProvided`.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // compatibilità middlebox (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Requisiti di compatibilità middlebox popolati da `ClientSm` e validati su `ServerHello` (`encode_client_hello` scrive i campi così come forniti):

- `legacy_version` è sempre `0x0303`; TLS 1.3 (`0x0304`) viene negoziato nell'estensione `supported_versions`.
- `legacy_compression_methods` è sempre `[0x00]`.
- `legacy_session_id` viene riecheggiato dal server in `legacy_session_id_echo`.

## `ServerHello`, `HelloRetryRequest` e sentinelle di downgrade {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` e `HelloRetryRequest` condividono lo stesso layout wire. Un server segnala un nuovo tentativo impostando `ServerHello.random` al digest SHA-256 fisso a 32 byte di `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Usa `is_hello_retry_request(&server_hello)` per distinguere un HRR da un normale `ServerHello`.

Secondo RFC 8446 §4.1.3, un server capace di TLS 1.3 che negozia TLS 1.2 o 1.1 colloca una sentinella di 8 byte alla fine di `ServerHello.random`:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` rileva entrambe le sentinelle e interrompe con `TlsError.ProtocolVersion`.

## Transcript hash (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` accumula ogni byte dei messaggi di handshake a partire da `ClientHello1`. `Transcript.snapshot()` restituisce una `List<Byte>` posseduta di 32 byte per `HashKind.Sha256` o 48 byte per `HashKind.Sha384` senza mutare l'hasher in esecuzione. Su `HelloRetryRequest`, `Transcript.reseed_for_hrr()` sostituisce l'hasher in esecuzione con una nuova istanza inizializzata con il framing sintetico `message_hash`:

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## MAC `Finished` (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(tutto finora))
```

`base_key` è il segreto di traffico handshake dello scrittore (`client_handshake_traffic_secret` o `server_handshake_traffic_secret`). Entrambe le macchine a stati verificano l'esatta lunghezza del digest e confrontano `verify_data` a tempo costante. Dopo aver verificato il `Finished` del client, `ServerSm` condivide la sessione negoziata con il proprio output di completamento così i segreti di traffico applicativo restano disponibili dopo il rilascio della macchina a stati.

## `Certificate` e `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

Dopo aver elaborato un messaggio `Certificate` del server, `WaitCertVerify.received_certificate()` prende in prestito il certificato foglia analizzato e `received_chain_der()` prende in prestito le voci DER grezze nell'ordine wire. L'autenticazione del peer non è completa finché `CertificateVerify`, la validazione della catena di fiducia/nome host e `Finished` non riescono; `StepOutput.is_connected()` segnala quando l'handshake è stato completato.

Per codificare una catena del server, passa le voci DER foglia-prima a `CertificateMessage.server_chain`, che emette un contesto di richiesta vuoto ed estensioni per voce vuote.

`CertificateVerify` firma:

```text
64 * 0x20 (spazio ASCII)
|| context_string
|| 0x00
|| Transcript-Hash(fino a Certificate incluso)
```

Le stringhe di contesto sono `"TLS 1.3, server CertificateVerify"` (server verso client) e `"TLS 1.3, client CertificateVerify"` (client verso server). Secondo RFC 8446 §4.4.3, SHA-1 e RSA PKCS#1 v1.5 sono vietati in `CertificateVerify`; `SignatureScheme.is_valid_for_certificate_verify()` applica questa regola.

## Volo completo a 1-RTT {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [estensioni grease]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [ChangeCipherSpec opzionale per compatibilità middlebox]
-> Finished
-> (dati applicativi)

<- NewSessionTicket * N
```

## Messaggi post-handshake e ripresa tramite ticket {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: ruota le chiavi di traffico applicativo tramite `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` accettano un timestamp Unix senza segno (secondi) come argomento finale, autenticano durata di vita, maschera d'età, ora di emissione e limite early-data all'interno del ticket cifrato utilizzando entropia fresca del sistema operativo (fallendo in modo sicuro se l'entropia fallisce) e rifiutano `lifetime_seconds > 604_800` (7 giorni) con `IssueError.Ticket(TicketError.MalformedTicket)` (durata `0` disabilita la ripresa).
- **Stato di ripresa lato client (`handshake.resumption`)**: `client_session_from_nst` costruisce una `ClientSession` che registra l'ora locale monotonica di ricezione; `offer_identity(now)` calcola l'identità opaca e l'età offuscata del ticket.
- **Verifica PSK lato server (`handshake.resume_verify`)**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` restituisce `Result<ResumedSession, ResumeVerifyError>`, esponendo `selected_identity()` (indice a base 0) ed `early_data_limit()`. Uno scarto d'età oltre 10 secondi consente la ripresa 1-RTT con limite early-data pari a zero; solo l'indice identità `0` può ricevere early data e i server devono comunque imporre la protezione dal replay (`core.net.tls13.handshake.zero_rtt_antireplay`). Le mancate corrispondenze dei binder falliscono con `ResumeVerifyError.BinderMismatch`, mentre i ticket scaduti, datati nel futuro o legacy non autenticati vengono saltati.

## Vedi anche {#see-also}

- [`core.net.tls13` panoramica](/it/docs/stdlib/net/tls/) — mappa dei moduli e tabella di conformità.
- [Estensioni (RFC 8446 §4.2)](/it/docs/stdlib/net/tls/extensions) — contesti portanti e formati wire.
- [Key schedule (RFC 8446 §7)](/it/docs/stdlib/net/tls/keyschedule) — catena di derivazione dei segreti.
- [Livello record (RFC 8446 §5)](/it/docs/stdlib/net/tls/record-layer) — framing AEAD e `HandshakeReassembler`.
