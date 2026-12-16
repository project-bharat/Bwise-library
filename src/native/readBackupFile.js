// Read just the backup member. Never extract archive paths to the filesystem.
export async function readBackupFile(file) {
  const signature = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const zip = signature[0] === 0x50 && signature[1] === 0x4b;
  if (!zip && !/\.zip$/i.test(file.name)) return file.text();

  const { Unzip, UnzipInflate } = await import('fflate');
  const chunks = [];
  const limit = 128 * 1024 * 1024;
  let found = false;
  let complete = false;
  let size = 0;
  const archive = new Unzip(entry => {
    if (/(^|\/)(__MACOSX\/|\.)/.test(entry.name) || !/\.(json|csv)$/i.test(entry.name)) return;
    if (found) throw new Error('Choose a ZIP containing a single library backup.');
    found = true;
    entry.ondata = (error, bytes, final) => {
      if (error) throw error;
      size += bytes.length;
      if (size > limit) throw new Error('The archived backup exceeds 128 MB.');
      chunks.push(bytes);
      complete = final;
    };
    entry.start();
  });
  archive.register(UnzipInflate);
  for (let start = 0; start < file.size; start += 16384) {
    const end = Math.min(start + 16384, file.size);
    archive.push(new Uint8Array(await file.slice(start, end).arrayBuffer()), end === file.size);
  }
  if (!complete) throw new Error('The ZIP must contain a complete library backup.');
  return new Blob(chunks).text();
}
