import * as cdk from 'aws-cdk-lib';
import * as agentcore from 'aws-cdk-lib/aws-bedrockagentcore';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';

import type { TokenIssuerReference } from '../token-issuer';

interface TeamCredentialProps {
  issuer: TokenIssuerReference;
  // the resource server, so the scope is <team>/invoke, i.e. timetable/invoke
  team: string;
  // used to name the app client and credential provider, i.e. gilmore-rail-timetable-develop
  name: string;
}

export interface TeamCredentialReference {
  // the one scope the team's api accepts, and the only one its app client can ask for
  scope: string;
  providerArn: string;
  // the secret agentcore identity keeps the client secret in
  secretArn: string;
}

const SCOPE_NAME = 'invoke';

// one domain team's oauth credential: a scope on the platform team's user pool, an app client that can
// only ask for that scope, and an agentcore identity credential provider that holds the client secret
export class TeamCredential extends Construct {
  public readonly credential: TeamCredentialReference;

  constructor(scope: Construct, id: string, props: TeamCredentialProps) {
    super(scope, id);

    const { issuer, team, name } = props;
    const stack = cdk.Stack.of(this);

    const invoke = new cognito.ResourceServerScope({
      scopeName: SCOPE_NAME,
      scopeDescription: `Call the ${team} API`,
    });
    const resourceServer = new cognito.UserPoolResourceServer(
      this,
      `${id}ResourceServer`,
      {
        userPool: issuer.userPool,
        identifier: team,
        userPoolResourceServerName: team,
        scopes: [invoke],
      },
    );

    const client = new cognito.UserPoolClient(this, `${id}Client`, {
      userPool: issuer.userPool,
      userPoolClientName: name,
      generateSecret: true,
      // client credentials only: a machine asks for a token, and no user ever signs in
      oAuth: {
        flows: { clientCredentials: true },
        scopes: [cognito.OAuthScope.resourceServer(resourceServer, invoke)],
      },
      // cognito's default of an hour. shorter is safer, as a token keeps working until it expires,
      // but the gateway then buys more of them
      accessTokenValidity: cdk.Duration.hours(1),
    });

    // passed by reference, so the secret never appears in the template. the l2's userPoolClientSecret
    // would add a custom resource to read it
    const clientSecret = cdk.SecretValue.resourceAttribute(
      (client.node.defaultChild as cognito.CfnUserPoolClient).attrClientSecret,
    );

    const provider = agentcore.OAuth2CredentialProvider.usingCognito(
      this,
      `${id}Provider`,
      {
        oAuth2CredentialProviderName: name,
        clientId: client.userPoolClientId,
        clientSecret,
        issuer: issuer.issuerUrl,
        authorizationEndpoint: `${issuer.domainUrl}/oauth2/authorize`,
        tokenEndpoint: `${issuer.domainUrl}/oauth2/token`,
      },
    );

    this.credential = {
      scope: `${team}/${SCOPE_NAME}`,
      providerArn: provider.credentialProviderArn,
      // agentcore identity names the secret after the provider, and secrets manager adds a suffix
      secretArn: stack.formatArn({
        service: 'secretsmanager',
        resource: 'secret',
        resourceName: `bedrock-agentcore-identity!default/oauth2/${name}-*`,
        arnFormat: cdk.ArnFormat.COLON_RESOURCE_NAME,
      }),
    };
  }
}
