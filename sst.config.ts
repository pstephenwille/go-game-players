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
/** Leaves time to save an event before the stream deletes it after 24 hours (domain ADR 0021). */
const LONGEST_GAME_START_RETRY_SECONDS = 20 * 60 * 60;
const LONGEST_REMATCH_RETRY_SECONDS = 15 * 60;
const MINUTES_BEFORE_A_WAITING_START_IS_REPORTED = 15;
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

    const failedEvents = new sst.aws.Bucket("FailedEvents", {
      lifecycle: [{ expiresIn: "14 days" }],
    });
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
      destinationConfig: { onFailure: { destinationArn: failedEvents.arn } },
    };
    const announceGames = new sst.aws.Function("AnnounceGames", {
      ...FUNCTION_DEFAULTS,
      handler: "src/lambda/announce-game-start.handler",
      environment: announcerEnvironment,
      permissions: announceChangesTo(challengesTable),
    });
    const acceptedChallenges = new aws.lambda.EventSourceMapping(
      "AcceptedChallenges",
      {
        ...announcementDelivery,
        eventSourceArn: challengesTable.nodes.table.streamArn,
        functionName: announceGames.name,
        maximumRecordAgeInSeconds: LONGEST_GAME_START_RETRY_SECONDS,
      },
    );
    const announceRematches = new sst.aws.Function("AnnounceRematches", {
      ...FUNCTION_DEFAULTS,
      handler: "src/lambda/announce-rematch.handler",
      environment: announcerEnvironment,
      permissions: announceChangesTo(rematchesTable),
    });
    const answeredRematches = new aws.lambda.EventSourceMapping(
      "OfferedAndAnsweredRematches",
      {
        ...announcementDelivery,
        eventSourceArn: rematchesTable.nodes.table.streamArn,
        functionName: announceRematches.name,
        maximumRecordAgeInSeconds: LONGEST_REMATCH_RETRY_SECONDS,
      },
    );

    /** infra/aws-account/subscribe-to-alarms.sh adds the owner's address, which must stay out of this public repo. */
    const alarms = new aws.sns.Topic("Alarms", {
      name: `${$app.name}-${$app.stage}-Alarms`,
    });
    const alarmsAcceptNotices = new aws.sns.TopicPolicy("AlarmsAcceptNotices", {
      arn: alarms.arn,
      policy: $jsonStringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: {
              Service: ["cloudwatch.amazonaws.com", "events.amazonaws.com"],
            },
            Action: "sns:Publish",
            Resource: alarms.arn,
          },
        ],
      }),
    });
    new aws.cloudwatch.MetricAlarm("GameStartsWaiting", {
      name: `${$app.name}-${$app.stage}-GameStartsWaiting`,
      alarmDescription: `Players has failed to announce a Game for ${MINUTES_BEFORE_A_WAITING_START_IS_REPORTED} minutes, so Gameplay can't create it. It is tried again until 20 hours after its Challenge was accepted.`,
      namespace: "AWS/Lambda",
      metricName: "IteratorAge",
      dimensions: { FunctionName: announceGames.name },
      statistic: "Maximum",
      period: 5 * 60,
      evaluationPeriods: 1,
      comparisonOperator: "GreaterThanOrEqualToThreshold",
      threshold: MINUTES_BEFORE_A_WAITING_START_IS_REPORTED * 60 * 1000,
      treatMissingData: "notBreaching",
      alarmActions: [alarms.arn],
    });

    new aws.s3.BucketNotification("FailedEventsAreReported", {
      bucket: failedEvents.name,
      eventbridge: true,
    });
    const finalNotices = [
      {
        name: "GameStartFailed",
        source: acceptedChallenges,
        notice:
          "Final notice: Players couldn't announce a Game within 20 hours, so it was called off. Nothing has to be resent.",
      },
      {
        name: "RematchEventFailed",
        source: answeredRematches,
        notice:
          "Players couldn't announce what happened to a Rematch, so a Player missed a Notification. No Game is affected.",
      },
    ];
    for (const { name, source, notice } of finalNotices) {
      const eventSaved = new aws.cloudwatch.EventRule(name, {
        name: `${$app.name}-${$app.stage}-${name}`,
        eventPattern: $jsonStringify({
          source: ["aws.s3"],
          "detail-type": ["Object Created"],
          detail: {
            bucket: { name: [failedEvents.name] },
            object: {
              key: [{ prefix: $interpolate`aws/lambda/${source.uuid}/` }],
            },
          },
        }),
      });
      new aws.cloudwatch.EventTarget(
        `${name}Notice`,
        {
          rule: eventSaved.name,
          arn: alarms.arn,
          inputTransformer: {
            inputPaths: {
              bucket: "$.detail.bucket.name",
              key: "$.detail.object.key",
            },
            inputTemplate: JSON.stringify(
              `${notice} To find the cause, its event is kept for 14 days in the bucket <bucket>, under <key>`,
            ),
          },
        },
        { dependsOn: [alarmsAcceptNotices] },
      );
    }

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
