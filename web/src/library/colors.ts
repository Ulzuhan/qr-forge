export const colors = [
  "#247653",
  "#8952d1",
  "#2468c8",
  "#dd5322",
  "#52617e",
  "#aa6524",
  "#138990",
  "#be3c68",
];
export function sceneFor(key: string) {
  let hash = 0;
  for (const c of key) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return hash % colors.length;
}
