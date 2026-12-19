---
sidebar_position: 12
title: "アーキテクチャ上の随伴（Adjunction）"
description: "解析器が設計上の操作において認識する 4 つの正準的な随伴: Inline ⊣ Extract、Specialise ⊣ Generalise、Decompose ⊣ Compose、Strengthen ⊣ Weaken。"
slug: "/ja/docs/architecture-types/adjunctions"
locale: "ja"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "7faa7b8403c3c4e9"
---

# アーキテクチャ上の随伴（Adjunction） {#architectural-adjunctions}

アーキテクチャ上の意味における**随伴（adjunction）**とは、*保存/獲得マニフェストを法として互いに逆操作となる*設計上の操作の組です。ATS-V の随伴解析器は、プロジェクトの設計グラフにおいて 4 つの正準的な組を認識し、各インスタンスについて保存される不変条件と解消される責務を報告します。

この解析器は監査パイプライン（`verum audit --adjunctions`）の一部であり、認識されたすべての組、関与する cog、および保存/獲得マニフェストを列挙した構造化レポートを生成します。随伴は*復元可能な反事実（recoverable counterfactuals）*であり、荷重を担う監査判定を壊すことなくプロジェクトが取り消しまたはやり直しを行える設計上の操作を特定します。

## 1. 4 つの正準的な随伴 {#1-the-four-canonical-adjunctions}

| 左随伴 | 右随伴 | 操作が表す内容 |
|--------------|---------------|------------------------|
| **Inline** | **Extract** | 関数のインライン展開 vs メソッドの独立モジュールへの抽出 |
| **Specialise** | **Generalise** | ジェネリックなインターフェースの具象化 vs 具象インターフェースのジェネリックへの持ち上げ |
| **Decompose** | **Compose** | cog のサブ cog への分割 vs サブ cog の 1 つへの統合 |
| **Strengthen** | **Weaken** | 事前条件の厳格化 vs 緩和 |

各組は随伴性を満たします。すなわち、左随伴に続いて右随伴を適用すると、*保存/獲得を法として同値*な Shape に戻ります。この「〜を法として（modulo）」の部分、つまり何が保存され、何が得られ、何が失われるかが、解析器の出力となります。

## 2. 保存/獲得マニフェスト {#2-the-preservation-gain-manifest}

認識された随伴インスタンスごとに、解析器は次の項目を報告します。

- **Preserved invariants（保存される不変条件）** — 随伴の両側で等しく成り立つアーキテクチャ上の不変条件。
- **Lifted obligations（解消される責務）** — 一方の側が負っているが、他方の側では不要となる証明責務。
- **Acquired obligations（獲得される責務）** — 操作によって新たに導入される証明責務。
- **Net delta（純差分）** — 解消された責務と獲得された責務の差。

「自由（free）」な随伴（純差分がゼロ）は最も強い分類であり、プロジェクトの判定を変えることなく操作が可逆であることを意味します。「損失を伴う（lossy）」随伴（いずれかの方向で正の純差分が生じる）は、プロジェクトの荷重を担うサーフェスを変化させる操作を特定します。

## 3. Inline ⊣ Extract {#3-inline-extract}

Inline / Extract 随伴は最も馴染み深いものです。

- **Inline**（左随伴）— 関数の本体を呼び出し箇所に展開します。間接参照の層が 1 つ取り除かれ、その関数は独立したコンパイル単位ではなくなります。
- **Extract**（右随伴）— コード断片を独自の cog 内の独立した関数へと昇格させます。間接参照の層が 1 つ追加され、新しいコンパイル単位が導入されます。

随伴性は次のとおりです。*インライン展開に続いて抽出を行う*と、抽出時に再束縛が必要となるインライン展開中に捕捉された自由変数を除き、関数は元の形状に戻ります。

**保存される不変条件**: 振る舞い、戻り値の型、ケイパビリティ集合（インライン展開は新たなケイパビリティを導入せず、抽出はそれらを削除しません）。

**獲得/解消される責務**: 抽出は `composes_with` エッジと Lifecycle 宣言を獲得し、インライン展開はそれらを解消します。

**具体例**:

```verum
// 変更前 — 抽出済み
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.format.user;

public fn format_user(u: &User) -> Text {
    f"User({u.id}, {u.email})"
}

// 変更後 — 単一の呼び出し箇所にインライン展開
fn render_dashboard(users: &List<User>) -> Text {
    users.iter()
         .map(|u| f"User({u.id}, {u.email})")     // <-- インライン展開
         .collect<Text>()
         .join("\n")
}
```

解析器はこの操作を認識し、次のように報告します。

