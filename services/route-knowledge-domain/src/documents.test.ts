import { readdirSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { documentMetadataSchema } from '@domain/route-knowledge';
import { locationCodes } from '@gilmore-rail/shared-domain';
import { describe, expect, it } from 'vitest';

const folder = path.join(import.meta.dirname, '../documents');
const documents = readdirSync(folder).filter((name) => name.endsWith('.md'));

describe.each(documents)('%s', (name) => {
  const text = readFileSync(path.join(folder, name), 'utf8');
  const { metadataAttributes } = JSON.parse(
    readFileSync(path.join(folder, `${name}.metadata.json`), 'utf8'),
  );

  it('can be cited, and only names locations the railway has', () => {
    const metadata = documentMetadataSchema.parse(metadataAttributes);

    expect(text).toContain(metadata.documentId);
    for (const code of metadata.locations.split(',')) {
      expect(locationCodes).toContain(code);
    }
  });

  it('fits in one search result', () => {
    // each document is indexed whole. titan embeds up to 8,192 tokens, and an extract costs the agent tokens
    expect(text.length).toBeLessThan(2000);
  });
});
