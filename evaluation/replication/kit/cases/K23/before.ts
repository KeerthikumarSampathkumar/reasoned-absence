// Case K23. Code extracted from an open-source TypeScript project.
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
  static getScene(element: ExcalidrawElement): Scene | null {
    return this.sceneMapById.get(element.id) || null // simplified
  }
  getElement(id: ExcalidrawElement["id"]): ExcalidrawElement | null {
    return this.elementsMap.get(id) || null
  }
}
declare function mutateElement<T extends ExcalidrawElement>(element: T, updates: Partial<T>): void
declare function getBoundTextElementId(element: ExcalidrawElement): string | null
declare function isArrowElement(element: ExcalidrawElement): boolean
declare function isBoundToContainer(element: ExcalidrawTextElement): element is ExcalidrawTextElementWithContainer
declare function getMaxContainerWidth(container: ExcalidrawElement): number

export const getContainerElement = (element: ExcalidrawTextElement | null): ExcalidrawElement | null => {
  if (!element) {
    return null
  }
  if (element.containerId) {
    return Scene.getScene(element)?.getElement(element.containerId) || null
  }
  return null
}

export const rotateSingleElement = (element: ExcalidrawElement, angle: number) => {
  const boundTextElementId = getBoundTextElementId(element)
  mutateElement(element, { angle })
  if (boundTextElementId) {
    const textElement = Scene.getScene(element)!.getElement(
      boundTextElementId,
    ) as ExcalidrawTextElementWithContainer
    if (!isArrowElement(element)) {
      mutateElement(textElement, { angle })
    }
  }
}

export const measureWidth = (element: ExcalidrawTextElement): number => {
  let width = element.width
  if (isBoundToContainer(element)) {
    const container = getContainerElement(element)!
    width = getMaxContainerWidth(container)
  }
  return width
}