```
adjunction: Inline ⊣ Extract
  left  (inline):  my_app.dashboard
  right (extract): my_app.format.user

  preserved: [behaviour, return_type, capabilities]
  lifted:   [composes_with("my_app.format.user"),
             lifecycle("my_app.format.user", Definition)]
  acquired: []
  net delta: -2 (move reduces audit surface)
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Specialise / Generalise 随伴は次のとおりです。

- **Specialise**（左）— ジェネリックを特定の具象型でインスタンス化し、非ジェネリックの特殊化済み cog を生成します。
- **Generalise**（右）— 具象型パラメータを抽象化し、ジェネリックな cog を生成します。

随伴性は次のとおりです。元の具象型に対して*一般化に続いて特殊化を行う*と、実行時におけるジェネリック版の追加ディスパッチオーバーヘッドを除き、振る舞い同値な cog に戻ります。

**保存される不変条件**: 特殊化された型における振る舞い、ケイパビリティ集合、および型パラメータに依存しない篩型述語。

**獲得される責務**（一般化の方向）: ジェネリックな cog は、プロジェクトが実行し得るすべてのインスタンス化に対して型パラメータを満たすという責務を獲得します。

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Decompose / Compose 随伴は次のとおりです。

- **Decompose**（左）— 自然な境界線（境界、ケイパビリティ、ライフサイクル）に沿って 1 つの cog をより小さなサブ cog に分割します。
- **Compose**（右）— サブ cog を再び 1 つに統合します。

随伴性は次のとおりです。同じ境界線を用いて*分解に続いて統合を行う*と、中間 cog における独立したアノテーションを除き、同値な cog に戻ります。

**保存される不変条件**: 集約された振る舞い、集約されたケイパビリティ集合、集約された境界不変条件。

**獲得される責務**（分解の方向）: 各サブ cog はそれぞれ独自の `Shape` アノテーションと独自の Lifecycle を獲得します。

**解消される責務**（統合の方向）: 統合された cog の Shape は単一のアノテーションとなり、中間の `composes_with` エッジは消滅します。

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Strengthen / Weaken 随伴は契約に対して作用します。

- **Strengthen**（左）— 事前条件を厳格化するか、事後条件を緩和します。
- **Weaken**（右）— 事前条件を緩和するか、事後条件を厳格化します。

ここでの随伴性はより繊細であり、操作は一度に一方向でのみ健全（sound）です。事前条件の厳格化は健全であり（関数が負う責任が減る）、事後条件の緩和も健全です（関数が約束することが減る）。逆方向の操作は、追加の証明解消（proof discharge）が提供されない限り*不健全（unsound）*です。

したがって、解析器は Strengthen ⊣ Weaken のインスタンスを*方向性付きで*報告します。操作自体は認識可能ですが、レポートは取られた方向においてその操作が健全であったかどうかをフラグで示します。

## 7. 監査ゲートの出力 {#7-the-audit-gate-output}

`verum audit --adjunctions` は構造化レポートを生成します。

```json
{
  "schema_version": 1,
  "verum_version": "0.x.y",
  "instances": [
    {
      "adjunction": "Inline ⊣ Extract",
      "left_cog":  "my_app.dashboard",
      "right_cog": "my_app.format.user",
      "preservation": {
        "preserved": ["behaviour", "return_type", "capabilities"],
        "lifted":    ["composes_with", "lifecycle_definition"],
        "acquired":  [],
        "net_delta": -2
      }
    },
    ...
  ],
  "summary": {
    "total_instances":     4,
    "free_adjunctions":    2,
    "lossy_adjunctions":   1,
    "directional_only":    1
  }
}
```

解析器が正準パターンに一致する随伴を検出した場合、ゲートの判定は `recognised` となります。この判定自体は監査の合否を決めません（ほとんどのプロジェクトには複数の認識可能な随伴が存在するためです）。ゲートの*活性ピン（liveness pin）*は認識に*失敗する*ように設計された合成 Shape ペアであり、解析器はその合成ペアを `unrecognisable` として報告することで、認識器が自明（vacuous）ではないことを保証します。

## 8. 随伴連鎖 {#8-adjunction-chains}

実際のコードベースには随伴の*連鎖（chains）*、すなわち関連する操作の系列が含まれます。典型的な連鎖は次のようになります。

```
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

解析器は連鎖を認識し、各ステップの保存/獲得を連鎖全体で集約した単一の `adjunction_chain` エントリとして報告します。

## 9. なぜこれが重要なのか {#9-why-this-matters}

アーキテクチャの進化が単一の操作であることは稀であり、プロジェクトのライフタイムを通じた関連操作の連続です。随伴解析器はそれぞれの操作を*ファーストクラス*として扱い、Inline/Extract、Specialise/Generalise、Decompose/Compose、Strengthen/Weaken のすべての組を認識可能にし、その保存/獲得を文書化します。

これには 2 つの帰結があります。

1. **リファクタリングが監査可能になる。** リファクタリングの前後に `--adjunctions` を実行するチームは、正確なアーキテクチャ上の差分を確認できます。「自由であるべき」リファクタリングが正の純差分を生じさせた場合、そのリファクタリングはアーキテクチャ上の負債を導入したことになります。
2. **設計探索が体系的になる。** 「このメソッドを抽出すべきか、インライン展開すべきか？」に直面した際、チームは両方の候補に対して解析器を実行し、保存マニフェストを比較できます。意思決定はもはや美的感覚に頼るものではなくなります。

## 10. 相互参照 {#10-cross-references}

- [反事実推論](./counterfactual.md) — 非破壊的評価のための基礎機構。
- [MTAC](./mtac.md) — `Counterfactually(P)` が反事実エンジンと共有する様相・時相語彙。
- [監査プロトコル](./audit-protocol.md) — `--adjunctions` ゲートランナー。
- [アンチパターン概要](./anti-patterns/overview.md) — 随伴解析器が連携するカタログ。
