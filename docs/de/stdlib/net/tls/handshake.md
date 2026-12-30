---
sidebar_position: 2
title: "TLS-1.3-Handshake (RFC 8446 §4)"
description: "Typsichere Zustandsautomaten für Client- und Server-Handshake, Nachrichtenlayouts, Transkript-Faltung und Session-Ticket-Verifikation."
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} und die Dach-Suite tls13 bestehen im Interpreter; core-tests/net/tls13/handshake/client_sm bleibt unverifiziert, und die native AOT-Parität wird separat nachverfolgt."
locale: "de"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/de/docs/stdlib/net/tls/handshake"
---

# TLS-1.3-Handshake — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` definiert die Nachrichten, Codecs, den
Transkript-Hash sowie die Client- und Server-Zustandsautomaten eines
TLS-1.3-Handshakes. Der Client verarbeitet jede dekodierte Handshake-Nachricht
über `ClientSm.on_handshake` und gibt den nächsten Zustand zusammen mit einem
`StepOutput` (oder einem `TlsError`) zurück.

## Schnellstart {#quick-start}

Erstellen und validieren Sie einen TLS-1.3-Pre-Shared-Key-(PSK)-Identitätseintrag für die Sitzungswiederaufnahme:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Typisierter Zustandsautomat {#typed-state-machine}

Jeder `ClientSm`-Zweig hält genau den Zustand, der für die nächste zulässige
Handshake-Nachricht erforderlich ist:

```verum
// Jede Variante trägt das Suffix `Sm`, damit die Summentyp-Varianten
// nicht mit den zugrunde liegenden Zustands-Record-Typen kollidieren.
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

- `ClientSm.start()` bezieht ephemere Schlüsselpaare aus `LocalDhePool`. Anwendungen mit eigener Schlüsselerzeugung übergeben ein `&mut dyn DhePool` an `start_with_key_pool`. `DheKeyPair.from_x25519_secret` leitet die öffentliche Hälfte aus einem frischen, vom Aufrufer bereitgestellten privaten Schlüssel ab.
- `ServerConfig.new` nimmt eine Leaf-first-DER-Zertifikatskette, ein `Heap<dyn CertSigner>`, ein `Heap<dyn DhePool>`, akzeptierte `NamedGroup`-Werte, ALPN-Präferenzen und `CipherSuite`-Werte entgegen. Jeder Handshake zieht ein frisches `ServerHello.random` und fordert aus dem konfigurierten Pool sein eigenes ephemeres Schlüsselpaar an.
- `ServerSm` konsumiert ein `ClientHello`, sendet den Server-Flight (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`) und verifiziert das `Finished` des Clients, bevor er in eine verbundene Sitzung übergeht.

:::note{title="Interpreter-Hinweis zu dynamischen CertSigner-Handles"}
Der Interpreter meldet derzeit einen Fehler, wenn das letzte besessene Handle auf ein dynamisch implementiertes `CertSigner` freigegeben wird.
:::

## Handshake-Nachrichtentabelle {#handshake-message-table}

| Typcode | Nachricht | Modul | RFC-8446-Abschnitt |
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
| `254` | `message_hash` (synthetischer HRR-Digest) | `handshake.transcript` | §4.4.1 |

Jede Handshake-Nachricht verwendet denselben 4-Byte-Umschlag:

```text
[msg_type u8] [length u24] [body ...]
```

Die längenpräfigierten Helfer (`vec_u8`, `vec_u16`, `vec_u24` in
`handshake.codec`) reservieren Platz für das Präfix im Ausgabepuffer und
tragen die Länge nach Rückkehr der synchronen Writer-Closure nach; ein Rumpf,
der die Präfixbreite überschreitet, liefert `CodecError.Overflow`, und ein
fehlschlagender Writer belässt bereits geschriebene Bytes im Puffer.

### PSK-Angebote und SNI-Auflösung {#psk-offers-and-sni-resolution}

