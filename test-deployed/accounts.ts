import { randomUUID } from "node:crypto";
import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminInitiateAuthCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";
import { deleteRecordsOf } from "./test-records.ts";

const cognito = new CognitoIdentityProviderClient();

interface TemporaryAccount {
  username: string;
  cognitoUserId: string;
}

export interface SignedInAccount {
  username: string;
  identityToken: string;
  accessToken: string;
}

export class TemporaryAccounts {
  readonly #userPoolId: string;
  readonly #clientId: string;
  readonly #accounts: TemporaryAccount[] = [];

  constructor(userPoolId: string, clientId: string) {
    this.#userPoolId = userPoolId;
    this.#clientId = clientId;
  }

  async create(): Promise<SignedInAccount> {
    const username = `${randomUUID()}@example.com`;
    const password = `Aa1!${randomUUID()}`;
    const account = { UserPoolId: this.#userPoolId, Username: username };
    const { User } = await cognito.send(
      new AdminCreateUserCommand({ ...account, MessageAction: "SUPPRESS" }),
    );
    const cognitoUserId = User?.Username;
    if (!cognitoUserId) throw new Error("Cognito created no account");
    this.#accounts.push({ username, cognitoUserId });
    await cognito.send(
      new AdminSetUserPasswordCommand({
        ...account,
        Password: password,
        Permanent: true,
      }),
    );
    const { AuthenticationResult } = await cognito.send(
      new AdminInitiateAuthCommand({
        UserPoolId: this.#userPoolId,
        ClientId: this.#clientId,
        AuthFlow: "ADMIN_USER_PASSWORD_AUTH",
        AuthParameters: { USERNAME: username, PASSWORD: password },
      }),
    );
    const { IdToken, AccessToken } = AuthenticationResult ?? {};
    if (!IdToken || !AccessToken) throw new Error("Cognito issued no tokens");
    return { username, identityToken: IdToken, accessToken: AccessToken };
  }

  async deleteAll(): Promise<void> {
    for (const { username, cognitoUserId } of this.#accounts) {
      await cognito.send(
        new AdminDeleteUserCommand({
          UserPoolId: this.#userPoolId,
          Username: username,
        }),
      );
      await deleteRecordsOf(cognitoUserId);
    }
  }
}
