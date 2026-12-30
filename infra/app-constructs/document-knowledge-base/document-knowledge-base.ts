import * as cdk from 'aws-cdk-lib';
import * as bedrock from 'aws-cdk-lib/aws-bedrock';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as s3vectors from 'aws-cdk-lib/aws-s3vectors';
import * as cr from 'aws-cdk-lib/custom-resources';
import { Construct } from 'constructs';

import { StaticAssetsBucket } from '../static-assets-bucket';

interface DocumentKnowledgeBaseProps {
  name: string;
  description: string;
  // a folder of documents, each with a .metadata.json file next to it
  documentsPath: string;
  removalPolicy: cdk.RemovalPolicy;
}

const EMBEDDING_MODEL = 'amazon.titan-embed-text-v2:0';
const DIMENSIONS = 1024;

// a bedrock knowledge base over a folder in the repo, with its vectors in s3, which costs next to
// nothing when idle. the documents are indexed again whenever they change
export class DocumentKnowledgeBase extends Construct {
  public readonly knowledgeBaseId: string;
  public readonly knowledgeBaseArn: string;

  constructor(scope: Construct, id: string, props: DocumentKnowledgeBaseProps) {
    super(scope, id);

    const { name, description, documentsPath, removalPolicy } = props;
    const { account, region } = cdk.Stack.of(this);

    const { bucket } = new StaticAssetsBucket(this, `${id}Documents`, {
      removalPolicy,
    });
    const documents = new s3deploy.BucketDeployment(this, `${id}Deployment`, {
      sources: [s3deploy.Source.asset(documentsPath)],
      destinationBucket: bucket,
    });

    const vectorBucket = new s3vectors.CfnVectorBucket(
      this,
      `${id}VectorBucket`,
    );
    const index = new s3vectors.CfnIndex(this, `${id}Index`, {
      vectorBucketArn: vectorBucket.attrVectorBucketArn,
      dataType: 'float32',
      dimension: DIMENSIONS,
      distanceMetric: 'cosine',
      metadataConfiguration: {
        // too big to filter on: the text itself, and where bedrock found it
        nonFilterableMetadataKeys: [
          'AMAZON_BEDROCK_TEXT',
          'AMAZON_BEDROCK_METADATA',
        ],
      },
    });
    vectorBucket.applyRemovalPolicy(removalPolicy);
    index.applyRemovalPolicy(removalPolicy);

    const embeddingModelArn = `arn:aws:bedrock:${region}::foundation-model/${EMBEDDING_MODEL}`;
    const role = new iam.Role(this, `${id}Role`, {
      assumedBy: new iam.ServicePrincipal('bedrock.amazonaws.com', {
        conditions: { StringEquals: { 'aws:SourceAccount': account } },
      }),
    });
    bucket.grantRead(role);
    role.addToPolicy(
      new iam.PolicyStatement({
        actions: ['bedrock:InvokeModel'],
        resources: [embeddingModelArn],
      }),
    );
    role.addToPolicy(
      new iam.PolicyStatement({
        actions: [
          's3vectors:GetIndex',
          's3vectors:GetVectors',
          's3vectors:PutVectors',
          's3vectors:DeleteVectors',
          's3vectors:QueryVectors',
        ],
        resources: [index.attrIndexArn],
      }),
    );

    const knowledgeBase = new bedrock.CfnKnowledgeBase(
      this,
      `${id}KnowledgeBase`,
      {
        name,
        description,
        roleArn: role.roleArn,
        knowledgeBaseConfiguration: {
          type: 'VECTOR',
          vectorKnowledgeBaseConfiguration: {
            embeddingModelArn,
            embeddingModelConfiguration: {
              bedrockEmbeddingModelConfiguration: {
                dimensions: DIMENSIONS,
                embeddingDataType: 'FLOAT32',
              },
            },
          },
        },
        storageConfiguration: {
          type: 'S3_VECTORS',
          s3VectorsConfiguration: { indexArn: index.attrIndexArn },
        },
      },
    );
    // bedrock checks it can use the index and the model as it creates the knowledge base
    knowledgeBase.node.addDependency(role);

    const dataSource = new bedrock.CfnDataSource(this, `${id}DataSource`, {
      name: `${name}-documents`,
      knowledgeBaseId: knowledgeBase.attrKnowledgeBaseId,
      // the vectors go when the index does, so there is nothing to clean up first
      dataDeletionPolicy: 'RETAIN',
      dataSourceConfiguration: {
        type: 'S3',
        s3Configuration: { bucketArn: bucket.bucketArn },
      },
      vectorIngestionConfiguration: {
        // each document is short, so it is indexed and cited whole
        chunkingConfiguration: { chunkingStrategy: 'NONE' },
      },
    });

    // starts indexing and does not wait for it, which takes around a minute
    const ingestion = new cr.AwsCustomResource(this, `${id}Ingestion`, {
      resourceType: 'Custom::KnowledgeBaseIngestion',
      installLatestAwsSdk: false,
      onUpdate: {
        service: '@aws-sdk/client-bedrock-agent',
        action: 'StartIngestionJob',
        parameters: {
          knowledgeBaseId: knowledgeBase.attrKnowledgeBaseId,
          dataSourceId: dataSource.attrDataSourceId,
          description: `Documents ${cdk.FileSystem.fingerprint(documentsPath)}`,
        },
        physicalResourceId: cr.PhysicalResourceId.of(`${name}-ingestion`),
      },
      policy: cr.AwsCustomResourcePolicy.fromStatements([
        new iam.PolicyStatement({
          actions: ['bedrock:StartIngestionJob'],
          resources: [knowledgeBase.attrKnowledgeBaseArn],
        }),
      ]),
    });
    ingestion.node.addDependency(documents);

    this.knowledgeBaseId = knowledgeBase.attrKnowledgeBaseId;
    this.knowledgeBaseArn = knowledgeBase.attrKnowledgeBaseArn;
  }
}
