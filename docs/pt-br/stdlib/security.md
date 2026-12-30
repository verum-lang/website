---
sidebar_position: 2
title: security
description: "A biblioteca padrão de segurança — primitivos criptográficos, tags de classificação em tempo de execução, identidade de carga de trabalho, segredos e regiões."
status: partial
status_detail: "Primitivos criptográficos (KDF incluindo Argon2id, cifras, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn (tipos, chaves COSE, dados do autenticador, atestação, registro e autenticação Ed25519 ponta a ponta), rótulos de segurança, capacidades, segredos, regiões, SPIFFE, X.509, TUF, Sigstore e utilitários de tempo constante/zeroize possuem cobertura parcial no interpretador em core-tests/security/*; endpoints externos KMS/OIDC ao vivo e a paridade AOT nativa são acompanhados separadamente."
locale: "pt-br"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/pt-br/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` abrange construções criptográficas, credenciais, PKI,
verificação da cadeia de suprimentos, identidade de carga de trabalho, cofres de segredos, tags
de classificação em tempo de execução e isolamento baseado em regiões:

- **Construções criptográficas** — KDFs (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), cifras
  simétricas (`cipher`: AES, ChaCha20), AEADs (`aead`: AES-GCM,
  ChaCha20-Poly1305), criptografia de curvas elípticas (`ecc`: Ed25519,
  X25519, P-256, ECVRF, emparelhamento BLS12-381), assinaturas e cifragem RSA
  (`sig`, `encrypt`), criptografia pós-quântica (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180) e sistemas de prova de conhecimento zero
  (`zk`: Halo2 + KZG10, STARK + FRI).
- **Primitivos de autenticação e credenciais de alto nível** — JWT (`jwt`, RFC 7519/7515),
  COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), hashing de senhas com formato
  modular PHC (`password_hash`), tokens de sessão/CSRF/OTP (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`) e credenciais
  AWS (`aws_credentials`).
- **Integridade, PKI e proveniência** — Árvores de Merkle (`merkle`, RFC 6962),
  logs de transparência (`transparency_log`), proveniência SLSA/DSSE/in-toto (`provenance`), TUF (`tuf`), Sigstore (`sigstore`) e
  verificação de identidade de servidor X.509 (`x509`) + RFC 6125.
- **Tags de classificação em tempo de execução** (`labels`) e comparações explícitas de fluxo.
- **Identidade de carga de trabalho** (`spiffe` — SPIFFE / SPIRE).
- **Cofres de segredos** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Isolamento baseado em regiões** (`regions`) e controle de capacidades em tempo de execução
  (`permission`).

