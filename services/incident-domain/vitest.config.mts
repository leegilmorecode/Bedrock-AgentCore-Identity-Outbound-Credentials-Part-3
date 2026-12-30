import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: 'node',
    env: {
      POWERTOOLS_LOG_LEVEL: 'SILENT',
      TABLE_NAME: 'test',
      KNOWLEDGE_BASE_ID: 'test',
    },
    include: ['src/**/*.test.ts'],
  },
});
