# Fleet management

**Owner:** Fleet team

|                |                                                                                    |
| -------------- | ---------------------------------------------------------------------------------- |
| API            | `POST /units/available-near`, Cognito token with the `fleet/invoke` scope          |
| Agent tool     | `findAvailableUnits`, served by the gateway as `fleet___findAvailableUnits`        |
| Store          | A DynamoDB table with one item per unit, seeded from `src/seed/fleet.json`.        |
| Infrastructure | `infra/domains/fleet-domain`, with a nested stack for the data and one for the API |

`src/contract.ts` is the published contract. It validates each request and generates the OpenAPI document the gateway reads, so its descriptions are what the model sees. Other teams use the API, never this code, function or store.
