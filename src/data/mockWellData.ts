import { DeclineType } from '../utils/arpsModels';

export interface WellDataPoint {
  month: number;
  actual: number | null;
  excluded?: boolean;
}

export interface WellDataset {
  id: string;
  name: string;
  description: string;
  recommendedType: DeclineType;
  recommendedParams: { qi: number; Di: number; b: number };
  data?: WellDataPoint[]; // Optional, used for custom uploads
  timeUnit?: 'Days' | 'Months' | 'Years';
}

export const wellDatasets: WellDataset[] = [
  {
    id: 'north-sea-volve',
    name: 'North Sea - Volve Field (Conventional)',
    description: 'Conventional offshore reservoir. Typically exhibits boundary-dominated flow early on, leading to an exponential decline (b=0).',
    recommendedType: 'exponential',
    recommendedParams: { qi: 3000, Di: 0.08, b: 0 }
  },
  {
    id: 'texas-onshore',
    name: 'Texas Onshore (Conventional Harmonic)',
    description: 'Conventional well with strong water drive or gravity drainage, often resulting in a harmonic decline profile (b=1).',
    recommendedType: 'harmonic',
    recommendedParams: { qi: 800, Di: 0.05, b: 1 }
  },
  {
    id: 'gom-deepwater',
    name: 'Gulf of Mexico - Deepwater',
    description: 'High-rate conventional well. Maintains plateau then declines exponentially once pressure drops.',
    recommendedType: 'exponential',
    recommendedParams: { qi: 5000, Di: 0.12, b: 0 }
  },
  {
    id: 'california-heavy',
    name: 'California Heavy Oil',
    description: 'Heavy oil reservoir with thermal stimulation. Lower initial rates but very shallow decline.',
    recommendedType: 'hyperbolic',
    recommendedParams: { qi: 300, Di: 0.02, b: 0.3 }
  },
  {
    id: 'permian-waterflood',
    name: 'Permian Mature Waterflood',
    description: 'Mature conventional field under waterflood. Very predictable, steady exponential decline.',
    recommendedType: 'exponential',
    recommendedParams: { qi: 150, Di: 0.015, b: 0 }
  },
  {
    id: 'middle-east-high-perm',
    name: 'Middle East High Permeability',
    description: 'Exceptional reservoir quality. Huge initial rates with standard exponential decline once boundary dominated flow is reached.',
    recommendedType: 'exponential',
    recommendedParams: { qi: 8000, Di: 0.06, b: 0 }
  }
];
