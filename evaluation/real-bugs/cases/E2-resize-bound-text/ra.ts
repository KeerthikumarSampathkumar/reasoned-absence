// Converted by the fixed rules in METHOD.md. Rule 1: getScene, getElement and getContainerElement are
// the app's own lookups, so they return Absent<"NotFound">. Rule 6: `!` and `as` are kept.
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
type ExcalidrawTextElementWithContainer = ExcalidrawTextElement & { containerId: string }

class Scene {
  private static sceneMapById = new Map<string, Scene>()
  private elementsMap = new Map<ExcalidrawElement["id"], ExcalidrawElement>()
  static getScene(element: ExcalidrawElement): Scene | Absent<"NotFound"> {
    return this.sceneMapById.get(element.id) || absent("NotFound", `no scene for ${element.id}`) // simplified
  }
  getElement(id: ExcalidrawElement["id"]): ExcalidrawElement | Absent<"NotFound"> {
    return this.elementsMap.get(id) || absent("NotFound", `no element ${id}`)
  }
}
declare function mutateElement<T extends ExcalidrawElement>(element: T, updates: Partial<T>): void
declare function getBoundTextElementId(element: ExcalidrawElement): string | null
declare function isArrowElement(element: ExcalidrawElement): boolean
declare function isBoundToContainer(element: ExcalidrawTextElement): element is ExcalidrawTextElementWithContainer
declare function getMaxContainerWidth(container: ExcalidrawElement): number

export const getContainerElement = (element: ExcalidrawTextElement | null): ExcalidrawElement | Absent<"NotFound"> => {
  if (!element) {
    return absent("NotFound", "no text element")
  }
  if (element.containerId) {
    const scene = Scene.getScene(element) // MIGRATION
    return (isAbsent(scene) ? undefined : scene.getElement(element.containerId)) || absent("NotFound", "no container") // MIGRATION
  }
  return absent("NotFound", "not bound to a container")
}

export const rotateSingleElement = (element: ExcalidrawElement, angle: number) => {
  const boundTextElementId = getBoundTextElementId(element)
  mutateElement(element, { angle })
  if (boundTextElementId) {
    const textElement = Scene.getScene(element)!.getElement( // BUG
      boundTextElementId,
    ) as ExcalidrawTextElementWithContainer // BUG
    if (!isArrowElement(element)) {
      mutateElement(textElement, { angle }) // BUG
    }
  }
}

export const measureWidth = (element: ExcalidrawTextElement): number => {
  let width = element.width
  if (isBoundToContainer(element)) {
    const container = getContainerElement(element)! // BUG
    width = getMaxContainerWidth(container) // BUG
  }
  return width
}
