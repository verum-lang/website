---
sidebar_position: 1
title: meta
description: "Lập trình tại thời điểm biên dịch — token, AST, phản chiếu (reflection), quote, ngữ cảnh năng lực."
status: partial
locale: "vi"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/vi/docs/stdlib/meta"
---

# `core.meta` — Siêu lập trình tại thời điểm biên dịch {#core-meta-compile-time-metaprogramming}

`core.meta` cung cấp bề mặt siêu lập trình tại thời điểm biên dịch của thư viện chuẩn:
luồng token, trích dẫn bán phần (quasi-quotation), khoảng nguồn (source spans),
phản chiếu kiểu và mục khai báo, phân tích thuộc tính và `@cfg`, ngữ cảnh năng lực,
và siêu lập trình chiến thuật chứng minh (tactic).

## Bản đồ mô-đun {#module-map}

| Mô-đun | Vai trò | Thành phần chính |
|---|---|---|
| `core.meta.token` | Luồng token và cây từ vựng | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Trích dẫn bán phần và trình dựng cú pháp | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Phản chiếu tại thời điểm biên dịch không chi phí phụ trội | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Siêu dữ liệu thuộc tính và `@cfg` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Khoảng nguồn và vị trí | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Ngữ cảnh năng lực tại thời điểm biên dịch và tay cầm AST | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Siêu lập trình chiến thuật trên `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Kiểm tra tại thời điểm biên dịch cho `@framework` và `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Thuộc tính phân loại nền tảng mang tính tư vấn | Chú thích trục Diakrisis |
| `core.meta.oracle` | Giao diện oracle gợi ý chứng minh thử nghiệm | Các gợi ý chưa tin cậy được xác minh trước khi chấp nhận |

## Đọc vị từ cấu hình {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` nhận một thuộc tính `cfg`
với một đối số. Một định danh theo vị trí biểu diễn một cờ (flag). Một chuỗi có tên
biểu diễn một khóa và giá trị của nó. Đối với `@cfg(target_os = "linux")`, việc gọi
`as_key_value()` trên vị từ đã phân tích trả về `Maybe.Some` chứa
cặp `("target_os", "linux")`. Các trường dữ liệu vẫn ở trạng thái riêng tư. Cờ và
vị từ phức hợp trả về `Maybe.None` từ phương thức truy cập này.

Khi xây dựng siêu dữ liệu, hãy dùng `AttributeArg.named` với một
`MetaAttributeValue.string` cho điều kiện có tên. Một định danh có tên
không thể thay thế cho chuỗi. Một nhánh con sai định dạng sẽ làm vô hiệu hóa toàn bộ
biểu thức `all`, `any` hoặc `not`. Trình đọc siêu dữ liệu chấp nhận tối đa
128 nút vị từ dọc theo bất kỳ đường dẫn nào, tính cả nút gốc.

## Xem thêm {#see-also}

- **[Ngôn ngữ → siêu lập trình](/vi/docs/language/meta/overview)** — bề mặt người dùng.
- **[Ngôn ngữ → thuộc tính](/vi/docs/language/attributes)** — các dạng `@` mà mô-đun này hỗ trợ.
- **[proof](/vi/docs/stdlib/proof)** — phản chiếu chứng minh sử dụng `TypeInfo` / `FunctionInfo`.
- **[tham chiếu → chiến thuật](/vi/docs/reference/tactics)** — tên của các chiến thuật đã đăng ký mà `Custom` phân giải tới.
