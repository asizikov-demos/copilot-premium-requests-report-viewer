import { File as ByteFile } from 'node:buffer';
import { TextDecoder } from 'node:util';

export function installTextDecoder(): void {
  const original = globalThis.TextDecoder;
  beforeEach(() => {
    Object.defineProperty(globalThis, 'TextDecoder', { configurable: true, writable: true, value: TextDecoder });
  });

  afterEach(() => {
    globalThis.TextDecoder = original;
  });
}

export function createStreamingFile(...parts: ConstructorParameters<typeof ByteFile>[0]): File {
  // Node backs slices with real bytes; ingestion only uses the shared size/slice APIs.
  return new ByteFile(parts, 'test-usage.csv', { type: 'text/csv' }) as Partial<File> as File;
}
