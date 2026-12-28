---
sidebar_position: 36
title: "Linter tarifleri"
description: "Verum belgeleri: Linter tarifleri."
locale: "tr"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/tr/docs/cookbook/linter-recipes"
---

# Linter tarifleri {#linter-recipes}

`verum lint` komutunu günlük geliştirici iş akışına dahil etmek için
kopyala-yapıştır kullanıma hazır parçacıklar. `[lint]` şeması için bkz.
**[Başvuru → Lint yapılandırması](/tr/docs/reference/lint-configuration)**;
tekil kural anlambilimi için bkz.
**[Başvuru → Lint kuralları](/tr/docs/reference/lint-rules)**.

## Hızlı Başlangıç {#quick-start}

`verum lint` çalıştırmadan önce açık arıtmalar (refinements), kapsayıcı dallar
ve sıfır kullanılmayan bağlama kullanan lint açısından temiz bir Verum modülüyle başlayın:

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## Yerel «şu an ne bozuk?» denetimi {#local-what-s-broken-right-now}

```bash
verum lint                        # tüm yerleşik kuralları varsayılan önem derecesinde çalıştır
verum lint --format human         # aralık altı çizili, renkli, insan tarafından okunabilir
verum lint --format json | jq .   # anlık analiz için NDJSON
verum lint --explain todo-in-code # tek bir kuralın tam belgesi
verum lint --explain todo-in-code --open  # belge sayfasını tarayıcıda aç
verum lint --list-rules           # ikilinin bildiği her kural
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # kaydetmede yeniden lint (300 ms debounced)
```

`--format human` biçimi, rust / clippy / ruff kullanıcılarının tanıdığı biçimdir —
köşeli parantez içinde kural kodu, `--> ` ile dosya yolu, şapka işaretiyle altı
çizili kaynak satırı, yardım önerisi. CI günlüklerinde `NO_COLOR=1` ayarlayın.

## Taban çizgisi ile katı modu aşamalı olarak benimseme — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Mevcut 200 uyarısı olan bir kod tabanında daha katı bir lint önayarını açmak,
klasik *«iyi fikir ama asla yapılmaz»* sorunudur. `--write-baseline`, mevcut
durumun anlık görüntüsünü depoya işlenen bir JSON dosyasına alır; gelecekteki
çalıştırmalar yalnızca taban çizgisinde *bulunmayan* sorunlarda başarısız olur.

```bash
# 1. Mevcut N sorunun anlık görüntüsünü al. Dosyayı commit et.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. Bundan sonra CI yalnızca YENİ sorunlarda başarısız olur. Mevcut 200
#    uyarı, ekip onlara sıra getirene kadar susturulur.
verum lint --severity warn --max-warnings 0
```

Birisi eski bir uyarıyı düzelttiğinde kural artık tetiklenmez, bu nedenle bir
sonraki `--write-baseline` çalıştırması onu taban çizgisinden düşürür (mevcut
çalıştırmada görünmeyen girdiler otomatik olarak budanır).

Eşleştirme politikası:
- (kural, dosya, message_hash) tam olarak eşleşmelidir.
- Satır konumunun ±5 kaymasına izin verilir — bir TODO yorumunu üç satır aşağı
  taşımak bastırmayı çözmez. ±5 ötesinde sorun yeni bir tetikleme olarak ele
  alınır.

CLI bayrakları:

| Bayrak | Etki |
|--------|------|
| `--baseline FILE` | Bastırmaları FILE dosyasından oku (varsa varsayılan `.verum/lint-baseline.json`). |
| `--no-baseline` | Bu çalıştırma için taban çizgisi aramasını devre dışı bırak. |
| `--write-baseline` | Mevcut çalıştırmanın sorun kümesini FILE dosyasına kaydet; sorunlarla bile 0 çıkış kodu ver. |

Varsayılan taban çizgisi yolu otomatik olarak algılanır — `.verum/lint-baseline.json`
varsa herhangi bir bayrak olmadan kullanılır. Yani tohumlanmış bir taban
çizgisinden sonra `verum lint` zaten doğru olanı yapar.

## Ön-işleme (pre-commit) kancası {#pre-commit-hook}

Hızlı yol — tek komut, kopyala-yapıştır yok:

```bash
verum hooks install
```

Bu komut, `verum lint --since HEAD --severity error` ve `verum fmt --check`
çalıştıran `.git/hooks/pre-commit` dosyasını yazar. Betik bir üstbilgi işaretçisi
taşır, böylece `verum hooks uninstall` yalnızca bizim yazdığımız kancaları
kaldırır — elle yazılmış bir kanca asla sessizce ezilmez.

```bash
verum hooks status      # kanca kurulu mu? bize mi ait?
verum hooks install --force   # mevcut bir kancanın üzerine yaz
verum hooks uninstall   # kaldır (yalnızca bize aitse)
```

