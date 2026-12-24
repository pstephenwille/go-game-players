/// <reference path="./.sst/platform/config.d.ts" />

const AWS_REGION = "us-east-1";
const SHARED_STAGE = "dev";
const EVENT_SOURCE = "go-game.players";
/**
 * Leaves out OPTIONS, because a browser's preflight check carries no token and
 * API Gateway answers it only when no route matches.
 */
const AUTHENTICATED_METHODS = ["GET", "POST", "PUT", "DELETE"];
const FUNCTION_DEFAULTS = {
  architecture: "arm64",
  runtime: "nodejs24.x",
} as const;
/** Created by infra/aws-account/create-deploy-role.sh; the deploy role may create only roles bound by it. */
const PERMISSIONS_BOUNDARY = "go-game-players-boundary";
const OLDEST_EVENT_TO_RETRY_SECONDS = 15 * 60;
const DELIVERED_EVENT_RETENTION_SECONDS = 5 * 60;

export default $config({
  app(input) {
    if (input.stage !== SHARED_STAGE) {
      throw new Error(`The only stage is ${SHARED_STAGE}, not ${input.stage}`);
    }
    return {
      name: "go-game-players",
      home: "aws",
      removal: "retain",
      providers: { aws: { region: AWS_REGION } },
    };
  },

  async run() {
    const { accountId } = await aws.getCallerIdentity();
    $transform(aws.iam.Role, (role) => {
      role.permissionsBoundary = `arn:aws:iam::${accountId}:policy/${PERMISSIONS_BOUNDARY}`;
    });
    const playersTable = new sst.aws.Dynamo("Players", {
      fields: { cognitoUserId: "string" },
      primaryIndex: { hashKey: "cognitoUserId" },
    });
    const challengesTable = new sst.aws.Dynamo("Challenges", {
      fields: {
        challengeId: "string",
        creatorPlayerId: "string",
        createdAt: "string",
        gameId: "string",
      },
      primaryIndex: { hashKey: "challengeId" },
      globalIndexes: {
        ByCreator: { hashKey: "creatorPlayerId", rangeKey: "createdAt" },
        ByGame: { hashKey: "gameId" },
      },
      stream: "new-and-old-images",
    });
    const rematchesTable = new sst.aws.Dynamo("Rematches", {
      fields: {
        endedGameId: "string",
        creatorPlayerId: "string",
        opponentPlayerId: "string",
        createdAt: "string",
      },
      primaryIndex: { hashKey: "endedGameId" },
      globalIndexes: {
        ByCreator: { hashKey: "creatorPlayerId", rangeKey: "createdAt" },
        ByOpponent: { hashKey: "opponentPlayerId", rangeKey: "createdAt" },
      },
      stream: "new-and-old-images",
    });
    const playerNamesTable = new sst.aws.Dynamo("PlayerNames", {
      fields: { playerId: "string" },
      primaryIndex: { hashKey: "playerId" },
    });
    const eventBus = new sst.aws.Bus("Events");

    const addPlayerId = new sst.aws.Function("AddPlayerId", {
      ...FUNCTION_DEFAULTS,
      handler: "src/lambda/player-id.handler",
      environment: { PLAYERS_TABLE: playersTable.name },
      permissions: [
        {
          actions: ["dynamodb:GetItem", "dynamodb:PutItem"],
          resources: [playersTable.arn],
        },
      ],
    });
    const userPool = new sst.aws.CognitoUserPool("Accounts", {
      usernames: ["email"],
      triggers: { preTokenGeneration: addPlayerId.arn },
    });
    const webClient = new aws.cognito.UserPoolClient("WebClient", {
      userPoolId: userPool.id,
      explicitAuthFlows: ["ALLOW_USER_SRP_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"],
      preventUserExistenceErrors: "ENABLED",
    });
    const testClient = new aws.cognito.UserPoolClient("TestClient", {
      userPoolId: userPool.id,
      explicitAuthFlows: ["ALLOW_ADMIN_USER_PASSWORD_AUTH"],
      preventUserExistenceErrors: "ENABLED",
    });

    const api = new sst.aws.ApiGatewayV2("Api", {
      cors: { allowHeaders: ["authorization", "content-type"] },
    });
    const signedIn = api.addAuthorizer({
      name: "SignedIn",
      jwt: {
        issuer: $interpolate`https://cognito-idp.${AWS_REGION}.amazonaws.com/${userPool.id}`,
        audiences: [webClient.id, testClient.id],
      },
    });
    const serveApi = new sst.aws.Function("ServeApi", {
      ...FUNCTION_DEFAULTS,
      handler: "src/lambda/api.handler",
      environment: {
        CHALLENGES_TABLE: challengesTable.name,
        REMATCHES_TABLE: rematchesTable.name,
        PLAYER_NAMES_TABLE: playerNamesTable.name,
      },
      permissions: [
        {
          actions: ["dynamodb:GetItem", "dynamodb:PutItem"],
          resources: [
            challengesTable.arn,
            rematchesTable.arn,
            playerNamesTable.arn,
          ],
        },
        {
          actions: ["dynamodb:DeleteItem"],
          resources: [challengesTable.arn, rematchesTable.arn],
        },
        {
          actions: ["dynamodb:Query"],
          resources: [
            $interpolate`${challengesTable.arn}/index/*`,
            $interpolate`${rematchesTable.arn}/index/*`,
          ],
        },
      ],
    });
    for (const method of AUTHENTICATED_METHODS) {
      api.route(`${method} /{proxy+}`, serveApi.arn, {
        auth: { jwt: { authorizer: signedIn.id } },
      });
    }

    const failedEvents = new sst.aws.Bucket("FailedEvents");
    const announcerEnvironment = {
      EVENT_BUS_NAME: eventBus.name,
      PLAYER_NAMES_TABLE: playerNamesTable.name,
    };
    const announceChangesTo = (table: sst.aws.Dynamo) => [
      { actions: ["events:PutEvents"], resources: [eventBus.arn] },
      { actions: ["dynamodb:GetItem"], resources: [playerNamesTable.arn] },
      {
        actions: [
          "dynamodb:DescribeStream",
          "dynamodb:GetRecords",
          "dynamodb:GetShardIterator",
          "dynamodb:ListStreams",
        ],
        resources: [table.nodes.table.streamArn],
      },
      {
        actions: ["s3:PutObject", "s3:ListBucket"],
        resources: [failedEvents.arn, $interpolate`${failedEvents.arn}/*`],
      },
    ];
    const announcementDelivery = {
      startingPosition: "TRIM_HORIZON",
      batchSize: 1,
      maximumRecordAgeInSeconds: OLDEST_EVENT_TO_RETRY_SECONDS,
      destinationConfig: { onFailure: { destinationArn: failedEvents.arn } },
    };
    const announceGames = new sst.aws.Function("AnnounceGames", {
      ...FUNCTION_DEFAULTS,
      handler: "src/lambda/announce-game-start.handler",
      environment: announcerEnvironment,
      permissions: announceChangesTo(challengesTable),
    });
    new aws.lambda.EventSourceMapping("AcceptedChallenges", {
      ...announcementDelivery,
      eventSourceArn: challengesTable.nodes.table.streamArn,
      functionName: announceGames.name,
    });
    const announceRematches = new sst.aws.Function("AnnounceRematches", {
      ...FUNCTION_DEFAULTS,
      handler: "src/lambda/announce-rematch.handler",
      environment: announcerEnvironment,
      permissions: announceChangesTo(rematchesTable),
    });
    new aws.lambda.EventSourceMapping("OfferedAndAnsweredRematches", {
      ...announcementDelivery,
      eventSourceArn: rematchesTable.nodes.table.streamArn,
      functionName: announceRematches.name,
    });

    const deliveredEvents = new sst.aws.Queue("DeliveredEvents", {
      transform: {
        queue: { messageRetentionSeconds: DELIVERED_EVENT_RETENTION_SECONDS },
      },
    });
    eventBus.subscribeQueue("DeliveryTest", deliveredEvents, {
      pattern: { source: [EVENT_SOURCE] },
    });

    const published = {
      "api-url": api.url,
      "event-bus-arn": eventBus.arn,
      "user-pool-id": userPool.id,
      "test-client-id": testClient.id,
      "web-client-id": webClient.id,
    };
    for (const [name, value] of Object.entries(published)) {
      new aws.ssm.Parameter(`Published-${name}`, {
        name: `/go-game/${$app.stage}/players/${name}`,
        type: "String",
        value,
      });
    }

    return {
      deliveredEventsUrl: deliveredEvents.url,
    };
  },
});
