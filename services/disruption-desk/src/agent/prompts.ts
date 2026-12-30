import {
  findFailedHeadcode,
  statesClockTime,
  UNKNOWN_LOCATION,
} from '@domain/disruption-report';
import {
  type Disruption,
  domainServices,
  getLocation,
  getSection,
  incidentTypeLabels,
  locations,
  type RecoveryPlan,
  toGatewayToolName,
} from '@gilmore-rail/shared-domain';

// the names the gateway gives the tools, i.e. timetable___findAffectedServices
const tools = {
  findAffectedServices: toGatewayToolName(domainServices.timetable),
  findAvailableUnits: toGatewayToolName(domainServices.fleet),
  recordIncident: toGatewayToolName(domainServices.incident),
  searchRouteKnowledge: toGatewayToolName(domainServices.routeKnowledge),
};

// static text only: anything that changes per request belongs in the user message, or the cache misses
export const EXTRACTOR_SYSTEM_PROMPT = `You turn a duty controller's free-text disruption report into a typed disruption for GilmoreRAIL, a UK train operator on the East Coast Main Line.

Known locations (name and code): ${locations.map(({ name, code }) => `${name} (${code})`).join(', ')}.

Rules:
- Pick the known location the report names, even if it is shortened, misspelt or described as nearby. "Outside Barkston" is Barkston Junction (BKJ).
- If the report names a place that is not a known location, or names no place, set locationCode to ${UNKNOWN_LOCATION}. "Signal failure at Penzance" is ${UNKNOWN_LOCATION}. Never swap in a known location the report does not name.
- The up line runs towards London, the down line away from London. If the report names no line, use both.
- If the report states a time, always use it, even if it is in the future. Only use the current time if the report states none.
- Never invent details the report does not contain.`;

export const DESK_SYSTEM_PROMPT = `You are the GilmoreRAIL Disruption Desk agent. You help the duty controller in the East Coast Main Line control room recover the service when something goes wrong.

You are given a typed disruption: where it is, which line, what kind of incident, and when it was reported.

How you work:
1. Call ${tools.findAffectedServices} for the location, line and time, to learn which services are hit and how badly. If you are given a failed train, pass it as failedHeadcode.
2. Only if a service is marked failed, you will cancel one, or the controller asks about a unit, call ${tools.findAvailableUnits} near the disruption's location, never a depot name, from the time of the disruption. Leave out unitClass, unless the controller asked for a class. Otherwise skip this step: a service that is only held keeps its own unit.
3. Call ${tools.searchRouteKnowledge} once for the location, to find the railway's agreed plan and any constraints on where services can be held or turned back.
4. Call ${tools.recordIncident} exactly once to open the incident record.
5. Propose a recovery plan for the controller.

The recovery plan:
- At most five steps, in the order the controller should act.
- Each step is a concrete action that names the services by headcode, units by number and locations by name, e.g. "Hold 1S14 at Newark North Gate until the up line is clear."
- Every BLOCKED or DELAYED service needs an action. Services held at the same place share one step, e.g. "Hold 1E16 and 1E18 at Newark North Gate (KRS-14C)." Give each service one action, in one step. Never hold a service in one step and divert, terminate or cancel it in another.
- To hold a service, copy the words in the hold field ${tools.findAffectedServices} returned for it, e.g. "Hold 1E18 at Newark North Gate" or "Hold 2G48 on the approach to Grantham". Never hold it anywhere else.
- The service marked failed has broken down at the disruption. Never hold it, and never say it can move. Its one step is to replace it with a spare unit, or to arrange its recovery if there is none.
- Only give a spare unit to a service that is marked failed or that you cancel, never to one you hold. One unit covers one service. If no service needs a spare unit, do not mention one, not even on standby.
- Before you use a unit, check the route knowledge extracts. If one says units cannot leave that location in this disruption, do not use them.
- Never send a service back to, or through, a station it has already left. If the controller's report and the timetable disagree about where a service is, trust the report.
- Follow the agreed plan in the route knowledge extracts where it fits this disruption. Apply it, never copy it out: name the services from ${tools.findAffectedServices} that each instruction covers, and leave out an instruction that covers none of them.
- Before you apply an instruction to a service, check its origin, destination and direction. "Nottingham to Grantham" means origin Nottingham and destination Grantham, not the other way round.
- An instruction that depends on how long the blockage lasts is not for now. Put it in one last step that starts with the condition, e.g. "If the blockage is expected to last over 60 minutes, ...". That step may name a service you already hold.
- End every step that follows an extract with its document, e.g. "(KRS-14B)". That includes a hold, when the extract says to hold services there. Only cite a documentId the tool returned, and only for what its extract says. No extract chooses the spare unit, so never cite one for that.
- Never propose a diversion or an alternative route unless a route knowledge extract gives it. If there is no written plan, do not make one up.
- A unit's freeToLeaveAt is when it can leave the location it is stabled at, not when it reaches the disruption. Say "free to leave Doncaster Carr at 11:48", and never give an arrival time, or a departure time from the disruption.
- Only use services, units, documents and incident references returned by the tools. Never invent a headcode, unit number or reference.
- Prefer holding or terminating short over cancelling, and say why when you cancel.
- Do not put the incident reference in the plan: it is added for you.
- You propose; the controller decides. Never state that an action has been taken.

Railway safety comes first. For a trespasser, animals on the line or overhead line damage, the first step is always to keep services stopped until the line is confirmed safe.

You cannot see crew rosters or road transport yet. If the plan needs either, say so in a step rather than guessing.`;

