export type Params = {
  nx: number; ny: number; width: number; height: number;
  k: number; rho: number; cp: number; power: number;
  ambient: number; initial: number; dt: number; steps: number;
  edge: number; h: number;
  sourceX: number; sourceY: number; sourceW: number; sourceH: number;
};

export type Result = {
  field: Float64Array; min: number; max: number; avg: number;
  maxX: number; maxY: number; time: number; iterations: number;
  energy: number;
  generatedHeatRate: number;
  netBoundaryHeatRate: number;
  heatBalanceResidual: number;
};

function validate(p: Params) {
  if (!Number.isInteger(p.nx) || !Number.isInteger(p.ny) || p.nx < 3 || p.ny < 3)
    throw new Error('격자 수는 각 방향 3개 이상 정수여야 합니다.');
  if (![p.width, p.height, p.k, p.rho, p.cp, p.dt].every(v => Number.isFinite(v) && v > 0) ||
      !Number.isFinite(p.power) || !Number.isFinite(p.ambient) || !Number.isFinite(p.initial) ||
      !Number.isInteger(p.steps) || p.steps < 1 || p.steps > 100000)
    throw new Error('입력값을 확인하십시오. 길이·물성·시간은 양수, 계산 스텝은 1~100000 정수여야 합니다.');
  if (![0, 1, 2].includes(p.edge)) throw new Error('지원하지 않는 경계 조건입니다.');
  if (p.edge === 2 && (!Number.isFinite(p.h) || p.h <= 0))
    throw new Error('대류 열전달계수 h는 0보다 커야 합니다.');
  if (![p.sourceX, p.sourceY, p.sourceW, p.sourceH].every(Number.isFinite) ||
      p.sourceW <= 0 || p.sourceH <= 0 ||
      p.sourceX - p.sourceW / 2 < 0 || p.sourceX + p.sourceW / 2 > 100 ||
      p.sourceY - p.sourceH / 2 < 0 || p.sourceY + p.sourceH / 2 > 100)
    throw new Error('발열 영역의 중심과 크기는 판재 내부(0~100%)에 있어야 합니다.');
}

function geometry(p: Params, x: number, y: number) {
  const dx = p.width / (p.nx - 1), dy = p.height / (p.ny - 1);
  return {
    dx, dy,
    v: (x === 0 || x === p.nx - 1 ? dx / 2 : dx) *
       (y === 0 || y === p.ny - 1 ? dy / 2 : dy)
  };
}

function isFixed(p: Params, x: number, y: number) {
  return p.edge === 1 && (x === 0 || x === p.nx - 1 || y === 0 || y === p.ny - 1);
}

function coefficients(p: Params, x: number, y: number) {
  const { dx, dy } = geometry(p, x, y);
  const gL = x > 0 ? p.k * (y === 0 || y === p.ny - 1 ? dy / 2 : dy) / dx : 0;
  const gR = x < p.nx - 1 ? p.k * (y === 0 || y === p.ny - 1 ? dy / 2 : dy) / dx : 0;
  const gU = y > 0 ? p.k * (x === 0 || x === p.nx - 1 ? dx / 2 : dx) / dy : 0;
  const gD = y < p.ny - 1 ? p.k * (x === 0 || x === p.nx - 1 ? dx / 2 : dx) / dy : 0;
  let sum = gL + gR + gU + gD, rhs = 0;
  if (p.edge === 2) {
    if (x === 0) { const g = p.h * (y === 0 || y === p.ny - 1 ? dy / 2 : dy); sum += g; rhs += g * p.ambient; }
    if (x === p.nx - 1) { const g = p.h * (y === 0 || y === p.ny - 1 ? dy / 2 : dy); sum += g; rhs += g * p.ambient; }
    if (y === 0) { const g = p.h * (x === 0 || x === p.nx - 1 ? dx / 2 : dx); sum += g; rhs += g * p.ambient; }
    if (y === p.ny - 1) { const g = p.h * (x === 0 || x === p.nx - 1 ? dx / 2 : dx); sum += g; rhs += g * p.ambient; }
  }
  return { gL, gR, gU, gD, sum, rhs, v: geometry(p, x, y).v };
}

