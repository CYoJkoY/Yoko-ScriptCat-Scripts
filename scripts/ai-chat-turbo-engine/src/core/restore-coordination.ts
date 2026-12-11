export type RestoreOwner = "reasoning" | "tools";

export interface RestoreCoordinator {
  setPending(owner: RestoreOwner, pending: boolean): void;
  isPending(owner: RestoreOwner): boolean;
  tryAcquire(owner: RestoreOwner): boolean;
  release(owner: RestoreOwner): void;
  activeOwner(): RestoreOwner | null;
  onPreempt(owner: RestoreOwner, handler: () => void): () => void;
}

/**
 * Serializes popup restores. A pending reasoning restore can preempt an
 * active tool restore; same-owner acquisition remains idempotent for retries.
 */
export function createRestoreCoordinator(): RestoreCoordinator {
  let active: RestoreOwner | null = null;
  const pending: Record<RestoreOwner, boolean> = {
    reasoning: false,
    tools: false,
  };
  const preemptionHandlers = new Map<RestoreOwner, () => void>();
  return {
    setPending(owner: RestoreOwner, value: boolean): void {
      pending[owner] = value;
      if (owner === "reasoning" && value && active === "tools") {
        active = null;
        preemptionHandlers.get("tools")?.();
      }
    },
    isPending(owner: RestoreOwner): boolean {
      return pending[owner];
    },
    tryAcquire(owner: RestoreOwner): boolean {
      if (active === null || active === owner) {
        active = owner;
        return true;
      }
      return false;
    },
    release(owner: RestoreOwner): void {
      if (active === owner) active = null;
    },
    activeOwner(): RestoreOwner | null {
      return active;
    },
    onPreempt(owner: RestoreOwner, handler: () => void): () => void {
      preemptionHandlers.set(owner, handler);
      return () => {
        if (preemptionHandlers.get(owner) === handler) {
          preemptionHandlers.delete(owner);
        }
      };
    },
  };
}
