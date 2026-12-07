// Small helpers to keep JSON on disk gzip-compressed (scan cache, usage analyses).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

let tmpSeq = 0;

export async function writeGzipJson(file: string, value: unknown): Promise<void> {
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  const body = await new Promise<Buffer>((res, rej) =>
    zlib.gzip(JSON.stringify(value), (err, out) => (err ? rej(err) : res(out))),
  );
  // Write then rename, so a crash mid-write never leaves a half file behind.
  // Unique per call, so two saves of the same file never write into one temp file.
  const tmp = `${file}.${process.pid}.${++tmpSeq}.tmp`;
  await fs.promises.writeFile(tmp, body);
  try {
    await fs.promises.rename(tmp, file);
  } catch (e) {
    await fs.promises.rm(tmp, { force: true });
    throw e;
  }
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
