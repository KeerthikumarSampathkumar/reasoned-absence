// excalidraw src/components/ColorPicker.tsx at 3d56ceb7^ (arrow-key branch of handleKeyDown; React ref modelled as an object)
type RefObject<T> = { readonly current: T | null }

export const handleArrowKey = (
  gallery: RefObject<HTMLDivElement>,
  activeElement: Element | null,
  key: string,
  showInput: boolean,
) => {
  let isCustom = false
  let index = Array.prototype.indexOf.call(
    gallery!.current!.querySelector(".color-picker-content--default")!.children,
    activeElement,
  )
  if (index === -1) {
    index = Array.prototype.indexOf.call(
      gallery!.current!.querySelector(".color-picker-content--canvas-colors")!.children,
      activeElement,
    )
    if (index !== -1) {
      isCustom = true
    }
  }
  const parentSelector = isCustom
    ? gallery!.current!.querySelector(".color-picker-content--canvas-colors")!
    : gallery!.current!.querySelector(".color-picker-content--default")!

  if (index !== -1) {
    const length = parentSelector!.children.length - (showInput ? 1 : 0) // BUG
    const nextIndex = key === "ArrowRight" ? (index + 1) % length : (length + index - 1) % length
    ;(parentSelector!.children![nextIndex] as HTMLElement)?.focus()
  }
}
