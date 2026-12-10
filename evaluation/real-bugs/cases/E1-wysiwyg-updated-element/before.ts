// excalidraw src/element/textWysiwyg.tsx and src/scene/Scene.ts at e940aeb1^ (simplified to the lookup and its first uses)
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
  static getScene(elementKey: ExcalidrawElement | string): Scene | null {
    const id = typeof elementKey === "string" ? elementKey : elementKey.id // simplified
    return this.sceneMapById.get(id) || null
  }
  getElement(id: ExcalidrawElement["id"]): ExcalidrawElement | null {
    return this.elementsMap.get(id) || null
  }
}
declare function getFontString(el: { fontSize: number; fontFamily: number }): string
declare function getApproxLineHeight(font: string): number

export const makeUpdateWysiwygStyle = (element: ExcalidrawTextElement, id: string) => () => {
  const updatedElement = Scene.getScene(element)?.getElement(
    id,
  ) as ExcalidrawTextElement // BUG
  const { textAlign, verticalAlign } = updatedElement // BUG

  const approxLineHeight = getApproxLineHeight(getFontString(updatedElement))
  return { textAlign, verticalAlign, approxLineHeight }
}
