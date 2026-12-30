import type { NestedStackProps, StackProps } from 'aws-cdk-lib';

import type { LogLevel } from '../app-config';
import type { GatewayReference, TokenIssuerReference } from '../app-constructs';
import type { Stage } from '../types';

export interface DomainStackProps extends StackProps {
  shared: {
    stage: Stage | string;
    logLevel: LogLevel;
  };
  gateway: GatewayReference;
  tokenIssuer: TokenIssuerReference;
}

export interface DomainStatefulProps extends NestedStackProps {
  stage: Stage | string;
}

export interface DomainStatelessProps extends NestedStackProps {
  stage: Stage | string;
  logLevel: LogLevel;
  gateway: GatewayReference;
  tokenIssuer: TokenIssuerReference;
}
