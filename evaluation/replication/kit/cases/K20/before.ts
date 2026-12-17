// Case K20. Code extracted from an open-source TypeScript project.
export const isIOS =
  /iPad|iPhone/i.test(navigator.platform) ||
  (navigator.userAgent.includes("Mac") && "ontouchend" in document)

export const isMobile =
  isIOS ||
  /android|webos|ipod|blackberry|iemobile|opera mini/i.test(navigator.userAgent.toLowerCase()) ||
  /android|ios|ipod|blackberry|windows phone/i.test(navigator.platform.toLowerCase())
