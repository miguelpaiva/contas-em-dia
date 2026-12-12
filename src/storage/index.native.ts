import type { FinanceRepository } from './repository';
import { SqliteFinanceRepository } from './sqliteRepository';

let instance: FinanceRepository | null = null;

export function getFinanceRepository(): FinanceRepository {
  if (!instance) {
    instance = new SqliteFinanceRepository();
  }
  return instance;
}

export type { FinanceDataBundle, FinanceRepository } from './repository';
