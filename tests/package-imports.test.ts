import { describe, expect, it } from "vitest";
import { contractsPackage } from "@synapse/contracts";
import { uiSystemPackage } from "@synapse/ui-system";
import { webPackage } from "@synapse/web";

describe("public package seams", () => {
  it("exposes the foundation packages through stable public imports", () => {
    expect(webPackage.name).toBe("@synapse/web");
    expect(contractsPackage.name).toBe("@synapse/contracts");
    expect(uiSystemPackage.name).toBe("@synapse/ui-system");
  });
});
