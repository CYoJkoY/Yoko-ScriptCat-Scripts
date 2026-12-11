export type RestoreOwner = "reasoning" | "tools";

export interface RestoreCoordinator {
  setPending(owner: RestoreOwner, pending: boolean): void;
  isPending(owner: RestoreOwner): boolean;
  tryAcquire(owner: RestoreOwner): boolean;
  release(owner: RestoreOwner): void;
  activeOwner(): RestoreOwner | null;
  onUserInteraction(handler: (owner: RestoreOwner) => void): () => void;
  notifyUserInteraction(owner: RestoreOwner): void;
}

/**
 * Serializes popup restores and lets the latest explicit user choice cancel
 * stale automatic work without imposing a fixed owner priority.
 */
export function createRestoreCoordinator(): RestoreCoordinator {
  let active: RestoreOwner | null = null;
  const pending: Record<RestoreOwner, boolean> = {
    reasoning: false,
    tools: false,
  };
  const userInteractionHandlers = new Set<(owner: RestoreOwner) => void>();
  return {
    setPending(owner: RestoreOwner, value: boolean): void {
      pending[owner] = value;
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
    onUserInteraction(handler: (owner: RestoreOwner) => void): () => void {
      userInteractionHandlers.add(handler);
      return () => {
        userInteractionHandlers.delete(handler);
      };
    },
    notifyUserInteraction(owner: RestoreOwner): void {
      for (const handler of userInteractionHandlers) handler(owner);
    },
  };
}