## Início rápido {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};
mount core.subtle.constant_time.constant_time_eq_text;

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));
    assert_eq(join(pub_val.label, sec_val.label), Label.Secret);

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
    assert(constant_time_eq_text(&"sig_v1", &"sig_v1"));
}
```

## Escolhendo um submódulo de segurança {#choosing-a-security-submodule}

| Objetivo | Submódulo | Guia |
|---|---|---|
| Derivar chaves ou gerar hashes de senhas | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| Cifração autenticada (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| Assinaturas digitais e troca de chaves | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Tokens e autenticação web / API | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| Segredos em nuvem e identidade de carga de trabalho | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, logs de Merkle, cadeia de suprimentos | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Abordado abaixo |
| Rótulos em tempo de execução, regiões, permissões | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| Comparação em tempo constante e zeramento | `core.subtle.{constant_time, zeroize}` (Ring 1.5) | [`subtle`](./subtle) |

:::info{title="Hashes, MACs, aleatoriedade e primitivos de tempo constante ficam no Ring 1.5"}
Primitivos de resumo em nível de byte, MAC, entropia e tempo constante/zeramento **não**
ficam sob `core.security`. Eles ficam abaixo dela no Ring 1.5 para que camadas
inferiores (`core.collections`, `core.encoding`, `core.storage`) possam usá-los
sem depender da pilha de segurança:

- [`core.hash`](/pt-br/docs/stdlib/hash) — somas de verificação, hashes rápidos não criptográficos, SHA-2 / SHA-3 / BLAKE3, SHA-1 legado
- [`core.mac`](/pt-br/docs/stdlib/mac) — HMAC-SHA-2 e Poly1305
- [`core.random`](/pt-br/docs/stdlib/random) — CSPRNG seguro (`core.random.secure`) e PRNG determinístico (`core.random.deterministic`)
- [`core.subtle`](/pt-br/docs/stdlib/subtle) — comparação em tempo constante e zeramento volátil de memória

`core.security` reexporta tipos selecionados de alta frequência (`Sha256`, `Blake3`,
`HmacSha256`, `constant_time_eq`) por conveniência, mas seus lares canônicos
são os módulos do Ring 1.5 acima.
:::

Para o mapa completo e o contexto arquitetural, comece pela
**[visão geral de segurança](/pt-br/docs/stdlib/security/overview)**.

## Identidade de certificado, caminhos e revogação {#certificate-identity-paths-and-revocation}

`parse_certificate` retém os bytes do certificado, o TBSCertificate
assinado e a assinatura. Clonar um `X509Certificate` compartilha seu
resultado de análise imutável. `verify_server_identity` compara nomes DNS com
nomes alternativos de sujeito DNS e literais IP com entradas IP. Uma entrada DNS
contendo um endereço IP não pode satisfazer uma referência IP.

`build_paths` retorna cadeias candidatas terminando em uma âncora do repositório
de confiança fornecido. Os chamadores devem validar a cadeia selecionada. `build_ocsp_request`
codifica o número de série da folha e os hashes do nome de sujeito codificado do
emissor e da string de bits da chave pública. Os analisadores de resposta OCSP e CRL atualmente
retornam erros. A verificação estrita de revogação (hard-fail) portanto não pode estabelecer
um status válido a partir de uma resposta obtida. Uma trava de cache CRL corrompida retorna
`CrlOperationError.CachePoisoned`.

As atestações WebAuthn packed e FIDO U2F verificam a assinatura usando a
credencial ou o certificado de atestação folha, conforme especificado pelo formato.
O chamador verifica uma cadeia de certificados de atestação contra suas raízes de
confiança configuradas. A atestação Apple retorna `WebAuthnError.InvalidAttestation`
porque seu nonce de certificado e vínculo de chave de credencial não são suportados.

`core.security.x509.SpkiRsaPublicKey` representa os componentes RSA decodificados
de SubjectPublicKeyInfo. O verificador de assinatura recebe o tipo separado
`core.security.sig.rsa.RsaPublicKey`.

## Identificadores de objeto X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` armazena uma sequência ordenada de valores de arco
`UInt32`. `Oid.from` copia a fatia fornecida. Ele implementa `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display` e `Debug`; a igualdade compara a
sequência completa e `Hash` usa o hash canônico de `List`, incluindo o
comprimento da sequência e cada arco. Identificadores alocados separadamente com arcos iguais
comparam como iguais e alimentam os mesmos valores em um hasher. Funções genéricas podem
exigir esses protocolos.

## Igualdade de valores de proveniência {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` e
`SlsaProvenance` implementam `PartialEq`. Eles usam igualdade de valor JSON
para anotações e parâmetros de compilação.

## Assinaturas de papel TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` verifica os bytes
canônicos do membro `signed` do envelope contra um `RoleDef` e um mapa de chaves
confiáveis. Cada identificador de chave autorizado conta uma vez após uma verificação
bem-sucedida. Assinaturas repetidas e chaves fora do papel não aumentam
a contagem. `RoleDef.new(keyids, threshold)` retorna `Maybe.None` para um
limiar abaixo de um. Quando um papel fica aquém, `InsufficientSignatures`
relata a contagem verificada e o limiar exigido.

O perfil TUF de Verum usa o Esquema de Canonização JSON RFC 8785 (JCS).
`verify_one_signature` oferece suporte a quatro esquemas de assinatura em Verum puro:

- `ed25519` — chave pública de 32 bytes (hex ou PEM `PUBLIC KEY` SubjectPublicKeyInfo)
  e assinatura hexadecimal de 64 bytes via `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — chave pública P-256 (hex ou PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) e assinatura DER hexadecimal via
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` e `rsassa-pss-sha256` — chave PEM RSA `PUBLIC KEY`
  (SubjectPublicKeyInfo) com módulo de pelo menos 2048 bits e assinatura
  hexadecimal (PSS usa SHA-256 para MGF1 e um salt de 32 bytes).

Nomes de esquema não reconhecidos retornam `UnsupportedScheme`, e pares incompatíveis
de tipo de chave / esquema retornam `MalformedKey`.