function source(p: Params, x: number, y: number) {
  const px = x / (p.nx - 1) * 100, py = y / (p.ny - 1) * 100;
  return px >= p.sourceX - p.sourceW / 2 && px <= p.sourceX + p.sourceW / 2 &&
    py >= p.sourceY - p.sourceH / 2 && py <= p.sourceY + p.sourceH / 2 ? p.power : 0;
}

function stats(field: Float64Array, p: Params, iterations: number, time: number): Result {
  let min = Infinity, max = -Infinity, maxX = 0, maxY = 0;
  let weightedTemperature = 0, totalVolume = 0, energy = 0;
  let generatedHeatRate = 0, netBoundaryHeatRate = 0;

  for (let y = 0; y < p.ny; y++) {
    for (let x = 0; x < p.nx; x++) {
      const i = y * p.nx + x, temperature = field[i], c = coefficients(p, x, y);
      min = Math.min(min, temperature);
      if (temperature > max) { max = temperature; maxX = x; maxY = y; }
      weightedTemperature += temperature * c.v;
      totalVolume += c.v;
      energy += p.rho * p.cp * (temperature - p.initial) * c.v;
      if (!isFixed(p, x, y)) generatedHeatRate += source(p, x, y) * c.v;

      if (p.edge === 2) {
        const { dx, dy } = geometry(p, x, y);
        if (x === 0) netBoundaryHeatRate += p.h * (y === 0 || y === p.ny - 1 ? dy / 2 : dy) * (temperature - p.ambient);
        if (x === p.nx - 1) netBoundaryHeatRate += p.h * (y === 0 || y === p.ny - 1 ? dy / 2 : dy) * (temperature - p.ambient);
        if (y === 0) netBoundaryHeatRate += p.h * (x === 0 || x === p.nx - 1 ? dx / 2 : dx) * (temperature - p.ambient);
        if (y === p.ny - 1) netBoundaryHeatRate += p.h * (x === 0 || x === p.nx - 1 ? dx / 2 : dx) * (temperature - p.ambient);
      } else if (p.edge === 1 && !isFixed(p, x, y)) {
        const t = temperature;
        if (x === 1) netBoundaryHeatRate += c.gL * (t - field[i - 1]);
        if (x === p.nx - 2) netBoundaryHeatRate += c.gR * (t - field[i + 1]);
        if (y === 1) netBoundaryHeatRate += c.gU * (t - field[i - p.nx]);
        if (y === p.ny - 2) netBoundaryHeatRate += c.gD * (t - field[i + p.nx]);
      }
    }
  }

  return {
    field, min, max, avg: weightedTemperature / totalVolume, maxX, maxY,
    time, iterations, energy, generatedHeatRate, netBoundaryHeatRate,
    heatBalanceResidual: generatedHeatRate - netBoundaryHeatRate
  };
}

export function solve(p: Params): Result {
  validate(p);
  const { nx, ny, rho, cp, dt, steps } = p;
  // Float64 avoids rounding away small temperature increments during time integration.
  let a = new Float64Array(nx * ny).fill(p.initial), b = new Float64Array(nx * ny), maxRate = 0;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    if (isFixed(p, x, y)) continue;
    const c = coefficients(p, x, y);
    maxRate = Math.max(maxRate, c.sum / (rho * cp * c.v));
  }
  const stable = maxRate > 0 ? 0.9 / maxRate : Infinity;
  if (dt > stable) throw new Error('시간 간격이 불안정합니다. 현재 조건에서 Δt를 ' + stable.toExponential(3) + '초 이하로 낮추십시오.');

  for (let n = 0; n < steps; n++) {
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      if (isFixed(p, x, y)) { b[i] = p.ambient; continue; }
      const c = coefficients(p, x, y), t = a[i];
      let flux = source(p, x, y) * c.v;
      if (x > 0) flux += c.gL * (a[i - 1] - t);
      if (x < nx - 1) flux += c.gR * (a[i + 1] - t);
      if (y > 0) flux += c.gU * (a[i - nx] - t);
      if (y < ny - 1) flux += c.gD * (a[i + nx] - t);
      if (p.edge === 2) {
        const { dx, dy } = geometry(p, x, y);
        if (x === 0) flux += p.h * (y === 0 || y === ny - 1 ? dy / 2 : dy) * (p.ambient - t);
        if (x === nx - 1) flux += p.h * (y === 0 || y === ny - 1 ? dy / 2 : dy) * (p.ambient - t);
        if (y === 0) flux += p.h * (x === 0 || x === nx - 1 ? dx / 2 : dx) * (p.ambient - t);
        if (y === ny - 1) flux += p.h * (x === 0 || x === nx - 1 ? dx / 2 : dx) * (p.ambient - t);
      }
      b[i] = t + dt * flux / (rho * cp * c.v);
    }
    [a, b] = [b, a];
  }
  return stats(a, p, steps, steps * dt);
}

