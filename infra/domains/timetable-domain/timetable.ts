import * as cdk from 'aws-cdk-lib';
import type { Construct } from 'constructs';

import type { DomainStackProps } from '../domain-props';
import { TimetableStatefulStack } from './timetable-stateful';
import { TimetableStatelessStack } from './timetable-stateless';

// everything the Timetable team deploys. it depends on the platform team's gateway, and on no other team
export class TimetableDomainStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: DomainStackProps) {
    super(scope, id, props);

    const {
      shared: { stage, logLevel },
      gateway,
      tokenIssuer,
    } = props;

    const { table } = new TimetableStatefulStack(this, 'Data', { stage });
    const { apiUrl } = new TimetableStatelessStack(this, 'Api', {
      stage,
      logLevel,
      gateway,
      tokenIssuer,
      table,
    });

    new cdk.CfnOutput(this, 'TimetableApiUrl', {
      description: "The timetable api (only accepts its own team's token)",
      value: apiUrl,
    });
  }
}
