// Converted by the fixed rules in METHOD.md. Rule 2: domId is optional data whose comment says it is
// not yet assigned, so it becomes Absent<"Pending">. The @ts-ignore'd d3 chain is kept (rule 6).
import { type Absent } from 'reasoned-absence'
interface Node {
  id: string
  label?: string
  look?: string
  cssStyles?: string[]
  domId: string | Absent<'Pending'> // When you create the node in the getData function you do not have the domId yet
}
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
