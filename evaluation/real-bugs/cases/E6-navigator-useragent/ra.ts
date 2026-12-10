// Converted by the fixed rules in METHOD.md. Rule 3: navigator is a platform global (outside data),
// so its values enter through the adapter. The lint rule cannot enforce this for globals.
import { fromNullable } from "reasoned-absence"

const userAgent = fromNullable(navigator.userAgent, "navigator.userAgent")
const platform = fromNullable(navigator.platform, "navigator.platform")

export const isIOS =
  /iPad|iPhone/i.test(platform) ||
  (userAgent.includes("Mac") && "ontouchend" in document)

export const isMobile =
  isIOS ||
  /android|webos|ipod|blackberry|iemobile|opera mini/i.test(userAgent.toLowerCase()) || // BUG
  /android|ios|ipod|blackberry|windows phone/i.test(platform.toLowerCase()) // BUG
