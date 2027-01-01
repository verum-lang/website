---
sidebar_position: 5
title: "Camada de registro TLS 1.3 (RFC 8446 §5)"
description: "Enquadramento de texto simples externo, preenchimento de texto simples interno, selagem/abertura AEAD, monotonicidade do contador de sequência e remontagem de fragmentos de handshake."
status: partial
status_detail: "Todas as suítes core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} e a suíte guarda-chuva core-tests/net/tls13 passam sob o interpretador cobrindo enquadramento TlsPlaintext/TLSInnerPlaintext, selagem/abertura e rejeição de adulteração de AeadState para AES-128-GCM e ChaCha20-Poly1305, seal_all e HandshakeReassembler; a paridade com AOT nativo é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/pt-br/docs/stdlib/net/tls/record-layer"
---

# Camada de registro TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementa o enquadramento de registros que fica entre
as cargas úteis de handshake/aplicação TLS 1.3 e o fluxo de transporte. Ele
modela dois portadores da RFC 8446:

- **`TlsPlaintext`** — registros anteriores à criptografia (voos iniciais de
  handshake e registros legados de compatibilidade `ChangeCipherSpec`).
- **`TLSCiphertext`** — registros protegidos por AEAD selados e abertos por
  `AeadState` após a instalação das chaves de tráfego.

## Início rápido {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{AeadKind};
mount core.net.tls13.keyschedule.schedule.{SecretBytes};
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.aead.{AeadState, Tls13RecordError};

