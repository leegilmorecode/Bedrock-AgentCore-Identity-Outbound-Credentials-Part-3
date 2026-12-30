import {
  affectedServicesResultSchema,
  availableUnitsResultSchema,
  getLocation,
  incidentRecordSchema,
  routeKnowledgeResultSchema,
  type ToolName,
} from '@gilmore-rail/shared-domain';

export function describeToolResult(tool: ToolName, result: unknown): string {
  switch (tool) {
    case 'findAffectedServices': {
      const { services, totalMatched } =
        affectedServicesResultSchema.parse(result);
      return `Timetable team, through the gateway. ${services.length} of ${totalMatched} services returned.`;
    }
    case 'findAvailableUnits': {
      const { units, near } = availableUnitsResultSchema.parse(result);
      return `Fleet team, through the gateway. ${units.length} ${units.length === 1 ? 'unit' : 'units'} within reach of ${near}.`;
    }
    case 'recordIncident': {
      const { reference, line, locationCode } =
        incidentRecordSchema.parse(result);
      return `Control team, through the gateway. Incident ${reference} opened against ${line === 'both' ? 'both lines' : `the ${line} line`} at ${getLocation(locationCode).name}.`;
    }
    case 'searchRouteKnowledge': {
      const { extracts } = routeKnowledgeResultSchema.parse(result);
      return extracts.length
        ? `Network Operations team, through the gateway. Found ${extracts.map(({ documentId, title }) => `${documentId} (${title})`).join(', ')}.`
        : 'Network Operations team, through the gateway. No written plan for this location.';
    }
  }
}