Özel bir kancaya (ek denetimler, projeye özgü kapılar) ihtiyaç duyduğunuzda elle
uygulanan tarif şudur:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Hiçbir .vr dosyası değişmediyse hızlıca 0 ile çık
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Şema doğrulama — hatalı verum.toml üzerinde hızlıca başarısız ol
verum lint --validate-config

# 2. Linter'ı yalnızca error önem derecesinde çalıştır — uyarılar / bilgiler
#    commit'leri engellemez, ancak düzenleyicide görünürler.
verum lint --severity error

# 3. İsteğe bağlı: aşamalı temizlik için uyarı bütçesi
verum lint --severity warn --max-warnings 50
```

`.git/hooks/pre-commit` olarak kaydedin ve `chmod +x` uygulayın.

## Bir projeyi «strict» moduna sabitleme {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# Bilinen kalıplar için küçük bir istisna kümesine izin ver.
[lint.severity]
todo-in-code = "warn"        # TODO'lar yüzünden CI'ı başarısız yapma

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"`, her Güvenlik / Doğrulama uyarısını bir hataya yükseltir.
Geçersiz kılma (override), yalnızca testlere özgü kalıpların derlemeyi
bozmaması için `tests/` ve `benches/` yollarını muaf tutar.

## Yalnızca PR sorun bildirimi {#pr-only-issue-reporting}

`--since GIT_REF` yalnızca REF'ten bu yana değişen dosyaları lint eder, ancak o
dosyalardaki *her* sorunu bildirir — önceden var olan sorunlar da görünür.
*«Bu PR'ı temiz tut»* kapıları için genellikle yalnızca diff tarafından eklenen
YENİ sorunları istersiniz. `--new-only-since` tam olarak bunu yapar:

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

Nasıl çalışır:

1. HEAD'i (PR dalı) lint eder → A kümesi.
2. Geçici bir dizinde `git worktree add --detach <REF>` başlatır, onu lint eder
   → B kümesi.
3. A − B farkını bildirir (kural, dosya, satır, ileti özeti üzerinden eşleşir).
4. Çalışma ağacını (worktree) temizler.

Worktree yaklaşımı, kullanıcının dizin / hazırlık alanının (staging area) asla
bozulmaması ve canlı ağaçtaki eşzamanlı bir düzenlemenin çalışma ortasında
sonucu değiştirememesi anlamına gelir. `--since` ile karşılıklı dışlayıcıdır.

## CI kapısı (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions`, GitHub arayüzünde *doğrudan PR diff'i üzerinde satır
içi* görünen `::error file=…,line=N,col=M,title=<rule>::<msg>` ek açıklamaları
üretir — fazladan bir raporlayıcı adımına gerek yoktur.

## CI kapısı (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## Kapsamlı CI tarifi (üretim) {#comprehensive-ci-recipe-production}

Bu işlem hattı, ciddi bir üretim CI'ı için tüm kararlı bayrakları önerilen
sırada birleştirir:

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

Her adım size ne kazandırır:

- **validate-config** — hatalı biçimlendirilmiş bir `verum.toml` üzerinde hızlı
  başarısızlık. Maliyetsizdir.
- **--new-only-since** — eski gürültü taban çizgisinin her değişikliği
  engellememesi için PR'ı yalnızca YENİ sorunlarda başarısız yapar.
- **--max-warnings + --baseline** — PR kapısından sonra tam kod tabanı
  denetimi. Taban çizgisi eski 200 uyarıyı susturur; bütçe ise ekibin daha
  fazlasını eklememesi için dürüst kalmasını sağlar.
- **SARIF yüklemesi** — derleme sonucundan bağımsız olarak GitHub Code Scanning'in
  raporu alması için başarısızlık durumunda bile çalışır (`if: always()`).

## Eski bir kod tabanını geçirme {#migrating-a-legacy-codebase}

Adım 1 — yalnızca kesin hataların yüzeye çıkması için `minimal` ile başlayın:

```toml
[lint]
extends = "minimal"
```

Adım 2 — kuralları tek tek açın:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import         = "warn"        # içe aktarmaları düzeltmeye hazır olduğunuzda ekleyin
deprecated-syntax     = "error"       # minimal içinde zaten error idi
empty-refinement-bound = "error"      # AST güdümlü, sıfır yanlış pozitif
```

Adım 3 — kod tabanı temizlendiğinde `recommended` önayarına geçin:

```toml
[lint]
extends = "recommended"
```

## Kolay kazanımları otomatik düzeltme {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # düzeltilebilir her kuralın önerisini uygula
verum lint --fix && git diff      # sonucu gözden geçir
```

