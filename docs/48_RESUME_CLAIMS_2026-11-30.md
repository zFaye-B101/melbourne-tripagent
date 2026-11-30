# 48. 简历数字溯源（2026-11-30）

简历上每个数字都要能翻到出处；面试官问「这个数怎么来的」时，直接指报告。

| 简历说法 | 出处 | 口径 |
|---|---|---|
| 30 题冻结评测集 + 10 条扩展 | `site/eval/tasks.v1.json`（30）、`site/eval/tasks.extension.v1.json`（10） | 冻结集不随迭代改题；扩展集单独跑 |
| 三档核心硬检查 30/30 | `site/eval/reports/baseline-rules-2026-11-21.md` 汇总：supportedHardPass 20/20、partialCoreHardPass 7/7、unsupportedCoreHardPass 3/3 | 只覆盖程序能判定的硬约束；partial/unsupported 仅核心行程部分，不等于整题通过 |
| 本地模型 29 题 × 3 次，87 次仅 15 次通过 | `site/eval/reports/ollama-qwen3.5-9b-2026-09-29.md` 汇总：runs 87、tasks 29、llmAccepted 15/87；生产会调模型的 9/63 | qwen3.5:9b、think=false、numCtx 16384；本地结果不代表线上模型 |
| 546 项单测全绿 | 提交 `fd2eb15` 上 `npx vitest run`：41 个文件、546 passed | 只算 site 的 vitest；`npm test` 另含 gateway 与 POI 导入测试 |
| R01 已修复、回归测试转绿 | `site/app/lib/planner.ts` 的 coveragePicks / interestCoverageBonus；`site/app/lib/planner.test.ts` 的 R01 用例 | 之前把未请求的 family 算进覆盖，导致单日历史+艺术漏艺术 |
| V1/V2 已发布 | GitHub Pages：`/v1/`、`/v2/`；提交 9cadc22、6493aa1 | 部署产物在 gh-pages |

## 不要写的数

- 「42 次调用全部回退」：报告里没有这个口径，87 次里实际 15 次通过。
- 「29/29」：分母来源不清；基线是 30 题三档。
- 「20 步撤销」：代码是多步历史栈，没有 20 步上限。
- 「真实用户留存」：真实用户为 0，只有自用；朋友试用还没做。

## 面试被追问时的口径

- 问「30/30 是不是全支持」：不是。20 题完全支持、7 题部分支持、3 题明确拒绝；30/30 只是核心硬检查，fullCoverage 是 20/30。
- 问「为什么模型不进主链路」：排程、预算、冲突校验要可复现；模型只在解析、局部调整、解释三处，且输出要过 schema、出处、语义三道校验，失败回退。
- 问「线上模型呢」：本地模型对照只说明小模型不可靠；线上解析的接受率/回退率/延迟还没产出，正在补，不拿本地数冒充线上。
