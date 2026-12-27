---
sidebar_position: 11
title: Identidade de carga de trabalho SPIFFE
description: Configure TrustBundleProvider, SpiffeAuthLayer, validadores de JWT-SVID e X.509-SVID em Verum puro, rejeições de credenciais HTTP e a semântica de correspondência de Principal do Weft.
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection e os validadores criptográficos de JWT-SVID e X.509-SVID em Verum puro (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) estão implementados em core.net.weft.spiffe; não existe nenhuma linha de conformidade dedicada em INVENTORY.md."
locale: "pt-br"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/pt-br/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` integra identidade de carga de trabalho SPIFFE em um pipeline de middleware Weft por meio de `SpiffeAuthLayer<P>` e `TrustBundleProvider`, respaldado por validadores criptográficos em Verum puro do Anel 5 para credenciais JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) e X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`). Todos os itens públicos são reexportados a partir do módulo agregador `core.net.weft`.

## Início rápido {#quick-start}

Analise um identificador de carga de trabalho SPIFFE e inspecione as variantes de `AuthMode` e `AuthRejection`:

```verum
mount core.net.weft.spiffe.{AuthMode, AuthRejection};
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let mode = AuthMode.Jwt;
    let rej = AuthRejection.MissingCredential;
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/api/sa/gateway").unwrap();
    assert(mode is AuthMode.Jwt);
    assert(rej is AuthRejection.MissingCredential);
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    print(f"weft spiffe ok: {id.to_uri()}\n");
}
```

## Tipos centrais {#core-types}

```verum
// Implementa `Copy` e `Clone`.
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};

implement<P: TrustBundleProvider + Send + Sync + 'static> SpiffeAuthLayer<P> {
    public fn jwt(provider: P) -> SpiffeAuthLayer<P>;
    public fn mtls(provider: P) -> SpiffeAuthLayer<P>;
}
```

- `SpiffeAuthLayer.jwt(provider)` e `SpiffeAuthLayer.mtls(provider)` exigem `P: TrustBundleProvider + Send + Sync + 'static`, assumindo a posse de um provedor dentro de `Shared<P>` e envolvendo manipuladores em `SpiffeAuthHandler<P, H>`. Envolver manipuladores via `ServiceBuilder.layer(&auth)` compartilha o mesmo handle de provedor para que os pacotes de confiança possam ser atualizados no local.
- `JwtBundle` e `X509Bundle` vêm de `core.security.spiffe.svid`.

## Validadores criptográficos de SVID {#cryptographic-svid-validators}

Ambos os modos de middleware delegam para validadores do Anel 5 em Verum puro que também podem ser chamados diretamente no código da aplicação ou em testes unitários determinísticos:

```verum
public fn validate_jwt_svid(token: &Text, bundle: &JwtBundle)
    -> Result<Principal, AuthRejection>;

public fn validate_jwt_svid_at(token: &Text, bundle: &JwtBundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid(cert_pem: &Text, bundle: &X509Bundle)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid_at(cert_pem: &Text, bundle: &X509Bundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;
```

`validate_jwt_svid` e `validate_x509_svid` avaliam a expiração em relação ao tempo de época do relógio de parede atual (`core.time.system_time.epoch_seconds()`). Suas contrapartes `*_at` aceitam um timestamp Unix explícito (`now_unix: Int`) para verificação determinística sem dependência de relógio.

