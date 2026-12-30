#!/usr/bin/env node

import { existsSync } from 'node:fs';
import * as path from 'node:path';

import * as cdk from 'aws-cdk-lib';

import { getEnvironmentConfig } from '../app-config';
import {
  FleetDomainStack,
  IncidentDomainStack,
  RouteKnowledgeDomainStack,
  TimetableDomainStack,
} from '../domains';
import { PlatformGatewayStack } from '../gateway/gateway';
import { DisruptionDeskStatefulStack } from '../stateful/stateful';
import { DisruptionDeskStatelessStack } from '../stateless/stateless';
import { getStage } from '../utils';

const stage = getStage(process.env.STAGE as string);
if (!stage) {
  throw new Error('STAGE must be set (i.e. STAGE=develop)');
}

const consolePath = path.join(__dirname, '../../console/dist');
if (!existsSync(consolePath)) {
  throw new Error('Build the console first: pnpm build:console');
}

const appConfig = getEnvironmentConfig(stage);

const app = new cdk.App();

const statefulStack = new DisruptionDeskStatefulStack(
  app,
  `DisruptionDeskStatefulStack${stage}`,
  {
    env: appConfig.env,
    stateful: appConfig.stateful,
    shared: appConfig.shared,
    stackName: `gilmore-rail-desk-${stage}-stateful`,
  },
);

// the platform team's gateway, and the user pool that issues the teams' tokens
const gatewayStack = new PlatformGatewayStack(
  app,
  `PlatformGatewayStack${stage}`,
  {
    env: appConfig.env,
    shared: appConfig.shared,
    stackName: `gilmore-rail-gateway-${stage}`,
  },
);

// one stack per domain team, so each can deploy, or fail to, without the others
const domainStacks = [
  { DomainStack: TimetableDomainStack, id: 'Timetable', name: 'timetable' },
  { DomainStack: FleetDomainStack, id: 'Fleet', name: 'fleet' },
  { DomainStack: IncidentDomainStack, id: 'Incident', name: 'incident' },
  {
    DomainStack: RouteKnowledgeDomainStack,
    id: 'RouteKnowledge',
    name: 'route-knowledge',
  },
].map(
  ({ DomainStack, id, name }) =>
    new DomainStack(app, `${id}DomainStack${stage}`, {
      env: appConfig.env,
      shared: appConfig.shared,
      gateway: gatewayStack.gateway,
      tokenIssuer: gatewayStack.tokenIssuer,
      stackName: `gilmore-rail-${name}-${stage}`,
    }),
);

const deskStatelessStack = new DisruptionDeskStatelessStack(
  app,
  `DisruptionDeskStatelessStack${stage}`,
  {
    env: appConfig.env,
    stateless: appConfig.stateless,
    stateful: appConfig.stateful,
    shared: appConfig.shared,
    table: statefulStack.table,
    gateway: gatewayStack.gateway,
    consolePath,
    stackName: `gilmore-rail-desk-${stage}-stateless`,
  },
);
// the agent only has the gateway's tools, so in a full deploy they go first
for (const domainStack of domainStacks) {
  deskStatelessStack.addStackDependency(domainStack);
}
