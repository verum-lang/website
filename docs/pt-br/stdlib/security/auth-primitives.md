---
sidebar_position: 15
title: Primitivos de autenticação
description: JWT, COSE, TOTP/HOTP, hashing de senhas (Argon2id e PBKDF2), geração de tokens, HPKE e árvores de Merkle
status: partial
status_detail: "Anel 5 (domain) e Anel 5.5 (verificadores da cadeia de suprimentos). As suítes de conformidade no interpretador passam em core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} e submódulos x509; a paridade com AOT nativo é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/pt-br/docs/stdlib/security/auth-primitives"
---

# Primitivos de autenticação de `core.security` {#core-security-auth-primitives}

**Anel 5 (`domain`) — Primitivos de alto nível para autenticação, assinatura, hashing de senhas e compromisso criptográfico**

Primitivos de autenticação e autorização de alto nível construídos
sobre a criptografia de baixo nível. Todo serviço web, aplicativo móvel e
fluxo de 2FA recorre a um destes.

## Visão rápida {#at-a-glance}

| Módulo | Formato | Uso típico |
| ------ | ------ | ----------- |
| `jwt` | Baseado em JSON | Tokens bearer de API, OAuth/OIDC |
| `cose` | Baseado em CBOR | Passkeys WebAuthn, CWT, mDoc |
| `otp` | String de dígitos | Códigos 2FA / verificação de e-mail |
| `password_hash` | String PHC | Armazenamento de senhas de contas de usuário |
| `token` | Texto/bytes | IDs de sessão, tokens CSRF, chaves de API |
| `hpke` | Envelope binário | ECH, MLS, Privacy Pass |
| `merkle` | Árvore de hashes | Logs de transparência, Sigstore, TUF |

## Início rápido {#quick-start}

Assine e verifique um JWT compacto HS256 com lista explícita de algoritmos permitidos:

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### Assinar {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Verificar {#verify}

