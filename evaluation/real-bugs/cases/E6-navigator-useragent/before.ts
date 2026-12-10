// excalidraw packages/common/src/constants.ts at 90ec2739^ (isMobile and what it depends on)
export const isIOS =
  /iPad|iPhone/i.test(navigator.platform) ||
  (navigator.userAgent.includes("Mac") && "ontouchend" in document)

export const isMobile =
  isIOS ||
  /android|webos|ipod|blackberry|iemobile|opera mini/i.test(navigator.userAgent.toLowerCase()) || // BUG
  /android|ios|ipod|blackberry|windows phone/i.test(navigator.platform.toLowerCase()) // BUG
