// tldraw 6ba36a05c^ packages/tldraw/src/lib/shapes/shared/interpolate-props.ts (interpolateSegments)
// Converted by the fixed rules. Rule 5: array indexing is a built-in lookup and is left
// unchanged, so the code is unchanged.
interface VecModel { x: number; y: number; z?: number }
interface TLDrawShapeSegment { type: 'free' | 'straight'; path: string; dim?: number }
declare const b64Vecs: {
  decodePoints(path: string, dim?: number): VecModel[];
  encodePoints(points: VecModel[]): string;
};
declare function lerp(a: number, b: number, t: number): number;

export function interpolateSegments(
  startSegments: TLDrawShapeSegment[],
  endSegments: TLDrawShapeSegment[],
  progress: number,
): TLDrawShapeSegment[] {
  const startPoints: VecModel[] = [];
  const endPoints: VecModel[] = [];

  startSegments.forEach((segment) => startPoints.push(...b64Vecs.decodePoints(segment.path, segment.dim)));
  endSegments.forEach((segment) => endPoints.push(...b64Vecs.decodePoints(segment.path, segment.dim)));

  const maxLength = Math.max(startPoints.length, endPoints.length);
  const pointsToUseStart: VecModel[] = [];
  const pointsToUseEnd: VecModel[] = [];

  // Ensure both arrays have the same length
  for (let i = 0; i < maxLength; i++) {
    pointsToUseStart.push(startPoints[i] || startPoints[startPoints.length - 1]); // BUG
    pointsToUseEnd.push(endPoints[i] || endPoints[endPoints.length - 1]); // BUG
  }

  const interpolatedPoints = pointsToUseStart.map((point, k) => {
    let z = 0.5;
    if (pointsToUseEnd[k].z !== undefined && point.z !== undefined) {
      z = lerp(point.z, pointsToUseEnd[k].z as number, progress);
    }
    return {
      x: lerp(point.x, pointsToUseEnd[k].x, progress),
      y: lerp(point.y, pointsToUseEnd[k].y, progress),
      z,
    };
  });
  return [{ type: 'free', path: b64Vecs.encodePoints(interpolatedPoints) }];
}
