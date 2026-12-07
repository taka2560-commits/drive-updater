// Small helpers to keep JSON on disk gzip-compressed (scan cache, usage analyses).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export async function writeGzipJson(file: string, value: unknown): Promise<void> {
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  const body = await new Promise<Buffer>((res, rej) =>
    zlib.gzip(JSON.stringify(value), (err, out) => (err ? rej(err) : res(out))),
  );
  // Write then rename, so a crash mid-write never leaves a half file behind.
  const tmp = `${file}.tmp`;
  await fs.promises.writeFile(tmp, body);
  await fs.promises.rename(tmp, file);
}

export async function readGzipJson<T>(file: string): Promise<T | null> {
  try {
    const gz = await fs.promises.readFile(file);
    const raw = await new Promise<Buffer>((res, rej) => zlib.gunzip(gz, (err, out) => (err ? rej(err) : res(out))));
    return JSON.parse(raw.toString('utf8')) as T;
  } catch {
    return null;
  }
}
