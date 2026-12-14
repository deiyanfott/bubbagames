// In-memory localStorage for unit tests, which run in Node without a browser.

/** A minimal Storage. `failing` makes every call throw, like a browser with storage blocked. */
export class MemoryStorage {
  private items = new Map<string, string>();
  failing = false;

  getItem(key: string): string | null {
    this.check();
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.check();
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    this.check();
    this.items.delete(key);
  }

  private check() {
    if (this.failing) throw new Error('Storage is blocked');
  }
}
