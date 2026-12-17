// Case K10. Code extracted from an open-source TypeScript project.
declare const MIME_TYPES: { excalidrawlib: string }
declare function importLibrary(file: Blob): Promise<void>
declare function loadFileToCanvas(file: File): Promise<void>

export const handleCanvasOnDrop = async (event: { dataTransfer: DataTransfer }) => {
  const file = event.dataTransfer?.files[0]
  if (file?.type === MIME_TYPES.excalidrawlib || file?.name?.endsWith(".excalidrawlib")) {
    await importLibrary(file)
  } else {
    await loadFileToCanvas(file)
  }
}