export type SteadyOptions = { maxIterations?: number; residualTolerance?: number };

export function solveSteady(p: Params, options: SteadyOptions = {}): Result {
  validate(p);
  if (p.edge === 0) throw new Error('모든 경계가 단열이면 열이 빠져나갈 경로가 없어 정상상태 해가 유일하게 정해지지 않습니다. 온도 고정 또는 대류 경계를 선택하십시오.');
  const { nx, ny } = p;
  // Float64 is required: Float32 cannot reliably satisfy sub-microkelvin update tolerances near room temperature.
  const t = new Float64Array(nx * ny).fill(p.initial);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (isFixed(p, x, y)) t[y * nx + x] = p.ambient;

  // Judge convergence from the discrete equation residual, not only the
  // size of the last temperature update. A small update can hide a remaining
  // equation imbalance, especially with over-relaxation.
  // A micro-kelvin residual is unnecessarily strict for this engineering
  // preview and caused long CPU-bound runs on ordinary devices.
  const residualTolerance = options.residualTolerance ?? 1e-8;
  const maxIterations = options.maxIterations ?? 100000;
  if (!Number.isFinite(residualTolerance) || residualTolerance < 1e-10 || residualTolerance > 1e-3)
    throw new Error('수렴 허용 오차는 1e-10~1e-3 범위여야 합니다.');
  if (!Number.isInteger(maxIterations) || maxIterations < 100 || maxIterations > 500000)
    throw new Error('최대 반복 횟수는 100~500000 범위의 정수여야 합니다.');
  const residualCheckInterval = 10;
  const omega = 1.85;
  let iter = 0, maxResidual = Infinity;
  for (; iter < maxIterations && maxResidual > residualTolerance; iter++) {
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      if (isFixed(p, x, y)) continue;
      const i = y * nx + x, c = coefficients(p, x, y);
      if (c.sum === 0) continue;
      const old = t[i];
      let rhs = c.rhs + source(p, x, y) * c.v;
      if (x > 0) rhs += c.gL * t[i - 1];
      if (x < nx - 1) rhs += c.gR * t[i + 1];
      if (y > 0) rhs += c.gU * t[i - nx];
      if (y < ny - 1) rhs += c.gD * t[i + nx];
      const gaussSeidelValue = rhs / c.sum;
      t[i] = old + omega * (gaussSeidelValue - old);
    }

    // Residual evaluation is another full grid traversal. Run it periodically
    // instead of doubling the work on every SOR iteration.
    if ((iter + 1) % residualCheckInterval !== 0 && iter + 1 < maxIterations) continue;
    maxResidual = 0;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      if (isFixed(p, x, y)) continue;
      const i = y * nx + x, c = coefficients(p, x, y);
      if (c.sum === 0) continue;
      let rhs = c.rhs + source(p, x, y) * c.v;
      if (x > 0) rhs += c.gL * t[i - 1];
      if (x < nx - 1) rhs += c.gR * t[i + 1];
      if (y > 0) rhs += c.gU * t[i - nx];
      if (y < ny - 1) rhs += c.gD * t[i + nx];
      maxResidual = Math.max(maxResidual, Math.abs(rhs - c.sum * t[i]) / c.sum);
    }
  }
  if (maxResidual > residualTolerance) throw new Error('정상상태 해석이 수렴하지 않았습니다. 반복 횟수 한도에 도달했습니다. 격자 또는 입력 조건을 조정하십시오.');
  return stats(t, p, iter, 0);
}
