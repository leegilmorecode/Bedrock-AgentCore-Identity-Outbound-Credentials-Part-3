# Timetable

**Owner:** Timetable team

|                |                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------ |
| API            | `POST /services/affected-by-blockage`, Cognito token with the `timetable/invoke` scope     |
| Agent tool     | `findAffectedServices`, served by the gateway as `timetable___findAffectedServices`        |
| Store          | A DynamoDB table with one item per service pattern, seeded from `src/seed/timetable.json`. |
| Infrastructure | `infra/domains/timetable-domain`, with a nested stack for the data and one for the API     |

`src/contract.ts` is the published contract. It validates each request and generates the OpenAPI document the gateway reads, so its descriptions are what the model sees. Other teams use the API, never this code, function or store.
