/**
 * P0 统一模型调用记录。
 *
 * 只记录“谁在什么时候花了一次模型调用”，不记录用户原文、提示词全文或模型原始输出。
 * 三条路径共用这个格式：规则/混合的解析调用、纯模型的规划调用、以及模型不可用时的跳过。
 */
export type EvalMode = 'rules' | 'hybrid' | 'pure-model';
export type CallStatus = 'called' | 'skipped' | 'failed';

export interface ModelCallRecord {
  caseId: string;
  mode: EvalMode;
  status: CallStatus;
  model: string | null;
  promptVersion: string | null;
  latencyMs: number | null;
  fellBack: boolean;
  reason: string | null;
  httpStatus: number | null;
  promptTokens: number | null;
  outputTokens: number | null;
  accepted: boolean | null;
}

export function modelCallRecord(
  input: Omit<ModelCallRecord, 'latencyMs'> & { latencyMs?: number | null },
): ModelCallRecord {
  return {
    ...input,
    latencyMs: input.latencyMs ?? null,
  };
}

/** JSONL writer; append as each call finishes so a killed run keeps paid calls. */
export function toJsonl(records: ModelCallRecord[]): string {
  return records.map((record) => JSON.stringify(record)).join('\n') + (records.length ? '\n' : '');
}
