import { solve, solveSteady, type Params, type Result } from './solver';

type Request = { params: Params; mode: 'steady' | 'transient'; settings?: { maxIterations?: number; residualTolerance?: number } };
type Response = { result?: Result; error?: string };

self.onmessage = (event: MessageEvent<Request>) => {
  const { params, mode, settings } = event.data;
  try {
    const result: Result = mode === 'steady' ? solveSteady(params, settings) : solve(params);
    const response: Response = { result };
    self.postMessage(response);
  } catch (error) {
    const response: Response = {
      error: error instanceof Error ? error.message : '계산 중 알 수 없는 오류가 발생했습니다.'
    };
    self.postMessage(response);
  }
};

export {};
