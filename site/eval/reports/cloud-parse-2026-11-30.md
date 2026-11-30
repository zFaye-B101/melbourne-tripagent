# 云端解析评测（BFF 路径）

- 时间：2026-11-30T13:15:28.725Z
- 提交：877ab7d
- 端点：http://127.0.0.1:8788/v1/trip-requests/parse
- 任务集：mel-eval-30-v1（30 题）
- 期限：60000 ms

## 汇总

- 接受（acceptedMode=llm）：8/30
- 回退（acceptedMode=rules + fallbackReasonCode）：18/30
- 未完成（failed/aborted）：4/30
- 解析后规划硬检查全过：24/30
- 延迟：总 62.7 s，平均 2042 ms，P95 2574 ms

### 回退原因

- `semantic_rejected`：13
- `schema_rejected`：2
- `invalid_json`：2
- `evidence_rejected`：1

| 题号 | 支持档 | 状态 | acceptedMode | fallback | 天数 | 兴趣 | 规划 | 硬检查失败 | 耗时(ms) |
|---|---|---|---|---|---|---|---|---|---|
| 01 | supported | complete | rules | semantic_rejected | 1 | art,history | ok | 0 | 2953 |
| 02 | supported | complete | llm | — | 2 |  | ok | 0 | 1730 |
| 03 | supported | complete | rules | schema_rejected | 3 | nature,family | ok | 0 | 1949 |
| 04 | partial | complete | rules | schema_rejected | 2 |  | ok | 0 | 2163 |
| 05 | supported | complete | rules | invalid_json | 1 | history,nature | ok | 0 | 2089 |
| 06 | partial | complete | rules | evidence_rejected | 2 | family | ok | 0 | 2036 |
| 07 | supported | complete | llm | — | 3 | nature | ok | 0 | 2010 |
| 08 | partial | complete | rules | semantic_rejected | 1 | art | ok | 0 | 2574 |
| 09 | supported | complete | llm | — | 2 | history | ok | 0 | 1783 |
| 10 | supported | complete | rules | semantic_rejected | 2 | family | ok | 0 | 1664 |
| 11 | supported | complete | rules | semantic_rejected | 2 |  | ok | 0 | 2419 |
| 12 | supported | complete | rules | semantic_rejected | 1 |  | ok | 0 | 1841 |
| 13 | supported | complete | rules | semantic_rejected | 3 | history,nature | ok | 0 | 2044 |
| 14 | unsupported | complete | rules | semantic_rejected | 3 |  | ok | 0 | 1574 |
| 15 | partial | complete | rules | semantic_rejected | 2 |  | ok | 0 | 2366 |
| 16 | partial | complete | llm | — | 3 | art | ok | 0 | 2136 |
| 17 | unsupported | complete | rules | semantic_rejected | 3 | family | ok | 0 | 2525 |
| 18 | partial | complete | rules | semantic_rejected | 2 |  | ok | 0 | 1893 |
| 19 | supported | complete | llm | — | 2 | history,nature | ok | 0 | 1927 |
| 20 | supported | complete | llm | — | 2 |  | ok | 0 | 1668 |
| 21 | supported | complete | rules | semantic_rejected | 2 | nature | ok | 0 | 1602 |
| 22 | partial | complete | llm | — | 2 |  | ok | 0 | 1620 |
| 23 | supported | complete | rules | invalid_json | 1 |  | fail | — | 1974 |
| 24 | unsupported | complete | rules | semantic_rejected | 3 |  | ok | 0 | 1815 |
| 25 | supported | complete | llm | — | — | history,nature | fail | — | 1858 |
| 26 | supported | failed | — | — | — | — | — | — | 2429 |
| 27 | supported | failed | — | — | — | — | — | — | 1994 |
| 28 | supported | failed | — | — | — | — | — | — | 2417 |
| 29 | supported | complete | rules | semantic_rejected | 2 | history,nature | ok | 0 | 2401 |
| 30 | supported | failed | — | — | — | — | — | — | 1812 |

## 口径说明

- 这张表只回答“云端解析接受率 / 回退率 / 延迟”，不回答“行程质量”。
- 第二道参考是确定性规划器的硬检查；它通过不代表五维人工评分通过。
- 与 `baseline-rules-2026-11-21.md`（纯规则）和 `three-mode.eval.ts`（Ollama）不是同一套任务口径，引用时分开写。
