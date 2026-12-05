import { db, type DatabaseClient } from '@/core/db/client';
import {
  CatalogService,
  DrizzleCatalogRepository,
  type InMemoryCatalogRepository,
  type InMemoryCatalogStore,
} from '@/modules/catalog';
import {
  DrizzleExpenseRepository,
  ExpenseService,
  type InMemoryExpenseRepository,
} from '@/modules/expenses';
import {
  DrizzlePurchaseRepository,
  PurchaseService,
  type InMemoryPurchaseRepository,
} from '@/modules/purchases';
import { DrizzleImportRepository, type InMemoryImportRepository } from './repository';
import type { ImportRepository } from './types';

/** Servicios ligados a una misma transacción para confirmar un lote de forma atómica. */
export interface ConfirmDeps {
  readonly catalog: CatalogService;
  readonly purchases: PurchaseService;
  readonly expenses: ExpenseService;
  readonly imports: ImportRepository;
}

export interface UnitOfWork {
  /** Ejecuta `work` en una transacción: si lanza, no se persiste nada. */
  run<T>(work: (deps: ConfirmDeps) => Promise<T>): Promise<T>;
}

export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(private readonly database: DatabaseClient = db) {}

  run<T>(work: (deps: ConfirmDeps) => Promise<T>): Promise<T> {
    return this.database.transaction(async (tx) => {
      // Los repositorios abren transacciones propias; sobre `tx` se convierten en savepoints.
      const client = tx as unknown as DatabaseClient;
      return work({
        catalog: new CatalogService(new DrizzleCatalogRepository(client)),
        purchases: new PurchaseService(new DrizzlePurchaseRepository(client)),
        expenses: new ExpenseService(new DrizzleExpenseRepository(client)),
        imports: new DrizzleImportRepository(client),
      });
    });
  }
}

export interface InMemoryUnitOfWorkParts {
  readonly store: InMemoryCatalogStore;
  readonly catalogRepository: InMemoryCatalogRepository;
  readonly purchaseRepository: InMemoryPurchaseRepository;
  readonly expenseRepository: InMemoryExpenseRepository;
  readonly importRepository: InMemoryImportRepository;
}

/** Simula la transacción con una copia de los almacenes en memoria y rollback ante errores. */
export class InMemoryUnitOfWork implements UnitOfWork {
  constructor(private readonly parts: InMemoryUnitOfWorkParts) {}

  async run<T>(work: (deps: ConfirmDeps) => Promise<T>): Promise<T> {
    const { store, purchaseRepository, expenseRepository, importRepository } = this.parts;
    const products = new Map(store.products);
    const movements = [...store.movements];
    const taxonomies = new Map(store.taxonomies);
    const purchaseRecords = [...purchaseRepository.records];
    const expenseRecords = [...expenseRepository.records];
    const imports = importRepository.snapshot();

    try {
      return await work({
        catalog: new CatalogService(this.parts.catalogRepository),
        purchases: new PurchaseService(purchaseRepository),
        expenses: new ExpenseService(expenseRepository),
        imports: importRepository,
      });
    } catch (error) {
      store.products.clear();
      for (const [key, value] of products) store.products.set(key, value);
      store.movements.splice(0, store.movements.length, ...movements);
      store.taxonomies.clear();
      for (const [key, value] of taxonomies) store.taxonomies.set(key, value);
      purchaseRepository.records.splice(0, purchaseRepository.records.length, ...purchaseRecords);
      expenseRepository.records.splice(0, expenseRepository.records.length, ...expenseRecords);
      importRepository.restore(imports);
      throw error;
    }
  }
}
