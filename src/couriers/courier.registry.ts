import { UnknownCourierError } from "../common/errors/app-error";
import type { ICourierAdapter } from "./types";

type AdapterFactory = () => ICourierAdapter;

const registry = new Map<string, AdapterFactory>();

/// Called once, at import time, by each courier module (see the
/// self-registering imports in couriers/index.ts). This is the only
/// extension point a new courier needs to touch.
export function registerCourier(partner: string, factory: AdapterFactory): void {
  if (registry.has(partner)) {
    throw new Error(`Courier "${partner}" is already registered`);
  }
  registry.set(partner, factory);
}

export function resolveCourier(partner: string): ICourierAdapter {
  const factory = registry.get(partner);
  if (!factory) {
    throw new UnknownCourierError(partner, listSupportedCouriers());
  }
  return factory();
}

export function listSupportedCouriers(): string[] {
  return Array.from(registry.keys()).sort();
}

/// Test-only escape hatch — production code should never need to clear the
/// registry, but unit tests that register fake adapters need isolation.
export function __resetRegistryForTests(): void {
  registry.clear();
}