As funções de nível inferior `core.security.sig.rsa` verificam PKCS#1 v1.5 e
PSS com SHA-256, SHA-384 ou SHA-512. `verify_pkcs1_v15` e `verify_pss`
recebem bytes de mensagem. Suas contrapartes `_prehashed` recebem um resumo do
comprimento exato do hash selecionado. Ambas as funções PSS recebem um comprimento explícito de salt.
[Verificação de papéis](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
e [Verificação RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Repositórios TUF locais {#local-tuf-repositories}

`TufKey` compara seu tipo de chave, esquema e material de chave JSON por meio de
`PartialEq`.

`core.security.tuf.repository.LocalRepository` lê metadados e alvos por meio de
`core.io.file.read_async`. Uma requisição para a versão 2 de root lê
`metadata/2.root.json` em qualquer modo de snapshot. Timestamp sempre usa
`metadata/timestamp.json`. No modo de snapshot consistente, uma versão solicitada
também prefixa os nomes de snapshot, targets e metadados delegados.
`compose_metadata_url` segue as mesmas regras de nomenclatura para repositórios HTTP.
Ambos os transportes aplicam o limite de tamanho para o papel ou alvo solicitado.

Um erro `NotFound` do sistema operacional torna-se `RepoError.NotFound` para metadados
ou `RepoError.TargetNotFound` para um alvo. Outros erros de arquivo permanecem
`RepoError.IoFailure`; falhas de permissão e resolução de caminho não são relatadas
como conteúdo ausente. Os métodos não exigem um contexto de sistema de arquivos.

Passe um envelope `root.json` fixado por conteúdo para `parse_root_public` e, em seguida, passe
a raiz resultante para `trusted_state_new`. `rotate_root(&mut state, bytes)`
aceita exatamente a próxima versão de root após verificar a carga assinada
sob o papel da raiz anterior e o papel da raiz proposta. Em caso de falha,
`state.root_version()` continua retornando a versão anterior.

`update(&mut state, &repository).await` autentica os metadados de timestamp, snapshot
e targets de nível superior. `download_target(&state, &repository, &path)`
busca delegações correspondentes conforme necessário. Cada pai fornece as chaves
autorizadas, o limiar de assinatura e as restrições de caminho para seu filho. Um caminho pode
corresponder a um glob assinado ou a um prefixo SHA-256 de seus bytes UTF-8. O cliente
verifica o comprimento e os hashes declarados do alvo baixado antes de retornar
seus bytes.

Para consulta offline, `cache_delegated_targets` verifica um envelope delegado
assinado contra o snapshot confiável e seu pai nomeado. `lookup_target`
usa os metadados verificados já presentes no estado. Implementações de repositório
podem retornar `RepoError.NotFound { role, version }` para uma revisão
de metadados ausente.

Para um snapshot consistente, tanto `LocalRepository.fetch_target` quanto
`compose_target_url` prefixam o hash fornecido ao nome base do alvo.
Por exemplo, o caminho lógico `bin/café` torna-se `bin/<hash>.café`. Com
snapshots consistentes desabilitados ou sem hash fornecido, o caminho permanece
`bin/café`.

`repo_cache_insert` armazena uma lista de bytes e seu tempo de inserção.
`repo_cache_lookup` retorna uma cópia independente enquanto a entrada estiver dentro do seu
TTL, incluindo o segundo de expiração. Uma leitura após a expiração, antes do
carimbo de data/hora de inserção ou a partir de uma trava corrompida resulta em `Maybe.None`. O primeiro
escritor que recupera um cache corrompido substitui seu conteúdo pela nova entrada.

Fontes: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (repositórios, composição de URL e `RepoCache`) e [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets` e `lookup_target`; faça `mount` de `parse_root_public`, `rotate_root` e `cache_delegated_targets` diretamente de `core.security.tuf.client`).

## Credenciais, OIDC e logs de transparência {#credentials-oidc-transparency-log}

Três módulos de segurança de camada superior compartilham credenciais, verificação de identidade federada e auditabilidade somente de acréscimo entre `core.storage`, `core.cog` e `core.security`:

| Módulo | Papel | Superfície pública principal |
|---|---|---|
| `core.security.aws_credentials` | Autoridade única para material de credenciais AWS IAM / STS compartilhado por `core.security.secrets.aws` e `core.storage.s3.signing` (Ring 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` sempre renderiza `AwsCredentials([redacted])` |
| `core.security.oidc` | Descoberta OpenID Connect (`/.well-known/openid-configuration`), obtenção de JWKS com cache por TTL e validação de JWT segundo a RFC 8725 (Ring 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Log de transparência somente de acréscimo endereçado por blocos (tiles) segundo a RFC 6962 / RFC 9162 com compromissos Ed25519 `SignedTreeHead` e provas de consistência (Ring 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Assinatura e verificação de código sem chave entre Rekor v2, certificados CSR Fulcio, pacotes DSSE e vínculos de identidade OIDC | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Cerimônias de registro e autenticação de parte confiável (relying-party) WebAuthn Level 3 / FIDO2 CTAP2 no lado do servidor com COSE_Key (Ed25519, EC2, RSA) e verificações de atestação | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Contêiner de credenciais AWS ocultadas compartilhado por Secrets Manager e S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // Opções do verificador OIDC para publicação confiável (correspondência exata de emissor + público;
    // OidcAudience fornece Single(Text) e OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // Igualdade de valor e hashing de OID X.509.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Links rápidos {#quick-links}

### Primitivos fundamentais (Ring 1.5 — fora de `core.security`) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/pt-br/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128 bits), SHA-1 legado
- [`core.mac`](/pt-br/docs/stdlib/mac) — família HMAC-SHA-2 + Poly1305
- [`core.random`](/pt-br/docs/stdlib/random) — CSPRNG do SO (`core.random.secure`) +
  PRNGs determinísticos (`core.random.deterministic`)
- [`core.subtle`](/pt-br/docs/stdlib/subtle) — comparação em tempo constante
  (`constant_time`) + zeramento volátil de memória (`zeroize`)

### Construções criptográficas em `core.security` {#cryptographic-constructions-in-core-security}

- [`kdf`](/pt-br/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512) e `argon2` (RFC 9106 Argon2id com perfis OWASP 2024 e formatação PHC)
- [`cipher`](/pt-br/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/pt-br/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/pt-br/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), emparelhamento BLS12-381 + assinaturas de limiar
- [`pq`](/pt-br/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ pós-quânticos
- [`zk`](/pt-br/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (seguro contra PQ)
- `hpke` — Cifragem Híbrida de Chave Pública RFC 9180 (Modo Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — o primitivo
  por trás de ECH, MLS, Privacy Pass
- `sig` / `encrypt` — verificação de assinatura RSA PKCS#1 v1.5 / PSS e
  cifragem RSA-OAEP para interoperabilidade legada

### Primitivos de token / credencial {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) com HS256/384/512
  e EdDSA; `alg:none` rejeitado, confusão de algoritmo bloqueada por
  `JwtKey` tipado, comparação de assinatura em tempo constante
- `cose` — Assinatura e Cifragem de Objetos CBOR (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — o formato por trás de passkeys
  WebAuthn, CWT, mDoc
- `webauthn` — verificação de relying party FIDO2 / WebAuthn Nível 2
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) com decodificação de chaves COSE, análise
  de atestação CBOR, aplicação de `rpIdHash`/UP/UV/signCount e
  verificação de asserções Ed25519/ECDSA/RSA
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); amostragem por rejeição
  uniforme, verificação anti-deriva ±janela, URI de provisionamento otpauth://
- `password_hash` — formato modular PHC com backend
  PBKDF2-HMAC-SHA256; piso de 100 mil iterações, verificação em tempo constante
- `token` — tokens de sessão/CSRF/OTP respaldados por CSPRNG (base64
  seguro para URL, hex, numérico) com piso de 128 bits de entropia
- `merkle` — árvore de Merkle no estilo CT da RFC 6962; provas de inclusão com
  promoção de folha ímpar (segura contra CVE-2012-2459)

`password_hash`, `otp` e `token` obtêm novos sais, segredos e bytes aleatórios
através de `core.random.secure` (`fill_secure` / `fill_secure_array`) respaldado
pelo CSPRNG do sistema operacional.

### Identidade, segredos, política {#identity-secrets-policy}

- [`spiffe`](/pt-br/docs/stdlib/security/spiffe) — identidade de carga de trabalho
- [`secrets`](/pt-br/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/pt-br/docs/stdlib/security/labels) — tags em tempo de execução e comparações de fluxo
- [`regions`](/pt-br/docs/stdlib/security/regions) — isolamento baseado em regiões
- [`capabilities`](/pt-br/docs/stdlib/security/capabilities) — restrições de capacidades e limitações de anotações

## Por onde começar {#where-to-start}

- **Novo em criptografia?** Leia a
  [visão geral](/pt-br/docs/stdlib/security/overview) primeiro para obter
  contexto arquitetural e modelo de ameaças e, em seguida, siga o início rápido
  do primitivo que precisar.
- **Construindo TLS / QUIC?** Você usará
  [`aead`](/pt-br/docs/stdlib/security/aead),
  [`kdf`](/pt-br/docs/stdlib/security/kdf),
  [`ecc`](/pt-br/docs/stdlib/security/ecc) e
  [`pq`](/pt-br/docs/stdlib/security/pq). A maior parte do trabalho de TLS ocorre dentro de
  [`core.net.tls`](/pt-br/docs/stdlib/net), que consome estes como seus
  primitivos subjacentes.
- **Lidando com PII / dados regulados?**
  [`labels`](/pt-br/docs/stdlib/security/labels) descreve as tags em tempo de execução
  e seus limites. Sua aplicação deve impor sua própria política em
  logs, respostas e outras fronteiras de saída.
- **Executando no Kubernetes?**
  [`spiffe`](/pt-br/docs/stdlib/security/spiffe) fornece identidade de carga de trabalho
  via SPIRE; [`secrets`](/pt-br/docs/stdlib/security/secrets)
  entrega segredos do Vault / nuvem.

## Guias relacionados {#related-guides}

- [Guia do profissional de segurança](/pt-br/docs/guides/security) — o que
  Verum previne por construção e o que exige disciplina do
  programador.
