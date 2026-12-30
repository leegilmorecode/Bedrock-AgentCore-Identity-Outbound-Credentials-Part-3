import * as cdk from 'aws-cdk-lib';
import type { Construct } from 'constructs';

import type { DomainStackProps } from '../domain-props';
import { FleetStatefulStack } from './fleet-stateful';
import { FleetStatelessStack } from './fleet-stateless';

// everything the Fleet team deploys. it depends on the platform team's gateway, and on no other team
export class FleetDomainStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: DomainStackProps) {
    super(scope, id, props);

    const {
      shared: { stage, logLevel },
      gateway,
      tokenIssuer,
    } = props;

    const { table } = new FleetStatefulStack(this, 'Data', { stage });
    const { apiUrl } = new FleetStatelessStack(this, 'Api', {
      stage,
      logLevel,
      gateway,
      tokenIssuer,
      table,
    });

    new cdk.CfnOutput(this, 'FleetApiUrl', {
      description: "The fleet api (only accepts its own team's token)",
      value: apiUrl,
    });
  }
}
