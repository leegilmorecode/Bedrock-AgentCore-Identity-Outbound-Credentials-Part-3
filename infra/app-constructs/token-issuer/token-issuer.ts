import { createHash } from 'node:crypto';

import * as cdk from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';

interface TokenIssuerProps {
  // used to name the user pool and its domain, i.e. gilmore-rail-develop
  name: string;
  removalPolicy: cdk.RemovalPolicy;
}

export interface TokenIssuerReference {
  userPool: cognito.IUserPool;
  // where an app client asks for a token, i.e. https://<prefix>.auth.eu-west-1.amazoncognito.com
  domainUrl: string;
  // the iss claim in every token the pool issues
  issuerUrl: string;
}

// one cognito user pool that issues machine to machine tokens. it holds no users: each domain team adds
// its own scope and app client, and only the gateway ever asks for a token
export class TokenIssuer extends Construct {
  public readonly issuer: TokenIssuerReference;

  constructor(scope: Construct, id: string, props: TokenIssuerProps) {
    super(scope, id);

    const { name, removalPolicy } = props;
    const { account, region } = cdk.Stack.of(this);

    if (cdk.Token.isUnresolved(account)) {
      throw new Error('TokenIssuer needs a stack with an explicit account');
    }

    const userPool = new cognito.UserPool(this, `${id}UserPool`, {
      userPoolName: name,
      selfSignUpEnabled: false,
      removalPolicy,
    });

    // a domain prefix is unique across every aws account in the region, so a short hash of the account
    // makes it unique without putting the account id in a public url
    const suffix = createHash('sha256')
      .update(`${account}-${region}`)
      .digest('hex')
      .slice(0, 8);
    const domain = userPool.addDomain(`${id}Domain`, {
      cognitoDomain: { domainPrefix: `${name}-${suffix}`.toLowerCase() },
    });

    this.issuer = {
      userPool,
      domainUrl: domain.baseUrl(),
      issuerUrl: userPool.userPoolProviderUrl,
    };
  }
}
