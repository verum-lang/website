---
sidebar_position: 2
title: "TLS 1.3-Handshake (RFC 8446 §4)"
description: "Typsichere Zustandsautomaten für Client- und Server-Handshake, Nachrichtenlayouts und Transkript-Faltung."
locale: "de"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/de/docs/stdlib/net/tls/handshake"
---

# TLS 1.3-Handshake — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` definiert die Nachrichten und Zustände eines TLS 1.3-Handshakes.
Der Client verarbeitet jede dekodierte Handshake-Nachricht über
`ClientSm.on_handshake` und gibt den nächsten Zustand oder einen TLS-Fehler zurück.

## Typisierter Zustandsautomat {#typed-state-machine}

Der Client-Zustand trägt die für die nächste Nachricht benötigten Daten.

```verum
// Jede Variante trägt das Suffix `Sm` — die reinen Namen sind die Zustands-
// Record-Typen, und die Varianten des Summentyps dürfen nicht mit ihnen kollidieren.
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

`ClientSm.start()` bezieht ephemere Schlüsselpaare aus `LocalDhePool`.
Eine Anwendung mit einer eigenen Quelle für ephemere Schlüssel kann einen `DhePool`
an `start_with_key_pool` übergeben. `DheKeyPair.from_x25519_secret` leitet die
öffentliche Hälfte aus einem frischen, vom Aufrufer bereitgestellten privaten Schlüssel ab. Der Client sendet
jeden öffentlichen Share und behält die passende private Hälfte für ServerHello.
Ist X25519 ausgewählt, kann der QUIC-Client einen Initial-Flight senden, der
das TLS-ClientHello, seinen 32-Byte-Random und einen öffentlichen 32-Byte-X25519-Share enthält.
Dieser Pfad läuft im Interpreter sowohl aus dem Quelltext als auch aus serialisiertem Bytecode.

`ServerConfig.new` nimmt eine Leaf-first-DER-Zertifikatskette, ein `Heap<dyn CertSigner>`,
ein `Heap<dyn DhePool>`, die akzeptierten Gruppen, die ALPN-Präferenzen und die Cipher-Suites entgegen.
Jeder Server-Handshake zieht ein frisches `ServerHello.random`. Verbindungen mit einer
gemeinsamen Richtlinie nutzen denselben Signer und fordern beim konfigurierten Pool ihr eigenes
ephemeres Schlüsselpaar an. Die Sperre auf dem Pool deckt nur diese Anfrage ab.

`ServerSm` wartet auf ein ClientHello, erzeugt seinen Flight und verifiziert das
Client-Finished, bevor eine verbundene Sitzung gemeldet wird.

## Handshake-Nachrichtentabelle {#handshake-message-table}

| Typcode | Nachricht | Modul | KAT |
|:-------:|-----------|-------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | dasselbe | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | dasselbe | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | dasselbe | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | dasselbe | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | dasselbe | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | dasselbe | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | dasselbe | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | dasselbe | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | dasselbe | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (synthetisch, §4.4.1) | dasselbe | [`derive_secret_label_bytes`](#references) |

Jede Nachricht wird mit einem einheitlichen 4-Byte-Wrapper kodiert:

```
[msg_type u8] [length u24] [body ...]
```

Der Roundtrip Kodieren → Dekodieren wird in
[`handshake_roundtrip`](#references) für alle 10 ausgegebenen Varianten geprüft.

Der Encoder reserviert die Länge in der Ausgabe und trägt sie nach erfolgreichem Rumpf nach.
Ein fehlgeschlagener Writer behält die bereits angehängten Bytes. Ein für sein
Präfix zu großer Rumpf liefert `CodecError.Overflow`. Die öffentlichen Funktionen `vec_u8`, `vec_u16` und
`vec_u24` erfordern einen synchronen Writer.

Für ein PSK-Angebot konstruieren Sie jede Identität mit `PskIdentity.new(identity, age)`
und übergeben anschließend die Identitäten samt zugehörigen Bindern an `OfferedPsks.new`.
Beide Konstruktoren geben `Result<..., CodecError>` zurück. Eine Identität umfasst 1–65.535 Bytes.
`encode_binders` schreibt ein Längenbyte für jeden 32–255 Bytes langen Binder.
Ein leeres Angebot, ein Binder mit weniger als 32 Bytes oder eine unterschiedliche Anzahl an
Identitäten und Bindern wird mit `CodecError.InvalidValue` abgelehnt.

Konfigurieren Sie `ExactMatchResolver` aus `core.net.tls13.handshake.sni_resolver` mit
`with_exact(host, identity)`, `with_wildcard(pattern, identity)` und
`with_default(identity)`. Jede Methode gibt den konfigurierten Resolver zurück; ein
Wildcard-Muster muss mit `*.` beginnen, andernfalls lässt `with_wildcard` den Resolver unverändert.
`ServerIdentity.new(chain, signer)` hält die Leaf-first-Zertifikatskette
und das Signier-Backend zusammen. Ein exakter Host hat Vorrang vor einem Wildcard-Muster,
das auf genau ein nichtleeres Label passt. Der Standard deckt nicht übereinstimmende oder fehlende
Namen ab. Ein Resolver ohne passenden Eintrag oder Standard gibt `SniResolveError.NoMatch` oder
`SniResolveError.NoSniProvided` zurück.

Der Interpreter meldet derzeit einen Fehler, wenn er das letzte
besessene Handle auf einen dynamisch implementierten `CertSigner` freigibt.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← Middlebox-Kompatibilität (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Im Encoder verankerte Fallstricke für Middlebox-Traversal:

- `legacy_version` ist immer `0x0303`; die echte Version steht in der
  Erweiterung `supported_versions`.
- `legacy_compression_methods` ist immer `[0x00]`.
- `legacy_session_id` wird vom Server in seinem
  `legacy_session_id_echo` zurückgespiegelt; ein 32-Byte-Wert ist üblich.

## ServerHello und HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello und HRR teilen sich dasselbe Wire-Format. Der Server signalisiert
„Wiederholung angefordert“, indem er das Feld `random` auf den festen 32-Byte-SHA-256-Hash
von `"HelloRetryRequest"` setzt (RFC 8446 §4.1.3):

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Client-Erkennung: bytegenauer Vergleich des empfangenen `random` mit
`HRR_RANDOM`. Server MÜSSEN exakt diesen Wert ausgeben; siehe
[`hrr_random_sentinel`](#references).

## Downgrade-Sentinel (§4.1.3) {#downgrade-sentinel-4-1-3}

Ein TLS-1.3-fähiger Server, der auf 1.2 ausweichen muss, setzt die letzten
8 Bytes von `ServerHello.random` auf einen Sentinel:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

Ein 1.3-fähiger Client erkennt beide Sentinels in einem 1.2-ServerHello und
bricht mit `TlsError.ProtocolVersion` ab. Siehe
[`version_codepoints`](#references).

## Transkript-Hash (§4.4.1) {#transcript-hash-4-4-1}

Ein einziger fortlaufender Hash akkumuliert jedes Byte aller Handshake-Nachrichten von
`ClientHello1` bis zum aktuellen Punkt. `Transcript.snapshot()` gibt
eine besessene `List<Byte>` mit 32 Bytes für SHA-256 oder 48 Bytes für SHA-384 zurück.
Das `HashKind` der Cipher-Suite implementiert `Clone`. Das Klonen des Selektors
bewahrt den Algorithmus für die Verwendung im Transkript und im Schlüsselplan.
Aufrufer können einen Snapshot behalten oder verändern, während das Transkript weitere
Nachrichten aufnimmt. HelloRetryRequest initialisiert das Transkript mit einem synthetischen
`message_hash`-Record neu.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` ersetzt den aktiven Hasher durch einen neuen
und füttert ihn mit dem 4-Byte-Präfix + `Hash(CH1)`. Siehe
[`transcript_surface`](#references).

## Finished-MAC (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(alles Bisherige))
```

`base_key` ist das Traffic-Secret des *Schreibenden* in der jeweiligen Phase
(`client_handshake_traffic_secret` für das Finished des Clients,
`server_handshake_traffic_secret` für das des Servers). Der Rumpf der
Finished-Handshake-Nachricht besteht exakt aus `verify_data` ohne weiteres Framing
außer dem standardmäßigen 4-Byte-Handshake-Wrapper.

Beide Handshake-Zustandsautomaten prüfen, dass der MAC die ausgehandelte Hashlänge
aufweist, und vergleichen seine Bytes in konstanter Zeit. Nach einem gültigen Client-Finished
teilen sich der Server-Zustandsautomat und seine Abschlussausgabe die ausgehandelte
Sitzung. Die Ausgabe behält die Client- und Server-Application-Traffic-Secrets,
nachdem der Zustandsautomat freigegeben wurde.

Siehe [`finished_mac`](#references) und [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

Nach einer Server-Certificate-Nachricht leiht `WaitCertVerify.received_certificate()`
das geparste Blattzertifikat aus, und `received_chain_der()` leiht die ursprünglichen DER-Einträge
in Wire-Reihenfolge aus. Zu diesem Zeitpunkt hat der Peer diese Bytes vorgelegt.
Die Authentifizierung des Peers erfordert weiterhin CertificateVerify, Vertrauensketten- und
Hostnamen-Prüfungen sowie die Finished-Verifikation. `StepOutput.is_connected()`
meldet, ob ein Schritt eine aufgebaute Verbindung hervorgebracht hat.

Um eine Server-Certificate-Nachricht zu kodieren, übergeben Sie DER-Einträge in der vorgesehenen
Reihenfolge an `CertificateMessage.server_chain`. Der Encoder gibt einen leeren
Anfragekontext und leere Erweiterungslisten je Eintrag aus.

Die Signatur wird berechnet über:

```
64 × 0x20 (Leerzeichen-Padding)
|| context_string
|| 0x00
|| Transcript-Hash(bis einschließlich Certificate)
```

Kontextzeichenketten:

- `"TLS 1.3, server CertificateVerify"` (Server → Client)
- `"TLS 1.3, client CertificateVerify"` (Client → Server, mTLS)

Die `CertificateVerify`-Nachricht trägt:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3 verbietet SHA-1 und PKCS#1 v1.5 für CertificateVerify;
zulässig sind ausschließlich RSA-PSS-, ECDSA-SHA2- und Ed25519/Ed448-Verfahren.
`SignatureScheme.is_valid_for_certificate_verify()` erzwingt dies.

## ClientHello → Finished-Roundtrip {#clienthello-finished-round-trip}

Vollständiger 1-RTT-Flight (ohne HRR, ohne Wiederaufnahme):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [GREASE-Erweiterungen]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [weitere]
← Certificate
← CertificateVerify
← Finished

→ [optionaler ChangeCipherSpec-Middlebox-Dummy]
→ Finished
→ (Anwendungsdaten)

← NewSessionTicket × N   (Server darf diese verzögern)
```

RFC 8448 Anhang A legt das bytegenaue Transkript für diesen Ablauf fest —
siehe [`rfc8448_simple_1rtt`](#references). Anhang B behandelt die
wiederaufgenommene / 0-RTT-Variante; Anhang C die HRR-Variante.

## Post-Handshake {#post-handshake}

- **KeyUpdate (§4.6.3):** fordert eine Schlüsselrotation an; der Peer SOLLTE
  mit einem eigenen KeyUpdate antworten. Beide Seiten leiten Traffic-Secrets der
  nächsten Generation über `HKDF-Expand-Label(current, "traffic upd", "", len)` ab.
  Das V2-Theorem entlädt die Monotonieverpflichtung (siehe
  [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1):** der Server gibt Wiederaufnahmematerial aus, das
  an das Master-Secret gebunden ist; kann die Erweiterung `early_data` tragen,
  die `max_early_data_size` für 0-RTT ankündigt.
- **CertificateRequest (§4.6.2):** gegenseitige Authentifizierung nach dem Handshake — die
  Erweiterung `post_handshake_auth` des Clients aktiviert dies bereits im ClientHello.

Die Funktionen `issue_post_handshake_ticket` und `issue_post_handshake_tickets` aus
`core.net.tls13.handshake.ticket_issuer` nehmen als letztes Argument einen
vorzeichenlosen Unix-Zeitstempel in Sekunden entgegen. Der Server
speichert diesen Zeitstempel im verschlüsselten Ticket. Jedes Ticket verwendet frische
OS-Zufälligkeit für seinen Alters-Obfuskator und Nonce. Bei einem OS-Entropiefehler
bricht die Ausstellung ab, bevor ein Ticket zurückgegeben werden kann. Der Client erfasst seine
lokale Empfangszeit mit einem monotonen `Instant`, wenn er eine Sitzung anlegt.

`client_session_from_nst` erzeugt eine Client-Sitzung aus dem empfangenen
`NewSessionTicket`. Rufen Sie `offer_identity(now)` auf dieser Sitzung auf, um ihre
opake Identität und das aktuell maskierte Alter zu erzeugen. Der Aussteller authentifiziert Lebensdauer,
Altersmaske, Ausstellungszeit und Early-Data-Limit im verschlüsselten Ticket. Die
maximale Lebensdauer beträgt sieben Tage. Eine Lebensdauer von null deaktiviert die Wiederaufnahme.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` gibt
`Result<ResumedSession, ResumeVerifyError>` zurück, wobei `selected_identity()`
den 0-basierten ausgewählten Identitätsindex und `early_data_limit()` das
Early-Data-Bytelimit liefert. Eine Altersdifferenz von mehr als zehn Sekunden
erlaubt eine 1-RTT-Wiederaufnahme mit einem Early-Data-Limit von null. Nur die
erste angebotene Identität kann Early Data empfangen. Der Server benötigt
weiterhin den Replay-Schutz seines Deployments, bevor er 0-RTT akzeptiert. Ein
nicht passender Binder bei einem ausgewählten Ticket lässt den Handshake mit
`ResumeVerifyError.BinderMismatch` fehlschlagen. Der Prüfer überspringt
abgelaufene Tickets, in der Zukunft liegende Ausstellungszeiten und ältere
Ticketformate, die keine authentifizierte Lebensdauer tragen.

## Referenzen {#references}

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