### Validação de JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Imposição de cabeçalho e algoritmo**: decodifica o cabeçalho protegido JWS via `core.security.jwt.decode_header_only`, rejeita `alg=none` (`JwtError.AlgNone`), HMAC simétrico e todos os algoritmos não EdDSA, aceitando apenas `JwtAlgorithm.EdDSA`.
2. **Análise de JWKS Ed25519 conforme RFC 7517**: analisa `bundle.jwks()` com decodificação JSON estrita (`core.encoding.json.decode_bytes_strict`, limitada a 1 MiB) e extrai chaves públicas `"kty": "OKP"` / `"crv": "Ed25519"` (respeitando `"alg": "EdDSA"` e `"use": "sig"` opcionais, validando material de chave pública `"x"` de 32 bytes em base64url canônico sem preenchimento e rejeitando entradas `"kid"` duplicadas ou qualquer JWK contendo o campo de chave privada `"d"`). A seleção de chave casa o `kid` do cabeçalho ou recorre à única chave em um pacote de chave única; pacotes malformados, `kid` desconhecido ou buscas ambíguas em múltiplas chaves retornam `AuthRejection.UntrustedSource`.
3. **Verificação de assinatura EdDSA e tempo**: verifica o JWS compacto criptograficamente via `core.security.jwt.verify_compact` com `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (tolerância de 60 segundos de desvio de relógio em `exp` e `nbf`).
4. **Reivindicações SPIFFE obrigatórias e vinculação ao domínio de confiança**: exige uma reivindicação numérica `exp` (rejeitando tokens expirados com `AuthRejection.Expired`) e uma reivindicação em string `sub` analisável via `SpiffeId.parse`. Verifica `spiffe_id.is_member_of(bundle.trust_domain())`, retornando `AuthRejection.UntrustedSource` em caso de incompatibilidade de domínio de confiança.
5. **Construção de `Principal`**: copia reivindicações JWT de nível superior em string, inteiro e booleano para `Principal.claims` (`Map<Text, Text>`, a primeira chave vista vence) e define `Principal.expires_at` a partir do tempo de vida restante até `exp`.

### Validação de X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **Cadeia PEM e decodificação DER**: decodifica o certificado folha e intermediários opcionais a partir de PEM via `Certificate.from_pem_chain(cert_pem)` e analisa cada certificado com `core.security.x509.certificate.parse_certificate`.
2. **Verificações da folha SPIFFE**: rejeita qualquer certificado folha com `BasicConstraints cA=TRUE` (`leaf.is_ca()`), exige `leaf.allows_client_auth()` (EKU ausente ou permitindo `clientAuth` / `anyExtendedKeyUsage`) e exige que `leaf.uri_sans()` contenha **exatamente um** URI SAN analisável como um `SpiffeId` pertencente a `bundle.trust_domain()` (retornando `AuthRejection.UntrustedSource` para um domínio de confiança incompatível).
3. **Construção e validação de caminho conforme RFC 5280 §6.1**: carrega `bundle.cas()` em `core.security.x509.trust_store.TrustStore`, constrói cadeias candidatas com `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` e executa `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`) para verificar assinaturas, intervalos de validade, encadeamento de DN emissor/sujeito, limites de CA/`keyCertSign`/`pathLen`, restrições de nome e extensões críticas. Se nenhum caminho candidato validar, qualquer `PathError.Expired` mapeia para `AuthRejection.Expired` e outros erros de validação mapeiam para `AuthRejection.InvalidCredential`.
4. **Construção de `Principal`**: deriva `expires_at` de `leaf.validity_unix_bounds()` (`notAfter`) e preenche `Principal.claims` com `"spiffe.trust_domain"` e `"spiffe.path"`.

## Tratamento de requisições e mapeamento de rejeições HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: lê o cabeçalho `authorization`, exige o prefixo `Bearer ` e chama `validate_jwt_svid` contra `provider.jwt_bundle()`.
- **`AuthMode.Mtls`**: lê a cadeia de certificados PEM em `x-weft-client-cert` e chama `validate_x509_svid` contra `provider.x509_bundle()` (trate esse cabeçalho como entrada não verificada, a menos que seja removido e preenchido exclusivamente por um terminador TLS confiável).
- Na validação bem-sucedida, `SpiffeAuthHandler` carimba `x-weft-spiffe-id` com `principal.spiffe_id().to_uri()` antes de invocar o manipulador interno.
- Na recusa, `SpiffeAuthHandler<P, H>` retorna uma `Response` HTTP concluída (mantendo `Handler.Error = H.Error`):

| Condição da requisição | Variante de `AuthRejection` | Status HTTP | Corpo da resposta |
| --- | --- | :---: | --- |
| Cabeçalho obrigatório ausente | `MissingCredential` | `401` | `missing credential` |
| Cabeçalho JWT sem o prefixo `Bearer `, usando `alg=none` ou algoritmo não suportado, falhando na verificação EdDSA ou sem/malformando `exp`/`sub` | `InvalidCredential` | `401` | `invalid credential` |
| PEM/DER X.509 malformado, folha com `cA=TRUE`, EKU proibindo `clientAuth`, contagem de URI SAN diferente de 1 ou SPIFFE ID inválido, ou falha na validação de caminho RFC 5280 §6.1 | `InvalidCredential` | `401` | `invalid credential` |
| JWT-SVID expirado (`exp` além da tolerância de 60 s) ou cadeia de certificados X.509-SVID expirada | `Expired` | `401` | `credential expired` |
| Pacote de confiança ausente/malformado, `kid` de JWK desconhecido/ambíguo, sem caminho X.509 até uma CA do pacote ou SPIFFE ID fora de `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` expõe `http_status(&self) -> Int`, `public_message(&self) -> Text` e implementa `IntoResponse`.

## Inspeção de `Principal` {#principal-inspection}

`Principal` representa uma identidade SPIFFE validada e expõe:

| Método | Assinatura | Semântica |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Empresta o SPIFFE ID analisado |
| `expires_at` | `expires_at(&self) -> Instant` | Retorna o carimbo de tempo de expiração da credencial |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Empresta as reivindicações JWT/SVID verificadas |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Compara `spiffe_id.to_uri()` segmento por segmento (delimitado por `/`); `*` corresponde a um segmento completo sem atravessar `/` |

## Exemplo completo de middleware {#worked-server-example}

```verum
mount core.base.protocols.{Send, Sync};
mount core.net.http.{Method, Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthHandler, SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    trust_domain: Text,
    jwks_json: Text,
};

implement Send for StaticBundles {}
implement Sync for StaticBundles {}

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { Maybe.None }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> {
        Maybe.Some(JwtBundle.new(self.trust_domain.clone(), self.jwks_json.clone()))
    }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

fn build_spiffe_app(bundles: StaticBundles) -> SpiffeAuthHandler<StaticBundles, Router> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    ServiceBuilder.new(router)
        .layer(&auth)
        .build()
}
```

## Veja também {#see-also}

- [`core.security.spiffe`](/pt-br/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, pacotes de confiança e auxiliares `X509Certificate.{allows_client_auth, uri_sans}`.
- [Extratores Handler & FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Modelo de erro](./error)
