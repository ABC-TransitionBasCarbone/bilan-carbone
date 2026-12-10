export type RangeLabelAlignment = 'start' | 'center' | 'end'

export const getRangeLabelAlignment = (
  markerPosition: number,
  trackWidth: number,
  labelWidth: number,
): RangeLabelAlignment => {
  if (trackWidth <= 0 || labelWidth >= trackWidth) {
    return 'center'
  }
  if (markerPosition < labelWidth / 2) {
    return 'start'
  }
  if (markerPosition > trackWidth - labelWidth / 2) {
    return 'end'
  }
  return 'center'
}
