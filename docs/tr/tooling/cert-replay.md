---
sidebar_position: 20
title: "SMT sertifika incelemesi"
description: "Verum dokümantasyonu: SMT sertifika incelemesi — biçimler, yapısal yeniden oynatma ardışık düzeni, arka uçlar, JSON şeması ve yetki sınırları."
locale: "tr"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/tr/docs/tooling/cert-replay"
---

# `verum cert-replay` — SMT sertifika incelemesi {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay`, SMT sertifika zarflarını (`SmtCertificate`) inceler,
Verum'un yerleşik yapısal denetleyicisini (`kernel_only`) çalıştırır ve
tanınan doğrulayıcı yuvaları genelinde arka uç başına yeniden oynatma
hükümlerini toplar.

`kernel_only` bağdaştırıcısı içerik bütünlüğünü (BLAKE3 `body_hash`), SMT-LIB
kuram üyeliğini, biçime özgü adım ayrıştırmasını ve kanonik kural kayıt
defterindeki kural adı üyeliğini denetler. Her çıkarım adımının öncüllerinden
sonucuna mantıksal geçerliliğini **doğrulamaz**. Bu nedenle başarılı sonucu
hiçbir zaman `Accepted` değil, `StructuralOnly` olur.

Bir sertifika yanlış bir sonuç ve yeni hesaplanmış, eşleşen bir BLAKE3 özeti
içerebilir. Benzer şekilde, `refl` gibi bir kural adını tanımak, o adımın
sonucundaki iki terimin eşit olduğunu kanıtlamaz. Bütünlük ve kural adı
kapsamı bozuk veya hatalı biçimlendirilmiş çözücü çıktılarını yakalamak için
yararlı tanılardır, ancak hiçbiri bir SMT çözücüyü güvenilir hesaplama
tabanından (TCB) çıkarmaz.

Verum'un güvenilir yerel denetleyicileri tarafından kesin ifadelere karşı
denetlenen yerel kanıt terimleri için [yerel kanıt yeniden oynatma](./native-proof-replay.md)
sayfasını kullanın.

## Hızlı başlangıç {#quick-start}

Harici yeniden oynatma arka uçlarını çağırmadan önce `verum cert-replay` tarafından döndürülen `StructuralOnly` ve `Rejected` zarf hükümlerini modelleyin:

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## Alt komut başvurusu {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### Girdi kipleri (`--cert` ve satır içi bayraklar) {#input-modes-cert-vs-inline-flags}

Hem `replay` hem de `cross-check` bir sertifikayı karşılıklı olarak dışlayıcı
iki yoldan biriyle kabul eder:

- **Dosya girdisi (`--cert <FILE>`)**: diskten JSON ile serileştirilmiş bir
  `SmtCertificate` okur ve saklanan `body_hash` değerini `body` alanının
  BLAKE3 özetine karşı denetler. Kalıcı sertifikalar ve kurcalama tespiti
  için tercih edilir.
- **Satır içi girdi (`--format`, `--theory`, `--conclusion`, `--body`)**:
  bellekte bir `SmtCertificate` oluşturur ve `--body` üzerinden `body_hash`
  değerini otomatik olarak hesaplar. `--format`, `--theory`, `--conclusion` ve
  `--body` bayraklarının her biri sağlanmalı ve boş olmamalıdır.

`--cert` geçirildiğinde satır içi bayraklar yok sayılır.

### Ortak seçenekler {#common-options}

