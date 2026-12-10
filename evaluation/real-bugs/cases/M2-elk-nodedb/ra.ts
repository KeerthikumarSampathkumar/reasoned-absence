// Converted by the fixed rules in METHOD.md. Rule 5: nodeDb is a plain object indexed directly (a
// built-in lookup), and its values are `any`; rule 6 keeps the types. No rule changes this code.
const nodeDb: Record<string, any> = {}

export const placeNodes = (
  nodeArray: { id: string | number; x: any; y: any; width: number; height: number; labels: { width: any }[] }[],
  relX: number,
  relY: number,
  depth: number,
) => {
  for (const node of nodeArray) {
    if (node) {
      nodeDb[node.id].offset = { // BUG
        posX: node.x + relX,
        posY: node.y + relY,
        x: relX,
        y: relY,
        depth,
        width: Math.max(node.width, node.labels ? node.labels[0]?.width || 0 : 0),
        height: node.height,
      }
    }
  }
}
