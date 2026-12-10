import { readFileSync } from "node:fs";
import { GetParametersByPathCommand, SSMClient } from "@aws-sdk/client-ssm";

const PARAMETER_PATH = "/go-game/dev/players/";
const SST_OUTPUTS = ".sst/outputs.json";

export interface Deployment {
  apiUrl: string;
  eventBusArn: string;
  userPoolId: string;
  webClientId: string;
  testClientId: string;
  deliveredEventsUrl: string;
}

export async function findDeployment(): Promise<Deployment> {
  const { Parameters = [] } = await new SSMClient().send(
    new GetParametersByPathCommand({ Path: PARAMETER_PATH }),
  );
  const published = new Map(
    Parameters.map(({ Name, Value }) => [
      Name?.slice(PARAMETER_PATH.length),
      Value,
    ]),
  );

  function publishedValue(name: string): string {
    const value = published.get(name);
    if (!value) throw new Error(`${PARAMETER_PATH}${name} is not published`);
    return value;
  }

  const { deliveredEventsUrl } = JSON.parse(readFileSync(SST_OUTPUTS, "utf8"));
  return {
    apiUrl: publishedValue("api-url").replace(/\/$/, ""),
    eventBusArn: publishedValue("event-bus-arn"),
    userPoolId: publishedValue("user-pool-id"),
    webClientId: publishedValue("web-client-id"),
    testClientId: publishedValue("test-client-id"),
    deliveredEventsUrl,
  };
}
