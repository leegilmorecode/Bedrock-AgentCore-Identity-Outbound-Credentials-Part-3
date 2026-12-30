import { describe, expect, it } from 'vitest';
import {
  domainServices,
  fromGatewayToolName,
  toGatewayToolName,
} from './domain-services';

describe('gateway tool names', () => {
  it('puts the team target in front of the tool, and takes it off again', () => {
    const name = toGatewayToolName(domainServices.routeKnowledge);

    expect(name).toBe('route-knowledge___searchRouteKnowledge');
    expect(fromGatewayToolName(name)).toBe('searchRouteKnowledge');
  });

  it.each([
    'strands_structured_output',
    'findAffectedServices',
    'unknown___findAffectedServices',
  ])('does not treat %s as a desk tool', (name) => {
    expect(fromGatewayToolName(name)).toBeUndefined();
  });
});