fn main() {
    let key: List<Byte> = [
        0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8, 0x05_u8, 0x06_u8, 0x07_u8, 0x08_u8,
        0x09_u8, 0x0A_u8, 0x0B_u8, 0x0C_u8, 0x0D_u8, 0x0E_u8, 0x0F_u8, 0x10_u8,
    ];
    let iv: [Byte; 12] = [0xAA_u8; 12];

    let mut tx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key.clone()), iv);
    let mut rx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key), iv);

    // Sela com 3 bytes de preenchimento interno; o tipo de conteúdo externo é sempre 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Uma tag adulterada falha com AeadFailure e não avança rx.seq().
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Restaurar a tag autentica o texto simples interno e avança rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Registro externo (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 in {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // always 0x0303 on the wire
    uint16          length;
    opaque          fragment[length];
}
```

Pontos de código `ContentType` (`core.net.tls13.record.content_type`):

| Código | Variante | Uso |
| :---: | --- | --- |
| `0` | `Invalid` | Nunca escrito; rejeitado no recebimento |
| `20` | `ChangeCipherSpec` | Compatibilidade com middleboxes legados (§D.4) |
| `21` | `Alert` | Alertas de aviso e fatais (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` e outras mensagens de handshake |
| `23` | `ApplicationData` | Tipo de registro externo para todos os registros TLS 1.3 criptografados |
| outro | `Unknown(UInt8)` | Ponto de código wire não reconhecido |

Limites de comprimento em `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) e `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` rejeita fragmentos que excedem
`MAX_PLAINTEXT_SIZE` com `RecordEncodeError.FragmentTooLarge(Int)`. Os campos
de `TlsPlaintext` carregam visibilidade `public(in core.net)`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Um registro `Handshake` vazio é codificado como o cabeçalho de 5 bytes
`[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Texto simples interno (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Registros criptografados sempre carregam o tipo de conteúdo externo
`ApplicationData` (`23`). Dentro do texto cifrado AEAD, a carga útil interna
descriptografada tem o layout:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // real inner ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` varre para trás além dos bytes de preenchimento zero
finais para localizar o `ContentType` real:

```verum
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext, RecordDecodeError,
};

fn roundtrip_inner() -> Result<Int, RecordDecodeError> {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice())?;
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
    Result.Ok(payload.len())
}

fn main() {
    let n = roundtrip_inner().unwrap();
    print(f"tls13 record inner ok: {n}B\n");
}
```

Variantes de erro em `RecordDecodeError`:

- `RecordDecodeError.NoContentType` — buffer descriptografado vazio ou todo
  zerado sem nenhum byte de tipo de conteúdo diferente de zero.
- `RecordDecodeError.InvalidInnerType` — o tipo de conteúdo interno decodificado
  é `ContentType.Invalid` (`0`).

## Selagem e abertura AEAD (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Cada direção de tráfego detém um `AeadState` inicializado via
`AeadState.new(kind, key, iv)` (inspecione o contador de sequência via
`seq(&self) -> UInt64`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce de 12 bytes por registro (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` sofre XOR em ordem de bytes big-endian nos últimos 8 bytes de `iv`; os
4 bytes iniciais de `iv` passam inalterados.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Retorna `Tls13RecordError.SequenceOverflow` se `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Constrói o texto simples interno (`content || content_type || zeros[padding_len]`). Retorna `Tls13RecordError.PlaintextTooLarge(inner.len())` se `inner.len() > MAX_PLAINTEXT_SIZE` (um registro sem preenchimento comporta no máximo `MAX_PLAINTEXT_SIZE - 1` bytes de conteúdo).
3. Forma o cabeçalho externo de 5 bytes `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) como AAD.
4. Sela `inner` sob `(key, nonce, aad)`, incrementa `seq += 1` e retorna `header || ciphertext`.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Rejeita com `SequenceOverflow` no máximo de `UInt64`, ou `CiphertextTooShort` se `record.len() < 5 + tag_len`.
2. Exige tipo externo `ApplicationData` (caso contrário `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE` e `record.len() == 5 + ct_len` (caso contrário `CiphertextTooShort`).
3. Verifica a tag AEAD usando o cabeçalho externo de 5 bytes como AAD; falha na tag retorna `Tls13RecordError.AeadFailure` sem avançar `seq`.
4. Avança `seq += 1` e remove preenchimento/tipo interno; texto simples interno malformado retorna `Tls13RecordError.InnerPlaintextMalformed`.

## Catálogo de erros (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Variante | Causa |
| --- | --- |
| `SequenceOverflow` | O contador de sequência atingiu `2⁶⁴ − 1`; o chamador deve renovar as chaves (`KeyUpdate`) ou fechar |
| `AeadFailure` | Falha na verificação da tag AEAD, comprimento de chave incompatível com `AeadKind` ou família de cifra sem suporte |
| `PlaintextTooLarge(Int)` | Texto simples interno excedeu `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Registro menor que `5 + tag_len`, comprimento acima de `MAX_CIPHERTEXT_SIZE` ou incompatibilidade de comprimento externo |
| `BadContentType` | Tipo de registro externo não era `ApplicationData` (`23`) após a ativação da criptografia |
| `InnerPlaintextMalformed` | Texto simples autenticado não possuía um `ContentType` interno válido |

## Famílias de cifras AEAD (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // chave 16, tag 16 — obrigatório §9.1
    | Aes256Gcm                  // chave 32, tag 16 — recomendado §9.1
    | ChaCha20Poly1305           // chave 32, tag 16 — obrigatório §9.1
    | Aes128Ccm                  // chave 16, tag 16 — analisado, não negociado
    | Aes128Ccm8                 // chave 16, tag 8  — analisado, não negociado
    | Unknown;
```

`AeadKind` expõe `key_len()`, `iv_len()` (`12`) e `tag_len()` (`8` para
`Aes128Ccm8`, `16` caso contrário). `AeadState.seal` e `AeadState.open`
executam `Aes128Gcm`, `Aes256Gcm` e `ChaCha20Poly1305`; `Aes128Ccm`,
`Aes128Ccm8` e `Unknown` retornam `Tls13RecordError.AeadFailure`.

## Fragmentação e remontagem de handshake (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — divide `data` em blocos e sela cada parte com preenchimento zero (uma fatia vazia emite zero bytes e mantém `seq` inalterado). Como `AeadState.seal` impõe `inner.len() <= MAX_PLAINTEXT_SIZE` após anexar o `ContentType` interno de 1 byte, blocos de `MAX_PLAINTEXT_SIZE` bytes completos disparam `PlaintextTooLarge`.
- `HandshakeReassembler` — armazena em buffer fragmentos de registro `Handshake` descriptografados via `push(&mut self, bytes: &[Byte])`, informa o comprimento em buffer via `buffered(&self) -> Int` e extrai mensagens de handshake completas enquadradas em 4 bytes via `take_next(&mut self) -> Maybe<List<Byte>>`.

## Veja também {#see-also}

- [Visão geral de `core.net.tls13`](/pt-br/docs/stdlib/net/tls/) — mapa do módulo e status de conformidade.
- [Escalonamento de chaves](/pt-br/docs/stdlib/net/tls/keyschedule) — derivação de chaves e IVs para `AeadState`.
- [`core.net.tls`](/pt-br/docs/stdlib/net#tls-transport) — `TlsStream` e descarga kTLS do Linux (`enable_ktls`).
