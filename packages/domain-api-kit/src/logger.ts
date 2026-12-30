import { Logger } from '@aws-lambda-powertools/logger';

// the service name and log level come from the POWERTOOLS_* environment variables
export const logger = new Logger();
