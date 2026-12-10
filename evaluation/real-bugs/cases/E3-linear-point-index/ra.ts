// Converted by the fixed rules in METHOD.md. Rule 5: built-in array indexing is left unchanged,
// so no rule changes this code.
type ElementBase = { id: string; x: number; y: number; width: number; height: number; angle: number; isDeleted: boolean }
type ExcalidrawRectangleElement = ElementBase & { type: "rectangle"; boundElements: { id: string; type: "text" | "arrow" }[] | null }
type ExcalidrawTextElement = ElementBase & {
  type: "text"; text: string; fontSize: number; fontFamily: number
  textAlign: "left" | "center" | "right"; verticalAlign: "top" | "middle"
  containerId: string | null; baseline: number
}
type ExcalidrawLinearElement = ElementBase & { type: "line" | "arrow"; points: readonly (readonly [number, number])[] }
type ExcalidrawElement = ExcalidrawRectangleElement | ExcalidrawTextElement | ExcalidrawLinearElement
type Point = readonly [number, number]
declare function getElementAbsoluteCoords(element: ExcalidrawElement): [number, number, number, number]
declare function rotate(x: number, y: number, cx: number, cy: number, angle: number): Point

export const getPointAtIndexGlobalCoordinates = (
  element: ExcalidrawLinearElement,
  indexMaybeFromEnd: number, // -1 for last element
): Point => {
  const index = indexMaybeFromEnd < 0 ? element.points.length + indexMaybeFromEnd : indexMaybeFromEnd
  const [x1, y1, x2, y2] = getElementAbsoluteCoords(element)
  const cx = (x1 + x2) / 2
  const cy = (y1 + y2) / 2

  const point = element.points[index]
  const { x, y } = element
  return rotate(x + point[0], y + point[1], cx, cy, element.angle) // BUG
}
