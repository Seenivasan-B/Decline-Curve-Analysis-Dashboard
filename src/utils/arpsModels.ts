export type DeclineType = 'exponential' | 'hyperbolic' | 'harmonic';

export interface ArpsParams {
  qi: number; // Initial rate
  Di: number; // Initial decline rate (nominal, per month)
  b: number;  // Decline exponent
}

export function calculateRate(t: number, params: ArpsParams, type: DeclineType): number {
  const { qi, Di, b } = params;
  if (type === 'exponential' || b === 0) {
    return qi * Math.exp(-Di * t);
  } else if (type === 'harmonic' || b === 1) {
    return qi / (1 + Di * t);
  } else {
    return qi / Math.pow(1 + b * Di * t, 1 / b);
  }
}

export function calculateCumulative(t: number, params: ArpsParams, type: DeclineType): number {
  const { qi, Di, b } = params;
  const q = calculateRate(t, params, type);
  if (type === 'exponential' || b === 0) {
    return (qi - q) / Di;
  } else if (type === 'harmonic' || b === 1) {
    return (qi / Di) * Math.log(qi / q);
  } else {
    return (Math.pow(qi, b) / ((1 - b) * Di)) * (Math.pow(qi, 1 - b) - Math.pow(q, 1 - b));
  }
}

// Auto-fitting algorithm using a bounded Grid Search to minimize Sum of Squared Errors (SSE)
export function autoFitArps(
  data: { month: number; actual: number | null; excluded?: boolean }[],
  fixedDeclineType?: DeclineType
): { params: ArpsParams, type: DeclineType } {
  const validData = data.filter(d => d.actual !== null && d.actual > 0 && !d.excluded) as { month: number; actual: number }[];
  
  if (validData.length < 3) {
    return { params: { qi: 1000, Di: 0.1, b: 0.5 }, type: fixedDeclineType || 'hyperbolic' };
  }

  // Estimate qi as the maximum of the early production data
  const qi = Math.max(...validData.slice(0, Math.min(5, validData.length)).map(d => d.actual));

  let bestSSE = Infinity;
  let bestParams = { qi, Di: 0.1, b: 0.5 };

  // Determine the range of b-values to test based on the fixedDeclineType
  let bStart = 0.0;
  let bEnd = 2.0;
  let bStep = 0.05;

  if (fixedDeclineType === 'exponential') {
    bStart = 0;
    bEnd = 0;
  } else if (fixedDeclineType === 'harmonic') {
    bStart = 1;
    bEnd = 1;
  } else if (fixedDeclineType === 'hyperbolic') {
    // For hyperbolic, we typically exclude exactly 0 and 1, but for a grid search 
    // it's fine to just let it search the whole range and we'll force the type later.
    // To be strict, we could start at 0.05 and skip 1.0, but 0.01 to 2.0 is standard.
    bStart = 0.05;
    bEnd = 2.0;
  }

  // Grid search over typical Di and b ranges
  for (let Di = 0.01; Di <= 1.5; Di += 0.02) {
    for (let b = bStart; b <= bEnd; b += bStep) {
      let sse = 0;
      
      for (const pt of validData) {
        let qCalc = 0;
        if (b === 0) {
          qCalc = qi * Math.exp(-Di * pt.month);
        } else if (b === 1) {
          qCalc = qi / (1 + Di * pt.month);
        } else {
          qCalc = qi / Math.pow(1 + b * Di * pt.month, 1 / b);
        }
        
        // Calculate squared error for this point
        sse += Math.pow(pt.actual - qCalc, 2);
      }

      if (sse < bestSSE) {
        bestSSE = sse;
        bestParams = { qi, Di, b: Number(b.toFixed(2)) }; // Round b to avoid floating point weirdness
      }
    }
  }

  let type: DeclineType = fixedDeclineType || 'hyperbolic';
  if (!fixedDeclineType) {
    if (bestParams.b === 0) type = 'exponential';
    else if (bestParams.b === 1) type = 'harmonic';
  }

  return { params: bestParams, type };
}
