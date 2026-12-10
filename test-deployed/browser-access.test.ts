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
