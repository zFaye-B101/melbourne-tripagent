import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import standaloneCode from 'ajv/dist/standalone/index.js';

const schema = JSON.parse(readFileSync(new URL('../../data/trip-request-draft-v2.schema.json', import.meta.url), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: true, code: { source: true } });
const code = standaloneCode(ajv, ajv.compile(schema));
const directory = new URL('../app/lib/generated/', import.meta.url);
mkdirSync(directory, { recursive: true });
writeFileSync(new URL('draft-validator.cjs', directory), '// Generated from trip-request-draft-v2.schema.json; run npm run schema:generate.\n' + code + '\n');
console.log('Generated standalone draft validator (no runtime code compilation).');
