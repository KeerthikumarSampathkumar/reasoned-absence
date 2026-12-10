// Converted by the fixed rules in METHOD.md. Rule 1: getScene and getElement are the app's own
// lookups, so they return Absent<"NotFound">. Rule 6: the developer's `as` cast is kept.
import { type Absent, absent, isAbsent } from "reasoned-absence"
type ElementBase = { id: string; x: number; y: number; width: number; height: number; angle: number; isDeleted: boolean }
type ExcalidrawRectangleElement = ElementBase & { type: "rectangle"; boundElements: { id: string; type: "text" | "arrow" }[] | null }
type ExcalidrawTextElement = ElementBase & {
  type: "text"; text: string; fontSize: number; fontFamily: number
  textAlign: "left" | "center" | "right"; verticalAlign: "top" | "middle"
  containerId: string | null; baseline: number
}
type ExcalidrawLinearElement = ElementBase & { type: "line" | "arrow"; points: readonly (readonly [number, number])[] }
type ExcalidrawElement = ExcalidrawRectangleElement | ExcalidrawTextElement | ExcalidrawLinearElement

class Scene {
  private static sceneMapById = new Map<string, Scene>()
  private elementsMap = new Map<ExcalidrawElement["id"], ExcalidrawElement>()
  static getScene(elementKey: ExcalidrawElement | string): Scene | Absent<"NotFound"> {
    const id = typeof elementKey === "string" ? elementKey : elementKey.id // simplified
    return this.sceneMapById.get(id) || absent("NotFound", `no scene for ${id}`)
  }
  getElement(id: ExcalidrawElement["id"]): ExcalidrawElement | Absent<"NotFound"> {
    return this.elementsMap.get(id) || absent("NotFound", `no element ${id}`)
  }
}
declare function getFontString(el: { fontSize: number; fontFamily: number }): string
declare function getApproxLineHeight(font: string): number

export const makeUpdateWysiwygStyle = (element: ExcalidrawTextElement, id: string) => () => {
  const scene = Scene.getScene(element) // MIGRATION
  const updatedElement = (isAbsent(scene) ? undefined : scene.getElement( // MIGRATION
    id,
  )) as ExcalidrawTextElement // BUG
  const { textAlign, verticalAlign } = updatedElement // BUG

  const approxLineHeight = getApproxLineHeight(getFontString(updatedElement))
  return { textAlign, verticalAlign, approxLineHeight }
}
