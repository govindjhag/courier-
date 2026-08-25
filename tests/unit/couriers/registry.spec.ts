import { describe, expect, it, beforeEach } from "vitest";
import {
  __resetRegistryForTests,
  listSupportedCouriers,
  registerCourier,
  resolveCourier,
} from "../../../src/couriers/courier.registry";
import { UnknownCourierError } from "../../../src/common/errors/app-error";
import type { ICourierAdapter } from "../../../src/couriers/types";

function fakeAdapter(partner: string): ICourierAdapter {
  return {
    courierPartner: partner,
    authenticate: async () => {},
    createShipment: async () => {
      throw new Error("not implemented");
    },
    trackShipment: async () => {
      throw new Error("not implemented");
    },
    cancelShipment: async () => {
      throw new Error("not implemented");
    },
  };
}

describe("courier.registry", () => {
  beforeEach(() => {
    __resetRegistryForTests();
  });

  it("resolves a registered courier by partner key", () => {
    const adapter = fakeAdapter("fake-a");
    registerCourier("fake-a", () => adapter);

    expect(resolveCourier("fake-a")).toBe(adapter);
  });

  it("lists all registered couriers, sorted", () => {
    registerCourier("zeta", () => fakeAdapter("zeta"));
    registerCourier("alpha", () => fakeAdapter("alpha"));

    expect(listSupportedCouriers()).toEqual(["alpha", "zeta"]);
  });

  it("throws UnknownCourierError with the supported list for an unregistered partner", () => {
    registerCourier("known", () => fakeAdapter("known"));

    expect(() => resolveCourier("unknown")).toThrow(UnknownCourierError);
    try {
      resolveCourier("unknown");
      throw new Error("expected resolveCourier to throw");
    } catch (err) {
      expect(err).toBeInstanceOf(UnknownCourierError);
      expect((err as UnknownCourierError).supportedCouriers).toEqual(["known"]);
      expect((err as UnknownCourierError).httpStatus).toBe(400);
    }
  });

  it("throws when the same courier is registered twice", () => {
    registerCourier("dup", () => fakeAdapter("dup"));
    expect(() => registerCourier("dup", () => fakeAdapter("dup"))).toThrow();
  });
});
