// mermaid packages/mermaid/src/rendering-util/rendering-elements/shapes/erBox.ts and types.ts at 6fe6cf71c^
// (shape drawing reduced to the two uses of domId; d3 modelled minimally)
interface Node {
  id: string
  label?: string
  look?: string
  cssStyles?: string[]
  domId?: string // When you create the node in the getData function you do not have the domId yet
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type D3Selection = { insert(tag: string): any } // simplified: the original chain is untyped after @ts-ignore
declare function getConfig(): { themeVariables: { background: string } }

export async function erBox(parent: D3Selection, node: Node): Promise<void> {
  if (node.look === 'handDrawn') {
    const { background } = getConfig().themeVariables
    const backgroundNode = {
      ...node,
      id: node.id + '-background',
      domId: node.domId + '-background', // BUG
      look: 'default',
      cssStyles: ['stroke: none', `fill: ${background}`],
    }
    await erBox(parent, backgroundNode)
  }

  const shapeSvg = parent
    // @ts-ignore Ignore .insert on SVGAElement
    .insert('g')
    .attr('class', 'node default')
    .attr('id', node.domId) // BUG
  void shapeSvg
}
