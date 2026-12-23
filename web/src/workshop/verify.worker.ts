import { paths } from './model';
import { stableSymbol } from './masks';
self.onmessage = ({ data }: { data: { id: number; payload: string } }) => {
  try {
    self.postMessage({ id: data.id, graphic: paths(stableSymbol(data.payload).modules) });
  } catch {
    self.postMessage({ id: data.id });
  }
};
