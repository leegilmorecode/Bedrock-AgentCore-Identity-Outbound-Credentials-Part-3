import * as path from 'node:path';

import { domainServices } from '@gilmore-rail/shared-domain';
import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type { Construct } from 'constructs';
import { contract } from 'timetable-domain/contract';

import {
  DomainApi,
  GatewayApiTarget,
  TeamCredential,
} from '../../app-constructs';
import { getRemovalPolicyFromStage } from '../../utils';
import type { DomainStatelessProps } from '../domain-props';

interface TimetableStatelessProps extends DomainStatelessProps {
  table: dynamodb.ITableV2;
}

const servicePath = path.join(__dirname, '../../../services/timetable-domain');

// owned by the Timetable team: their credential, their api, and its place on the gateway
export class TimetableStatelessStack extends cdk.NestedStack {
  public readonly apiUrl: string;

  constructor(scope: Construct, id: string, props: TimetableStatelessProps) {
    super(scope, id, props);

    const { stage, logLevel, gateway, tokenIssuer, table } = props;

    const { credential } = new TeamCredential(this, 'TimetableCredential', {
      issuer: tokenIssuer,
      team: domainServices.timetable.target,
      name: `gilmore-rail-timetable-${stage}`,
    });

    const api = new DomainApi(this, 'TimetableApi', {
      name: `gilmore-rail-timetable-${stage}`,
      contract,
      handlers: {
        findAffectedServices: path.join(
          servicePath,
          'src/adapters/primary/find-affected-services/find-affected-services.adapter.ts',
        ),
      },
      environment: { TABLE_NAME: table.tableName },
      authorization: {
        userPool: tokenIssuer.userPool,
        scope: credential.scope,
      },
      logLevel,
      removalPolicy: getRemovalPolicyFromStage(stage),
    });
    for (const handler of api.functions) {
      table.grantReadData(handler);
    }

    new GatewayApiTarget(this, 'TimetableGatewayTarget', {
      gateway,
      targetName: domainServices.timetable.target,
      contract,
      api,
      credential,
    });

    this.apiUrl = api.serverUrl;
  }
}
