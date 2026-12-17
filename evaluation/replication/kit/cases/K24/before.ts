// Case K24. Code extracted from an open-source TypeScript project.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const nodeDb: Record<string, any> = {}

export const placeNodes = (
  nodeArray: { id: string | number; x: any; y: any; width: number; height: number; labels: { width: any }[] }[],
  relX: number,
  relY: number,
  depth: number,
) => {
  for (const node of nodeArray) {
    if (node) {
      nodeDb[node.id].offset = {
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