| Bayrak | Varsayılan | Anlam |
| --- | --- | --- |
| `--backend <BACKEND>` | *(replay üzerinde zorunlu; cross-check üzerinde isteğe bağlı ve tekrarlanabilir)* | Çağrılacak arka uç yuvası. `cross-check` üzerinde `--backend` atlamak, her zaman etkin `kernel_only` temel çizgisinin yanında tüm harici arka uç yuvalarını çalıştırır. |
| `--cert <FILE>` | — | Bir JSON `SmtCertificate` dosyasının yolu (örneğin `proof.cert.json`). |
| `--format <FMT>` | `""` | Satır içi sertifika biçimi etiketi (`--cert` atlandığında zorunludur). |
| `--theory <TH>` | `""` | Satır içi SMT-LIB kuram adı (`--cert` atlandığında zorunludur). |
| `--conclusion <C>` | `""` | Satır içi teorem biçimli sonuç dizesi (`--cert` atlandığında zorunludur). |
| `--body <BODY>` | `""` | Satır içi ham sertifika gövde metni (`--cert` atlandığında zorunludur). |
| `--require-consensus` | `false` | `cross-check` üzerinde, ek olarak `ToolMissing` olmayan her arka ucun `Accepted` döndürdüğünü doğrular. |
| `--output <FMT>` | `plain` | Rapor biçimi: `plain`, `json` veya `markdown`. |

## Sertifika JSON şeması (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

`--cert` bayrağına geçirilen dosyalar doğrudan
`verum_verification::cert_replay::SmtCertificate` içine seriden çözülür:

| Alan | Tür | Zorunlu | Açıklama |
| --- | --- | --- | --- |
| `format` | string | evet | Kanonik `snake_case` biçim tanımlayıcısı (bkz. `verum cert-replay formats`). |
| `theory` | string | evet | Bildirilen SMT-LIB kuram etiketi (20 girdilik `KNOWN_THEORIES` izin listesine göre doğrulanır). |
| `conclusion` | string | evet | Sertifika tarafından iddia edilen teorem biçimli sonuç (boş olmamalıdır). |
| `body` | string | evet | Biçime özgü ham kanıt izi yükü (boş olmamalıdır). |
| `body_hash` | string | evet | `body` alanının küçük harfli 64 karakterlik onaltılık BLAKE3 özeti. Yayım sonrası değişikliği algılamak için `kernel_only` tarafından denetlenir. |
| `source_solver` | string \| `null` | hayır | Kaynak doğrulayıcı derlemesini tanımlayan isteğe bağlı serbest biçimli köken dizesi. |

Arka uçtan bağımsız `verum_canonical` biçimini kullanan örnek `proof.cert.json`:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## Desteklenen sertifika biçimleri (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats`, yapısal ayrıştırıcı tarafından tanınan **6**
sertifika biçimini sıralar: dört adet arka uçtan bağımsız veya çözücüler arası
iz biçimi artı birincil ve ikincil SMT arka uçları için iki yerel kanıt biçimi.

| Biçim / takma ad | `decompose_cert` tarafından ayrıştırılan iz sözdizimi | Yorum sözdizimi |
| --- | --- | --- |
| `verum_canonical` (takma adlar: `canonical`, `verum`) | Satır yönelimli: `step <id> <rule> [<premise>...] : <conclusion>` | Satır sonuna kadar `;` |
| `alethe` | Parantezli biçimler: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | Satır sonuna kadar `;` |
| `lfsc_pattern` (takma ad: `lfsc`) | Liste başı atomları kanonik kural kayıt defterinde çözümlenen iç içe S-ifadeleri | Satır sonuna kadar `;` |
| `open_smt` (takma adlar: `opensmt`, `opensmt2`) | Satır yönelimli: `<id> := <rule> [<premise>...] : <conclusion>` | Satır sonuna kadar `;` |
| `mathsat` (takma ad: `mathsat5`) | Satır yönelimli: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | Satır sonuna kadar `#` |
| Birincil çözücü yerel kanıt biçimi | Derinlik öncelikli dolaşılan iç içe S-ifadesi ağacı `(rule_name <subproof>* <conclusion>)` | Satır sonuna kadar `;` |

Araç zinciri derlemenizde kayıtlı tam 6 biçim tanımlayıcısını incelemek için
`verum cert-replay formats --output json` çalıştırın:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Bir biçimin listelenmesi, yapısal ayrıştırıcının adım sözdizimini
ayrıştırabildiği ve kural adlarını denetleyebildiği anlamına gelir —
anlamsal çıkarım yeniden oynatmasını ima **etmez**.

