// Converted by the fixed rules in METHOD.md. Rule 3 would apply to the platform event, but the event
// and dataTransfer are present; the empty list is read by built-in indexing (rule 5). No change.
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
