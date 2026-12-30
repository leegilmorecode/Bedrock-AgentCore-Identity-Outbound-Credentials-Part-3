import * as path from 'node:path';

import type { ApiContract } from '@gilmore-rail/domain-api-kit/contract';
import * as cdk from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import type * as cognito from 'aws-cdk-lib/aws-cognito';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import * as esbuild from 'esbuild';

import type { LogLevel } from '../../app-config';

interface DomainApiProps {
  // used to name the api and its functions, i.e. gilmore-rail-timetable-develop
  name: string;
  contract: ApiContract;
  // the typescript handler for each operationId in the contract
  handlers: Record<string, string>;
  environment: Record<string, string>;
  // only a token from this user pool, with this scope, gets in
  authorization: {
    userPool: cognito.IUserPool;
    scope: string;
  };
  logLevel: LogLevel;
  removalPolicy: cdk.RemovalPolicy;
}

const STAGE_NAME = 'v1';

// one domain team's published api: a route and a function for each operation in its contract
export class DomainApi extends Construct {
  public readonly functions: lambda.Function[];
  public readonly serverUrl: string;

  constructor(scope: Construct, id: string, props: DomainApiProps) {
    super(scope, id);

    const {
      name,
      contract,
      handlers,
      environment,
      authorization,
      logLevel,
      removalPolicy,
    } = props;

    const authorizer = new apigateway.CognitoUserPoolsAuthorizer(
      this,
      `${id}Authorizer`,
      {
        authorizerName: name,
        cognitoUserPools: [authorization.userPool],
      },
    );

    const api = new apigateway.RestApi(this, `${id}RestApi`, {
      restApiName: name,
      description: contract.description,
      endpointTypes: [apigateway.EndpointType.REGIONAL],
      defaultMethodOptions: {
        // an access token from the team's own app client. the scope matters: without one, api gateway
        // expects an identity token, which a machine to machine client never has
        authorizationType: apigateway.AuthorizationType.COGNITO,
        authorizer,
        authorizationScopes: [authorization.scope],
      },
      deployOptions: {
        stageName: STAGE_NAME,
        tracingEnabled: true,
        throttlingRateLimit: 20,
        throttlingBurstLimit: 40,
      },
    });

    this.functions = contract.operations.map(({ operationId, path: route }) => {
      const entry = handlers[operationId];
      if (!entry) throw new Error(`No handler for ${operationId}`);

      const functionName = `${name}-${path.basename(entry, '.adapter.ts')}`;
      const handler = new lambda.Function(this, `${operationId}Function`, {
        functionName,
        description: `${contract.title}: ${operationId}`,
        runtime: lambda.Runtime.NODEJS_24_X,
        architecture: lambda.Architecture.ARM_64,
        handler: 'index.handler',
        memorySize: 512,
        timeout: cdk.Duration.seconds(15),
        tracing: lambda.Tracing.ACTIVE,
        logGroup: new logs.LogGroup(this, `${operationId}LogGroup`, {
          retention: logs.RetentionDays.ONE_WEEK,
          removalPolicy,
        }),
        environment: {
          NODE_OPTIONS: '--enable-source-maps',
          POWERTOOLS_SERVICE_NAME: name,
          POWERTOOLS_METRICS_NAMESPACE: 'GilmoreRail',
          POWERTOOLS_LOG_LEVEL: logLevel,
          ...environment,
        },
        code: lambda.Code.fromAsset(path.dirname(entry), {
          assetHashType: cdk.AssetHashType.OUTPUT,
          bundling: {
            image: cdk.DockerImage.fromRegistry(
              'public.ecr.aws/docker/library/node:24',
            ),
            local: {
              tryBundle(outputDir: string): boolean {
                esbuild.buildSync({
                  entryPoints: [entry],
                  outfile: path.join(outputDir, 'index.js'),
                  bundle: true,
                  platform: 'node',
                  target: 'node24',
                  format: 'cjs',
                  minify: true,
                  sourcemap: true,
                  sourcesContent: false,
                  legalComments: 'none',
                  logLevel: 'warning',
                });
                return true;
              },
            },
          },
        }),
      });

      api.root
        .resourceForPath(route)
        .addMethod('POST', new apigateway.LambdaIntegration(handler));
      return handler;
    });

    const { region, urlSuffix } = cdk.Stack.of(this);
    this.serverUrl = `https://${api.restApiId}.execute-api.${region}.${urlSuffix}/${STAGE_NAME}`;
  }
}
