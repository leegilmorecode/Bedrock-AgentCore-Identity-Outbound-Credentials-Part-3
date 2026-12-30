import * as path from 'node:path';

import { domainServices } from '@gilmore-rail/shared-domain';
import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type { Construct } from 'constructs';
import { contract } from 'fleet-domain/contract';

import {
  DomainApi,
  GatewayApiTarget,
  TeamCredential,
} from '../../app-constructs';
import { getRemovalPolicyFromStage } from '../../utils';
import type { DomainStatelessProps } from '../domain-props';

interface FleetStatelessProps extends DomainStatelessProps {
  table: dynamodb.ITableV2;
}

const servicePath = path.join(__dirname, '../../../services/fleet-domain');

// owned by the Fleet team: their credential, their api, and its place on the gateway
export class FleetStatelessStack extends cdk.NestedStack {
  public readonly apiUrl: string;

  constructor(scope: Construct, id: string, props: FleetStatelessProps) {
    super(scope, id, props);

    const { stage, logLevel, gateway, tokenIssuer, table } = props;

    const { credential } = new TeamCredential(this, 'FleetCredential', {
      issuer: tokenIssuer,
      team: domainServices.fleet.target,
      name: `gilmore-rail-fleet-${stage}`,
    });

    const api = new DomainApi(this, 'FleetApi', {
      name: `gilmore-rail-fleet-${stage}`,
      contract,
      handlers: {
        findAvailableUnits: path.join(
          servicePath,
          'src/adapters/primary/find-available-units/find-available-units.adapter.ts',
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

    new GatewayApiTarget(this, 'FleetGatewayTarget', {
      gateway,
      targetName: domainServices.fleet.target,
      contract,
      api,
      credential,
    });

    this.apiUrl = api.serverUrl;
  }
}
