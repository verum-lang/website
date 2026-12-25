---
sidebar_position: 1
title: core.net.tls13 — TLS 1.3
description: Implementazione in puro Verum di RFC 8446 + RFC 8449 + RFC 8879 con fasi di handshake tipizzate, transcript verificati tramite tipi di raffinamento e invarianti di sessione controllati tramite SMT.
locale: "it"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "95a4e41f6e6248be"
slug: "/it/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Un'implementazione in puro Verum di TLS 1.3 che supporta la facciata di
stream ad alto livello [`core.net.tls`](/it/docs/stdlib/net#tls-transport)
(`TlsStream`, `TlsConfig` e `SystemCerts` con `SSL_CERT_FILE` e caricamento
del bundle CA di piattaforma) mediante una pipeline interamente tipizzata e
verificata tramite tipi di raffinamento. Il modulo segue queste specifiche:

| Specifica | Titolo | Ambito |
|-----------|--------|--------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Strato record, handshake, key schedule, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Copertura KAT a livello di byte |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Estensione `max_fragment_length` |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | Interoperabilità con compressione brotli / zstd |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitiva del key schedule |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | Riferimento incrociato per QUIC 0-RTT |

Il design di TLS 1.3 in Verum si discosta deliberatamente dalle
implementazioni che rispecchiano il formato wire su due punti:

1. **Fasi di handshake tipizzate** — il valore di sessione trasporta il
   proprio stato di handshake come parametro di tipo. Il passaggio da
   `Handshaking` a `Established` è una transizione di tipo, non un controllo
   a runtime.
2. **Hash del transcript come parametro dipendente** — ogni messaggio di
   handshake è indicizzato dall'hash del prefisso a cui deve essere accodato,
   sicché gli errori di mancata corrispondenza del transcript (ad es., in stile
   Lucky-13) sono errori in fase di compilazione anziché interruzioni di
   protocollo a runtime.

## Mappa dei moduli {#module-map}

| Ambito | Modulo | Tipi chiave |
|--------|--------|-------------|
| Strato record | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Key schedule | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| Driver dell'handshake | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Sessione tipizzata | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Suite di cifratura | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Gruppi nominali | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| Schemi di firma | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Estensioni | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Alert | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / ripresa | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| Autenticazione post-handshake | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, trigger CertificateRequest |
| Anti-replay | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, filtro di Bloom + registro strike |
| Offload kTLS | `core.net.tls13.record.ktls` | Strato record delegato al kernel Linux 5.x |

## Flusso tipizzato della sessione {#typed-session-flow}

Costruire una configurazione client con un trust store applicativo, un valore
CSPRNG fresco da 32 byte per `ClientHello.random`, e i gruppi, le suite di
cifratura, gli schemi di firma e i protocolli ALPN da offrire.

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` avvia l'handshake e restituisce la sessione in fase di
handshake insieme ai relativi byte ClientHello in uscita. Passare un
messaggio di handshake decodificato a `progress`. Chiamare `take_pending()`
sulla sessione restituita da `Progress.Continue` oppure da `Progress.Done`.
Trasferisce una sola volta i messaggi di handshake accodati. Il flight finale
del client include Finished. Lo strato record deve proteggere tale messaggio
con la chiave di traffico di handshake del client prima di inviare dati
applicativi. [RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Un client o server stabilito espone `write` e `recv`.
`TlsServer<Closed>.connected_summary()` concede in prestito il riepilogo della
negoziazione per la durata del server chiuso. Sia la derivazione di
key-share X25519 (`verum.x25519.scalar_mult`) sia la firma/verifica Ed25519
(`core.security.ecc.ed25519`) vengono eseguite senza librerie crittografiche
C esterne.

## Key schedule (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Il key schedule è una catena lineare HKDF. Ogni derivazione è una funzione
separata, così che l'etichettatura errata di un segreto (ad es., derivare il
segreto `c hs traffic` da `server_handshake_secret`) venga intercettata dal
sistema di tipi:

```text
zero_salt                        PSK (o zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

I tre punti di ingresso (`early_secret`, `handshake_secret`, `master_secret`)
sono tipi distinti; `derive_secret` è parametrico rispetto al modulo
sull'hash (`Sha256`, `Sha384`).

## Contratti di raffinamento (V1–V9) {#refinement-contracts-v1-v9}

Invarianti codificati a livello di tipo e scaricati da `verum verify`:

| # | Invariante | Modulo |
|---|------------|--------|
| V1 | Sequenza di record monotonica (per direzione) | `record` |
| V2 | Nonce AEAD = IV statico xor contatore di sequenza (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` distinta + non vuota | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` corrisponde al tipo di hash (invariante della tupla TLS 1.3) | `cipher_suite` |
| V5 | L'hash del transcript si estende monotonicamente | `handshake.transcript` |
| V6 | `CertificateRequest` di autenticazione post-handshake consentito in 0 o più posizioni | `handshake.post_handshake_auth` |
| V7 | La finestra anti-replay `(psk_id, ClientHello hash)` non si restringe mai | `handshake.zero_rtt_antireplay` |
| V8 | I livelli di alert (`Warning`/`Fatal`) esauriscono l'enum di descrizione | `alert` |
| V9 | I limiti di aggiornamento chiave ≥ limite di riservatezza | condiviso con `key_update` di QUIC |

Ogni invariante dispone di un file di teorema sotto
`vcs/specs/L2-standard/net/tls13/`. Le prove dipendono dall'assiomatizzazione
di HKDF rispetto alla sua specifica RFC 5869 (visibile tramite
`verum audit --framework-axioms`).

## 0-RTT / ripresa {#0-rtt-resumption}

Un server può inviare un `NewSessionTicket` dopo aver ricevuto il `Finished`
del client. Su un client stabilito, `recv` rende disponibile l'ultimo evento
post-handshake attraverso `last_post_handshake()`. Quando tale evento è
`NewSession(ticket)`, il chiamante possiede il ticket. Prelevarlo prima di
elaborare il successivo messaggio post-handshake o di chiudere la sessione.
`close` cancella questo evento. [RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` avvia un nuovo handshake. La presentazione di un
ticket salvato e l'invio di dati applicativi anticipati richiedono un
costruttore per client ripreso, che l'API pubblica non espone.

Il server deve imporre la protezione anti-replay. `zero_rtt_antireplay`
offre due strategie — ticket monouso (bruciati al primo utilizzo) e
deduplicazione con filtro di Bloom su `(psk_id, ClientHello-hash)` — secondo
la RFC 8446 §8.

## Autenticazione post-handshake (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` consente al server di emettere un
`CertificateRequest` in qualsiasi momento dopo il completamento
dell'handshake. La sessione tipizzata trasporta un parametro fantasma
`HasClientAuth` che commuta non appena il client invia il proprio messaggio
`Certificate` post-handshake, in modo che lo strato applicativo possa
asserire `client.is_authenticated()` in un contesto con tipi di raffinamento.

## Offload kTLS {#ktls-offload}

`core.net.tls13.record.ktls` espone uno strato record delegato al kernel
Linux 5.x: una volta completato l'handshake, `TlsClient<Established>` può
consegnare le proprie chiavi di traffico al kernel tramite
`setsockopt(TLS_TX)` / `setsockopt(TLS_RX)`. Le successive chiamate `write` /
`read` passano quindi attraverso il semplice I/O di `TcpStream` — è il
kernel ad applicare l'AEAD. Ciò risparmia una copia sul piano dati senza
indebolire le garanzie della macchina a stati TLS 1.3 (l'handshake,
l'aggiornamento delle chiavi, gli alert e l'autenticazione post-handshake
restano tutti in Verum).

## Test {#testing}

- Tracce RFC 8448 a livello di byte:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- I test sugli alert esercitano ogni descrizione di alert a entrambi i livelli.
- I test unitari della cache anti-replay simulano filtri di Bloom da 10⁶ voci
  e ne verificano il tasso di falsi positivi.

## Pagine di approfondimento {#deep-dive-pages}

- [Macchina a stati dell'handshake (RFC 8446 §4)](/it/docs/stdlib/net/tls/handshake) —
  progressione tipizzata client / server, tutti i 10 messaggi di handshake,
  concatenazione dell'hash del transcript + reinizializzazione HRR, MAC
  Finished, contesto CertificateVerify.
- [Estensioni (RFC 8446 §4.2)](/it/docs/stdlib/net/tls/extensions) — catalogo
  completo con formato wire: SNI, ALPN, key_share, supported_versions, PSK,
  early_data, signature_algorithms(_cert), cookie, status_request,
  record_size_limit, quic_transport_parameters.
- [Key schedule (RFC 8446 §7)](/it/docs/stdlib/net/tls/keyschedule) —
  HKDF-Expand-Label, Derive-Secret, la catena early → handshake → master,
  teoremi V1/V2.
- [Strato record (RFC 8446 §5)](/it/docs/stdlib/net/tls/record-layer) —
  intestazione esterna TLSPlaintext, TLSInnerPlaintext, seal/open AEAD,
  costruzione del nonce, monotonicità V8.

## Vedere anche {#see-also}

- [`core.net.quic`](/it/docs/stdlib/net/quic/) — QUIC consuma `tls13.handshake`
  tramite frame CRYPTO; la superficie `session` è riutilizzata.
- [`core.net.h3`](/it/docs/stdlib/net/http3/) — HTTP/3 negoziato tramite ALPN
  poggia su questo livello.
- [`core.security`](/it/docs/stdlib/security/overview) — convalida della
  catena di certificati (`TrustStore.verify(...)`) e le primitive di cifratura /
  AEAD / KDF consumate dal key schedule.

## Stato {#status}

`core.net.tls13` implementa la macchina a stati dell'handshake 1-RTT e 0-RTT
della RFC 8446, il key schedule HKDF, HelloRetryRequest, l'autenticazione
post-handshake lato server, le cache anti-replay (strategie a filtro di Bloom
e registro strike), la protezione dei record e l'offload kTLS su Linux,
supportati da primitive X25519 ed Ed25519 in puro Verum.

La copertura di conformità tra i sottomoduli di `core.net.tls13` è parziale
nell'interprete, e un costruttore per client ripreso per presentare un ticket
salvato con dati applicativi anticipati non è esposto sull'API pubblica di
`TlsClient`. Consultare `core-tests/INVENTORY.md` per lo stato di conformità
per singolo sottomodulo e `vcs/specs/L2-standard/net/tls13/` per le tracce
known-answer della RFC 8448 e i teoremi di raffinamento scaricati tramite SMT
(`V1`, `V2`, `V8`).

L'igiene della sicurezza in tutto il modulo impone il confronto dei segreti in
tempo costante, l'azzeramento al rilascio per i buffer di byte segreti, la
prevenzione del downgrade di protocollo, entropia CSPRNG della piattaforma,
protezione anti-replay 0-RTT e rifiuto degli input malformati.