Örneğin `--fix`, `Vec<T>` yerine `List<T>` koyabilir. Bir Rust `Box::new(x)`
çağrısı için `deprecated-syntax` tanılaması `Heap.new(x)` elle düzenlemesini
önerir.

## Tek bir sorunu bastırma {#suppressing-one-issue}

Çağrı noktası durumu için kaynak içinde `@allow / @deny / @warn` kullanın —
bastırmanın uzaktaki bir yapılandırma dosyasına değil, açıkladığı kodun *yanına*
ait olduğu durumlarda:

```verum
@allow("unused-import", reason = "derive makrosunun görmesi için gerekli")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

İlk argüman bir **dize hazır değeridir** (kural adları Verum tanımlayıcısı
olarak ayrıştırılamayan kebab-case kullanır). Bastırma kapsamı öğenin kaynak
aralığıdır; çakışma durumunda en özgül (en küçük) eşleşme kazanır; kaynak içi
öznitelikler her zaman `[lint.severity]` ve CLI bayraklarını yener. Bkz.
**[Başvuru → Öznitelik kayıt defteri → Lint bastırma](/tr/docs/reference/attribute-registry#lint-suppression-promotion)**.

Yapılandırma yoluyla kural düzeyinde de bastırabilirsiniz:

```toml
[lint.severity]
unused-import = "off"       # küresel olarak
```

…veya gürültü bilinen bir yol kümesinde yoğunlaştığında dosya bazında (eski
modüller, üretilmiş yapıştırıcı kod, tümleştirme testleri):

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Glob kalıpları `**`, `**/`, `/**`, `*` (tek parça) ve genel bir alt dize `*`
yapısını anlar. Aynı dosyayla birden fazla kalıp eşleştiğinde en özgül (en
uzun) olanı kazanır.

## İyileştirme türü tuzaklarını yakalama {#catching-refinement-type-traps}

AST güdümlü iki kural başka hiçbir linter'ın görmediği hataları bulur:

```verum
type Always is Int{ true };                  // ipucu: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // HATA: empty-refinement-bound
//                                              `101..=49` sınırı boştur
```

`Empty` örneği oluşturulamaz — `Empty` türünde bir değere sahip olduğunu
sandığınız her çağrı noktası ölü koddur. Bunu lint zamanında yakalamak çalışma
zamanından çok daha ucuzdur.

## Projeye yerel bir AST kuralı yazma {#author-a-project-local-ast-rule}

Rust geçişi yazmadan üretim kodunda `.unwrap()` kullanımını yasaklamak mı
istiyorsunuz? `[lint.custom.ast_match]` AST biçimini bildirimsel olarak tanımlar:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "unwrap() yerine `?` veya `expect(\"neden\")` kullanın"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Kutudan çıktığı haliyle kullanılabilen diğer biçimler:

```toml
# Doğrudan yapılan her `panic(...)` çağrısını yasakla.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panikler iyileştirme ile denetlenen bir önkoşulun arkasına aittir"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Her `@deprecated` öğeyi yüzeye çıkar — sürüm kesiminden önce kullanışlıdır.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated öğeler sürümden önce kaldırılmalıdır"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Uygulama katmanındaki her `unsafe { ... }` bloğunu yasakla.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe yalnızca çalışma zamanı / FFI köprüleri için ayrılmıştır"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

AST kalıp kuralları düzenli ifade kurallarından kesinlikle daha duyarlıdır —
ayrıştırılmış modülü `verum_ast::visitor::Visitor` üzerinden dolaşırlar, bu
nedenle dize hazır değerleri veya yorumlar içindeki metinlerde tetiklenmezler.
`[[lint.custom]]` içindeki `paths` ve `exclude` alanlarının, glob kalıpları
kullanan `[lint.per_file_overrides]` bölümünün aksine düz yol alt dizgilerini
(örneğin `"src/"` veya `"src/legacy/"`) eşleştirdiğini unutmayın. Özel kurallar
`[lint.severity]`, dosya bazlı geçersiz kılmalar ve `@allow(...)`
mekanizmalarına tıpkı yerleşik kurallar gibi katılır.

## Lint çıktısını programatik olarak okuma {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # hata sayısı
```

Şema sürümler arasında kararlıdır — bkz.
[lint yapılandırması § çıktı biçimleri](/tr/docs/reference/lint-configuration#severity-output-fix-policy)
bölümü.

## Ayrıca bakınız {#see-also}

- **[Başvuru → Lint yapılandırması](/tr/docs/reference/lint-configuration)** — tam şema.
- **[Başvuru → Lint kuralları](/tr/docs/reference/lint-rules)** — her kural + örnek.
- **[Mimari → Lint motoru](/tr/docs/architecture/lint-engine)** — iç yapı (metin tarama + AST).
- **[Araçlar → CLI](/tr/docs/tooling/cli)** — `verum lint` hızlı başvurusu.
