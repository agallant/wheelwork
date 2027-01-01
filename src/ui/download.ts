/** Saves a file to the device. */
export function download(name: string, type: string, content: BlobPart): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // Safari needs the address to stay valid until its download has started.
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
