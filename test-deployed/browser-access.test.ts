import { expect, test } from "vitest";
import { findDeployment } from "./deployment.ts";

test("a browser may call the API from another site", async () => {
  const { apiUrl } = await findDeployment();

  const preflight = await fetch(`${apiUrl}/challenges`, {
    method: "OPTIONS",
    headers: {
      origin: "https://example.com",
      "access-control-request-method": "POST",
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
