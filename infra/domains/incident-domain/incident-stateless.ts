import * as path from 'node:path';

import { domainServices } from '@gilmore-rail/shared-domain';
import * as cdk from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type { Construct } from 'constructs';
import { contract } from 'incident-domain/contract';

import {
  DomainApi,
  GatewayApiTarget,
  TeamCredential,
} from '../../app-constructs';
import { getRemovalPolicyFromStage } from '../../utils';
import type { DomainStatelessProps } from '../domain-props';

interface IncidentStatelessProps extends DomainStatelessProps {
  table: dynamodb.ITableV2;
}

const servicePath = path.join(__dirname, '../../../services/incident-domain');

// owned by the Control team: their credential, their api, and its place on the gateway
export class IncidentStatelessStack extends cdk.NestedStack {
  public readonly apiUrl: string;

  constructor(scope: Construct, id: string, props: IncidentStatelessProps) {
    super(scope, id, props);

    const { stage, logLevel, gateway, tokenIssuer, table } = props;

    const { credential } = new TeamCredential(this, 'IncidentCredential', {
      issuer: tokenIssuer,
      team: domainServices.incident.target,
      name: `gilmore-rail-incident-${stage}`,
    });

    const api = new DomainApi(this, 'IncidentApi', {
      name: `gilmore-rail-incident-${stage}`,
      contract,
      handlers: {
        recordIncident: path.join(
          servicePath,
          'src/adapters/primary/record-incident/record-incident.adapter.ts',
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
      table.grantWriteData(handler);
    }

    new GatewayApiTarget(this, 'IncidentGatewayTarget', {
      gateway,
      targetName: domainServices.incident.target,
      contract,
      api,
      credential,
    });

    this.apiUrl = api.serverUrl;
  }
}
