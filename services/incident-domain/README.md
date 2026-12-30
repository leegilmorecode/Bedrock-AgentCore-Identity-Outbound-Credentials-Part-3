# Incident management

**Owner:** Control team

|                |                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------- |
| API            | `POST /incidents/record`, Cognito token with the `incident/invoke` scope                                      |
| Agent tool     | `recordIncident`, served by the gateway as `incident___recordIncident`                                        |
| Store          | A DynamoDB table with one item per incident. This is the railway's incident record, not the desk's event log. |
| Infrastructure | `infra/domains/incident-domain`, with a nested stack for the data and one for the API                         |

`src/contract.ts` is the published contract. It validates each request and generates the OpenAPI document the gateway reads, so its descriptions are what the model sees. Other teams use the API, never this code, function or store.
