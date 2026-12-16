import { getCategoryCssColor } from '@/constants/style'
import { PieArcLabelWithColor } from '@abc-transitionbascarbone/common/ui'
import { PieArcLabelProps } from '@mui/x-charts/PieChart'

const MipPieArcLabel = (props: PieArcLabelProps) => (
  <PieArcLabelWithColor
    {...props}
    data-dark-sector={props.color === getCategoryCssColor('transport') || props.color === getCategoryCssColor('total')}
  />
)

export default MipPieArcLabel
