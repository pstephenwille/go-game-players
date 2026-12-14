import { expect, test } from "vitest";
import { findDeployment } from "./deployment.ts";

test.each([
  ["create", "POST"],
  ["cancel", "DELETE"],
])("a browser may %s from another site", async (_action, method) => {
  const { apiUrl } = await findDeployment();

  const preflight = await fetch(`${apiUrl}/challenges`, {
    method: "OPTIONS",
    headers: {
      origin: "https://example.com",
      "access-control-request-method": method,
      "access-control-request-headers": "authorization,content-type",
    },
  });

  expect(preflight.ok).toBe(true);
  expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
});

test("the API names the headers a browser may send, because Firefox will stop letting a wildcard cover authorization", async () => {
  const { apiUrl } = await findDeployment();

  const preflight = await fetch(`${apiUrl}/challenges`, {
    method: "OPTIONS",
    headers: {
      origin: "https://example.com",
      "access-control-request-method": "POST",
      "access-control-request-headers": "authorization,content-type",
    },
  });

  const allowedHeaders =
    preflight.headers
      .get("access-control-allow-headers")
      ?.split(",")
      .map((header) => header.trim()) ?? [];
  expect(allowedHeaders).toEqual(
    expect.arrayContaining(["authorization", "content-type"]),
  );
});
