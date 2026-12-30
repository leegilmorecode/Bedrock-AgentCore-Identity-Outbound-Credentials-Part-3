import * as cdk from 'aws-cdk-lib';
import type { Construct } from 'constructs';

import type { DomainStackProps } from '../domain-props';
import { IncidentStatefulStack } from './incident-stateful';
import { IncidentStatelessStack } from './incident-stateless';

// everything the Control team deploys. it depends on the platform team's gateway, and on no other team
export class IncidentDomainStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: DomainStackProps) {
    super(scope, id, props);

    const {
      shared: { stage, logLevel },
      gateway,
      tokenIssuer,
    } = props;

    const { table } = new IncidentStatefulStack(this, 'Data', { stage });
    const { apiUrl } = new IncidentStatelessStack(this, 'Api', {
      stage,
      logLevel,
      gateway,
      tokenIssuer,
      table,
    });

    new cdk.CfnOutput(this, 'IncidentApiUrl', {
      description: "The incident api (only accepts its own team's token)",
      value: apiUrl,
    });
  }
}