## Tanınan yeniden oynatma arka uçları (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends`, tanınan **6** arka uç yuvasını sıralar:

- **`kernel_only`** (takma ad: `kernel`, `is_intrinsic: true`): Verum'un
  yerleşik yapısal inceleme temel çizgisi. Hem `replay` hem de `cross-check`
  üzerinde her zaman ilk çalışır. `StructuralOnly` veya `Rejected` döndürür
  (asla `Accepted` döndürmez).
- **Harici bağdaştırıcı yuvaları** (`is_intrinsic: false`): `verit`,
  `open_smt` (takma adlar: `opensmt`, `opensmt2`), `mathsat` (takma ad:
  `mathsat5`) artı `verum cert-replay backends` tarafından yazdırılan
  birincil ve ikincil SMT çözücü yuvaları.

:::warning{title="Harici çıkarım yeniden oynatma bağdaştırıcıları gerçekleştirilmemiştir"}
Herhangi bir harici arka ucu seçmek,
`certificate inference replay adapter for <backend> is not implemented`
iletisiyle `ReplayVerdict::Error` üretir. `PATH` üzerinde bir çözücü
çalıştırılabilir dosyasını kurmak bağdaştırıcıyı **gerçekleştirmez**. Test
dublörleri (`MockReplayEngine`) yalnızca crate birim testlerinde bulunur ve
CLI üzerinden seçilemez.
:::

Örnek `verum cert-replay backends --output json` biçimi:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## Yapısal inceleme aşamaları ve `Rejected` tanıları {#structural-inspection-stages-and-rejected-diagnostics}

Her `replay` ve `cross-check` çalıştırması ilk olarak
`KernelOnlyReplayEngine` motorunu altı sıralı denetimden geçirir. Herhangi bir
denetimin başarısız olması, aşamaya özgü bir `reason` ile
`ReplayVerdict::Rejected` döndürür:

