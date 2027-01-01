---
sidebar_position: 1
title: core.net.tls13 — TLS 1.3
description: "Implementazione in Verum puro di RFC 8446, RFC 8449 e RFC 8879 con fasi di handshake tipizzate, key schedule HKDF lineare e primitive X25519/Ed25519 in Verum puro."
status: partial
status_detail: "I sottomoduli di codepoint (alert, cipher_suite, named_group, sig_scheme, version) sono stable sotto l'interprete; le suite ombrello tls13, cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} e session.state dispongono di copertura parziale dell'interprete; la parità AOT nativa richiede una validazione separata."
locale: "it"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/it/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` è il motore di protocollo TLS 1.3 in Verum puro (**Ring 5 — domain** in `core/rings.toml`). Supporta la facciata di stream ad alto livello [`core.net.tls`](/it/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` e `SystemCerts` con `SSL_CERT_FILE` e caricamento del bundle CA di piattaforma) senza richiedere librerie C TLS esterne.

## Scelta di un livello TLS 1.3 {#choosing-a-tls13-layer}

| Esigenza | Modulo/i | Tipi principali e punti di ingresso |
| --- | --- | --- |
| Socket TLS client/server di alto livello con CA radice di sistema | [`core.net.tls`](/it/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Sessioni client/server sans-I/O tipizzate (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Macchine a stati dell'handshake RFC 8446 dirette, estensioni e instradamento SNI | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Key schedule HKDF lineare e hashing del transcript | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Protezione dei record, framing e negoziazione di cifrario/gruppo/firma | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| Early data 0-RTT, ticket di sessione e protezione anti-replay | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Avvio rapido {#quick-start}

Negozia una suite di cifratura TLS 1.3 e valida la capacità di firma Ed25519 senza aprire un socket di rete:

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## Allineamento alle specifiche {#specification-alignment}

| Specifica | Titolo | Ambito |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Livello record, macchine a stati dell'handshake, key schedule HKDF, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Allineamento delle tracce a livello di byte |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Estensione `record_size_limit` |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Helper per greasing dell'estensibilità |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | Estensione `compress_certificate` e messaggi di certificato compressi |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitiva di derivazione del key schedule |

TLS 1.3 in Verum pone l'accento su due proprietà strutturali:

1. **Fasi di sessione e di handshake tipizzate** — `TlsClient<Phase>` e `TlsServer<Phase>` trasportano la propria fase del ciclo di vita (`Handshaking`, `Established`, `Closed`) a livello di tipo, e `ClientSm` / `ServerSm` codificano ciascun passo di handshake RFC 8446 come variante di stato esplicita.
2. **Key schedule a stadi e transcript monotono** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` e `TrafficSecret` sono tipi distinti che consumano istantanee di `Transcript`, impedendo l'uso improprio di segreti tra stadi diversi.

## Mappa dei moduli {#module-map}

| Ambito | Modulo | Tipi e funzioni principali |
| --- | --- | --- |
| Livello record | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Key schedule | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Macchine a stati dell'handshake | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (alias di `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Sessioni tipizzate | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Suite di cifratura | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Gruppi con nome | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Schemi di firma | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Estensioni | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Alert ed errori | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT e ripresa | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Anti-replay | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| Instradamento SNI | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Compressione dei certificati | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` e helper per i codepoint RFC 8701 |

## Flusso della sessione tipizzata {#typed-session-flow}

Costruire una configurazione client con un `TrustStore` applicativo, un valore fresco da 32 byte dal CSPRNG per `ClientHello.random`, e i gruppi con nome, le suite di cifratura, gli schemi di firma e i protocolli ALPN offerti:

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` avvia l'handshake e restituisce `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` che trasporta i byte di handshake `ClientHello` in uscita. Fornire ciascun messaggio di handshake decodificato del peer a `progress(self, &inbound) -> Result<Progress, TlsError>` (consumando l'handle corrente). Chiamare `take_pending()` sulla sessione restituita dentro `Progress.Continue` o `Progress.Done` per svuotare una volta i byte di handshake in uscita accodati; il flight finale del client trasporta `Finished`, che il livello record protegge sotto la chiave di traffico di handshake del client prima di inviare dati applicativi ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

Una sessione stabilita `TlsClient<Established>` o `TlsServer<Established>` espone `write(&mut self, data: &[Byte])` e `recv(&mut self, wire: &[Byte])`. `TlsServer<Closed>.connected_summary()` prende in prestito il riepilogo della negoziazione per la durata di vita del server chiuso. Sia lo scambio di chiavi X25519 sia la firma/verifica Ed25519 (`core.security.ecc.ed25519`) vengono eseguiti in Verum puro senza librerie crittografiche C esterne.

## Key schedule (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Il key schedule è una catena HKDF lineare con tipi distinti per ciascuno stadio in modo che la confusione dei segreti tra stadi diversi venga rifiutata a tempo di compilazione:

```text
zero_salt                        PSK (o zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`, `HandshakeSecret`, `MasterSecret` e `TrafficSecret` risiedono in `core.net.tls13.keyschedule.schedule` e supportano sia `HashKind.Sha256` sia `HashKind.Sha384`.

## Invarianti di protocollo {#protocol-invariants}

L'architettura del modulo impone questi invarianti fondamentali di RFC 8446 attraverso i propri tipi e codec:

| Invariante | Imposto in |
| --- | --- |
| Il contatore di sequenza AEAD per direzione cresce in modo monotono e fallisce in modo chiuso all'overflow di `UInt64` | `core.net.tls13.record.aead` (`AeadState`) |
| Il nonce AEAD per record è uguale all'IV statico a 12 byte in XOR con il contatore di sequenza big-endian a 64 bit (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` è privo di duplicati e non vuoto; SHA-1 e RSA PKCS#1 v1.5 sono rifiutati per `CertificateVerify` | `core.net.tls13.sig_scheme` |
| Ogni `CipherSuite` si mappa nettamente sulla relativa coppia `(AeadKind, HashKind)` RFC 8446 | `core.net.tls13.cipher_suite` |
| `Transcript` si estende in modo monotono e si reinizializza tramite `message_hash` sintetico su HelloRetryRequest (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Le sentinelle di downgrade (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) interrompono gli handshake degradati (§4.1.3) | `core.net.tls13.version` e `client_sm` |
| `ReplayCache` a filtro di Bloom rotante a due bucket copre l'intera finestra di freschezza con sovrapposizione di grazia (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Verifica MAC a tempo costante per `Finished` e binder PSK | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Gestione dei buffer segreti"}
`SecretBytes` avvolge `List<Byte>` come portatore tipizzato di segreti; l'azzeramento automatico al drop non è ancora emesso dal compilatore, pertanto i chiamanti con requisiti rigorosi di pulizia della memoria devono sovrascrivere esplicitamente i buffer sensibili prima di distruggerli.
:::

## 0-RTT e ripresa della sessione {#0-rtt-and-session-resumption}

Dopo aver ricevuto il `Finished` del client, un server può emettere uno o più messaggi `NewSessionTicket` tramite `core.net.tls13.handshake.ticket_issuer`. Su un client stabilito, `recv` espone l'ultimo evento post-handshake attraverso `last_post_handshake()`. Quando restituisce `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`, assumere l'ownership del ticket prima di elaborare il successivo messaggio post-handshake o chiamare `close()` (che effettua la transizione a `TlsClient<Closed>`, dove `last_post_handshake()` non è più esposto).

`TlsClient.new(config)` avvia sempre un nuovo handshake 1-RTT; un costruttore pubblico per client ripresi che presenti un ticket salvato e invii dati applicativi anticipati non è ancora esposto su `TlsClient`. La verifica PSK lato server (`core.net.tls13.handshake.resume_verify.verify_offered_psks`) e l'anti-replay 0-RTT (`ReplayCache` a filtri di Bloom rotanti e tracciamento di ticket monouso) sono disponibili come componenti sans-I/O.

## Autenticazione post-handshake e offload kTLS {#post-handshake-authentication-ktls-offload}

- **Autenticazione post-handshake (RFC 8446 §4.6.2):** `core.net.tls13.handshake.extension` modella l'estensione su filo `Extension.PostHandshakeAuthExt` (ID 49) e `core.net.tls13.handshake.messages` codifica/decodifica `CertificateRequest` (tipo 13). La riautenticazione automatica post-handshake del client non è collegata in `TlsClient`/`TlsServer`.
- **Offload Kernel TLS (kTLS):** kTLS è esposto sul wrapper di stream [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/it/docs/stdlib/net#tls-transport) anziché all'interno di `core.net.tls13.record`. Una volta completato l'handshake TLS 1.3 su un socket Linux, `enable_ktls` installa le chiavi di traffico negoziate sul socket del kernel in modo che le letture e scritture successive scarichino l'AEAD sul kernel mantenendo in Verum la logica di handshake, aggiornamento delle chiavi e alert.

## Pagine di approfondimento {#deep-dive-pages}

- [Macchina a stati dell'handshake (RFC 8446 §4)](/it/docs/stdlib/net/tls/handshake) — progressione di `ClientSm` / `ServerSm`, messaggi di handshake, folding del transcript, reinizializzazione HRR, MAC `Finished`, `CertificateVerify` e verifica dei ticket di ripresa.
- [Estensioni (RFC 8446 §4.2)](/it/docs/stdlib/net/tls/extensions) — catalogo delle estensioni con formato su filo, contesti dei trasportatori, GREASE, PSK, early data e parametri di trasporto QUIC.
- [Key schedule (RFC 8446 §7)](/it/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, derivazione early/handshake/master, chiavi di traffico e rotazione `KeyUpdate`.
- [Livello record (RFC 8446 §5)](/it/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, padding del plaintext interno, seal/open di `AeadState`, costruzione del nonce e `HandshakeReassembler`.

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.net.tls13` (ombrello) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` e `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## Vedere anche {#see-also}

- [`core.net.tls`](/it/docs/stdlib/net#tls-transport) — `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` ed `enable_ktls` ad alto livello.
- [`core.net.quic`](/it/docs/stdlib/net/quic/) — QUIC trasporta `core.net.tls13.handshake` all'interno dei frame `CRYPTO`.
- [`core.net.h3`](/it/docs/stdlib/net/http3/) — HTTP/3 negoziato tramite ALPN e stratificato su QUIC.
- [`core.security`](/it/docs/stdlib/security/overview) — `TrustStore.verify` X.509, AEAD, curve e primitive HKDF.
