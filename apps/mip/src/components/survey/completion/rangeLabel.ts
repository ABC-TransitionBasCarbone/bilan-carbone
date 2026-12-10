export const getRangeLabelLeft = (markerPosition: number, trackWidth: number, labelWidth: number): number =>
  Math.max(0, Math.min(markerPosition - labelWidth / 2, trackWidth - labelWidth))
