---
sidebar_position: 2
title: Handshake TLS 1.3 (RFC 8446 §4)
description: Macchine a stati tipizzate per l'handshake client e server, layout dei messaggi e concatenazione nel transcript.
locale: "it"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/it/docs/stdlib/net/tls/handshake"
---

# Handshake TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` definisce i messaggi e gli stati di un handshake
TLS 1.3. Il client elabora ciascun messaggio di handshake decodificato tramite
`ClientSm.on_handshake` e restituisce lo stato successivo o un errore TLS.

## Macchina a stati tipizzata {#typed-state-machine}

Lo stato del client contiene i dati necessari per il messaggio successivo.

```verum
// Ogni ramo porta il suffisso `Sm` — i nomi semplici sono i tipi record
// di stato e i rami della somma non devono entrare in collisione con essi.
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

`ClientSm.start()` ottiene coppie di chiavi effimere da `LocalDhePool`.
Un'applicazione che dispone di una propria sorgente di chiavi effimere può
passare un `DhePool` a `start_with_key_pool`.
`DheKeyPair.from_x25519_secret` deriva la metà pubblica da una chiave privata
fresca fornita dal chiamante. Il client invia ciascuna share pubblica e
conserva la corrispondente metà privata per il ServerHello. Con X25519
selezionato, il client QUIC può emettere un flight Initial contenente il
ClientHello TLS, il relativo random a 32 byte e una share pubblica X25519 a
32 byte. Questo percorso viene eseguito nell'interprete da sorgente e da
bytecode serializzato.

`ServerConfig.new` accetta una catena di certificati DER a partire dalla
foglia, un `Heap<dyn CertSigner>`, un `Heap<dyn DhePool>`, i gruppi accettati,
le preferenze ALPN e le suite di cifratura. Ogni handshake del server estrae
un nuovo `ServerHello.random`. Le connessioni che usano una politica condivisa
utilizzano lo stesso firmatario e richiedono al pool configurato la propria
coppia di chiavi effimere. Il lock sul pool copre esclusivamente tale
richiesta.

`ServerSm` attende un ClientHello, produce il proprio flight e verifica il
Finished del client prima di segnalare una sessione connessa.

## Tabella dei messaggi di handshake {#handshake-message-table}

| Codice tipo | Messaggio | Modulo | KAT |
|:-----------:|-----------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | stesso modulo | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | stesso modulo | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | stesso modulo | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | stesso modulo | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | stesso modulo | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | stesso modulo | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | stesso modulo | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | stesso modulo | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | stesso modulo | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (sintetico, §4.4.1) | stesso modulo | [`derive_secret_label_bytes`](#references) |

Ogni messaggio viene codificato con un involucro comune di 4 byte:

```
[msg_type u8] [length u24] [body ...]
```

Il round-trip codifica → decodifica è esercitato in
[`handshake_roundtrip`](#references) per tutte le 10 varianti emesse.

Il codificatore riserva la lunghezza nell'output e la compila dopo che il
corpo ha avuto successo. Un writer fallito conserva i byte già accodati. Un
corpo troppo grande per il proprio prefisso restituisce `CodecError.Overflow`.
Le funzioni pubbliche `vec_u8`, `vec_u16` e `vec_u24` richiedono un writer
sincrono.

Per un'offerta PSK, costruire ciascuna identità con
`PskIdentity.new(identity, age)`, quindi passare le identità e i
corrispondenti binder a `OfferedPsks.new`. Entrambi i costruttori restituiscono
`Result<..., CodecError>`. Un'identità contiene 1–65.535 byte.
`encode_binders` scrive un byte di lunghezza per ogni binder di 32–255 byte.
Un'offerta vuota, un binder più corto di 32 byte o un numero diverso di
identità e binder viene rifiutato con `CodecError.InvalidValue`.

Configurare `ExactMatchResolver` da `core.net.tls13.handshake.sni_resolver`
con `with_exact(host, identity)`, `with_wildcard(pattern, identity)` e
`with_default(identity)`. Ogni metodo restituisce il resolver configurato; un
pattern wildcard deve iniziare con `*.`, altrimenti `with_wildcard` lascia il
resolver invariato. `ServerIdentity.new(chain, signer)` mantiene insieme la
catena di certificati a partire dalla foglia e il backend di firma. Un host
esatto ha precedenza su un wildcard, che corrisponde a una singola etichetta
non vuota. Il valore predefinito copre nomi non corrispondenti o assenti. Un
resolver privo di voci corrispondenti o di valore predefinito restituisce
`SniResolveError.NoMatch` o `SniResolveError.NoSniProvided`.

L'interprete segnala attualmente un errore quando rilascia l'ultimo handle di
proprietà verso un `CertSigner` implementato dinamicamente.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← compatibilità middlebox (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Particolarità di attraversamento dei middlebox integrate nel codificatore:

- `legacy_version` è sempre `0x0303`; la versione reale va nell'estensione
  `supported_versions`.
- `legacy_compression_methods` è sempre `[0x00]`.
- `legacy_session_id` viene riecheggiato dal server nel suo
  `legacy_session_id_echo`; un valore di 32 byte è tipico.

## ServerHello e HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello e HRR condividono la stessa forma wire. Il server segnala «nuovo
tentativo richiesto» impostando il campo `random` all'hash SHA-256 fisso a
32 byte di `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Rilevamento lato client: confronto esatto al byte del random ricevuto con
`HRR_RANDOM`. I server DEVONO emettere questo esatto valore; vedere
[`hrr_random_sentinel`](#references).

## Sentinella di downgrade (§4.1.3) {#downgrade-sentinel-4-1-3}

Un server capace di TLS 1.3 costretto a negoziare 1.2 deve impostare gli
ultimi 8 byte di `ServerHello.random` a una sentinella:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

Un client consapevole di 1.3 rileva una delle due sentinelle in un
ServerHello 1.2 e interrompe con `TlsError.ProtocolVersion`. Vedere
[`version_codepoints`](#references).

## Hash del transcript (§4.4.1) {#transcript-hash-4-4-1}

Un singolo hash progressivo accumula ogni byte di messaggio di handshake da
`ClientHello1` fino al punto corrente. `Transcript.snapshot()` restituisce un
`List<Byte>` di proprietà di 32 byte per SHA-256 o 48 byte per SHA-384. Il
`HashKind` della suite di cifratura implementa `Clone`. Clonare il selettore
preserva l'algoritmo per l'uso nel transcript e nel key schedule. I chiamanti
possono conservare o modificare uno snapshot mentre il transcript accetta
ulteriori messaggi. HelloRetryRequest reinizializza il transcript con un
record sintetico `message_hash`.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` sostituisce l'hasher attivo con uno nuovo e
alimenta il prefisso di 4 byte + `Hash(CH1)`. Vedere
[`transcript_surface`](#references).

## MAC Finished (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` è il segreto di traffico del *mittente* nella fase corrente
(`client_handshake_traffic_secret` per il Finished del client,
`server_handshake_traffic_secret` per quello del server). Il corpo del
messaggio di handshake Finished è esattamente `verify_data`, senza ulteriore
incapsulamento oltre all'involucro standard di handshake a 4 byte.

Entrambe le macchine a stati dell'handshake verificano che il MAC abbia la
lunghezza dell'hash negoziato e ne confrontano i byte in tempo costante. Dopo
un Finished valido del client, la macchina a stati del server e il relativo
output di completamento condividono la sessione negoziata. L'output conserva
i segreti di traffico applicativo del client e del server dopo il rilascio
della macchina a stati.

Vedere [`finished_mac`](#references) e [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

Dopo un messaggio Certificate del server,
`WaitCertVerify.received_certificate()` prende in prestito la foglia
analizzata e `received_chain_der()` prende in prestito le voci DER
originali nell'ordine wire. A questo stadio il peer ha presentato questi byte.
L'autenticazione del peer richiede ancora CertificateVerify, controlli della
catena di fiducia e del nome host, e la verifica di Finished.
`StepOutput.is_connected()` indica se un passo ha prodotto una connessione
stabilita.

Per codificare un messaggio Certificate del server, passare le voci DER
nell'ordine previsto a `CertificateMessage.server_chain`. Il codificatore
emette un contesto di richiesta vuoto e liste di estensioni per singola voce
vuote.

La firma viene calcolata su:

```
64 × 0x20 (riempimento con spazi)
|| context_string
|| 0x00
|| Transcript-Hash(fino a Certificate incluso)
```

Stringhe di contesto:

- `"TLS 1.3, server CertificateVerify"` (server → client)
- `"TLS 1.3, client CertificateVerify"` (client → server, mTLS)

Il messaggio `CertificateVerify` trasporta:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

La RFC 8446 §4.4.3 vieta SHA-1 e PKCS#1 v1.5 per CertificateVerify; sono
ammissibili solo gli schemi RSA-PSS, ECDSA-SHA2 ed Ed25519/Ed448.
`SignatureScheme.is_valid_for_certificate_verify()` applica questo vincolo.

## Round-trip ClientHello → Finished {#clienthello-finished-round-trip}

Flight completo 1-RTT (senza HRR, senza ripresa):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [grease extensions]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [altre]
← Certificate
← CertificateVerify
← Finished

→ [fittizio ChangeCipherSpec opzionale per middlebox]
→ Finished
→ (dati applicativi)

← NewSessionTicket × N   (il server può ritardarli)
```

L'Appendice A della RFC 8448 fissa il transcript esatto al byte per questo
flusso — vedere [`rfc8448_simple_1rtt`](#references). L'Appendice B copre la
variante con ripresa / 0-RTT; l'Appendice C la variante HRR.

## Post-handshake {#post-handshake}

- **KeyUpdate (§4.6.3):** richiede la rotazione delle chiavi; il peer
  DOVREBBE rispondere con il proprio KeyUpdate. Entrambe le parti derivano i
  segreti di traffico di generazione successiva tramite
  `HKDF-Expand-Label(current, "traffic upd", "", len)`. Il teorema V2
  scarica l'obbligo di monotonicità (vedere
  [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1):** il server emette materiale di ripresa
  legato al master secret; può trasportare l'estensione `early_data` che
  annuncia `max_early_data_size` per lo 0-RTT.
- **CertificateRequest (§4.6.2):** autenticazione mutua post-handshake —
  l'estensione `post_handshake_auth` del client vi aderisce al momento del
  ClientHello.

Le funzioni `issue_post_handshake_ticket` e `issue_post_handshake_tickets`
di `core.net.tls13.handshake.ticket_issuer` accettano un timestamp Unix senza
segno in secondi come ultimo argomento. Il server memorizza tale timestamp
all'interno del ticket cifrato. Ogni ticket usa casualità fresca del sistema
operativo per il proprio offuscatore di età e nonce. In caso di fallimento
dell'entropia del sistema operativo, l'emissione si arresta prima che un
ticket possa essere restituito. Il client registra il proprio istante di
ricezione locale con un `Instant` monotonico quando crea una sessione.

`client_session_from_nst` crea una sessione client dal `NewSessionTicket`
ricevuto. Chiamare `offer_identity(now)` su tale sessione per produrre la
relativa identità opaca e l'età mascherata corrente. L'emittente autentica
la durata, la maschera d'età, l'istante di emissione e il limite di early-data
nel ticket cifrato. La durata massima è sette giorni. Una durata pari a zero
disabilita la ripresa.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` restituisce
`Result<ResumedSession, ResumeVerifyError>`, dove `selected_identity()`
fornisce l'indice in base zero dell'identità selezionata ed
`early_data_limit()` fornisce il limite di byte per gli early data. Una
differenza d'età superiore a dieci secondi consente la ripresa 1-RTT con un
limite di early-data pari a zero. Solo la prima identità offerta può ricevere
early data. Il server necessita comunque della protezione anti-replay del
proprio deployment prima di accettare 0-RTT. Un binder non corrispondente su
un ticket selezionato fa fallire l'handshake con
`ResumeVerifyError.BinderMismatch`. Il verificatore salta i ticket scaduti,
gli istanti di emissione futuri e i formati di ticket più vecchi privi di
durata autenticata.

## Riferimenti {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
