import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-test-'));
process.env.MEMORY_FILE = path.join(dir, 'memory.json');
process.env.NODE_ENV = 'test';
delete process.env.ANTHROPIC_API_KEY;
