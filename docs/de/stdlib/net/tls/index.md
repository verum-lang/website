---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Reine Verum-Implementierung von RFC 8446 + RFC 8449 + RFC 8879 mit typisierten Handshake-Phasen, verfeinerungsbewiesenen Transkripten und SMT-geprüften Sitzungsinvarianten."
locale: "de"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "fb7f6e44c9f61070"
slug: "/de/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Eine TLS-1.3-Implementierung in reinem Verum, die die High-Level-Stream-Fassade
[`core.net.tls`](/de/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`
und `SystemCerts` mit Laden von `SSL_CERT_FILE` und Plattform-CA-Bundles) durch
eine vollständig typisierte, verfeinerungsverifizierte Pipeline trägt. Das
Modul folgt diesen Spezifikationen:

| Spezifikation | Titel | Umfang |
|---------------|-------|--------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Record-Schicht, Handshake, Schlüsselplan, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Bytegenaue KAT-Abdeckung |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Erweiterung `max_fragment_length` |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | Interoperabilität mit Brotli-/Zstd-Kompression |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitiv für den Schlüsselplan |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | Querverweis durch QUIC 0-RTT |

Das Design von TLS 1.3 in Verum weicht in zwei Punkten bewusst von
Implementierungen ab, die lediglich das Wire-Format spiegeln:

1. **Typisierte Handshake-Phasen** — der Sitzungswert trägt seinen
   Handshake-Zustand als Typparameter. Der Übergang von `Handshaking` zu
   `Established` ist ein Typübergang, keine Laufzeitprüfung.
2. **Transkript-Hash als abhängiger Parameter** — jede Handshake-Nachricht
   ist über den Präfix-Hash indiziert, an den sie angehängt werden muss, sodass
   Transkript-Abweichungsfehler (etwa im Stil von Lucky-13) Compile-Zeit-Fehler
   statt Protokollabbrüchen zur Laufzeit sind.

## Modulübersicht {#module-map}

| Bereich | Modul | Schlüsseltypen |
|---------|-------|----------------|
| Record-Schicht | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Schlüsselplan | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| Handshake-Treiber | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Typisierte Sitzung | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Cipher-Suites | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Named Groups | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| Signaturverfahren | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Erweiterungen | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Alerts | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / Wiederaufnahme | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| Post-Handshake-Auth | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, Auslöser für `CertificateRequest` |
| Anti-Replay | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, Bloom-Filter + Strike-Register |
| kTLS-Offload | `core.net.tls13.record.ktls` | Kernel-ausgelagerte Record-Schicht unter Linux 5.x |

## Typisierter Sitzungsablauf {#typed-session-flow}

Erstellen Sie eine Client-Konfiguration mit einem Anwendungs-Trust-Store, einem frischen
32-Byte-CSPRNG-Wert für `ClientHello.random` sowie den anzubietenden Gruppen, Cipher-Suites,
Signaturverfahren und ALPN-Protokollen.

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

`TlsClient.new(config)` startet den Handshake und gibt die im Handshake befindliche
Sitzung sowie ihre ausgehenden ClientHello-Bytes zurück. Übergeben Sie eine dekodierte
Handshake-Nachricht an `progress`. Rufen Sie `take_pending()` auf der Sitzung auf, die entweder von
`Progress.Continue` oder `Progress.Done` zurückgegeben wurde. Sie überträgt die eingereihten
Handshake-Nachrichten genau einmal. Der abschließende Client-Flight enthält Finished. Die
Record-Schicht muss diese Nachricht mit dem Client-Handshake-Traffic-Schlüssel schützen,
bevor Anwendungsdaten gesendet werden. [RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Ein etablierter Client oder Server stellt `write` und `recv` bereit.
`TlsServer<Closed>.connected_summary()` leiht die Aushandlungszusammenfassung
für die Lebensdauer des geschlossenen Servers aus. Sowohl die
X25519-Key-Share-Ableitung (`verum.x25519.scalar_mult`) als auch die
Ed25519-Signierung und -Verifikation (`core.security.ecc.ed25519`) laufen ohne
externe C-Kryptografiebibliotheken.

## Schlüsselplan (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Der Schlüsselplan ist eine lineare HKDF-Kette. Jede Ableitung ist eine
eigene Funktion, sodass die Fehlbenennung eines Secrets (z. B. das Ableiten des
Secrets `c hs traffic` aus `server_handshake_secret`) vom Typsystem
abgefangen wird:

```text
zero_salt                        PSK (oder null)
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

Die drei Einstiegspunkte (`early_secret`, `handshake_secret`,
`master_secret`) sind getrennte Typen; `derive_secret` ist
modulparametrisch über den Hash (`Sha256`, `Sha384`).

## Verfeinerungsverträge (V1–V9) {#refinement-contracts-v1-v9}

Auf Typebene kodierte und durch `verum verify` entladene Invarianten:

| # | Invariante | Modul |
|---|------------|-------|
| V1 | Record-Sequenz monoton (je Richtung) | `record` |
| V2 | AEAD-Nonce = statischer IV xor Sequenzzähler (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` paarweise verschieden + nicht leer | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` passt zur Hash-Art (TLS-1.3-Tupel-Invariante) | `cipher_suite` |
| V5 | Transkript-Hash wächst monoton | `handshake.transcript` |
| V6 | Post-Handshake-Auth `CertificateRequest` ist an 0 oder mehr Positionen zulässig | `handshake.post_handshake_auth` |
| V7 | Anti-Replay-Fenster `(psk_id, ClientHello hash)` schrumpft niemals | `handshake.zero_rtt_antireplay` |
| V8 | Alert-Stufen (`Warning`/`Fatal`) schöpfen das Beschreibungs-Enum aus | `alert` |
| V9 | Key-Update-Grenzen ≥ Vertraulichkeitslimit | gemeinsam mit QUIC `key_update` |

Jede Invariante besitzt eine Theoremdatei unter
`vcs/specs/L2-standard/net/tls13/`. Die Beweise stützen sich darauf, dass HKDF
gegen seine RFC-5869-Spezifikation axiomatisiert ist (einsehbar über
`verum audit --framework-axioms`).

## 0-RTT / Wiederaufnahme {#0-rtt-resumption}

Ein Server kann ein NewSessionTicket senden, nachdem er das Finished des Clients
empfangen hat. Auf einem aufgebauten Client stellt `recv` das letzte
Post-Handshake-Ereignis über `last_post_handshake()` bereit. Lautet dieses
Ereignis `NewSession(ticket)`, besitzt der Aufrufer das Ticket. Übernehmen Sie es, bevor
Sie die nächste Post-Handshake-Nachricht verarbeiten oder die Sitzung schließen.
`close` löscht dieses Ereignis. [RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` startet einen neuen Handshake. Das Vorlegen eines gespeicherten
Tickets und das Senden früher Anwendungsdaten erfordern einen Konstruktor für
wiederaufgenommene Clients, den die öffentliche API nicht bereitstellt.

Der Server muss Anti-Replay durchsetzen. `zero_rtt_antireplay` bietet zwei
Strategien — Einmaltickets (bei erster Nutzung entwerten) und Bloom-Filter-Deduplizierung
über `(psk_id, ClientHello-hash)` — gemäß RFC 8446 §8.

## Post-Handshake-Authentifizierung (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` erlaubt es dem Server, jederzeit nach Abschluss
des Handshakes ein `CertificateRequest` auszustellen. Die typisierte Sitzung trägt einen
Phantom-Parameter `HasClientAuth`, der umschaltet, sobald der Client seine Post-Handshake-`Certificate`-Nachricht
sendet, sodass die Anwendungsschicht `client.is_authenticated()` in einem
verfeinerungstypisierten Kontext zusichern kann.

## kTLS-Offload {#ktls-offload}

`core.net.tls13.record.ktls` stellt eine Linux-5.x-Kernel-ausgelagerte
Record-Schicht bereit: Nach Abschluss des Handshakes kann `TlsClient<Established>`
seine Traffic-Schlüssel über `setsockopt(TLS_TX)` / `setsockopt(TLS_RX)` an den Kernel
übergeben. Nachfolgende `write`/`read`-Aufrufe laufen dann über gewöhnliche
`TcpStream`-E/A — der Kernel wendet AEAD an. Dies spart eine Kopie in der
Datenebene, ohne die Garantien des TLS-1.3-Zustandsautomaten aufzuweichen
(Handshake, Key-Update, Alerts und Post-Handshake-Auth verbleiben sämtlich
in Verum).

## Tests {#testing}

- Bytegenaue RFC-8448-Traces:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- Alert-Tests prüfen jede Alert-Beschreibung auf beiden Stufen.
- Unit-Tests für den Anti-Replay-Cache simulieren Bloom-Filter mit 10⁶ Einträgen und
  verifizieren die Falsch-Positiv-Rate.

## Vertiefende Seiten {#deep-dive-pages}

- [Handshake-Zustandsautomat (RFC 8446 §4)](/de/docs/stdlib/net/tls/handshake) — typisierter
  Client-/Server-Fortschritt, alle 10 Handshake-Nachrichten, Transkript-Hash-Faltung
  + HRR-Reseed, Finished-MAC, CertificateVerify-Kontext.
- [Erweiterungen (RFC 8446 §4.2)](/de/docs/stdlib/net/tls/extensions) — vollständiger Katalog mit
  Wire-Layout: SNI, ALPN, key_share, supported_versions, PSK,
  early_data, signature_algorithms(_cert), cookie, status_request,
  record_size_limit, quic_transport_parameters.
- [Schlüsselplan (RFC 8446 §7)](/de/docs/stdlib/net/tls/keyschedule) — HKDF-Expand-Label,
  Derive-Secret, die Kette early → handshake → master, V1/V2-Theoreme.
- [Record-Schicht (RFC 8446 §5)](/de/docs/stdlib/net/tls/record-layer) — äußerer TLSPlaintext-Header,
  TLSInnerPlaintext, AEAD Seal/Open, Nonce-Konstruktion, V8-Monotonie.

## Siehe auch {#see-also}

- [`core.net.quic`](/de/docs/stdlib/net/quic/) — QUIC nutzt `tls13.handshake` über
  CRYPTO-Frames; die `session`-Oberfläche wird wiederverwendet.
- [`core.net.h3`](/de/docs/stdlib/net/http3/) — per ALPN ausgehandeltes HTTP/3 setzt darauf auf.
- [`core.security`](/de/docs/stdlib/security/overview) — Prüfung von Zertifikatsketten
  (`TrustStore.verify(...)`) sowie die vom Schlüsselplan genutzten Cipher-/AEAD-/KDF-Primitive.

## Status {#status}

Der vollständige Handshake-Pfad (1-RTT + 0-RTT) + Wiederaufnahme + HRR wird ausgeliefert.
Serverseitige Post-Handshake-Auth ist verdrahtet; Anti-Replay wird mit zwei
unabhängigen Strategien ausgeliefert (Bloom-Filter + monotone Uhr).

Die L2-Konformität wird nicht über das gesamte Modul hinweg bestanden. Konsultieren Sie die
modulbezogenen Audits und das Konformitätsinventar für die geprüfte Oberfläche; hier wird keine
modulweite Bestehensquote behauptet.

Die Lücke liegt **nicht** im TLS-Protokollcode: Die Implementierungsmodule
werden alle eigenständig typgeprüft, die Theoreme V1 / V2 / V8 werden weiterhin
durch die SMT-Schicht entladen, und die RFC-8448-Referenzvektoren (`rfc8448_simple_1rtt`,
`rfc8448_hrr_appendix_c`, `rfc8448_resumed_appendix_b`) berechnen bei Ausführung als
eigenständige Skripte die korrekten Zwischen-Secrets.

Die 33 Fehlschläge bündeln sich auf dieselben vier Cog-übergreifenden Symbolauflösungsprobleme,
die im QUIC-Statusabschnitt beschrieben sind:

1. `mount X.{TEXT_CONST}` aus einem Submodul im `mod.vr`-Stil bindet
   die Konstante nicht — betrifft die Label-Konstanten je Handshake-Phase
   (`LABEL_CLIENT_IN`, `LABEL_QUIC_KEY`, `LABEL_FINISHED` usw.).
2. Schlüsselung nach einfachem Variantennamen — betrifft Erweiterungstag-Konstruktoren,
   die Namen zwischen `tls13.extension` und `tls13.handshake.messages` teilen.
3. Veraltete Typnamen — einige wenige KAT-Dateien verweisen auf Typen vor der Umbenennung.
4. Explizite Typargumente an der Aufrufstelle — betrifft generische Hilfsfunktionen,
   die `T` entgegennehmen und `T.from_bytes(...)` aufrufen müssen.

Sobald diese Compiler-Probleme geschlossen sind, kehrt die TLS-Suite bei demselben Testkorpus
in den 100-%-Bereich zurück.

Das Audit (Konstantzeit-Disziplin beim Secret-Vergleich,
Zeroise-on-Drop für Secret-Bytes, Downgrade-Prävention, sicherer RNG,
0-RTT-Replay-Schutz, Robustheit gegen fehlerhafte Eingaben, DoS-Angriffsfläche)
ist gesondert dokumentiert und hat alle sechs nachverfolgten Punkte abgeschlossen.
