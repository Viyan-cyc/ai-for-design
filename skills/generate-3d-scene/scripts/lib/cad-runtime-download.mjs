// The CAD import bridge is synchronous. Run the network step in a short-lived
// Node child so its timeout cannot block publication of a partial runtime.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const [url, length, digest, output] = process.argv.slice(2);
const limit = Number(length);
try {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(150000) });
  if (response.status !== 200) throw Error('HTTP ' + response.status);
  const data = Buffer.alloc(limit);
  let received = 0;
  for await (const part of response.body) {
    if (received + part.length > limit) throw Error('文件过大');
    data.set(part, received);
    received += part.length;
  }
  if (received !== limit || createHash('sha256').update(data).digest('hex') !== digest)
    throw Error('文件大小或 SHA256 不匹配');
  writeFileSync(output, data, { flag: 'wx' });
} catch (e) {
  console.error(e.cause?.code || e.message);
  process.exitCode = 1;
}
