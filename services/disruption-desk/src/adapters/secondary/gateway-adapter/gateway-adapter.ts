import { Sha256 } from '@aws-crypto/sha256-js';
import { defaultProvider } from '@aws-sdk/credential-provider-node';
import { config } from '@config';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { SignatureV4 } from '@smithy/signature-v4';
import { McpClient } from '@strands-agents/sdk';

// the gateway authorises the agent by its iam role, so every request is signed
const createSignedFetch = () => {
  const signer = new SignatureV4({
    service: 'bedrock-agentcore',
    region: config.get('region'),
    credentials: defaultProvider(),
    sha256: Sha256,
  });

  return async (
    input: string | URL,
    init: RequestInit = {},
  ): Promise<Response> => {
    const url = new URL(input);
    const { headers } = await signer.sign({
      method: init.method ?? 'GET',
      protocol: url.protocol,
      hostname: url.hostname,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      headers: {
        ...Object.fromEntries(new Headers(init.headers)),
        host: url.host,
      },
      body: init.body ?? undefined,
    });
    return fetch(url, { ...init, headers });
  };
};

// created per invocation, like the model: a session's credentials only exist once it starts.
// the caller disconnects it
export function createGatewayClient(): McpClient {
  const gatewayUrl = config.get('gatewayUrl');
  if (!gatewayUrl) throw new Error('GATEWAY_URL is not set');

  // the gateway's own url can come with or without the path it serves mcp on
  const url = new URL(gatewayUrl);
  url.pathname = '/mcp';

  return new McpClient({
    applicationName: config.get('serviceName'),
    transport: () =>
      new StreamableHTTPClientTransport(url, { fetch: createSignedFetch() }),
  });
}
