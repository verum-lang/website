---
sidebar_position: 17
title: LLM taktik protokolü
description: "Verum dokümantasyonu: LLM taktik protokolü."
locale: "tr"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/tr/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — LCF tarzı hatada kapanan LLM kanıt önericisi {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum, LLM desteğinin *yapısal olarak* sağlamlığı garanti edilen ilk kanıt
asistanıdır. Bir LLM herhangi bir hedef için taktik dizileri önerebilir, ancak
öneri kalıcı hâle getirilmeden önce **her zaman çekirdek tarafından yeniden
denetlenir**. Çekirdek herhangi bir adımı reddederse öneri atılır ve denetim
izi reddetmeyi kaydeder.

LLM asla çekirdeği kısa devre yapmaz. Bu, genelleştirilmiş LCF ilkesidir: kim /
ne önermiş olursa olsun her terim çekirdek tarafından denetlenir.

## Hızlı başlangıç {#quick-start}

Kanıt dökümü `verum llm-tactic` üzerinden önerilebilen, denetlenebilen ve yeniden oynatılabilen doğrulanmış bir aritmetik hedef:

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## Zihinsel model {#mental-model}

Protokol dört parçadan oluşur:

1. **Hedef özeti** — odaklanılmış kanıt durumunun türlendirilmiş bir
   izdüşümü (teorem adı + önerme + varsayımlar + kapsamdaki lemmalar + son
   taktik geçmişi + kapsamdaki çerçeve aksiyomları).
2. **LLM bağdaştırıcısı** — hedef için bir taktik dizisi önerir. Model
   kimliğini + istem özetini + tamamlama özetini + ayrıştırılmış taktik
   dizisini döndürür.
3. **Çekirdek denetleyicisi** — önerilen her adımı hedefe karşı yeniden
   denetler. Hatada kapanır (fail-closed): denetleyicinin sağlam olduğunu
   *kanıtlayamadığı* herhangi bir adım reddedilir.
4. **Denetim izi** — her kanıtın günlükten yeniden üretilebilmesi için model
   kimliği + istem özeti + tamamlama özeti ile anahtarlanmış ekleme-yalnız
   (append-only) olay günlüğü.

`verum llm-tactic propose` protokolün bir turunu uçtan uca yönetir.

## Alt komut başvurusu {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

Bir tur çalıştırır: yapılandırılmış bağdaştırıcıdan bir taktik dizisi ister;
her adımı kapıdan geçirerek yeniden denetler; kararı üretir. `--hint <TEXT>`
geçirmek `echo` bağdaştırıcısını çalıştırır (varsayılanı `mock` olan `--model`
ile etiketlenir); `--hint` vermemek ise varsayılan dizisiyle (`intro`, `auto`)
`mock` bağdaştırıcısını çalıştırır.

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

Anlamsız bir öneri:

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

(Çekirdek reddi sıfırdan farklı çıkış kodu üretir; CI bunu otomatik olarak
yakalar.)

### `audit-trail` {#audit-trail}

Diskten kaydedilmiş her olayı okur:

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

Her olay **model_id + prompt_hash + completion_hash** taşır; böylece kanıt
yeniden üretilebilir olur: bağdaştırıcıyı aynı istemle yeniden çalıştırmak aynı
tamamlamayı üretmelidir ve çekirdek bunu özdeş biçimde yeniden denetler.

### `models` {#models}

Kullanılabilir bağdaştırıcıları listeler:

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## Dört olay türü {#the-four-event-kinds}

Her protokol turu 1–2 denetim olayı üretir:

| Olay | Ne zaman |
|---|---|
| `LlmInvoked` | Bağdaştırıcı sorgulandı ve bir öneri döndürdü (çekirdek sonucundan bağımsız olarak). |
| `KernelAccepted` | Çekirdek her adımı başarıyla yeniden denetledi. |
| `KernelRejected` | Çekirdek en az bir adımı reddetti (`failed_step_index` + `reason` taşır). |
| `ProtocolError` | Bağdaştırıcının kendisi hata verdi (aktarım / yapılandırma / ret). |

Başarılı turlar `LlmInvoked` + `KernelAccepted` yayar. Reddedilen turlar
`LlmInvoked` + `KernelRejected` yayar. Bağdaştırıcı hataları yalnızca
`ProtocolError` yayar.

## Doğrulama sözleşmesi — `verum llm-tactic propose` {#validation-contract}

| Kural | Hata |
|---|---|
| `--theorem` boş | `--theorem must be non-empty` |
| `--goal` boş | `--goal must be non-empty` |
| `--format` `plain`/`json` değil | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` hatalı biçimlendirilmiş (`:::` yok) | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` boş ad veya imza | `--lemma name + signature must be non-empty` |
| `--hyp` hatalı biçimlendirilmiş (`:` yok) | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` boş ad veya tür | `--hyp name + type must be non-empty` |
| Çekirdek öneriyi reddetti | sıfırdan farklı çıkış kodu, `kernel rejected the LLM proposal` |

## Kalıcılık {#persistence}

Varsayılan olarak denetim izi tek bir `propose` çağrısı süresince bellekte
kalır. Olayları diske yazmak için `--persist` geçirin:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

`--audit` verilmediğinde varsayılan yol (projenin bildirim dizinine göre)
`target/.verum_cache/llm-proofs.jsonl` olur.

## Hatada kapanma sözleşmesi {#the-fail-closed-contract}

Protokolün tanımlayıcı değişmezi şudur: **çekirdek kararı yetkilidir**. LLM ne
önerirse önersin, denetim izi ne söylerse söylesin, kanıt gövdenize bir taktik
dizisini işlemenin tek yolu çekirdeğin her adımı kabul etmesidir.

Bu şu anlama gelir:

- Hatalı bir LLM (var olmayan taktikler uyduran) her zaman `KernelRejected`
  olayları üretir. Kanıt gövdesi değişmeden kalır.
- Kötü amaçlı bir bağdaştırıcı (`False` kanıtlamak için
  `apply axiom_of_choice` enjekte etmeye çalışan), `axiom_of_choice` zaten
  kapsamdaki meşru bir çerçeve atfı olmadığı sürece başarılı olamaz — ki o
  noktada bu güvenden kullanıcı sorumludur.
- Bir ağ hatası (bulut LLM'e ulaşılamaması) bir `ProtocolError` olayı üretir.
  Kanıt gövdesi değişmeden kalır; kullanıcı yeniden deneyebilir veya
  bağdaştırıcı değiştirebilir.

Her hata kipinde **doğruluk kaynağı çekirdektir**.

### Denetim sınırı {#checking-boundary}

CLI'da `verum llm-tactic propose`, her adımın taktik başlığını kanonik taktik
listesine göre doğrulayan ve her `apply NAME` hedefinin sağlanan `--lemma`
listesinde yer aldığını denetleyen `verum_verification::llm_tactic` içindeki
`PatternKernelChecker`'ı çalıştırır. Canlı bir `verum_kernel::AxiomRegistry`
tutan kütüphane ve derleyici tüketicileri, kayıtlı aksiyomlara ve tanımlara
karşı çekirdek onaylı `apply NAME` çözümlemesini zorunlu kılmak için
`KernelInferChecker`'ı kullanabilir; tam anlamsal kanıt boşaltma işlemleri
`verum verify` ve `verum elaborate-proof` üzerinden yürütülür.

## Yerel ve bulut {#local-vs-cloud}

CLI şu anda iki referans bağdaştırıcı sunmaktadır (belirlenimli test
çalıştırmaları için `mock` ve `--hint` yoluyla elle verilen diziler için
`echo`). Harici yerel cihaz içi veya uzak HTTP bağdaştırıcıları aynı
`verum_verification::llm_tactic::LlmTacticAdapter` Rust arayüzü üzerinden
tümleşir ve aynı `KernelGate` yeniden denetiminden ve JSONL `AuditTrail`
kaydından (`model_id`, `prompt_hash` ve `completion_hash`) geçer.

## CI kullanımı {#ci-usage}

Gelecekteki bir öneri gerilemesinin anında ortaya çıkması için bir gerileme
testi derleminin denetim izi olay sayısını sabitleyin:

```bash
# `verum llm-tactic propose --persist` ile önerileri kaydettikten sonra:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

Denetim izi aynı zamanda **kanıt geçmişi denetiminin** temelidir: bir hakem,
hangi adımların hangi model tarafından önerildiğini tam olarak görmek için
`verum llm-tactic audit-trail` çalıştırabilir; bu da derlemdeki LLM destekli
kanıtlar hakkında bilinçli güven kararları alınmasını sağlar.

## Çapraz başvurular {#cross-references}

- **[Taktik kataloğu](/tr/docs/tooling/tactic-catalogue)** — önerilen her
  taktiğin uyması gereken birleştirici (combinator) yüzeyi.
- **[Kanıt taslağı oluşturma](/tr/docs/tooling/proof-drafting)** — LLM
  olmayan derecelendirilmiş öneri yolu; döngüde bir model istemediğiniz IDE
  üzerine gelme (hover) panelleri için kullanışlıdır.
- **[Kanıt onarımı](/tr/docs/tooling/proof-repair)** — çekirdek
  reddettiğinde, onarım motorundan derecelendirilmiş yapısal düzeltmeler
  isteyin.
- **[Doğrulama → karşı örnekler](/tr/docs/verification/counterexamples)**
  — çekirdek tarafından reddedilen bir adımda SMT, SAT döndürdüğünde model
  hata ayrıntısı olur.