`VerifyOptions` expõe publicamente seus cinco campos de configuração
(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`,
`clock_skew_sec`) ao lado de construtores ergonômicos: construa-o com
`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` —
passando os segundos da época Unix como `Int` — e encadeie `.with_iss(...)` e
`.with_aud(...)` conforme necessário:

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

Use `decode_header_only(&token)` quando precisar inspecionar `header.key_id()`
ou `header.algorithm()` para selecionar uma chave de verificação antes de chamar
`verify_compact` (nunca confie em um cabeçalho não verificado). Acesse as
reivindicações verificadas por meio de `parsed.claims()`. Tokens que excedam
`MAX_JWT_TOKEN_BYTES` (64 KiB) são rejeitados com `JwtError.TokenTooLong` antes
da análise sintática.

### Algoritmos suportados {#supported-algorithms}

| ID | Tipo | Chave |
| -- | ---- | ----- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` também declara variantes JOSE (`RS256`..`ES512`, `None`);
atualmente `parse_header` (usado tanto por `verify_compact` quanto por
`decode_header_only`) reconhece `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"` e `"none"` (rejeitando `"none"` com `JwtError.AlgNone`
e cabeçalhos `"RS256"`..`"ES512"` não reconhecidos com
`JwtError.AlgorithmMismatch`), enquanto `sign_compact` rejeita `None` e
variantes RSA/ECDSA não implementadas com `JwtError.WrongKeyKind`.

### Postura de segurança {#security-posture}

- **`"alg":"none"`** rejeitado incondicionalmente (`JwtError.AlgNone`).
- **Confusão de algoritmos** bloqueada pelo enum tipado `JwtKey` —
  um segredo HMAC não pode ser passado onde uma chave assimétrica é esperada.
- **`allowed_algorithms`** é obrigatório na verificação — a aceitação
  curinga de algoritmos não é permitida.
- **Comparação de assinatura** via `constant_time_eq`.
- **Aplicação de reivindicações** — `exp` / `nbf` com `clock_skew_sec`
  configurável em relação à época Unix `now_unix: Int`, além de verificações
  opcionais de igualdade para `iss` / `aud`.

## `cose` — Assinatura de objetos CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

O envelope de assinatura baseado em CBOR por trás das passkeys WebAuthn, CWT
(CBOR Web Token, RFC 8392), carteiras de habilitação móveis mDoc
(ISO 18013-5) e tokens OAuth vinculados a DPoP. Os campos de `CoseHeaders` são
privados; construa cabeçalhos por meio de `CoseHeaders.new(alg)` e anexe um
ID de chave opcional com `.with_kid(kid_bytes)`.

### Sign1 (assinante único) {#sign1-single-signer}

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0 (MAC de destinatário único) {#mac0-single-recipient-mac}

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### Layout na rede {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Cabeçalhos protegidos (`{1: alg, [4: kid]}`) são serializados por meio de
`core.encoding.cbor.encode_canonical` para que verificador e assinante vejam
entradas idênticas byte a byte independentemente da ordem de inserção das
chaves no mapa CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Gerar + verificar {#generate-verify}

`totp` e `totp_verify` recebem segundos da época Unix como `UInt64` (não
`Instant.now()`). `step_sec == 0` retorna `OtpError.InvalidStep`, e
`totp_verify` rejeita janelas de desvio negativas ou janelas acima de
`MAX_TOTP_WINDOW` (`100` passos).

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // Segredo compartilhado CSPRNG de 32 bytes (limitado para >= MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // Passo de 30 segundos, código de 6 dígitos, HMAC-SHA-256 (recomendado sobre SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Verifica com tolerância de desvio de relógio de ±1 passo (comparação em tempo constante)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### QR de registro {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP e 1Password consomem esta URI
diretamente por leitura de QR. `OtpHash.Sha1` está disponível para
compatibilidade com autenticadores legados ao lado de `OtpHash.Sha256` e
`OtpHash.Sha512`.

## `password_hash` — Formato modular PHC {#passwordhash-phc-modular-format}

O protocolo `PasswordHasher` expõe `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>`
e `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`.
Cada string PHC carrega seu identificador de algoritmo, parâmetros validados,
sal e tag, e a verificação compara tags em tempo constante.

### Suporte a Argon2id {#argon2id-support}

O **Argon2id** RFC 9106 (versão `0x13`) em Verum puro, respaldado pelo BLAKE2b
RFC 7693, é implementado em `core.security.kdf.argon2` e reexportado por
`core.security.password_hash` (`Argon2idHasher`, `Argon2idProfile`,
`Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). Para derivação bruta de
chaves com segredo opcional (pepper) e dados associados, chame
`core.security.kdf.argon2.derive_raw`.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Padrões OWASP Sensitive: 19.456 KiB, 2 iterações, 1 faixa, sal de 16 B, tag de 32 B
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` valida os parâmetros do perfil
contra os pisos da OWASP e constrói um hasher com sal CSPRNG de 16 bytes
e tag de 32 bytes:

| Perfil | Memória (KiB) | Iterações | Paralelismo |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19.456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65.536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262.144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (ou
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`) é
validado contra os mesmos limites: `12_288..=4_194_304` KiB de memória,
`2..=2_147_483_647` iterações, `1..=64` faixas e
`memory_kib >= 8 * parallelism`. Valores fora do intervalo retornam
`PasswordHashError.WeakParameters`. Veja
[`core.security.kdf`](/pt-br/docs/stdlib/security/kdf) para `derive_raw` e
as constantes completas de parâmetros.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| Limite | Valor | Ação fora do intervalo |
| ----- | ----- | -------------------- |
| Piso de iterações | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Teto de iterações | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (aplicado durante `verify` PHC; `pbkdf2_hmac_sha256` mapeia violação do teto durante `hash` para `EncodingError`) |
| Bytes de sal | `>= 8` (padrão `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Bytes de saída | `>= 16` (padrão `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` e `Pbkdf2Sha256Hasher` nunca reduzem nem trocam algoritmos
silenciosamente: uma string PHC com um identificador de algoritmo diferente
retorna `PasswordHashError.UnsupportedBackend` quando as contagens de segmentos
coincidem, ou `PasswordHashError.MalformedHash` quando a contagem de segmentos
`$` difere (`6` segmentos para Argon2id vs. `5` segmentos para PBKDF2-SHA256).

## `token` — tokens de sessão / CSRF / verificação numérica {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// Padrão OWASP — Base64 seguro para URL, 256 bits de entropia (32 bytes)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Token hexadecimal em minúsculas (128 bits de entropia = 16 bytes)
let api_key = generate_hex(16);

// Código de verificação decimal uniforme (amostragem por rejeição para eliminar viés de módulo)
let email_code = generate_numeric(6);

// Comparação em tempo constante
let ok = compare_tokens(&incoming, &stored_in_db);
```

Todos os construtores obtêm bytes de `core.random.secure` (CSPRNG).
`MIN_TOKEN_BYTES = 16` eleva solicitações curtas de comprimento em bytes
para pelo menos 128 bits de entropia. `generate_numeric(digits)` usa
amostragem por rejeição sobre um sorteio uniforme de 32 bits para que todo
dígito decimal em qualquer posição seja igualmente provável, sem viés de módulo.

## `hpke` — Hybrid Public Key Encryption (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Implementação de suíte única — o perfil comum de HPKE suportado por
toda implantação:

| Papel | ID | Valor |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Modo | `0` | Base |

Usado por ECH (Encrypted ClientHello, TLS 1.3), mensageria MLS,
Privacy Pass e Oblivious DoH.

### Remetente {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Destinatário {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Números de sequência são incrementados monotonicamente; o estouro é fatal
conforme a RFC 9180 §5.2. O texto simples nunca é exposto em caso de falha
na abertura AEAD.

## `merkle` — Árvore de Merkle binária (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Cada folha se compromete com seus bytes originais e sua posição. Um verificador
usa a raiz autenticada e o tamanho da árvore para verificar uma prova de inclusão.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Para transmitir uma prova, chame `proof.into_siblings()`. O resultado contém os
hashes irmãos SHA-256 de 32 bytes na ordem da folha até a raiz. Reconstrua a prova
com `InclusionProof.from_siblings(siblings)` e verifique-a contra a raiz
autenticada, o tamanho da árvore, o índice da folha e os bytes originais da folha.
Um irmão extra ou ausente faz a verificação falhar.

Para um log somente de acréscimo (append-only),
`core.security.transparency_log.consistency_proof` produz um caminho entre dois
tamanhos de prefixo, incluindo uma cabeça histórica. `verify_consistency` verifica
esse caminho contra ambas as cabeças de árvore fornecidas. Ele rejeita comprimentos
de hash malformados, raízes alteradas para prefixos não vazios e irmãos extras.
Verifique a assinatura de cada cabeça contra a chave esperada do operador antes de
confiar nela. [RFC 9162, Provas de consistência de Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Hashing com separação de domínio {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Os bytes de prefixo 0x00 / 0x01 evitam colisões de segunda pré-imagem
entre folhas e nós internos (Halevi-Krawczyk 1997).

Para entradas Rekor v1, `core.security.sigstore.entry_id.RekorEntryId.parse`
aceita um hash de folha hexadecimal de 64 caracteres com um prefixo opcional
de ID de árvore hexadecimal de 16 caracteres. Seu método `decode_body` retorna
os bytes decodificados quando o hash da folha corresponde. Para estabelecer a
inclusão, verifique o caminho de auditoria contra um ponto de verificação
(checkpoint) autenticado.

### Tratamento de número ímpar de folhas {#odd-leaf-handling}

Quando um nível tem um número ímpar de entradas, a última entrada é
promovida inalterada para o próximo nível — compatível com a RFC 6962 e
evita a colisão por duplicação da família Bitcoin (CVE-2012-2459), em que
duas árvores distintas poderiam gerar o mesmo hash de raiz.

## Respostas Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` recebe uma fatia de
bytes contendo uma resposta Fulcio v2. Ela aceita uma variante SCT incorporada ou
desanexada e retorna cada certificado PEM como DER, na ordem fornecida.
A variante desanexada também retorna os bytes decodificados de
`signedCertificateTimestamp` em `scts_raw`. Carimbos incorporados permanecem no
certificado. O analisador verifica o limite de 256 KiB, UTF-8, chaves JSON
duplicadas e o rótulo e a quantidade de blocos PEM em cada elemento do array. Uma
`P256PublicKey` fornece sua codificação SEC 1 por meio de `into_bytes()`. Os
auxiliares de chave pública e prova de posse da Fulcio retornam um `Result` para
que os chamadores possam propagar uma falha na operação de chave P-256.

`core.security.sigstore.rekor.parse_log_entry_response` recebe uma lista de bytes
contendo uma única entrada Rekor v1. Ela verifica o UUID contra o corpo
exato decodificado e retém o corpo Base64 original e o carimbo de data/hora de
entrada assinado. Ela decodifica `hashedrekord` 0.0.1, `intoto` 0.0.2 e `dsse` 0.0.1.
Outros tipos e versões carregam seu JSON original em `EntryBody.Raw`. O resumo
analisado fornece seu algoritmo e string hexadecimal por meio de `algorithm()` e
`hex()`. `EntryBody` implementa `PartialEq`. Sua variante `Raw` compara o JSON
preservado estruturalmente.

`core.security.sigstore.rekor.verify_inclusion_proof` verifica a pertinência no
índice local do shard da prova. A entrada também carrega seu índice de log
virtual assinado. Autentique o checkpoint e o SET para usar o resultado como
evidência de log assinada.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
constrói um checkpoint Rekor a partir de metadados de shard autenticados. Um log
sem shards começa em zero. Uma prova na posição 2 em um shard começando em 1000
deve acompanhar uma entrada assinada no índice 1002. O verificador exige o
mesmo log, tamanho de árvore e raiz, verifica o carimbo de entrada assinado e
recomputa o caminho de Merkle. Hashes inválidos e intervalos de índice não
representáveis retornam `None`.

`IdentityMatcher.matches(subject)` testa um sujeito exato, um glob ou um domínio.
Um `?` em um glob corresponde a um escalar Unicode. Um domínio corresponde ao host
de uma URI de sujeito HTTP ou HTTPS, ou ao domínio de um sujeito de e-mail.
Informações de usuário de URL, caminhos, consultas e fragmentos não fornecem o
host. A extensão atual de emissor OIDC da Fulcio codifica uma `UTF8String` DER.
Quando um certificado também carrega a extensão legada de emissor, seus textos
devem concordar.

Crie as entradas do verificador com `ExpectedIdentity.new(issuer, matcher)` e
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
Um `RekorClientConfig.new(base_url, public_key, log_id_hex)` recebe a chave
P-256 e o identificador de log dos metadados confiáveis do chamador e verifica a
codificação do identificador de 32 bytes. O ID do log e o SET usam os bytes
exatos registrados.

Um `X509Certificate` analisado expõe os bytes originais por meio de fatias
imutáveis. `der_bytes()` retorna o certificado inteiro, `tbs_der_bytes()`
retorna o `TBSCertificate` completo codificado em DER que o emissor assinou, e
`signature_bytes()` retorna os octetos da assinatura após a contagem de bits não
usados do `BIT STRING`. Cada fatia toma emprestado seu certificado. Verificadores
podem comparar ou aplicar hash aos bytes originais sem recodificar o certificado.

`validate_chain` recebe primeiro o certificado de entidade final, seguido por
quaisquer intermediários e opcionalmente a âncora de confiança. Um caminho vazio
ou contendo apenas a âncora confiável retorna `ChainError.EmptyChain`.
`TrustStore.contains` compara o nome do sujeito codificado e a chave pública.
Um emissor desconhecido, uma folha antes de sua janela de validade e uma folha
expirada produzem erros distintos.

Restrições de nome DNS usam os campos `GeneralSubtrees` permitidos e excluídos
no certificado. A correspondência é insensível a maiúsculas e minúsculas ASCII e
respeita fronteiras de rótulos. Uma subárvore excluída também exclui seus
descendentes. Assinaturas de certificado Ed25519 são verificadas diretamente por
meio da implementação RFC 8032 em Verum puro em `core.security.ecc.ed25519`
(aritmética GF(2^255 − 19) no estilo ref10 com verificações estritas de
codificação canônica e de subgrupo de ordem pequena), sem exigir nenhuma
biblioteca externa ou intrínseca de hospedeiro separada.

## Leitura complementar {#further-reading}

- [`hash`](/pt-br/docs/stdlib/hash) — primitivas subjacentes de SHA / CRC /
  impressão digital não criptográfica.
- [`ecc`](/pt-br/docs/stdlib/security/ecc) — curvas Ed25519 / X25519 / P-256
  sobre as quais estes primitivos são construídos.
- [encoding/cbor](/pt-br/docs/stdlib/encoding) + [encoding/jcs](/pt-br/docs/stdlib/encoding)
  — as camadas de serialização sobre as quais COSE + JSON assinado com JCS operam.
