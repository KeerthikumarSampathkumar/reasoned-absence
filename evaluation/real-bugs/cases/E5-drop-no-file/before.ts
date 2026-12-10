// excalidraw src/components/App.tsx at 4d5f00ff^ (handleCanvasOnDrop, file branch; App methods declared)
declare const MIME_TYPES: { excalidrawlib: string }
declare function importLibrary(file: Blob): Promise<void>
declare function loadFileToCanvas(file: File): Promise<void>

export const handleCanvasOnDrop = async (event: { dataTransfer: DataTransfer }) => { // React.DragEvent types dataTransfer as present
  const file = event.dataTransfer?.files[0] // BUG
  if (file?.type === MIME_TYPES.excalidrawlib || file?.name?.endsWith(".excalidrawlib")) {
    await importLibrary(file)
  } else {
    await loadFileToCanvas(file) // BUG
  }
}
