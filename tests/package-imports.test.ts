import { describe, expect, it } from "vitest";
import { adaptersPackage } from "@synapse/adapters";
import { contractsPackage } from "@synapse/contracts";
import { domainPackage } from "@synapse/domain";
import { serverPackage } from "@synapse/server";
import { uiSystemPackage } from "@synapse/ui-system";
import { webPackage } from "@synapse/web";

describe("public package seams", () => {
  it("exposes the foundation packages through stable public imports", () => {
    expect(domainPackage.name).toBe("@synapse/domain");
    expect(serverPackage.name).toBe("@synapse/server");
    expect(webPackage.name).toBe("@synapse/web");
    expect(adaptersPackage.name).toBe("@synapse/adapters");
    expect(contractsPackage.name).toBe("@synapse/contracts");
    expect(uiSystemPackage.name).toBe("@synapse/ui-system");
  });
});
