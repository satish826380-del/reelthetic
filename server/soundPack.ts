/**
 * The sound pack: every library sound in one zip, public/sfx/reelthetic-sounds.zip. Claude's sandbox can't download
 * from this site on some accounts (Claude's Free plan has no "Allowed websites" setting), so the user downloads the
 * pack and attaches it in the chat instead. Files inside keep their library id as their name.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { SOUND_PACK } from '../src/lib/site.ts';

const SOUND = /\.(mp3|wav|m4a|aac|ogg|flac|aif|aiff)$/i;

/** A zip without compression (the sounds are compressed already). The same files always give the same bytes. */
export function zip(files: { name: string; data: Buffer }[]): Buffer {
  const parts: Buffer[] = [];
  const index: Buffer[] = [];
  let at = 0;
  for (const { name, data } of files) {
    const n = Buffer.from(name, 'utf8');
    // The fields a file's own header and its line in the index have in common.
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0); // needs zip 2.0
    common.writeUInt16LE(0x0800, 2); // UTF-8 names
    common.writeUInt16LE(0x21, 8); // dated 1 January 1980
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(n.length, 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(at, 10);
    index.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), common, place, n);
    parts.push(Buffer.from([0x50, 0x4b, 3, 4]), common, n, data);
    at += 30 + n.length + data.length;
  }
  const list = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, list, end]);
}

/** The pack made from the sounds in public/sfx as they are now. */
export async function buildSoundPack(root = process.cwd()) {
  const dir = join(root, 'public', 'sfx');
  const names = (await readdir(dir)).filter((f) => SOUND.test(f)).sort();
  return zip(await Promise.all(names.map(async (name) => ({ name, data: await readFile(join(dir, name)) }))));
}

export async function writeSoundPack(root = process.cwd()) {
  await writeFile(join(root, 'public', SOUND_PACK), await buildSoundPack(root));
}
