![Bedrock AgentCore Identity: giving each team's API its own outbound credential](./docs/images/cover.png)

# Amazon Bedrock AgentCore Identity: Agent Identity and Outbound Credentials with the AWS CDK - Part 3

In this article, we will cover how to give each team's REST API its own OAuth credential with Amazon Bedrock AgentCore Identity and Amazon Cognito, for a Strands TypeScript agent behind Amazon Bedrock AgentCore Gateway, all built with the AWS CDK. We use our fictitious train operator GilmoreRAIL and its Disruption Desk: a duty controller reports a disruption in plain English, and the agent drafts a recovery plan. In part 2 the gateway called all four teams' APIs with one shared IAM role. Now each team owns a credential, and its API only accepts that team's token.

![image](./docs/images/console.png)

_The deployed console. Each tool call names the team that answered it, and the plan cites the document it followed._

> Note: If you choose to deploy these resources you may be charged for usage.

> Note: This is a learning example. The console and the `/v1` API are not authenticated, so anyone with the CloudFront URL can run the agent and spend model tokens. Remove the stacks when you are done.

You can find the associated article here: https://medium.com/@leejamesgilmore/bedrock-agentcore-identity-agent-identity-and-outbound-credentials-on-aws-7d40db77bab2

This is part 3 of 9 in the GilmoreRAIL series. Previous: [Part 2, Bedrock AgentCore Gateway](https://github.com/leegilmorecode/Bedrock-AgentCore-Gateway-REST-APIs-to-MCP-Tools-Part-2), where the four teams' APIs become MCP tools.

### Architecture

![image](./docs/images/architecture.svg)

```mermaid
flowchart LR
  controller([Duty controller]) --> cf[Amazon CloudFront] --> bff[Lambda Web Function<br/>Desk BFF]
  bff -- "InvokeAgentRuntime" --> agent[AgentCore Runtime<br/>Strands desk agent]
  agent -- "MCP, signed with IAM" --> gw{{AgentCore Gateway}}
  gw -. "a token per team" .-> id[AgentCore Identity] -.-> cognito[Amazon Cognito]
  gw -- "timetable token" --> t[Timetable API] --> tdb[(DynamoDB)]
  gw -- "fleet token" --> f[Fleet API] --> fdb[(DynamoDB)]
  gw -- "incident token" --> i[Incident API] --> idb[(DynamoDB)]
  gw -- "route-knowledge token" --> r[Route Knowledge API] --> kb[(Bedrock<br/>Knowledge Base)]
```

1. The duty controller reports a disruption in the console, a Vite app served from Amazon S3 through Amazon CloudFront. CloudFront routes `/v1/*` to the BFF, an Express 5 app on a Lambda Web Function, which calls the Strands agent on AgentCore Runtime.
2. The agent extracts the location, line, incident type and time from the report. It then connects to the gateway over MCP, signing each request with its IAM role, and lists the tools.
3. For each tool call, the gateway asks AgentCore Identity for the owning team's token. AgentCore Identity gets one from Amazon Cognito with that team's client credentials, and reuses it until it expires.
4. The gateway calls the team's Amazon API Gateway API with the token. The API checks the token has the team's scope, and an AWS Lambda function answers from that team's own store.
5. The agent proposes a recovery plan, and cites the route knowledge documents it used.
6. Each step is streamed back as server-sent events. The BFF stores them in the desk's own DynamoDB event log, so the console can catch up if the page reloads.
7. The controller accepts the plan, or asks for an amendment, which runs the agent again with their note.

The agent, its prompt, its tools, the BFF and the data are the same as in part 2. Each target keeps its name, so the model sees the same tools.

### The domain teams

Each team owns its code, its data, its credential and its place on the gateway. No other team touches its functions, table or knowledge base, only its API.

| Team               | Code                              | Infrastructure                         | Tool                   | Scope                    | Store                  |
| ------------------ | --------------------------------- | -------------------------------------- | ---------------------- | ------------------------ | ---------------------- |
| Timetable          | `services/timetable-domain`       | `infra/domains/timetable-domain`       | `findAffectedServices` | `timetable/invoke`       | DynamoDB               |
| Fleet              | `services/fleet-domain`           | `infra/domains/fleet-domain`           | `findAvailableUnits`   | `fleet/invoke`           | DynamoDB               |
| Control            | `services/incident-domain`        | `infra/domains/incident-domain`        | `recordIncident`       | `incident/invoke`        | DynamoDB               |
| Network Operations | `services/route-knowledge-domain` | `infra/domains/route-knowledge-domain` | `searchRouteKnowledge` | `route-knowledge/invoke` | Bedrock Knowledge Base |
| Platform           |                                   | `infra/gateway`                        |                        |                          |                        |
| Disruption Desk    | `services/disruption-desk`        | `infra/stateful`, `infra/stateless`    |                        |                          | DynamoDB event log     |

Each service has a `src/contract.ts`. It validates every request and generates the OpenAPI document the gateway reads, so its descriptions are what the model sees.

### Inbound and outbound auth

The gateway has two sides, and they are set up separately:

- **Inbound** is who may call the gateway. It is unchanged from part 2: the agent signs its requests with IAM, and its role needs `bedrock-agentcore:InvokeGateway`.
- **Outbound** is how the gateway calls each API. In part 2 every target used the gateway's own IAM role. Now each target uses an OAuth credential provider in AgentCore Identity, with the client credentials flow.

AgentCore Identity keeps each team's client secret in its token vault, so the agent and the gateway's configuration never hold it. The gateway proves who it is with its own workload identity, which AgentCore Identity creates for it, and gets back a token for the team's scope.

### Who owns what

| Owner            | Owns                                                                                                                                   | Infrastructure                |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Platform team    | One Cognito user pool and its domain, which issue the tokens. The gateway role's permission to ask the token vault for a token         | `infra/gateway`               |
| Each domain team | Its scope, app client and credential provider, and the Cognito authorizer on its API. The gateway role's access to that one credential | `infra/domains/<team>-domain` |

The user pool holds no users. A team's app client can only ask for that team's scope, and its API only accepts that scope, so the Fleet team's token is refused by the Timetable API. A team's stack still depends only on the platform team's stack, never on another team's.

The new constructs are `infra/app-constructs/token-issuer`, for the platform team's user pool, and `infra/app-constructs/team-credential`, for each team's scope, app client and credential provider.

### What this fixes, and what it does not

- **Fixed: one role no longer reaches every API.** The gateway's role has no `execute-api:Invoke` at all. Each API only accepts a token with its own team's scope.
- **Fixed: each team can cut off access by itself.** A team can delete its app client or credential provider without asking the platform team.
- **Not fixed: the APIs still cannot tell which agent called.** With client credentials the token belongs to the team's app client, not to the caller, so every caller of the gateway arrives with the same token. Deciding which agent may use which tool is Policy, which part 5 covers.
- **Not fixed: the gateway's role can still fetch all four credentials.** That is by design. Each API is protected from the other teams' tokens, not from the gateway.
- **Revoking is not instant.** Deleting an app client stops new tokens, but a token already issued keeps working until it expires, which is up to an hour by default. A shorter token lifetime narrows that, and means the gateway buys more tokens.
- **There are now secrets to look after.** An IAM role needs no secret. If your APIs are all in one account and all accept IAM, part 2's shared role is a fair choice. A credential for each team is worth it when the APIs belong to different teams or companies, when an API cannot check IAM signatures, or when each team must be able to cut off access by itself.

> Note: The OAuth client secret never appears in the CloudFormation template. The credential provider reads it from the app client by reference, and the tests check that.

### Two things called workload identity

AgentCore Identity, used here, is generally available. It manages credentials for services outside AWS, such as OAuth tokens and API keys, and creates a workload identity for each gateway and runtime automatically.

IAM agent and workload identity is a separate feature, in preview at the time of writing. It identifies an agent on its calls to AWS services, and can only be turned on when a gateway is created, so adopting it later means a new gateway. Nothing in this repo depends on it.

API keys are also supported as an outbound credential, for APIs that use them. This repo does not need one.

### What gets deployed

- **Gateway stack**: the AgentCore Gateway and its role, which can ask the token vault for a token but has no access to any API, and the Cognito user pool and domain that issue the teams' tokens.
- **Timetable, Fleet, Incident and Route Knowledge stacks**: one for each domain team, with a nested stack for the team's data and one for its credential, API, function and gateway target.
- **Desk stateful stack**: the desk's DynamoDB event log.
- **Desk stateless stack**: the agent on AgentCore Runtime, the BFF, the console and its CloudFront distribution, and the cost dashboard, alarm and budget.

Each team can deploy on its own, and a failed deploy only rolls back that team. For example, to deploy only the Fleet team's stack:

```
cd infra && STAGE=develop npx cdk deploy FleetDomainStackdevelop --exclusively
```

In a real organisation each team would usually have its own repo and pipeline too. They share one here so the example is easy to follow.

> Note: If you still have Part 2 deployed, you can deploy this over it. Each target switches to its OAuth credential in place, with the same name and tools. For a short time during the deploy the desk cannot use its tools, while the gateway sends tokens that an API is not yet checking, or the other way round. When we switched a target in place it lasted about 22 seconds. Do not deploy Part 2 again afterwards, or the gateway goes back to the shared role.

### Prerequisites

- Node.js 24 (`nvm use` picks it up from `.nvmrc`).
- pnpm 12.31.0. The repo pins it in `package.json`, and Corepack, which ships with Node.js 24, installs it for you. Run `corepack enable` once, then check with `pnpm --version`. If you switch Node.js versions with nvm, run `corepack enable` again for the new version.
- Docker, running, for deploys, as CDK builds the agent's container image.

### Running locally

You need AWS credentials with access to the model in Amazon Bedrock, and a deployed `develop` environment.

1. Run `pnpm install` in the root of the repo.
2. Run `GATEWAY_URL=<the GatewayUrl output> pnpm dev:agent` to start the agent on `http://127.0.0.1:8080`.
3. Run `TABLE_NAME=gilmore-rail-desk-events-develop pnpm dev:bff` to start the BFF on `http://127.0.0.1:3000`. It calls the local agent rather than AgentCore Runtime.
4. Run `pnpm dev:console` and open the URL it prints.

The local agent calls the deployed gateway, so it gets each team's token in the same way.

### Reporting a disruption

The following cURL command reports a disruption and streams the agent's work back:

```
curl -N -X POST "https://your-cloudfront-domain/v1/disruptions" \
     -H "Content-Type: application/json" \
     -d '{ "report": "Unit failure on the up line at Grantham at 11:00, 1A05 stopped in the platform" }'
```

Calling a team's API directly, without its token, gets a `401`. The team API URLs are in the `TimetableApiUrl`, `FleetApiUrl`, `IncidentApiUrl` and `RouteKnowledgeApiUrl` outputs:

```
curl -i -X POST "<the TimetableApiUrl output>/services/affected-by-blockage" \
     -H "Content-Type: application/json" -d '{}'
```

### Before you deploy: check your model access

The agent uses Amazon Nova 2 Lite on Amazon Bedrock. Check that your account can call it before you deploy, using credentials for that account:

```
aws bedrock-runtime converse --region eu-west-1 \
  --model-id eu.amazon.nova-2-lite-v1:0 \
  --messages '[{"role":"user","content":[{"text":"Say hello"}]}]'
```

If the model replies, you are ready to deploy. If you get an `AccessDeniedException`, check that your credentials allow `bedrock:InvokeModel` and that no organisation policy (SCP) blocks the model or the profile's EU Regions.

> Note: To use a different model, check that your account can call it in the same way, then change `modelId` in `infra/app-config/app-config.ts`. Only set `effort` for Claude models that support it, and use `model-default` for everything else. Third-party models, such as Anthropic's Claude, can also need a use case form and a model agreement on your account.

### Deploying the Solution

To deploy the solution do the following which will deploy the `develop` environment to `eu-west-1`:

1. Run `pnpm install` in the root of the repo (see [Prerequisites](#prerequisites)).
2. In `infra/app-config/app-config.ts` replace the placeholder account ids (i.e. `111111111111` for `develop`) with your own AWS account ids. Ephemeral environments (i.e. `pr-123`) deploy to the `develop` account.
3. The agent calls Amazon Nova 2 Lite through the `eu.amazon.nova-2-lite-v1:0` cross-region inference profile. If your organisation uses a Region-allowlist SCP, it must allow the profile's EU destination Regions.
4. Make sure your AWS credentials are for the `develop` account (i.e. `export AWS_PROFILE=<your-develop-profile>`), and that the account is bootstrapped in `eu-west-1` (`npx cdk bootstrap aws://<account-id>/eu-west-1`).
5. In `infra/app-config/app-config.ts` set `alertEmail` to the email address that should get the cost alerts.
6. Run `pnpm deploy:develop` in the root of the repo, then confirm the subscription email from AWS.
7. Wait around a minute for the route knowledge documents to be indexed, then run `pnpm smoke`. It checks the deployed console, agent, gateway and team APIs end to end, and that each team's API refuses a call without its token.

The agent also needs Amazon Titan Text Embeddings V2 (`amazon.titan-embed-text-v2:0`) in `eu-west-1`, which indexes the route knowledge documents.

The Cognito domain is named `gilmore-rail-<stage>-<hash>`, where the hash comes from your account and Region. A domain prefix must be unique across every AWS account in the Region, and the hash keeps your account id out of the URL.

If the agent finds no route knowledge, check that indexing worked (the knowledge base id is in the `RouteKnowledgeBaseId` output):

```
aws bedrock-agent list-data-sources --region eu-west-1 --knowledge-base-id <id>
aws bedrock-agent list-ingestion-jobs --region eu-west-1 --knowledge-base-id <id> --data-source-id <id>
```

If a tool call fails with an error about the outbound OAuth token, check that the team's stack deployed fully, as it holds both the credential and the gateway's access to it.

To remove the solution run `pnpm remove:develop` in the root of the repo. It also removes the user pool, the credential providers and the secrets AgentCore Identity stored for them.

### Watching the cost

The console is public, so keep an eye on what the agent spends. The `ModelUsageDashboardUrl` output links to a CloudWatch dashboard with the model calls, tokens, errors and estimated cost, the estimated cost of AgentCore Runtime and Gateway, and the Cognito tokens issued, with their cost. It also charts how often the gateway asks AgentCore Identity for each team's token, and any requests that fail. You are also emailed when:

- the estimated model cost goes over $0.50 in an hour
- the account's bill for the month reaches 80% and 100% of $5, or is forecast to go over it

Each run also stops after 12 model calls at most, using the Strands Agents `limits` option (a normal run makes around 6), so an agent stuck in a loop cannot run up a bill. You can change this in `services/disruption-desk/src/agent/desk-agent.ts`.

The hourly alarm only covers the model, as AWS can publish AgentCore Runtime usage up to an hour late. The dashboard does not include the smaller costs, such as Lambda, API Gateway, DynamoDB, Secrets Manager and the knowledge base. The monthly budget covers them all.

The new costs in this part are small:

- **Cognito tokens**: Amazon Cognito charges $0.00225 for each machine-to-machine token in `eu-west-1`, with no free tier. AgentCore Identity reuses a token until it expires an hour later, so the four teams cost about $0.009 for each hour the desk is in use, and nothing when it is idle. The dashboard shows both numbers: the gateway asks for a token on every tool call, but Cognito only issues, and charges for, a new one when the last has expired.
- **AgentCore Identity**: no extra charge when it is used through the gateway.
- **Secrets**: AgentCore Identity keeps each team's client secret in AWS Secrets Manager in your account. Check your bill for these, as at Secrets Manager's standard price of $0.40 a secret each month, four would be about $1.60 a month, even when idle.

The alert limits, model prices, AgentCore prices and Cognito token price are in `infra/app-config/app-config.ts`. If you change the model, change the prices too.

> Note: The alerts tell you about spend, they do not stop it, and the limit applies to each run, not to the number of runs. If you get one you did not expect, run `pnpm remove:develop`. The dashboard and alarm count every call to the same model in the account and Region, the AgentCore costs on the dashboard cover every agent and gateway there, including ones you have since removed, the Cognito token count covers every user pool there, and the budget covers every service in the account.

### Linting and formatting

The repo uses [Biome](https://biomejs.dev) to lint and format the code and to organise imports. Run `pnpm check` to see any issues, and `pnpm check:fix` to fix them. In VS Code, install the recommended Biome extension so files are fixed on save.

### Versions

| Package                        | Version                       |
| ------------------------------ | ----------------------------- |
| `@strands-agents/sdk`          | 1.30.0                        |
| `aws-cdk-lib`                  | 2.279.0                       |
| `aws-cdk`                      | 2.1152.0                      |
| `@biomejs/biome`               | 2.6.12                        |
| `@modelcontextprotocol/client` | 2.6.0                         |
| Node.js                        | 24                            |
| Model                          | Nova 2 Lite on Amazon Bedrock |
