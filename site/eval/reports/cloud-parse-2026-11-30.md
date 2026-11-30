# 云端解析评测（BFF 路径）

- 时间：2026-11-30T13:53:47.082Z
- 提交：14980ff
- 端点：http://127.0.0.1:8788/v1/trip-requests/parse
- 任务集：mel-eval-30-v1（30 题）
- 期限：60000 ms

## 汇总

- 接受（acceptedMode=llm）：18/30
- 回退（acceptedMode=rules + fallbackReasonCode）：6/30
- 未完成（failed/aborted）：6/30
- 解析后规划硬检查全过：22/30
- 延迟：总 60.1 s，平均 1961 ms，P95 2427 ms

### 回退原因

- `invalid_json`：2
- `semantic_rejected`：4

| 题号 | 支持档 | 状态 | acceptedMode | fallback | 天数 | 兴趣 | 规划 | 硬检查失败 | 耗时(ms) |
|---|---|---|---|---|---|---|---|---|---|
| 01 | supported | complete | llm | — | 1 | art,history | ok | 0 | 2170 |
| 02 | supported | complete | llm | — | 2 |  | ok | 0 | 1777 |
| 03 | supported | complete | llm | — | 3 | nature,family | ok | 0 | 2137 |
| 04 | partial | complete | llm | — | 2 |  | ok | 0 | 2057 |
| 05 | supported | complete | rules | invalid_json | 1 | history,nature | ok | 0 | 2071 |
| 06 | partial | complete | llm | — | 2 | family | ok | 0 | 1893 |
| 07 | supported | complete | llm | — | 3 | nature | ok | 0 | 2031 |
| 08 | partial | failed | — | — | — | — | — | — | 2130 |
| 09 | supported | complete | llm | — | 2 | history | ok | 0 | 2150 |
| 10 | supported | complete | llm | — | 2 | family | ok | 0 | 1915 |
| 11 | supported | complete | rules | semantic_rejected | 2 |  | ok | 0 | 2127 |
| 12 | supported | complete | rules | semantic_rejected | 1 |  | ok | 0 | 1961 |
| 13 | supported | complete | llm | — | 3 | history,nature | ok | 0 | 2579 |
| 14 | unsupported | failed | — | — | — | — | — | — | 2076 |
| 15 | partial | complete | llm | — | 2 |  | ok | 0 | 2235 |
| 16 | partial | complete | llm | — | 3 | art | ok | 0 | 1858 |
| 17 | unsupported | complete | rules | semantic_rejected | 3 | family | ok | 0 | 2427 |
| 18 | partial | complete | llm | — | 2 |  | ok | 0 | 2077 |
| 19 | supported | complete | llm | — | 2 | history,nature | ok | 0 | 1528 |
| 20 | supported | complete | llm | — | 2 |  | ok | 0 | 1520 |
| 21 | supported | complete | llm | — | 2 | nature | ok | 0 | 1398 |
| 22 | partial | complete | llm | — | 2 |  | ok | 0 | 1662 |
| 23 | supported | complete | rules | invalid_json | 1 |  | fail | — | 2251 |
| 24 | unsupported | complete | rules | semantic_rejected | 3 |  | ok | 0 | 1701 |
| 25 | supported | complete | llm | — | — | history,nature | fail | — | 1510 |
| 26 | supported | failed | — | — | — | — | — | — | 2323 |
| 27 | supported | failed | — | — | — | — | — | — | 1795 |
| 28 | supported | failed | — | — | — | — | — | — | 1774 |
| 29 | supported | complete | llm | — | 2 | history,nature | ok | 0 | 2049 |
| 30 | supported | failed | — | — | — | — | — | — | 1634 |

## 口径说明

- 这张表只回答“云端解析接受率 / 回退率 / 延迟”，不回答“行程质量”。
- 第二道参考是确定性规划器的硬检查；它通过不代表五维人工评分通过。
- 与 `baseline-rules-2026-11-21.md`（纯规则）和 `three-mode.eval.ts`（Ollama）不是同一套任务口径，引用时分开写。
