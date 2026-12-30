import type { ToolName } from '../desk-event';

export interface DomainService {
  // the gateway target name, which the gateway puts in front of every tool name
  target: string;
  name: string;
  team: string;
  tool: ToolName;
}

// the four teams that publish an api to the gateway, and the tool each one serves
export const domainServices = {
  timetable: {
    target: 'timetable',
    name: 'Timetable',
    team: 'Timetable team',
    tool: 'findAffectedServices',
  },
  fleet: {
    target: 'fleet',
    name: 'Fleet management',
    team: 'Fleet team',
    tool: 'findAvailableUnits',
  },
  incident: {
    target: 'incident',
    name: 'Incident management',
    team: 'Control team',
    tool: 'recordIncident',
  },
  routeKnowledge: {
    target: 'route-knowledge',
    name: 'Route knowledge',
    team: 'Network Operations team',
    tool: 'searchRouteKnowledge',
  },
} as const satisfies Record<string, DomainService>;

const SEPARATOR = '___';

// agentcore gateway lists a tool as <target>___<operationId>, i.e. timetable___findAffectedServices
export const toGatewayToolName = ({
  target,
  tool,
}: Pick<DomainService, 'target' | 'tool'>): string =>
  `${target}${SEPARATOR}${tool}`;

const toolsByGatewayName = new Map<string, ToolName>(
  Object.values(domainServices).map((service) => [
    toGatewayToolName(service),
    service.tool,
  ]),
);

// undefined for anything that is not one of the four teams' tools
export const fromGatewayToolName = (name: string): ToolName | undefined =>
  toolsByGatewayName.get(name);
