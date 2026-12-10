// mermaid packages/mermaid-layout-elk/src/render.ts at 8b3057f27^ (drawNodes loop body; types as in the original)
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
