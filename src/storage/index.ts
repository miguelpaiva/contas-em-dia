import type { FinanceRepository } from './repository';
import { WebFinanceRepository } from './webRepository';

let instance: FinanceRepository | null = null;

export function getFinanceRepository(): FinanceRepository {
  if (!instance) {
    instance = new WebFinanceRepository();
  }
  return instance;
}

export type { FinanceDataBundle, FinanceRepository } from './repository';