- **PSK-Angebote (`handshake.psk`)**: Konstruieren Sie jede Identität über `PskIdentity.new(identity, age)` (1–65.535 Bytes) und stellen Sie Angebote mit `OfferedPsks.new(identities, binders)` zusammen. `encode_binders` emittiert 1-Byte-Längen für jeden 32–255-Byte-Binder. Leere Angebote, Binder unter 32 Bytes oder abweichende Anzahlen schlagen mit `CodecError.InvalidValue` fehl.
- **SNI-Auflösung (`handshake.sni_resolver`)**: Konfigurieren Sie `ExactMatchResolver` mit `with_exact(host, identity)`, `with_wildcard(pattern, identity)` (Muster muss mit `*.` beginnen) und `with_default(identity)` und paaren Sie Leaf-first-Ketten mit einem Signierer über `ServerIdentity.new(chain, signer)`. Exakte Hostnamen haben Vorrang vor Einzel-Label-Wildcards, die wiederum Vorrang vor dem Standard haben; nicht passende oder fehlende Namen liefern `SniResolveError.NoMatch` oder `SniResolveError.NoSniProvided`.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // Middlebox-Kompatibilität (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Von `ClientSm` befüllte und bei `ServerHello` validierte Middlebox-Kompatibilitätsanforderungen (`encode_client_hello` schreibt die Felder wie übergeben):

- `legacy_version` ist immer `0x0303`; TLS 1.3 (`0x0304`) wird in der Erweiterung `supported_versions` ausgehandelt.
- `legacy_compression_methods` ist immer `[0x00]`.
- `legacy_session_id` wird vom Server in `legacy_session_id_echo` zurückgespiegelt.

## `ServerHello`, `HelloRetryRequest` und Downgrade-Sentinels {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` und `HelloRetryRequest` teilen sich dasselbe Wire-Layout. Ein
Server signalisiert einen Retry, indem er `ServerHello.random` auf den festen
32-Byte-SHA-256-Digest von `"HelloRetryRequest"` setzt (RFC 8446 §4.1.3):

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Verwenden Sie `is_hello_retry_request(&server_hello)`, um ein HRR von einem
normalen `ServerHello` zu unterscheiden.

Gemäß RFC 8446 §4.1.3 platziert ein TLS-1.3-fähiger Server, der TLS 1.2 oder
1.1 aushandelt, einen 8-Byte-Sentinel am Ende von `ServerHello.random`:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` erkennt beide Sentinels und bricht mit `TlsError.ProtocolVersion`
ab.

## Transkript-Hash (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` akkumuliert jedes Byte der Handshake-Nachrichten ab
`ClientHello1`. `Transcript.snapshot()` gibt eine besessene `List<Byte>` mit 32
Bytes für `HashKind.Sha256` oder 48 Bytes für `HashKind.Sha384` zurück, ohne den
laufenden Hasher zu verändern. Bei einem `HelloRetryRequest` ersetzt
`Transcript.reseed_for_hrr()` den laufenden Hasher durch eine frische Instanz,
die mit dem synthetischen `message_hash`-Framing initialisiert ist:

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## `Finished`-MAC (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(alles bisherige))
```

`base_key` ist das Handshake-Traffic-Secret des Schreibenden
(`client_handshake_traffic_secret` oder `server_handshake_traffic_secret`).
Beide Zustandsautomaten prüfen die exakte Digest-Länge und vergleichen
`verify_data` in konstanter Zeit. Nach Verifikation des `Finished` des Clients
teilt `ServerSm` die ausgehandelte Sitzung mit seiner Abschlussausgabe, sodass
Anwendungs-Traffic-Secrets auch nach Freigabe des Zustandsautomaten verfügbar
bleiben.

## `Certificate` und `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

