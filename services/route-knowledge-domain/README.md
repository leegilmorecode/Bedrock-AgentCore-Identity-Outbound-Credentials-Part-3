# Route knowledge

**Owner:** Network Operations team

|                |                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| API            | `POST /route-knowledge/search`, Cognito token with the `route-knowledge/invoke` scope                   |
| Agent tool     | `searchRouteKnowledge`, served by the gateway as `route-knowledge___searchRouteKnowledge`               |
| Store          | An Amazon Bedrock Knowledge Base over the files in `documents/`, with the vectors in Amazon S3 Vectors. |
| Infrastructure | `infra/domains/route-knowledge-domain`, with a nested stack for the data and one for the API            |

`src/contract.ts` is the published contract. It validates each request and generates the OpenAPI document the gateway reads, so its descriptions are what the model sees. Other teams use the API, never this code, function or store.

To change what the agent can find, add or edit a file in `documents/`, with a `.metadata.json` file next to it, and deploy. A line that starts with `Internal:` is searchable by the team but is removed from every answer.
