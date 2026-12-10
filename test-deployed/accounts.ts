import { randomUUID } from "node:crypto";
import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminInitiateAuthCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";

const cognito = new CognitoIdentityProviderClient();

export interface SignedInAccount {
  username: string;
  identityToken: string;
  accessToken: string;
}

export class TemporaryAccounts {
  readonly #userPoolId: string;
  readonly #clientId: string;
  readonly #usernames: string[] = [];

  constructor(userPoolId: string, clientId: string) {
    this.#userPoolId = userPoolId;
    this.#clientId = clientId;
  }

  async create(): Promise<SignedInAccount> {
    const username = `${randomUUID()}@example.com`;
    const password = `Aa1!${randomUUID()}`;
    const account = { UserPoolId: this.#userPoolId, Username: username };
    await cognito.send(
      new AdminCreateUserCommand({ ...account, MessageAction: "SUPPRESS" }),
    );
    this.#usernames.push(username);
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
    for (const Username of this.#usernames) {
      await cognito.send(
        new AdminDeleteUserCommand({ UserPoolId: this.#userPoolId, Username }),
      );
    }
  }
}
