import { stableGraphic } from './masks';
self.onmessage = ({ data }: { data: { id: number; payload: string } }) => {
  try {
    self.postMessage({ id: data.id, graphic: stableGraphic(data.payload) });
  } catch {
    self.postMessage({ id: data.id });
  }
};