| Aşama | Yapılan denetim | Reddetme `reason` değeri |
| --- | --- | --- |
| 1. Gövde varlığı | `body` boş değildir | `empty body` |
| 2. Sonuç varlığı | `conclusion` boş değildir | `empty conclusion` |
| 3. Kuram izin listesi | `theory`, `KNOWN_THEORIES` içindedir (20 SMT-LIB mantığı: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. BLAKE3 bütünlüğü | `body` alanının yeniden hesaplanan BLAKE3 onaltılık özeti `body_hash` değerine eşittir | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Adım ayrıştırma | `decompose_cert`, `body` alanını `format` için bir veya daha fazla `InferenceStep` kaydına ayrıştırır | `cert body malformed (line N): <detail>` veya `cert body decomposed to zero steps` |
| 6. Kural adı kayıt defteri | Her adımın `rule` alanı `KERNEL_RULE_REGISTRY` içindeki bir girdiyle eşleşir (önermesel/çözünürlük, De Morgan/ITE/XOR, eşitlik, modus ponens/varsayımlar, niceleyiciler/bağlayıcılar, doğrusal/doğrusal olmayan aritmetik, diziler, yeniden yazmalar, tanımlar ve kapanış işaretçileri) | `rules not in canonical kernel-rule registry: <sorted list>` |

Altı denetimin tamamı geçtiğinde `kernel_only`, şu `detail` ile
`StructuralOnly` yayar:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Uygulamalı örnekler {#worked-examples}

### Satır içi yapısal inceleme (düz metin) {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

Yapısal inceleme tek başına kanıt yetkisi oluşturmadığı için komut tam raporu
yazdırır ve sıfır olmayan çıkış koduyla sonlanır.

### JSON raporu (`--output json`) {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Markdown raporu (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Reddedilen sertifika (kayıtsız kural) {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### Çapraz denetim raporu (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## Sonuç yetkisi ve çıkış durumu {#result-authority-and-exit-status}

| Sonuç | Anlam | Kanıt yetkisi oluşturur mu? |
| --- | --- | --- |
| `StructuralOnly` | Bütünlük, kuram, sözdizimi ve kural adları incelendi; mantıksal çıkarım geçerliliği denetlenmedi. | Hayır |
| `Accepted` | Seçilen bağdaştırıcı kanıt adımlarını yeniden denetledi ve sertifikayı kabul etti (açık bir güven sınırına sahip gerçekleştirilmiş bir çıkarım yeniden oynatma bağdaştırıcısı gerektirir). | Bağdaştırıcıya bağlı |
| `Rejected` | İnceleme veya yeniden oynatma yapıtı reddetti; başarısız aşama için `reason` alanını inceleyin. | Hayır |
| `ToolMissing` | İstenen harici yeniden oynatma çalıştırılabilir dosyası `PATH` üzerinde bulunamadı. | Hayır |
| `Error` | Yeniden oynatma bağdaştırıcısı gerçekleştirilmemiş veya dahili/aktarım hatasıyla başarısız oldu. | Hayır |

### Çıkış kodu sözleşmesi {#exit-code-contract}

- `verum cert-replay formats` ve `verum cert-replay backends`, `--output`
  geçerli olduğunda `0` ile çıkar.
- `verum cert-replay replay` ve `verum cert-replay cross-check` durum
  döndürmeden önce raporlarını (`plain`, `json` veya `markdown`) her zaman
  yazdırır. Her ikisi de kanıt yetkisi bulunmadığında — `kernel_only` sonucu
  `StructuralOnly` döndürdüğünde, harici bir arka uç `Error` veya
  `ToolMissing` döndürdüğünde ya da `cross-check` komutu `--require-consensus`
  olmadan çalıştırıldığında — **sıfır olmayan** bir çıkış koduyla sonlanır.
  `--require-consensus` bayrağını kaldırmak hiçbir zaman yapısal incelemeyi
  veya eksik bağdaştırıcıları başarılı bir çıkış koduna dönüştürmez.

Yerel teorem sertifikasyonu iyi biçimlendirilmiş bir ifade, ona karşı
denetlenmiş bir kanıt terimi, açık varsayımlar ve kaynaktan sadık bir
ayrıntılandırma (elaboration) gerektirir. Biçimler arası sertifikasyon ek
olarak ifadeyi koruyan çeviri ve hedef sistem tarafından denetim gerektirir. Ne
bir sertifika dosya adı ne de bir yapısal inceleme geçişi bu yükümlülükleri
karşılar.

## Doğrulama sözleşmesi {#validation-contract}

| Kural | Hata |
| --- | --- |
| `--output` değeri `plain` / `json` / `markdown` değil | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| Bilinmeyen `--format` | Tanınan biçim adlarını ve takma adları listeleyen geçersiz argüman hatası |
| Bilinmeyen `--backend` | Tanınan arka uç adlarını listeleyen geçersiz argüman hatası |
| Satır içi `--theory`, `--conclusion` veya `--body` boş | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| `--cert` dosyası okunamıyor veya geçersiz JSON | G/Ç hatası veya `cert file <path> must be valid SmtCertificate JSON: ...` |

## Ayrıca bkz. {#see-also}

- **[Yerel kanıt yeniden oynatma](./native-proof-replay.md)** — çekirdek
  tarafından denetlenen yerel yargılar (`verum-native/1`) ve kaynak-kanıt
  taşıyıcıları.
- **[Doğrulama → kanıt dışa aktarımı](../verification/proof-export.md)** —
  yapıt ayrım tablosu ve mevcut dışa aktarım sınırları.
- **[Doğrulama → güvenilir çekirdek](../verification/trusted-kernel.md)** —
  taşınabilir yerel `proof_checker` ve güvenilir hesaplama tabanı.
- **[CLI başvurusu](./cli.md#smt-certificate-replay)** — üst düzey CLI özeti.
