import { archive, pdf, type Printed, type SymbolSet, type Sheet } from './print';
type Data = { rows: Printed[]; sheet?: Sheet; items: SymbolSet };
self.onmessage = async ({ data }: { data: Data }) => {
  try {
    const { rows, items, sheet } = data;
    const bytes = sheet ? await pdf(rows, sheet, items) : await archive(rows, items);
    self.postMessage({ bytes }, { transfer: [bytes.buffer as ArrayBuffer] });
  } catch {
    self.postMessage({ failed: true });
  }
};