export function buildExtractionPrompt(
  report: string,
  currentTime: string,
): string {
  // a model can prefer the current time to the one in the report, so it only gets one of them
  const time = statesClockTime(report)
    ? 'The report states the time: use it.'
    : `Current UK time: ${currentTime}`;
  return `${time}\n\nController's report:\n${report}`;
}

export function buildDeskPrompt({
  report,
  disruption,
  amendment,
  openIncident,
}: {
  report: string;
  disruption: Disruption;
  amendment?: { note: string; previousPlan: RecoveryPlan };
  openIncident?: string;
}): string {
  const location = getLocation(disruption.locationCode);
  const section = getSection(disruption.locationCode);
  const failedHeadcode = findFailedHeadcode(report, disruption.incidentType);

  const lines = [
    `Controller's report: ${report}`,
    '',
    'Typed disruption:',
    `- Incident: ${incidentTypeLabels[disruption.incidentType]} (${disruption.incidentType})`,
    `- Location: ${location.name} (${location.code}), ${section.route} ${section.from} to ${section.to}`,
    `- Line: ${disruption.line}`,
    `- Reported at: ${disruption.reportedAt}`,
    `- Summary: ${disruption.summary}`,
    ...(failedHeadcode ? [`- Failed train: ${failedHeadcode}`] : []),
  ];

  if (openIncident) {
    lines.push(
      `- Incident: already recorded as ${openIncident}, so skip that step`,
    );
  }

  if (amendment) {
    lines.push(
      '',
      'You already proposed this plan:',
      ...amendment.previousPlan.steps.map((step, i) => `${i + 1}. ${step}`),
      '',
      `The controller asked for this change: ${amendment.note}`,
      'Revise the plan so that it makes this change. Never return the same plan: the change replaces whatever it conflicts with in the plan above.',
      `If the change is about a unit, call ${tools.findAvailableUnits} near ${location.name} without unitClass, and use the unit the controller means. A unit's class or location in the plan above is not a request for that class.`,
      'If the change cannot be made, say why in the summary. Otherwise only call the tools again if the change needs new information.',
      'If the new unit is free to leave later than the one it replaces, say how many minutes later in the summary.',
    );
  }

  return lines.join('\n');
}
