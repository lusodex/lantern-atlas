import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { validSnapshot, type Pin, type Snapshot } from './atlas.ts';

const key = 'lantern-atlas.bellwater.v1';
export const desktop = isTauri();

export async function load(): Promise<Snapshot> {
  const data = desktop
    ? await invoke<Snapshot>('load_atlas')
    : JSON.parse(localStorage.getItem(key) ?? '{"revision":0,"pins":[]}');
  if (!validSnapshot(data))
    throw new Error('The saved map could not be read. Your data has been left untouched.');
  return data;
}

async function commit(pins: Pin[], revision: number): Promise<number> {
  if (desktop) return invoke<number>('save_atlas', { pins, revision });
  const save = () => {
    const current = JSON.parse(localStorage.getItem(key) ?? '{"revision":0}');
    if (current.revision !== revision)
      throw new Error('Bellwater changed in another tab. Reload to see the saved version.');
    localStorage.setItem(key, JSON.stringify({ pins, revision: revision + 1 }));
    return revision + 1;
  };
  return navigator.locks ? navigator.locks.request(key, save) : save();
}

// One in-flight write. While it finishes, coalesce changes into the newest snapshot.
export class Autosave {
  revision = 0;
  pending?: Pin[];
  writing?: Promise<void>;
  status: (error?: string) => void;
  constructor(status: (error?: string) => void) {
    this.status = status;
  }
  queue(pins: Pin[]) {
    this.pending = pins;
    void this.flush();
  }
  flush(): Promise<void> {
    if (this.writing) return this.writing;
    if (!this.pending) return Promise.resolve();
    this.writing = this.drain();
    return this.writing;
  }
  private async drain() {
    try {
      while (this.pending) {
        const snapshot = this.pending;
        this.revision = await commit(snapshot, this.revision);
        if (snapshot === this.pending) this.pending = undefined;
      }
      this.status();
    } catch (err) {
      this.status(String(err));
    } finally {
      this.writing = undefined;
    }
  }
  async protectClose() {
    if (desktop) {
      const app = getCurrentWindow();
      return app.onCloseRequested(async (event) => {
        event.preventDefault();
        await this.flush();
        if (
          !this.pending ||
          window.confirm('Your last edit could not be saved. Close and lose unsaved changes?')
        )
          await app.destroy();
      });
    }
    const check = (event: BeforeUnloadEvent) => {
      if (this.pending) event.preventDefault();
    };
    window.addEventListener('beforeunload', check);
    return () => window.removeEventListener('beforeunload', check);
  }
}

export async function download(canvas: HTMLCanvasElement): Promise<string | null> {
  if (desktop) {
    const image = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    return invoke<string | null>('export_png', new Uint8Array(image.data.buffer));
  }
  const file = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode PNG.'))),
      'image/png'
    )
  );
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'Bellwater.png';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return link.download;
}