Nach Verarbeitung einer `Certificate`-Nachricht des Servers leiht
`WaitCertVerify.received_certificate()` das geparste Leaf-Zertifikat aus, und
`received_chain_der()` leiht die rohen DER-Einträge in Wire-Reihenfolge aus.
Die Authentifizierung der Gegenstelle ist erst abgeschlossen, wenn
`CertificateVerify`, Vertrauensketten-/Hostnamen-Validierung und `Finished`
erfolgreich waren; `StepOutput.is_connected()` meldet den Abschluss des
Handshakes.

Um eine Server-Kette zu kodieren, übergeben Sie Leaf-first-DER-Einträge an
`CertificateMessage.server_chain`, was einen leeren Anfragekontext und leere
Erweiterungen je Eintrag emittiert.

`CertificateVerify` signiert:

```text
64 * 0x20 (ASCII-Leerzeichen)
|| context_string
|| 0x00
|| Transcript-Hash(bis einschließlich Certificate)
```

Kontextstrings sind `"TLS 1.3, server CertificateVerify"` (Server an Client)
und `"TLS 1.3, client CertificateVerify"` (Client an Server). Gemäß RFC 8446
§4.4.3 sind SHA-1 und RSA PKCS#1 v1.5 in `CertificateVerify` verboten;
`SignatureScheme.is_valid_for_certificate_verify()` setzt diese Regel durch.

## Vollständiger 1-RTT-Flight {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [grease extensions]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [optionales ChangeCipherSpec für Middlebox-Kompatibilität]
-> Finished
-> (Anwendungsdaten)

<- NewSessionTicket * N
```

## Post-Handshake-Nachrichten und Ticket-Wiederaufnahme {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: rotiert Anwendungs-Traffic-Schlüssel über `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` nehmen als letztes Argument einen vorzeichenlosen Unix-Zeitstempel (Sekunden), authentifizieren Lebensdauer, Altersmaske, Ausstellungszeit und Early-Data-Limit innerhalb des verschlüsselten Tickets mittels frischer OS-Entropie (bei Entropiefehler fail-closed) und weisen `lifetime_seconds > 604_800` (7 Tage) mit `IssueError.Ticket(TicketError.MalformedTicket)` zurück (Lebensdauer `0` deaktiviert die Wiederaufnahme).
- **Client-Resumption-Zustand (`handshake.resumption`)**: `client_session_from_nst` erstellt eine `ClientSession`, die die lokale monotone Empfangszeit aufzeichnet; `offer_identity(now)` berechnet die opake Identität und das verschleierte Ticket-Alter.
- **Server-PSK-Verifikation (`handshake.resume_verify`)**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` gibt `Result<ResumedSession, ResumeVerifyError>` zurück und stellt `selected_identity()` (0-basierter Index) sowie `early_data_limit()` bereit. Altersabweichungen über 10 Sekunden erlauben 1-RTT-Wiederaufnahme mit Early-Data-Limit null; nur Identitätsindex `0` darf Early Data empfangen, und Server müssen weiterhin Replay-Schutz erzwingen (`core.net.tls13.handshake.zero_rtt_antireplay`). Binder-Abweichungen schlagen mit `ResumeVerifyError.BinderMismatch` fehl, und abgelaufene, vordatierte oder ältere unauthentifizierte Tickets werden übersprungen.

## Siehe auch {#see-also}

- [`core.net.tls13` Übersicht](/de/docs/stdlib/net/tls/) — Modulübersicht und Konformitätstabelle.
- [Erweiterungen (RFC 8446 §4.2)](/de/docs/stdlib/net/tls/extensions) — Trägerkontexte und Wire-Formate.
- [Schlüsselplan (RFC 8446 §7)](/de/docs/stdlib/net/tls/keyschedule) — Kette der Geheimnisableitung.
- [Record-Schicht (RFC 8446 §5)](/de/docs/stdlib/net/tls/record-layer) — AEAD-Framing und `HandshakeReassembler`.
