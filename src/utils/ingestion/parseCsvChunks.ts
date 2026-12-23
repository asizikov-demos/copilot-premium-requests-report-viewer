import Papa, { type ParseConfig, type ParseResult } from 'papaparse';

type CsvRow = Record<string, unknown>;

// Use Papa's stateful parser (the same one its FileStreamer uses) so only the
// byte reading/decoding changes; it still owns CSV quoting and row boundaries.
const { ParserHandle } = Papa as typeof Papa & {
  ParserHandle: new (config: ParseConfig<CsvRow>) => {
    parse(input: string, offset: number, ignoreLastRow: boolean): ParseResult<CsvRow>;
  };
};

const MAX_PENDING_CHARACTERS = 8 * 1024 * 1024;

function getHeaderEnd(input: string, atEnd: boolean): number {
  let inQuotes = false;
  let hasHeader = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') inQuotes = !inQuotes;
    if (!inQuotes && (char === '\n' || char === '\r')) {
      if (char === '\r' && i + 1 === input.length && !atEnd) return -1;
      if (hasHeader) return i + (char === '\r' && input[i + 1] === '\n' ? 2 : 1);
    } else {
      hasHeader = true;
    }
  }
  return atEnd ? input.length : -1;
}

function checkPendingRecord(pending: string): void {
  if (pending.length > MAX_PENDING_CHARACTERS) {
    throw new Error('CSV parsing error: a record is too long or contains an unterminated quoted field.');
  }
}

async function readChunk(file: File, start: number, end: number): Promise<ArrayBuffer> {
  try {
    return await file.slice(start, end).arrayBuffer();
  } catch (error) {
    throw new Error(`File reading error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function* parseCsvChunks(
  file: File,
  chunkSize: number,
  onUnreadableText: () => void,
  signal?: AbortSignal,
) {
  if (!Number.isSafeInteger(chunkSize) || chunkSize <= 0) {
    throw new Error('CSV chunk size must be a positive integer.');
  }

  const decoder = new TextDecoder('utf-8');
  let validator: TextDecoder | undefined = new TextDecoder('utf-8', { fatal: true });
  let parser: InstanceType<typeof ParserHandle> | undefined;
  let pending = '';
  let offset = 0;

  for (let start = 0; start < file.size && !signal?.aborted; start += chunkSize) {
    const end = Math.min(start + chunkSize, file.size);
    const atEnd = end === file.size;
    const bytes = await readChunk(file, start, end);
    if (signal?.aborted) return;
    const decodeOptions = { stream: !atEnd };
    const input = pending + decoder.decode(bytes, decodeOptions);
    // The strict decoder distinguishes invalid bytes from a literal replacement character.
    if (validator) {
      try {
        validator.decode(bytes, decodeOptions);
      } catch {
        validator = undefined;
        onUnreadableText();
      }
    }

    if (!parser) {
      const headerEnd = getHeaderEnd(input, atEnd);
      if (headerEnd < 0) {
        checkPendingRecord(input);
        pending = input;
        continue;
      }
      // Infer the dialect from the complete header, not from malformed data rows.
      const header = input.slice(0, headerEnd);
      const newline = header.endsWith('\r\n') ? '\r\n' : header.endsWith('\r') ? '\r' : '\n';
      const { data, errors, meta: { delimiter } } = Papa.parse<string[]>(header, { newline, skipEmptyLines: true });
      if (data.length === 0 && errors.every(error => error.type === 'Delimiter')) return;
      if (errors.length > 0) throw new Error(`CSV parsing error: ${errors[0].message}`);
      parser = new ParserHandle({
        delimiter, newline, header: true, skipEmptyLines: true, dynamicTyping: false,
      });
    }

    const result = parser.parse(input, offset, !atEnd);
    const consumed = result.meta.cursor - offset;
    const fatalError = result.errors.find(error => error.type !== 'FieldMismatch' && (
      atEnd || error.index === undefined || error.index < consumed
    ));
    if (fatalError) throw new Error(`CSV parsing error: ${fatalError.message}`);

    // An apparent quote error in the pending record can be a split CRLF or
    // delimiter after a closing quote. Papa will recheck it with the next chunk.
    pending = atEnd ? '' : input.slice(consumed);
    checkPendingRecord(pending);
    offset = result.meta.cursor;
    result.errors = result.errors.filter(error => error.type === 'FieldMismatch');
    yield result;
  }
}
