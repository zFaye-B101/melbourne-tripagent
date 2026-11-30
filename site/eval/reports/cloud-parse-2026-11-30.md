# 云端解析评测（BFF 路径）

- 时间：2026-11-30T13:51:54.179Z
- 提交：96f450c
- 端点：http://127.0.0.1:8788/v1/trip-requests/parse
- 任务集：mel-eval-30-v1（30 题）
- 期限：60000 ms

## 汇总

- 接受（acceptedMode=llm）：18/30
- 回退（acceptedMode=rules + fallbackReasonCode）：6/30
- 未完成（failed/aborted）：6/30
- 解析后规划硬检查全过：22/30
- 延迟：总 58.8 s，平均 1917 ms，P95 2510 ms

### 回退原因

- `invalid_json`：1
- `semantic_rejected`：5

| 题号 | 支持档 | 状态 | acceptedMode | fallback | 天数 | 兴趣 | 规划 | 硬检查失败 | 耗时(ms) |
|---|---|---|---|---|---|---|---|---|---|
| 01 | supported | complete | llm | — | 1 | art,history | ok | 0 | 1644 |
| 02 | supported | complete | llm | — | 2 |  | ok | 0 | 1855 |
| 03 | supported | failed | — | — | — | — | — | — | 1829 |
| 04 | partial | complete | llm | — | 2 |  | ok | 0 | 2056 |
| 05 | supported | complete | rules | invalid_json | 1 | history,nature | ok | 0 | 1915 |
| 06 | partial | complete | llm | — | 2 | family | ok | 0 | 2141 |
| 07 | supported | complete | llm | — | 3 | nature | ok | 0 | 2001 |
| 08 | partial | failed | — | — | — | — | — | — | 2312 |
| 09 | supported | complete | llm | — | 2 | history | ok | 0 | 1991 |
| 10 | supported | complete | llm | — | 2 | family | ok | 0 | 2361 |
| 11 | supported | complete | rules | semantic_rejected | 2 |  | ok | 0 | 2244 |
| 12 | supported | complete | rules | semantic_rejected | 1 |  | ok | 0 | 1697 |
| 13 | supported | complete | llm | — | 3 | history,nature | ok | 0 | 1976 |
| 14 | unsupported | complete | rules | semantic_rejected | 3 |  | ok | 0 | 1913 |
| 15 | partial | complete | llm | — | 2 |  | ok | 0 | 2107 |
| 16 | partial | complete | llm | — | 3 | art | ok | 0 | 1423 |
| 17 | unsupported | complete | rules | semantic_rejected | 3 | family | ok | 0 | 2510 |
| 18 | partial | complete | llm | — | 2 |  | ok | 0 | 1834 |
| 19 | supported | complete | llm | — | 2 | history,nature | ok | 0 | 1676 |
| 20 | supported | complete | llm | — | 2 |  | ok | 0 | 1466 |
| 21 | supported | complete | llm | — | 2 | nature | ok | 0 | 1547 |
| 22 | partial | complete | llm | — | 2 |  | ok | 0 | 1349 |
| 23 | supported | complete | llm | — | 1 |  | fail | — | 2211 |
| 24 | unsupported | complete | rules | semantic_rejected | 3 |  | ok | 0 | 1758 |
| 25 | supported | complete | llm | — | — | history,nature | fail | — | 1679 |
| 26 | supported | failed | — | — | — | — | — | — | 2517 |
| 27 | supported | failed | — | — | — | — | — | — | 1870 |
| 28 | supported | failed | — | — | — | — | — | — | 1742 |
| 29 | supported | complete | llm | — | 2 | history,nature | ok | 0 | 1872 |
| 30 | supported | failed | — | — | — | — | — | — | 2019 |

## 口径说明

- 这张表只回答“云端解析接受率 / 回退率 / 延迟”，不回答“行程质量”。
- 第二道参考是确定性规划器的硬检查；它通过不代表五维人工评分通过。
- 与 `baseline-rules-2026-11-21.md`（纯规则）和 `three-mode.eval.ts`（Ollama）不是同一套任务口径，引用时分开写。
