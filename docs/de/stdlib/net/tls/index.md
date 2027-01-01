---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Reine Verum-Implementierung von RFC 8446, RFC 8449 und RFC 8879 mit typisierten Handshake-Phasen, linearem HKDF-Schlüsselplan sowie X25519-/Ed25519-Primitiven in reinem Verum."
status: partial
status_detail: "Codepunkt-Submodule (alert, cipher_suite, named_group, sig_scheme, version) sind im Interpreter stable; die Dach-Suite tls13 sowie die Suiten cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} und session.state verfügen über partielle Interpreter-Abdeckung; native AOT-Parität erfordert eine separate Validierung."
locale: "de"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/de/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` ist Verums reine Verum-Protokoll-Engine für TLS 1.3
(**Ring 5 — domain** in `core/rings.toml`). Sie trägt die High-Level-Stream-Fassade
[`core.net.tls`](/de/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`,
`TlsConnector`, `TlsAcceptor` und `SystemCerts` mit Laden von `SSL_CERT_FILE`
und Plattform-CA-Bundles), ohne externe C-TLS-Bibliotheken zu benötigen.

## Eine TLS-1.3-Schicht auswählen {#choosing-a-tls13-layer}

| Bedarf | Modul(e) | Zentrale Typen & Einstiegspunkte |
| --- | --- | --- |
| High-Level-TLS-Client-/Server-Sockets mit System-Root-CAs | [`core.net.tls`](/de/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Typisierte Sans-I/O-Client-/Server-Sitzungen (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Direkte RFC-8446-Handshake-Zustandsautomaten, Erweiterungen und SNI-Routing | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Linearer HKDF-Schlüsselplan und Transkript-Hashing | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Record-Schutz, Framing und Cipher-/Group-/Signatur-Aushandlung | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| 0-RTT-Early-Data, Sitzungstickets und Replay-Schutz | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Schnellstart {#quick-start}

Handeln Sie eine TLS-1.3-Cipher-Suite aus und validieren Sie die Ed25519-Signaturfähigkeit, ohne einen Netzwerk-Socket zu öffnen:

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

## Spezifikationskonformität {#specification-alignment}

| Spezifikation | Titel | Umfang |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Record-Schicht, Handshake-Zustandsautomaten, HKDF-Schlüsselplan, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Bytegenaue Trace-Abdeckung |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Erweiterung `record_size_limit` |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Hilfsfunktionen für Erweiterungs-Greasing |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | Erweiterung `compress_certificate` und komprimierte Zertifikatsnachrichten |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Ableitungsprimitiv für den Schlüsselplan |

TLS 1.3 in Verum betont zwei strukturelle Eigenschaften:

1. **Typisierte Sitzungs- und Handshake-Phasen** — `TlsClient<Phase>` und `TlsServer<Phase>` tragen ihre Lebenszyklusphase (`Handshaking`, `Established`, `Closed`) auf Typebene, und `ClientSm` / `ServerSm` kodieren jeden RFC-8446-Handshake-Schritt als explizite Zustandsvariante.
2. **Gestufter Schlüsselplan und monotones Transkript** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` und `TrafficSecret` sind getrennte Typen, die Momentaufnahmen von `Transcript` konsumieren und so eine Verwechslung von Geheimnissen über Phasen hinweg verhindern.

## Modulkarte {#module-map}

| Bereich | Modul | Zentrale Typen & Funktionen |
| --- | --- | --- |
| Record-Schicht | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Schlüsselplan | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Handshake-Zustandsautomaten | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (Alias von `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Typisierte Sitzungen | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Cipher Suites | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Named Groups | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Signaturverfahren | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Erweiterungen | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Alerts & Fehler | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT & Wiederaufnahme | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Anti-Replay | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| SNI-Routing | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Zertifikatskompression | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` und RFC-8701-Codepunkt-Hilfsfunktionen |

## Typisierter Sitzungsablauf {#typed-session-flow}

Erstellen Sie eine Client-Konfiguration mit einem `TrustStore` der Anwendung,
einem frischen 32-Byte-CSPRNG-Wert für `ClientHello.random` sowie den
angebotenen Named Groups, Cipher Suites, Signaturverfahren und ALPN-Protokollen:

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

`TlsClient.new(config)` startet den Handshake und gibt
`Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` mit den ausgehenden
`ClientHello`-Handshake-Bytes zurück. Füttern Sie jede dekodierte
Peer-Handshake-Nachricht an `progress(self, &inbound) -> Result<Progress, TlsError>`
(wobei das aktuelle Handle konsumiert wird). Rufen Sie auf der in
`Progress.Continue` oder `Progress.Done` zurückgegebenen Sitzung
`take_pending()` auf, um eingereihte ausgehende Handshake-Bytes einmalig
abzurufen; der abschließende Client-Flight trägt `Finished`, das die
Record-Schicht vor dem Senden von Anwendungsdaten unter dem
Client-Handshake-Traffic-Schlüssel schützt
([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

Ein etablierter `TlsClient<Established>` oder `TlsServer<Established>` stellt
`write(&mut self, data: &[Byte])` und `recv(&mut self, wire: &[Byte])` bereit.
`TlsServer<Closed>.connected_summary()` leiht die Aushandlungszusammenfassung
für die Lebensdauer des geschlossenen Servers aus. Sowohl der
X25519-Schlüsselaustausch als auch das Ed25519-Signieren/Prüfen
(`core.security.ecc.ed25519`) laufen in reinem Verum ohne externe
C-Kryptografiebibliotheken.

## Schlüsselplan (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Der Schlüsselplan ist eine lineare HKDF-Kette mit unterschiedlichen Typen für
jede Stufe, sodass Verwechslungen von Geheimnissen zwischen Phasen zur
Kompilierzeit zurückgewiesen werden:

```text
zero_salt                        PSK (oder Null)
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

`EarlySecret`, `HandshakeSecret`, `MasterSecret` und `TrafficSecret` liegen in
`core.net.tls13.keyschedule.schedule` und unterstützen sowohl `HashKind.Sha256`
als auch `HashKind.Sha384`.

## Protokollinvarianten {#protocol-invariants}

Die Modul-Architektur erzwingt diese zentralen RFC-8446-Invarianten über ihre
Typen und Codecs hinweg:

| Invariante | Durchgesetzt in |
| --- | --- |
| Richtungsbezogener AEAD-Sequenzzähler steigt streng monoton und schlägt bei `UInt64`-Überlauf fail-closed fehl | `core.net.tls13.record.aead` (`AeadState`) |
| AEAD-Nonce pro Record entspricht statischer 12-Byte-IV XOR Big-Endian-64-Bit-Sequenzzähler (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` ist eindeutig und nicht leer; SHA-1 und RSA PKCS#1 v1.5 werden für `CertificateVerify` zurückgewiesen | `core.net.tls13.sig_scheme` |
| Jede `CipherSuite` bildet sauber auf ihr RFC-8446-`(AeadKind, HashKind)`-Paar ab | `core.net.tls13.cipher_suite` |
| `Transcript` wächst monoton und re-seedet bei HelloRetryRequest über synthetisches `message_hash` (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Downgrade-Sentinels (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) brechen heruntergestufte Handshakes ab (§4.1.3) | `core.net.tls13.version` & `client_sm` |
| Rotierender Zwei-Bucket-Bloom-Filter `ReplayCache` deckt das gesamte Frischefenster mit Kulanzüberlappung ab (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Zeitkonstante MAC-Verifikation für `Finished` und PSK-Bindungen | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Umgang mit geheimen Puffern"}
`SecretBytes` umhüllt `List<Byte>` als typisierten Geheimnisträger; eine
automatische Nullung beim Drop wird vom Compiler noch nicht erzeugt, sodass
Aufrufer mit strengen Speicherbereinigungs-Anforderungen sensible Puffer vor
dem Droppen explizit überschreiben sollten.
:::

## 0-RTT und Sitzungswiederaufnahme {#0-rtt-and-session-resumption}

Nach Empfang des `Finished` des Clients kann ein Server über
`core.net.tls13.handshake.ticket_issuer` eine oder mehrere
`NewSessionTicket`-Nachrichten ausstellen. Auf einem etablierten Client legt
`recv` das jüngste Post-Handshake-Ereignis über `last_post_handshake()` offen.
Wenn dies `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))` zurückgibt,
übernehmen Sie das Eigentum am Ticket, bevor Sie die nächste
Post-Handshake-Nachricht verarbeiten oder `close()` aufrufen (was in
`TlsClient<Closed>` übergeht, wo `last_post_handshake()` nicht mehr offengelegt wird).

`TlsClient.new(config)` startet stets einen frischen 1-RTT-Handshake; ein
öffentlicher Konstruktor für einen wiederaufnehmenden Client, der ein
gespeichertes Ticket vorlegt und frühe Anwendungsdaten sendet, ist auf
`TlsClient` noch nicht freigegeben. Serverseitige PSK-Verifikation
(`core.net.tls13.handshake.resume_verify.verify_offered_psks`) und
0-RTT-Anti-Replay (rotierende `ReplayCache`-Bloom-Filter und
Einmal-Ticket-Verfolgung) stehen als Sans-I/O-Komponenten zur Verfügung.

## Post-Handshake-Authentifizierung & kTLS-Offload {#post-handshake-authentication-ktls-offload}

- **Post-Handshake-Authentifizierung (RFC 8446 §4.6.2)**: `core.net.tls13.handshake.extension` modelliert die Wire-Erweiterung `Extension.PostHandshakeAuthExt` (ID 49) und `core.net.tls13.handshake.messages` kodiert/dekodiert `CertificateRequest` (Typ 13). Eine automatische Post-Handshake-Client-Reauthentifizierung ist in `TlsClient`/`TlsServer` nicht verdrahtet.
- **Kernel-TLS-Offload (kTLS)**: kTLS wird auf dem Stream-Wrapper [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/de/docs/stdlib/net#tls-transport) statt innerhalb von `core.net.tls13.record` bereitgestellt. Sobald der TLS-1.3-Handshake auf einem Linux-Socket abgeschlossen ist, installiert `enable_ktls` die ausgehandelten Traffic-Schlüssel auf dem Kernel-Socket, sodass nachfolgende Lese- und Schreibvorgänge AEAD an den Kernel auslagern, während Handshake-, KeyUpdate- und Alert-Logik in Verum verbleiben.

## Vertiefende Seiten {#deep-dive-pages}

- [Handshake-Zustandsautomat (RFC 8446 §4)](/de/docs/stdlib/net/tls/handshake) — Verlauf von `ClientSm` / `ServerSm`, Handshake-Nachrichten, Transkript-Faltung, HRR-Reseed, `Finished`-MAC, `CertificateVerify` und Resumption-Ticket-Prüfung.
- [Erweiterungen (RFC 8446 §4.2)](/de/docs/stdlib/net/tls/extensions) — Erweiterungskatalog mit Wire-Layout, Trägerkontexten, GREASE, PSK, Early Data und QUIC-Transportparametern.
- [Schlüsselplan (RFC 8446 §7)](/de/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, Early-/Handshake-/Master-Ableitung, Traffic-Schlüssel und `KeyUpdate`-Rotation.
- [Record-Schicht (RFC 8446 §5)](/de/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, Padding des inneren Klartexts, `AeadState`-Seal/Open, Nonce-Konstruktion und `HandshakeReassembler`.

## Status {#status}

| Submodul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.net.tls13` (Dachmodul) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` & `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## Siehe auch {#see-also}

- [`core.net.tls`](/de/docs/stdlib/net#tls-transport) — High-Level-`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` und `enable_ktls`.
- [`core.net.quic`](/de/docs/stdlib/net/quic/) — QUIC transportiert `core.net.tls13.handshake` innerhalb von `CRYPTO`-Frames.
- [`core.net.h3`](/de/docs/stdlib/net/http3/) — per ALPN ausgehandeltes HTTP/3 über QUIC.
- [`core.security`](/de/docs/stdlib/security/overview) — X.509-`TrustStore.verify`, AEADs, Kurven und HKDF-Primitive.
