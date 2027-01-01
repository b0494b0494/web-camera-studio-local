/**
 * Key-value records in one IndexedDB object store.
 * The layout (database name, store name, keys kept outside the values) is the one localforage used,
 * so recordings saved by earlier versions stay readable, also after going back to such a version.
 */
export interface RecordStore<T> {
    ready(): Promise<void>;
    get(key: string): Promise<T | null>;
    set(key: string, value: T): Promise<void>;
    getAll(): Promise<T[]>;
    delete(key: string): Promise<void>;
    clear(): Promise<void>;
}

export class IndexedDbStore<T> implements RecordStore<T> {
    private readonly database: string;
    private readonly store: string;
    private connection: Promise<IDBDatabase> | null = null;

    constructor(database: string, store: string) {
        this.database = database;
        this.store = store;
    }

    async ready(): Promise<void> {
        await this.open();
    }

    async get(key: string): Promise<T | null> {
        return (await this.run('readonly', store => store.get(key))) ?? null;
    }

    async set(key: string, value: T): Promise<void> {
        await this.run('readwrite', store => store.put(value, key));
    }

    getAll(): Promise<T[]> {
        return this.run('readonly', store => store.getAll());
    }

    async delete(key: string): Promise<void> {
        await this.run('readwrite', store => store.delete(key));
    }

    async clear(): Promise<void> {
        await this.run('readwrite', store => store.clear());
    }

    /** Resolves when the transaction has committed, so a write that runs out of quota rejects. */
    private async run<R>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<R>): Promise<R> {
        const database = await this.open();
        return new Promise<R>((resolve, reject) => {
            const transaction = database.transaction(this.store, mode);
            const pending = request(transaction.objectStore(this.store));
            transaction.oncomplete = () => resolve(pending.result);
            transaction.onabort = () => reject(transaction.error ?? pending.error);
        });
    }

    private open(): Promise<IDBDatabase> {
        this.connection ??= this.connect().catch(error => {
            this.connection = null; // try again next time
            throw error;
        });
        return this.connection;
    }

    /** Opens at whatever version exists, and raises it only if the object store is missing. */
    private async connect(version?: number): Promise<IDBDatabase> {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open(this.database, version);
            request.onupgradeneeded = () => {
                if (!request.result.objectStoreNames.contains(this.store)) request.result.createObjectStore(this.store);
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        // Do not hold up another tab that needs to upgrade; the next call reopens.
        database.onversionchange = () => {
            database.close();
            this.connection = null;
        };
        if (database.objectStoreNames.contains(this.store)) return database;
        database.close();
        return this.connect(database.version + 1);
    }
}
